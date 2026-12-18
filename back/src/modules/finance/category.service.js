const { randomUUID } = require('crypto');
const prisma = require('../../prismaClient');
const { FINANCE } = require('../../constants');

const LABELS = {
  an_uong: 'Ăn uống',
  di_lai: 'Đi lại',
  khac: 'Khác',
  hoc_phi: 'Học phí',
  tro: 'Nhà trọ',
  giai_tri: 'Giải trí',
  luong: 'Lương / Làm thêm',
  hoc_bong: 'Học bổng',
  tro_cap: 'Trợ cấp gia đình',
  thuong: 'Thưởng',
};

const normalize = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const DEFAULTS = ['an_uong', 'di_lai', 'khac']
  .map((ma) => ({ ma, ten: LABELS[ma], loai: 'chi', macDinh: ma === 'khac', daAn: false, coTheXoa: ma !== 'khac' }))
  .concat({ ma: 'khac', ten: 'Khác', loai: 'thu', macDinh: true, daAn: false, coTheXoa: false });

function isDefaultCategory(ma, loai) {
  return ma === 'khac' && (!loai || ['thu', 'chi'].includes(loai));
}

const present = (item) => {
  const macDinh = isDefaultCategory(item.ma, item.loai);
  return {
    ma: item.ma,
    ten: item.ten,
    loai: item.loai,
    macDinh,
    daAn: macDinh ? false : item.daAn,
    coTheXoa: !macDinh && !item.daAn,
  };
};

function buildCategoryLabelMap(rows) {
  const labels = Object.assign(Object.create(null), LABELS);
  for (const item of rows) {
    if (isDefaultCategory(item.ma, item.loai)) continue;
    labels[item.loai + ':' + item.ma] = item.ten;
    if (item.loai === 'chi' || !labels[item.ma]) labels[item.ma] = item.ten;
  }
  return labels;
}

async function categoryLabels(idNguoiDung) {
  const custom = await prisma.danhMucTaiChinh.findMany({
    where: { idNguoiDung },
    select: { ma: true, ten: true, loai: true },
  });
  return buildCategoryLabelMap(custom);
}

async function categoryLabelsForUsers(userIds) {
  const ids = [...new Set((userIds || []).map((id) => Number(id)).filter(Number.isInteger))];
  const map = new Map();
  if (!ids.length) return map;
  const rows = await prisma.danhMucTaiChinh.findMany({
    where: { idNguoiDung: { in: ids } },
    select: { idNguoiDung: true, ma: true, ten: true, loai: true },
  });
  const byUser = new Map();
  for (const row of rows) {
    if (!byUser.has(row.idNguoiDung)) byUser.set(row.idNguoiDung, []);
    byUser.get(row.idNguoiDung).push(row);
  }
  for (const uid of ids) {
    map.set(uid, buildCategoryLabelMap(byUser.get(uid) || []));
  }
  return map;
}

async function validCategory(idNguoiDung, ma, loai, { allowArchived = false, db = prisma } = {}) {
  if (typeof ma !== 'string' || !ma || ma.length > 80 || !['thu', 'chi', undefined].includes(loai)) {
    return false;
  }
  if (isDefaultCategory(ma, loai)) return true;
  const row = await db.danhMucTaiChinh.findFirst({
    where: { idNguoiDung, ma, ...(loai ? { loai } : {}) },
    select: { id: true, daAn: true },
  });
  if (row) return allowArchived ? true : !row.daAn;
  const builtins =
    loai === 'chi'
      ? FINANCE.DANH_MUC_CHI
      : loai === 'thu'
        ? FINANCE.DANH_MUC_THU
        : FINANCE.DANH_MUC_HOP_LE;
  return builtins.includes(ma);
}

function isBuiltinCategory(ma, loai) {
  return (loai === 'chi' ? FINANCE.DANH_MUC_CHI : FINANCE.DANH_MUC_THU).includes(ma);
}

