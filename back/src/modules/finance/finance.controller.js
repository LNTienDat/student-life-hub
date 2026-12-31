const { logError } = require('../../utils/logError');
const { readPeriod, monthRange, vietnamParts, parseVietnamDate } = require('../../utils/date.util');
const prisma = require('../../prismaClient');
const { tongHopGiaoDich } = require('./finance.repository');
const ExcelJS = require('exceljs');
const { FINANCE } = require('../../constants');
const { httpError } = require('../../utils/transaction.util');
const { fingerprint, replay } = require('../../utils/creationRequest');
const { validDong } = require('../../utils/money.util');
const { finiteNumber } = require('../../utils/number.util');
const { validText } = require('../../utils/validation.util');
const {
  chongCongThuc,
  thongKeTaiChinhService,
  kiemTraNganSachService,
} = require('./finance.service');
const { analyzeFinancePredictions } = require('./analytics.service');

const { validCategory, categoryLabels } = require('./category.service');

// ===== GIAO DỊCH =====

// Thêm giao dịch mới
async function themGiaoDich(req, res) {
  try {
    const { loai, danhMuc, soTien, moTa, ngayGiaoDich, anhHoaDonHash, choPhepTrungHoaDon } = req.body;
    if (moTa != null && !validText(moTa, 5000, false)) return res.status(400).json({ message: 'Mô tả phải là văn bản không quá 5000 ký tự.' });
    const idNguoiDung = req.user.id;

    if (!loai || !danhMuc || soTien === undefined) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ loại, danh mục, số tiền' });
    }
    if (!['thu', 'chi'].includes(loai)) {
      return res.status(400).json({ message: 'Loại giao dịch không hợp lệ (chỉ nhận "thu" hoặc "chi")' });
    }
    if (!await validCategory(idNguoiDung, danhMuc, loai)) return res.status(400).json({message:'Danh mục thu/chi không hợp lệ hoặc đã ngừng sử dụng.'});
    if (!validDong(soTien)) {
      return res.status(400).json({ message: 'Số tiền phải là số nguyên từ 1 đến 1.000.000.000.000 đồng.' });
    }
    if (ngayGiaoDich !== undefined && isNaN(parseVietnamDate(ngayGiaoDich).getTime())) {
      return res.status(400).json({ message: 'Ngày giao dịch không hợp lệ' });
    }

    if(anhHoaDonHash!==undefined&&(typeof anhHoaDonHash!=='string'||! /^[a-f0-9]{64}$/.test(anhHoaDonHash)))return res.status(400).json({message:'Mã ảnh hóa đơn không hợp lệ.'});
    if(choPhepTrungHoaDon!==undefined&&typeof choPhepTrungHoaDon!=='boolean')return res.status(400).json({message:'Xác nhận hóa đơn không hợp lệ.'});

    const { idYeuCauTao } = req.body;
    if (idYeuCauTao !== undefined && (typeof idYeuCauTao !== 'string' || !/^[a-f0-9]{32}$/.test(idYeuCauTao))) {
      return res.status(400).json({ message: 'Mã yêu cầu tạo giao dịch không hợp lệ.' });
    }
    const dauVanTayTao = idYeuCauTao && fingerprint({
      loai, danhMuc, soTien: finiteNumber(soTien), moTa: moTa?.trim() || '',
      ngayGiaoDich: ngayGiaoDich ? parseVietnamDate(ngayGiaoDich) : null, anhHoaDonHash,
    });
    const giaoDich = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "NguoiDung" WHERE id = ${idNguoiDung} FOR UPDATE`;
      if (idYeuCauTao) {
        const previous = await tx.giaoDich.findUnique({ where: { idNguoiDung_idYeuCauTao: { idNguoiDung, idYeuCauTao } } });
        if (previous) return replay(previous, dauVanTayTao);
      }
      if (!await validCategory(idNguoiDung, danhMuc, loai, { db: tx })) {
        throw httpError(400, 'Danh mục thu/chi không hợp lệ hoặc đã xóa.');
      }
      if (anhHoaDonHash) {
        const candidates = [{ anhHoaDonHash }];
        if (loai === 'chi' && typeof moTa === 'string' && moTa.trim().length >= 3 && moTa.trim().toLocaleLowerCase('vi') !== 'hóa đơn') {
          const p = vietnamParts(ngayGiaoDich ? parseVietnamDate(ngayGiaoDich) : new Date());
          const from = new Date(Date.UTC(p.year, p.month - 1, p.day) - 7 * 3600000);
          const to = new Date(from.getTime() + 86400000);
          candidates.push({ loai, soTien: finiteNumber(soTien), moTa: { equals: moTa.trim(), mode: 'insensitive' }, ngayGiaoDich: { gte: from, lt: to } });
        }
        if (!choPhepTrungHoaDon && await tx.giaoDich.findFirst({ where: { idNguoiDung, OR: candidates }, select: { id: true } })) {
          throw Object.assign(httpError(409, 'Đã có giao dịch cùng ảnh, hoặc cùng mô tả, ngày và số tiền. Kiểm tra lại trước khi ghi thêm một khoản riêng.'), { code: 'RECEIPT_DUPLICATE' });
        }
      }
      return tx.giaoDich.create({
        data: {
          loai,
          danhMuc,
          anhHoaDonHash, idYeuCauTao, dauVanTayTao,
          soTien: finiteNumber(soTien),
          moTa,
          ngayGiaoDich: ngayGiaoDich ? parseVietnamDate(ngayGiaoDich) : undefined,
          idNguoiDung,
        },
      });
    });
    if (giaoDich?.replayed) {
      const { replayed, ...existing } = giaoDich;
      return res.status(200).json({ message: 'Giao dịch đã được lưu từ lần trước.', giaoDich: existing, replayed });
    }
    res.status(201).json({ message: 'Thêm giao dịch thành công', giaoDich });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

async function buildTransactionWhere(idNguoiDung, query = {}) {
  const { thang, nam, tuNgay, denNgay, q, loai, danhMuc } = query;
  if ((q !== undefined && !validText(q, 200, false)) || (loai !== undefined && !['thu', 'chi'].includes(loai)) || (danhMuc !== undefined && !await validCategory(idNguoiDung, danhMuc, undefined, { allowArchived: true }))) {
    throw httpError(400, 'Bộ lọc giao dịch không hợp lệ.');
  }

  const where = { idNguoiDung };
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  let dateFilter = null;

  if (thang !== undefined || nam !== undefined) {
    const { from, to } = readPeriod(query, true);
    dateFilter = { gte: from, lt: to };
  }

  if (tuNgay !== undefined || denNgay !== undefined) {
    if (tuNgay !== undefined && (!DATE_RE.test(String(tuNgay)) || Number.isNaN(parseVietnamDate(String(tuNgay)).getTime()))) {
      throw httpError(400, 'Ngày bắt đầu không hợp lệ.');
    }
    if (denNgay !== undefined && (!DATE_RE.test(String(denNgay)) || Number.isNaN(parseVietnamDate(String(denNgay)).getTime()))) {
      throw httpError(400, 'Ngày kết thúc không hợp lệ.');
    }
    if (tuNgay !== undefined && denNgay !== undefined && String(tuNgay) > String(denNgay)) {
      throw httpError(400, 'Ngày bắt đầu không được lớn hơn ngày kết thúc.');
    }
    const range = {};
    if (tuNgay !== undefined) {
      const from = parseVietnamDate(String(tuNgay));
      range.gte = dateFilter?.gte && dateFilter.gte > from ? dateFilter.gte : from;
    } else if (dateFilter?.gte) {
      range.gte = dateFilter.gte;
    }
    if (denNgay !== undefined) {
      const endStart = parseVietnamDate(String(denNgay));
      const exclusiveEnd = new Date(endStart.getTime() + 86400000);
      range.lt = dateFilter?.lt && dateFilter.lt < exclusiveEnd ? dateFilter.lt : exclusiveEnd;
    } else if (dateFilter?.lt) {
      range.lt = dateFilter.lt;
    }
    dateFilter = range;
  }

  if (dateFilter) where.ngayGiaoDich = dateFilter;
  if (loai) where.loai = loai;
  if (danhMuc) where.danhMuc = danhMuc;

  if (q) {
    const fold = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
    const labels = await categoryLabels(idNguoiDung);
    const codes = [];
    for (const type of ['chi', 'thu']) {
      for (const code of Object.keys(labels).filter(key => !key.includes(':'))) {
        if (fold(labels[type + ':' + code] || labels[code]).includes(fold(q))) {
          codes.push({ loai: type, danhMuc: code });
        }
      }
    }
    where.OR = [
      { moTa: { contains: q, mode: 'insensitive' } },
      ...codes,
      { danhMuc: { contains: q, mode: 'insensitive' } },
    ];
  }

  return where;
}

// Tổng hợp danh sách nhóm theo danh mục trên toàn bộ giao dịch khớp bộ lọc
async function layNhomGiaoDich(req, res) {
  try {
    const where = await buildTransactionWhere(req.user.id, req.query);
    const grouped = await prisma.giaoDich.groupBy({
      by: ['loai', 'danhMuc'],
      where,
      _sum: { soTien: true },
      _count: { _all: true },
    });

    let tongThu = 0;
    let tongChi = 0;
    let tongSo = 0;
    for (const row of grouped) {
      const amount = Number(row._sum?.soTien || 0);
      const count = Number(row._count?._all || 0);
      tongSo += count;
      if (row.loai === 'thu') tongThu += amount;
      else if (row.loai === 'chi') tongChi += amount;
    }

    const nhoms = grouped
      .map((row) => {
        const tongTien = Number(row._sum?.soTien || 0);
        const soGiaoDich = Number(row._count?._all || 0);
        const denom = row.loai === 'thu' ? tongThu : tongChi;
        const percent = denom > 0 ? Math.round((tongTien * 100) / denom) : 0;
        return {
          key: `${row.loai}:${row.danhMuc}`,
          loai: row.loai,
          danhMuc: row.danhMuc,
          soGiaoDich,
          tongTien,
          percent,
        };
      })
      .sort((a, b) => (a.loai === b.loai ? b.tongTien - a.tongTien || a.danhMuc.localeCompare(b.danhMuc) : (a.loai === 'chi' ? -1 : 1)));

    res.json({ nhoms, tongSo, tongThu, tongChi });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server' });
  }
}

// Lấy danh sách giao dịch (lọc theo tháng/năm hoặc khoảng ngày, tìm kiếm, phân trang và tổng kết bộ lọc)
async function layDanhSachGiaoDich(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const { trang, soLuong } = req.query;
    const where = await buildTransactionWhere(idNguoiDung, req.query);

    if ((trang !== undefined && !/^[1-9]\d*$/.test(String(trang))) || (soLuong !== undefined && !/^[1-9]\d*$/.test(String(soLuong)))) return res.status(400).json({ message: 'Trang và số lượng phải là số nguyên dương' });
    if (trang !== undefined && (!Number.isSafeInteger(Number(trang)) || Number(trang) > 21474836)) return res.status(400).json({ message: 'Số trang vượt giới hạn.' });
    const trangSo = Math.max(Number(trang) || 1, 1);
    const kichThuoc = Math.min(Math.max(parseInt(soLuong) || FINANCE.DEFAULT_PAGE_SIZE, 1), FINANCE.MAX_PAGE_SIZE);

    const [danhSach, tongSo, nhomTheoDanhMuc] = await Promise.all([
      prisma.giaoDich.findMany({
        where,
        orderBy: [{ ngayGiaoDich: 'desc' }, { id: 'desc' }],
        skip: (trangSo - 1) * kichThuoc,
        take: kichThuoc,
      }),
      prisma.giaoDich.count({ where }),
      prisma.giaoDich.groupBy({
        by: ['loai', 'danhMuc'],
        where,
        _sum: { soTien: true },
        _count: { _all: true },
      }),
    ]);

    let tongThu = 0;
    let tongChi = 0;
    let topChiDanhMuc = null;
    for (const row of nhomTheoDanhMuc) {
      const amount = Number(row._sum?.soTien || 0);
      if (row.loai === 'thu') {
        tongThu += amount;
      } else if (row.loai === 'chi') {
        tongChi += amount;
        if (!topChiDanhMuc || amount > topChiDanhMuc.soTien) {
          topChiDanhMuc = { danhMuc: row.danhMuc, soTien: amount };
        }
      }
    }

    res.json({
      giaoDichs: danhSach,
      tongSo,
      trang: trangSo,
      soTrang: Math.max(Math.ceil(tongSo / kichThuoc), 1),
      tongKet: {
        tongThu,
        tongChi,
        chenhLech: tongThu - tongChi,
        tongSo,
        topChiDanhMuc,
      },
    });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

// Sửa giao dịch
async function suaGiaoDich(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;
    const { loai, danhMuc, soTien, moTa, ngayGiaoDich, anhHoaDonHash, choPhepTrungHoaDon } = req.body;
    if (moTa != null && !validText(moTa, 5000, false)) return res.status(400).json({ message: 'Mô tả phải là văn bản không quá 5000 ký tự.' });

    if (loai !== undefined && !['thu', 'chi'].includes(loai)) {
      return res.status(400).json({ message: 'Loại giao dịch không hợp lệ (chỉ nhận "thu" hoặc "chi")' });
    }
    if (danhMuc !== undefined && !await validCategory(idNguoiDung,danhMuc,undefined,{allowArchived:true})) {
      return res.status(400).json({ message: 'Danh mục không hợp lệ' });
    }
    if (soTien !== undefined && (!validDong(soTien))) {
      return res.status(400).json({ message: 'Số tiền phải là số nguyên từ 1 đến 1.000.000.000.000 đồng.' });
    }
    if (ngayGiaoDich !== undefined && (typeof ngayGiaoDich !== 'string' || !ngayGiaoDich.trim() || isNaN(parseVietnamDate(ngayGiaoDich).getTime()))) {
      return res.status(400).json({ message: 'Ngày giao dịch không hợp lệ' });
    }

    const { idYeuCauTao } = req.body;
    if (idYeuCauTao !== undefined && (typeof idYeuCauTao !== 'string' || !/^[a-f0-9]{32}$/.test(idYeuCauTao))) {
      return res.status(400).json({ message: 'Mã yêu cầu tạo giao dịch không hợp lệ.' });
    }
    const dauVanTayTao = idYeuCauTao && fingerprint({
      loai, danhMuc, soTien: finiteNumber(soTien), moTa: moTa?.trim() || '',
      ngayGiaoDich: ngayGiaoDich ? parseVietnamDate(ngayGiaoDich) : null, anhHoaDonHash,
    });
    const giaoDich = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "NguoiDung" WHERE id = ${idNguoiDung} FOR UPDATE`;
      const hienTai = await tx.giaoDich.findFirst({ where: { id: parseInt(id), idNguoiDung } });
      if (!hienTai) {
        throw httpError(404, 'Không tìm thấy giao dịch hoặc bạn không có quyền sửa');
      }
      const loaiMoi = loai ?? hienTai.loai;
      const danhMucMoi = danhMuc ?? hienTai.danhMuc;
      const keepingArchivedCategory = loaiMoi === hienTai.loai && danhMucMoi === hienTai.danhMuc;
      if (!await validCategory(idNguoiDung, danhMucMoi, loaiMoi, { allowArchived: keepingArchivedCategory, db: tx })) {
        throw httpError(400, 'Vui lòng chọn danh mục đang sử dụng phù hợp');
      }

      const ketQua = await tx.giaoDich.updateMany({
        where: { id: hienTai.id, idNguoiDung },
        data: {
          loai,
          danhMuc,
          soTien: soTien !== undefined ? finiteNumber(soTien) : undefined,
          moTa,
          ngayGiaoDich: ngayGiaoDich !== undefined ? parseVietnamDate(ngayGiaoDich) : undefined,
        },
      });
      if (ketQua.count === 0) {
        throw httpError(404, 'Không tìm thấy giao dịch hoặc bạn không có quyền sửa');
      }
      return tx.giaoDich.findUnique({ where: { id: hienTai.id } });
    });

    res.json({ message: 'Cập nhật thành công', giaoDich });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