async function cleanupArchivedRows(tx, idNguoiDung) {
  const summary = { movedTransactions: 0, deletedBudgets: 0, purgedCustomRows: 0 };
  const rows = await tx.danhMucTaiChinh.findMany({
    where: { idNguoiDung, daAn: true },
    orderBy: { id: 'asc' },
  });
  const archivedItems = rows.filter((c) => !isDefaultCategory(c.ma, c.loai));
  for (const item of archivedItems) {
    if (isDefaultCategory(item.ma, item.loai)) continue;
    const moved = await tx.giaoDich.updateMany({
      where: { idNguoiDung, loai: item.loai, danhMuc: item.ma },
      data: { danhMuc: 'khac' },
    });
    summary.movedTransactions += moved.count;
    if (item.loai === 'chi') {
      const delBudgets = await tx.nganSach.deleteMany({
        where: { idNguoiDung, danhMuc: item.ma },
      });
      summary.deletedBudgets += delBudgets.count;
    }
    if (!isBuiltinCategory(item.ma, item.loai)) {
      const delRow = await tx.danhMucTaiChinh.deleteMany({
        where: { idNguoiDung, loai: item.loai, ma: item.ma, daAn: true },
      });
      summary.purgedCustomRows += delRow.count;
    }
  }
  return summary;
}

async function listCategories(idNguoiDung, client = prisma) {
  let [custom, used, budgets] = await Promise.all([
    client.danhMucTaiChinh.findMany({ where: { idNguoiDung }, orderBy: { id: 'asc' } }),
    client.giaoDich.groupBy({ by: ['loai', 'danhMuc'], where: { idNguoiDung } }),
    client.nganSach.groupBy({ by: ['danhMuc'], where: { idNguoiDung } }),
  ]);

  const archived = custom.filter((c) => c.daAn && !isDefaultCategory(c.ma, c.loai));
  if (archived.length > 0) {
    const usedKeys = new Set(used.map((u) => u.loai + ':' + u.danhMuc));
    const budgetKeys = new Set(budgets.map((b) => 'chi:' + b.danhMuc));
    const needsCleanup = archived.some(
      (c) =>
        usedKeys.has(c.loai + ':' + c.ma)
        || budgetKeys.has(c.loai + ':' + c.ma)
        || !isBuiltinCategory(c.ma, c.loai)
    );
    if (needsCleanup) {
      if (client === prisma) {
        await prisma.$transaction(async (tx) => {
          await lockOwner(tx, idNguoiDung);
          await cleanupArchivedRows(tx, idNguoiDung);
        });
      } else {
        await cleanupArchivedRows(client, idNguoiDung);
      }
      [custom, used, budgets] = await Promise.all([
        client.danhMucTaiChinh.findMany({ where: { idNguoiDung }, orderBy: { id: 'asc' } }),
        client.giaoDich.groupBy({ by: ['loai', 'danhMuc'], where: { idNguoiDung } }),
        client.nganSach.groupBy({ by: ['danhMuc'], where: { idNguoiDung } }),
      ]);
    }
  }

  const archivedKeys = new Set(custom.filter((c) => c.daAn).map((c) => c.loai + ':' + c.ma));
  const values = new Map(
    DEFAULTS
      .filter((c) => !archivedKeys.has(c.loai + ':' + c.ma))
      .map((c) => [c.loai + ':' + c.ma, { ...c }])
  );
  for (const item of [...used, ...budgets.map((c) => ({ ...c, loai: 'chi' }))]) {
    const key = item.loai + ':' + item.danhMuc;
    if (archivedKeys.has(key)) continue;
    if (!values.has(key)) {
      values.set(key, {
        ma: item.danhMuc,
        ten: LABELS[item.danhMuc] || item.danhMuc,
        loai: item.loai,
        macDinh: false,
        daAn: false,
        coTheXoa: true,
      });
    }
  }
  for (const item of custom) {
    if (item.daAn || isDefaultCategory(item.ma, item.loai)) continue;
    values.set(item.loai + ':' + item.ma, present(item));
  }
  return [...values.values()];
}

const fault = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const validName = (ten) =>
  typeof ten === 'string' && !!ten.trim() && ten.trim().length <= 50 && !!normalize(ten);

async function lockOwner(tx, id) {
  await tx.$queryRaw`SELECT id FROM "NguoiDung" WHERE id = ${id} FOR UPDATE`;
}

async function findAccountCategory(tx, idNguoiDung, ma, loai) {
  if (typeof ma !== 'string' || !ma || ma.length > 80 || !['chi', 'thu', undefined].includes(loai)) {
    throw fault(400, 'Danh mục không hợp lệ.');
  }
  if (loai && isDefaultCategory(ma, loai)) {
    return {
      ma,
      loai,
      ten: LABELS[ma] || ma,
      macDinh: true,
    };
  }
  const list = await listCategories(idNguoiDung, tx);
  const matched = list.find((c) => c.ma === ma && (!loai || c.loai === loai));
  if (!matched) throw fault(404, 'Không tìm thấy danh mục của tài khoản.');
  return matched;
}

async function ensureCustomRow(tx, idNguoiDung, ma, loai) {
  const matched = await findAccountCategory(tx, idNguoiDung, ma, loai);
  if (matched.macDinh || isDefaultCategory(matched.ma, matched.loai)) {
    throw fault(400, 'Không thể sửa hoặc xóa danh mục mặc định.');
  }
  const existing = await tx.danhMucTaiChinh.findFirst({
    where: { idNguoiDung, ma: matched.ma, loai: matched.loai },
  });
  if (existing) return existing;
  return tx.danhMucTaiChinh.create({
    data: {
      idNguoiDung,
      ma: matched.ma,
      loai: matched.loai,
      ten: matched.ten,
      tenChuanHoa: normalize(matched.ten),
    },
  });
}

async function layDanhMuc(req, res) {
  try {
    res.json({ danhMucs: await listCategories(req.user.id) });
  } catch {
    res.status(500).json({ message: 'Chưa tải được danh mục.' });
  }
}

async function themDanhMuc(req, res) {
  const { loai, ten } = req.body || {};
  if (!['thu', 'chi'].includes(loai) || !validName(ten)) {
    return res.status(400).json({ message: 'Tên danh mục cần 1–50 ký tự và loại thu/chi hợp lệ.' });
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockOwner(tx, req.user.id);
      const all = await listCategories(req.user.id, tx);
      const existing = all.find((c) => c.loai === loai && normalize(c.ten) === normalize(ten));
      if (existing) return existing;
      if (await tx.danhMucTaiChinh.count({ where: { idNguoiDung: req.user.id, daAn: false } }) >= 50) {
        throw fault(400, 'Bạn đã có 50 danh mục riêng đang dùng.');
      }
      const builtin = (loai === 'chi' ? FINANCE.DANH_MUC_CHI : FINANCE.DANH_MUC_THU).find(
        (code) => normalize(LABELS[code]) === normalize(ten) || normalize(code.replaceAll('_', ' ')) === normalize(ten)
      );
      const archivedMatch = await tx.danhMucTaiChinh.findFirst({
        where: {
          idNguoiDung: req.user.id,
          loai,
          daAn: true,
          OR: [
            { tenChuanHoa: normalize(ten) },
            ...(builtin ? [{ ma: builtin }] : []),
          ],
        },
      });
      if (archivedMatch) {
        const reactivated = await tx.danhMucTaiChinh.update({
          where: { id: archivedMatch.id },
          data: {
            daAn: false,
            ten: ten.trim().normalize('NFC'),
            tenChuanHoa: normalize(ten),
          },
        });
        return present(reactivated);
      }
      const occupied =
        builtin &&
        (await tx.danhMucTaiChinh.findFirst({ where: { idNguoiDung: req.user.id, loai, ma: builtin } }));
      const created = await tx.danhMucTaiChinh.create({
        data: {
          idNguoiDung: req.user.id,
          loai,
          ten: ten.trim().normalize('NFC'),
          tenChuanHoa: normalize(ten),
          ma: builtin && !occupied ? builtin : 'custom_' + randomUUID(),
        },
      });
      return present(created);
    });
    res.status(201).json({ danhMuc: result });
  } catch (e) {
    res.status(e.statusCode || 500).json({ message: e.statusCode ? e.message : 'Chưa thêm được danh mục.' });
  }
}

async function tacDongXoaDanhMuc(req, res) {
  try {
    const loaiParam = req.query.loai;
    if (loaiParam !== undefined && !['chi', 'thu'].includes(loaiParam)) {
      return res.status(400).json({ message: 'Loại danh mục không hợp lệ.' });
    }
    const target = await findAccountCategory(prisma, req.user.id, req.params.ma, loaiParam);
    if (target.macDinh || isDefaultCategory(target.ma, target.loai)) {
      return res.status(400).json({ message: 'Không thể xóa danh mục mặc định.' });
    }
    const [transactionsCount, budgetsCount] = await Promise.all([
      prisma.giaoDich.count({
        where: { idNguoiDung: req.user.id, loai: target.loai, danhMuc: target.ma },
      }),
      target.loai === 'chi'
        ? prisma.nganSach.count({ where: { idNguoiDung: req.user.id, danhMuc: target.ma } })
        : Promise.resolve(0),
    ]);
    res.json({
      ma: target.ma,
      loai: target.loai,
      ten: target.ten,
      transactionsCount,
      budgetsCount,
    });
  } catch (e) {
    res.status(e.statusCode || 500).json({ message: e.statusCode ? e.message : 'Chưa kiểm tra được tác động xóa danh mục.' });
  }
}