// Xóa giao dịch
async function xoaGiaoDich(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;

    const ketQua = await prisma.giaoDich.deleteMany({ where: { id: parseInt(id), idNguoiDung } });

    if (ketQua.count === 0) {
      return res.status(404).json({ message: 'Không tìm thấy giao dịch hoặc bạn không có quyền xóa' });
    }
    res.json({ message: 'Xóa giao dịch thành công' });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

// Thống kê chi tiêu theo danh mục trong tháng
async function thongKeTheoThang(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const { thang, nam } = readPeriod(req.query);

    const { from, to } = monthRange(thang, nam);

    const giaoDichs = await tongHopGiaoDich({ idNguoiDung, ngayGiaoDich: { gte: from, lt: to } });

    const { tongThu, tongChi, soDu, theoDanhMuc } = thongKeTaiChinhService(giaoDichs);

    res.json({
      thang,
      nam,
      tongThu,
      tongChi,
      soDu,
      theoDanhMuc,
    });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

// ===== NGÂN SÁCH =====

// Đặt ngân sách cho 1 danh mục trong tháng
async function datNganSach(req, res) {
  try {
    const { danhMuc, soTienToiDa, thang, nam } = req.body;
    const idNguoiDung = req.user.id;

    if (!danhMuc || soTienToiDa === undefined || !thang || !nam) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin ngân sách' });
    }
    if (!await validCategory(idNguoiDung,danhMuc,'chi')) {
      return res.status(400).json({ message: 'Danh mục ngân sách không hợp lệ hoặc đã ngừng sử dụng (chỉ áp dụng cho chi tiêu)' });
    }
    if (!validDong(soTienToiDa)) {
      return res.status(400).json({ message: 'Hạn mức phải là số nguyên từ 1 đến 1.000.000.000.000 đồng.' });
    }
    if (!Number.isInteger(finiteNumber(thang)) || finiteNumber(thang) < 1 || finiteNumber(thang) > 12) {
      return res.status(400).json({ message: 'Tháng không hợp lệ (phải từ 1 đến 12)' });
    }
    if (!Number.isInteger(finiteNumber(nam)) || finiteNumber(nam) < 1000 || finiteNumber(nam) > 9999) {
      return res.status(400).json({ message: 'Năm phải là số nguyên từ 1000 đến 9999' });
    }

    const amount = finiteNumber(soTienToiDa);
    const month = finiteNumber(thang);
    const year = finiteNumber(nam);
    const nganSach = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "NguoiDung" WHERE id = ${idNguoiDung} FOR UPDATE`;
      if (!await validCategory(idNguoiDung, danhMuc, 'chi', { db: tx })) {
        throw httpError(400, 'Danh mục ngân sách không hợp lệ hoặc đã xóa (chỉ áp dụng cho chi tiêu)');
      }
      return tx.nganSach.upsert({
        where: { idNguoiDung_danhMuc_thang_nam: { idNguoiDung, danhMuc, thang: month, nam: year } },
        create: { danhMuc, soTienToiDa: amount, thang: month, nam: year, idNguoiDung },
        update: { soTienToiDa: amount },
      });
    });
    res.status(200).json({ message: 'Đã lưu ngân sách', nganSach });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

// Kiểm tra tình trạng ngân sách (so sánh với chi tiêu thực tế)
async function kiemTraNganSach(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const { thang, nam } = readPeriod(req.query);

    const nganSachs = await prisma.nganSach.findMany({
      where: { idNguoiDung, thang, nam },
    });

    const { from, to } = monthRange(thang, nam);

    const giaoDichs = await tongHopGiaoDich({ idNguoiDung, loai: 'chi', ngayGiaoDich: { gte: from, lt: to } });

    const ketQua = kiemTraNganSachService(nganSachs, giaoDichs);

    res.json({ thang, nam, ketQua });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

// Xu hướng thu/chi trong N tháng gần nhất
async function xuHuongNThang(req, res) {
  try {
    const idNguoiDung = req.user.id;
    // Giới hạn soThang trong khoảng [1, 24]
    const soThang = Math.min(Math.max(parseInt(req.query.soThang) || FINANCE.DEFAULT_TREND_MONTHS, 1), 24);
    const { thang: endMonth, nam: endYear } = readPeriod(req.query, true);

    // Tính khoảng thời gian bao phủ toàn bộ N tháng
    const from = monthRange(endMonth - (soThang - 1), endYear).from;
    const to = monthRange(endMonth, endYear).to;

    // 1 query duy nhất thay vì N queries tuần tự
    const giaoDichs = await prisma.giaoDich.findMany({
      where: { idNguoiDung, ngayGiaoDich: { gte: from, lt: to } },
      select: { loai: true, soTien: true, ngayGiaoDich: true },
    });

    // Tạo map kết quả khởi tạo sẵn cho tất cả N tháng
    const halfMonths = req.query.nhom === 'nua-thang';
    const thangMap = {};
    for (let i = soThang - 1; i >= 0; i--) {
      const thoiDiem = new Date(Date.UTC(endYear, endMonth - 1 - i, 15));
      const thang = thoiDiem.getUTCMonth() + 1;
      const nam = thoiDiem.getUTCFullYear();
      const month = `${thang}/${nam}`;
      if (halfMonths) {
        const lastDay = new Date(Date.UTC(nam, thang, 0)).getUTCDate();
        for (const start of [1, 15]) {
          const end = start === 1 ? 14 : lastDay;
          thangMap[`${start}/${month}`] = {
            thang: month, ngayBatDau: start, khoang: `${start}–${end}/${month}`, thu: 0, chi: 0,
          };
        }
      } else {
        thangMap[month] = { thang: month, thu: 0, chi: 0 };
      }
    }

    // Gom nhóm trong bộ nhớ
    giaoDichs.forEach((g) => {
      const d = new Date(g.ngayGiaoDich);
      const part = vietnamParts(d);
      const month = `${part.month}/${part.year}`;
      const key = halfMonths ? `${part.day < 15 ? 1 : 15}/${month}` : month;
      if (thangMap[key]) {
        if (g.loai === 'thu') thangMap[key].thu += g.soTien;
        else thangMap[key].chi += g.soTien;
      }
    });

    res.json({ xuHuong: Object.values(thangMap) });
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server', ...(error.code==='RECEIPT_DUPLICATE'||error.code==='CREATE_CONFLICT'?{code:error.code,existingId:error.existingId}:{}) });
  }
}

// CN37 - Xuất báo cáo tài chính ra file Excel (.xlsx)
// Query optional: ?thang=8&nam=2026 (không truyền thì xuất toàn bộ giao dịch)
async function xuatBaoCaoTaiChinhExcel(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const { thang, nam } = req.query;

    const where = { idNguoiDung };
    let periodThang = null;
    let periodNam = null;
    if (thang !== undefined || nam !== undefined) {
      const period = readPeriod(req.query, true);
      periodThang = period.thang;
      periodNam = period.nam;
      where.ngayGiaoDich = { gte: period.from, lt: period.to };
    }

    const giaoDichs = await prisma.giaoDich.findMany({
      where,
      orderBy: [{ ngayGiaoDich: 'asc' }, { id: 'asc' }],
      // Giới hạn an toàn tải dữ liệu vào bộ nhớ khi xuất file
      take: FINANCE.MAX_EXPORT_RECORDS + 1,
    });

    if (giaoDichs.length > FINANCE.MAX_EXPORT_RECORDS) return res.status(400).json({ message: 'Báo cáo vượt giới hạn 10.000 giao dịch. Hãy chọn một tháng có ít giao dịch hơn.' });
    const labels = await categoryLabels(idNguoiDung);
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Student Life Hub';
    workbook.created = new Date();

    // Sheet 1: Chi tiết giao dịch
    const sheet1 = workbook.addWorksheet('Chi tiết giao dịch');
    sheet1.columns = [
      { header: 'Ngày', key: 'ngay', width: 14 },
      { header: 'Loại', key: 'loai', width: 12 },
      { header: 'Danh mục', key: 'danhMuc', width: 20 },
      { header: 'Mô tả', key: 'moTa', width: 30 },
      { header: 'Số tiền', key: 'soTien', width: 16 },
    ];
    sheet1.getRow(1).font = { bold: true };

    let tongThu = 0;
    let tongChi = 0;
    giaoDichs.forEach((gd) => {
      sheet1.addRow({
        ngay: new Date(gd.ngayGiaoDich).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }),
        loai: gd.loai === 'thu' ? 'Thu nhập' : 'Chi tiêu',
        danhMuc: chongCongThuc(labels[gd.loai+':'+gd.danhMuc] || labels[gd.danhMuc] || gd.danhMuc),
        moTa: chongCongThuc(gd.moTa || ''),
        soTien: gd.soTien,
      });
      if (gd.loai === 'thu') tongThu += gd.soTien;
      else if (gd.loai === 'chi') tongChi += gd.soTien;
    });
    sheet1.getColumn('soTien').numFmt = '#,##0" đ"';

    // Sheet 2: Tổng hợp theo danh mục
    const sheet2 = workbook.addWorksheet('Tổng hợp theo danh mục');
    sheet2.columns = [
      { header: 'Danh mục', key: 'danhMuc', width: 24 },
      { header: 'Loại', key: 'loai', width: 12 },
      { header: 'Tổng tiền', key: 'tong', width: 16 },
    ];
    sheet2.getRow(1).font = { bold: true };

    const theoDanhMuc = {};
    giaoDichs.forEach((gd) => {
      const key = `${gd.danhMuc}__${gd.loai}`;
      theoDanhMuc[key] = (theoDanhMuc[key] || 0) + gd.soTien;
    });
    Object.entries(theoDanhMuc).forEach(([key, tong]) => {
      const [danhMuc, loai] = key.split('__');
      sheet2.addRow({ danhMuc: chongCongThuc(labels[loai+':'+danhMuc] || labels[danhMuc] || danhMuc), loai: loai === 'thu' ? 'Thu nhập' : 'Chi tiêu', tong });
    });
    sheet2.getColumn('tong').numFmt = '#,##0" đ"';

    // Sheet 3: Tổng kết
    const sheet3 = workbook.addWorksheet('Tổng kết');
    sheet3.addRow(['Kỳ báo cáo', periodThang && periodNam ? `Tháng ${periodThang}/${periodNam}` : 'Toàn bộ']);
    sheet3.addRow(['Tổng thu', tongThu]);
    sheet3.addRow(['Tổng chi', tongChi]);
    sheet3.addRow(['Số dư', tongThu - tongChi]);
    sheet3.getColumn(1).width = 20;
    sheet3.getColumn(2).width = 20;
    sheet3.getColumn(2).numFmt = '#,##0" đ"';
    sheet3.getRow(1).font = { bold: true };

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    const tenFile = periodThang && periodNam ? `bao-cao-tai-chinh-${periodThang}-${periodNam}.xlsx` : 'bao-cao-tai-chinh.xlsx';
    res.setHeader('Content-Disposition', `attachment; filename="${tenFile}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    logError('[finance]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Không thể xuất báo cáo tài chính' });
  }
}


async function xoaNganSach(req,res) {
  try {
    const deleted=await prisma.nganSach.deleteMany({where:{id:Number(req.params.id),idNguoiDung:req.user.id}});
    if(!deleted.count)return res.status(404).json({message:'Không tìm thấy ngân sách của tài khoản.'});
    res.json({message:'Đã gỡ hạn mức. Các giao dịch được giữ nguyên.'});
  }catch{res.status(500).json({message:'Chưa gỡ được ngân sách.'});}
}

async function duBaoTaiChinh(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const { thang, nam, from, to } = readPeriod(req.query);
    const totalPrevMonths = nam * 12 + (thang - 1) - 6;
    const histYear = Math.floor(totalPrevMonths / 12);
    const histMonth = ((totalPrevMonths % 12) + 12) % 12 + 1;
    const { from: histStart } = monthRange(histMonth, histYear);

    const [monthExpenses, historyExpenses, budgets, labels] = await Promise.all([
      prisma.giaoDich.findMany({
        where: { idNguoiDung, loai: 'chi', ngayGiaoDich: { gte: from, lt: to } },
        select: { id: true, danhMuc: true, soTien: true, moTa: true, ngayGiaoDich: true },
        orderBy: { ngayGiaoDich: 'desc' },
      }),
      prisma.giaoDich.findMany({
        where: { idNguoiDung, loai: 'chi', ngayGiaoDich: { gte: histStart, lt: from } },
        select: { id: true, danhMuc: true, soTien: true, ngayGiaoDich: true },
      }),
      prisma.nganSach.findMany({
        where: { idNguoiDung, thang, nam },
        select: { id: true, danhMuc: true, soTienToiDa: true },
      }),
      categoryLabels(idNguoiDung),
    ]);

    return res.json(analyzeFinancePredictions({ monthExpenses, historyExpenses, budgets, categoryLabels: labels, thang, nam }));
  } catch (error) {
    logError('[finance]', error);
    return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Chưa tải được dữ liệu dự báo.' });
  }
}

module.exports = {
  duBaoTaiChinh,
  xoaNganSach,
  themGiaoDich,
  layDanhSachGiaoDich,
  layNhomGiaoDich,
  suaGiaoDich,
  xoaGiaoDich,
  thongKeTheoThang,
  datNganSach,
  kiemTraNganSach,
  xuHuongNThang,
  xuatBaoCaoTaiChinhExcel,
};