async function xoaDanhMuc(req, res) {
  const loaiParam = req.query.loai;
  if (loaiParam !== undefined && !['chi', 'thu'].includes(loaiParam)) {
    return res.status(400).json({ message: 'Loại danh mục không hợp lệ.' });
  }
  try {
    const outcome = await prisma.$transaction(async (tx) => {
      await lockOwner(tx, req.user.id);
      const target = await findAccountCategory(tx, req.user.id, req.params.ma, loaiParam);
      if (target.macDinh || isDefaultCategory(target.ma, target.loai)) {
        throw fault(400, 'Không thể xóa danh mục mặc định.');
      }
      const moved = await tx.giaoDich.updateMany({
        where: { idNguoiDung: req.user.id, loai: target.loai, danhMuc: target.ma },
        data: { danhMuc: 'khac' },
      });
      const deletedBudgets =
        target.loai === 'chi'
          ? await tx.nganSach.deleteMany({
              where: { idNguoiDung: req.user.id, danhMuc: target.ma },
            })
          : { count: 0 };
      // Keep a tombstone for seeded codes so they do not reappear on the next list request.
      if ((target.loai === 'chi' ? FINANCE.DANH_MUC_CHI : FINANCE.DANH_MUC_THU).includes(target.ma)) {
        const existingRow = await tx.danhMucTaiChinh.findFirst({
          where: { idNguoiDung: req.user.id, ma: target.ma, loai: target.loai },
        });
        if (existingRow) {
          await tx.danhMucTaiChinh.update({
            where: { id: existingRow.id },
            data: { daAn: true, tenChuanHoa: `deleted:${target.ma}` },
          });
        } else {
          await tx.danhMucTaiChinh.create({
            data: {
              idNguoiDung: req.user.id,
              ma: target.ma,
              loai: target.loai,
              ten: target.ten,
              // A legacy category can share its display name with an active custom category.
              // Reserve its code without claiming the normalized display name.
              tenChuanHoa: `deleted:${target.ma}`,
              daAn: true,
            },
          });
        }
      } else {
        await tx.danhMucTaiChinh.deleteMany({ where: { idNguoiDung: req.user.id, loai: target.loai, ma: target.ma } });
      }
      return {
        deleted: { ma: target.ma, loai: target.loai, ten: target.ten },
        targetCategory: 'khac',
        movedTransactions: moved.count,
        deletedBudgets: deletedBudgets.count,
      };
    });
    res.json({
      ...outcome,
      message: 'Đã xóa danh mục và chuyển các giao dịch liên quan sang Khác.',
    });
  } catch (e) {
    res.status(e.statusCode || 500).json({ message: e.statusCode ? e.message : 'Chưa xóa được danh mục.' });
  }
}

async function suaDanhMuc(req, res) {
  const { ten, loai } = req.body || {};
  if (!validName(ten)) {
    return res.status(400).json({ message: 'Tên danh mục cần 1–50 ký tự.' });
  }
  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockOwner(tx, req.user.id);
      const current = await ensureCustomRow(tx, req.user.id, req.params.ma, loai);
      const all = await listCategories(req.user.id, tx);
      if (all.some((c) => c.loai === current.loai && c.ma !== current.ma && normalize(c.ten) === normalize(ten))) {
        throw fault(409, 'Tên danh mục đã có. Hãy chọn tên khác.');
      }
      const updated = await tx.danhMucTaiChinh.update({
        where: { id: current.id },
        data: { ten: ten.trim().normalize('NFC'), tenChuanHoa: normalize(ten) },
      });
      return present(updated);
    });
    res.json({ danhMuc: result });
  } catch (e) {
    res.status(e.statusCode || 500).json({ message: e.statusCode ? e.message : 'Chưa đổi được tên danh mục.' });
  }
}

module.exports = {
  DEFAULTS,
  isDefaultCategory,
  suaDanhMuc,
  categoryLabels,
  categoryLabelsForUsers,
  validCategory,
  listCategories,
  layDanhMuc,
  themDanhMuc,
  tacDongXoaDanhMuc,
  xoaDanhMuc,
};
