const { logError } = require('../../utils/logError');
const { normalizeSemester } = require('../../utils/semester.util');
const { readDeadlines, updateActive } = require('./completion.service');
const { validText, positiveId } = require('../../utils/validation.util');
const { parseVietnamDate } = require('../../utils/date.util');
const { validateChecklist } = require('./checklist');
const prisma = require('../../prismaClient');
const { DEADLINE } = require('../../constants');

const { fingerprint, replay } = require('../../utils/creationRequest');
const { validateExam } = require('./deadlineMeta');
function creationHash(row) {
  return fingerprint({
    tieuDe: row.tieuDe.trim(), moTa: row.moTa?.trim() || '', hanChot: row.hanChot,
    checklist: row.checklist ?? [], idMonHoc: row.idMonHoc ? Number(row.idMonHoc) : null,
    doUuTien: row.doUuTien || DEADLINE.MAC_DINH_DO_UU_TIEN,
  });
}

// Thêm deadline mới
async function themDeadline(req, res) {
  try {
    const { tieuDe, moTa, hanChot, idMonHoc, doUuTien, checklist, idYeuCauTao } = req.body;
    if (idYeuCauTao !== undefined && (typeof idYeuCauTao !== 'string' || !/^[a-f0-9]{32}$/.test(idYeuCauTao))) {
      return res.status(400).json({ message: 'Mã yêu cầu tạo deadline không hợp lệ.' });
    }
    if ((tieuDe !== undefined && !validText(tieuDe, 200)) || (moTa != null && !validText(moTa, 5000, false)) || (idMonHoc !== undefined && idMonHoc !== null && !positiveId(idMonHoc))) return res.status(400).json({ message: 'Thông tin deadline không hợp lệ' });
    const idNguoiDung = req.user.id;
    if (checklist !== undefined && validateChecklist(checklist)) return res.status(400).json({ message: validateChecklist(checklist) });

    if (!validText(tieuDe, 200) || !hanChot) {
      return res.status(400).json({ message: 'Vui lòng nhập tiêu đề và hạn chót' });
    }
    const hanChotDate = parseVietnamDate(hanChot);
    if (isNaN(hanChotDate.getTime())) {
      return res.status(400).json({ message: 'Hạn chót không hợp lệ' });
    }
    if (doUuTien !== undefined && !DEADLINE.DO_UU_TIEN.includes(doUuTien)) {
      return res.status(400).json({ message: 'Độ ưu tiên không hợp lệ' });
    }

    // Nếu có gắn môn học, kiểm tra môn đó phải thuộc về đúng người dùng —
    // tránh gắn deadline vào môn học của người khác.
    if (idMonHoc) {
      const monHoc = await prisma.monHoc.findFirst({
        where: { id: parseInt(idMonHoc), idNguoiDung },
      });
      if (!monHoc) {
        return res.status(404).json({ message: 'Không tìm thấy môn học hoặc bạn không có quyền gắn deadline vào môn này' });
      }
    }

    validateExam(moTa, hanChotDate, hanChot);
    const dauVanTayTao = idYeuCauTao && creationHash({ ...req.body, hanChot: hanChotDate });
    const deadline = await prisma.deadline.create({
      data: {
        tieuDe: tieuDe?.trim(),
        checklist,
        moTa,
        hanChot: hanChotDate,
        idMonHoc: idMonHoc ? parseInt(idMonHoc) : null,
        doUuTien: doUuTien || DEADLINE.MAC_DINH_DO_UU_TIEN,
        idNguoiDung,
        idYeuCauTao, dauVanTayTao,
      },
    }).catch((error) => {
      if (!idYeuCauTao || error.code !== 'P2002') throw error;
      // A previous or concurrent attempt can have committed before its response arrived.
      return prisma.deadline.findUniqueOrThrow({
        where: { idNguoiDung_idYeuCauTao: { idNguoiDung, idYeuCauTao } },
      }).then(existing => replay(existing, dauVanTayTao, existing.dauVanTayTao ?? creationHash(existing)));
    });

    if (deadline.replayed) {
      const { replayed, ...existing } = deadline;
      return res.status(200).json({ message: 'Deadline đã được lưu từ lần trước.', deadline: existing, replayed });
    }
    res.status(201).json({ message: 'Thêm deadline thành công', deadline });
  } catch (error) {
    if (error.code === 'CREATE_CONFLICT') return res.status(409).json({ message: error.message, code: error.code, existingId: error.existingId });
    logError('[deadline]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server' });
  }
}

// Lấy danh sách deadline của user (có thể lọc theo trạng thái)
async function layDanhSachDeadline(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const { trangThai, hocKy } = req.query;

    const where = { idNguoiDung };
    if (trangThai !== undefined) {
      if (typeof trangThai !== 'string' || !DEADLINE.TRANG_THAI.includes(trangThai)) {
        return res.status(400).json({ message: 'Trạng thái deadline không hợp lệ' });
      }
      where.trangThai = trangThai;
    }
    if (hocKy !== undefined) {
      if (typeof hocKy !== 'string') {
        return res.status(400).json({ message: 'Học kỳ không hợp lệ' });
      }
      const normalizedHocKy = normalizeSemester(hocKy);
      if (normalizedHocKy) {
        where.OR = [{ monHoc: { hocKy: normalizedHocKy } }, { idMonHoc: null }];
      }
    }

    res.json(await readDeadlines(idNguoiDung, where));
  } catch (error) {
    logError('[deadline]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server' });
  }
}

// Sửa deadline
async function suaDeadline(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;
    const { tieuDe, moTa, hanChot, doUuTien, trangThai, idMonHoc, checklist } = req.body;
    if ((tieuDe !== undefined && !validText(tieuDe, 200)) || (moTa != null && !validText(moTa, 5000, false)) || (idMonHoc !== undefined && idMonHoc !== null && !positiveId(idMonHoc))) return res.status(400).json({ message: 'Thông tin deadline không hợp lệ' });

    if (checklist !== undefined && validateChecklist(checklist)) return res.status(400).json({ message: validateChecklist(checklist) });
    if (hanChot !== undefined && isNaN(parseVietnamDate(hanChot).getTime())) {
      return res.status(400).json({ message: 'Hạn chót không hợp lệ' });
    }
    if (doUuTien !== undefined && !DEADLINE.DO_UU_TIEN.includes(doUuTien)) {
      return res.status(400).json({ message: 'Độ ưu tiên không hợp lệ' });
    }
    if (trangThai !== undefined && !DEADLINE.TRANG_THAI.includes(trangThai)) {
      return res.status(400).json({ message: 'Trạng thái deadline không hợp lệ' });
    }

    // Nếu có cập nhật môn học, kiểm tra môn đó phải thuộc về đúng người dùng
    if (idMonHoc) {
      const monHoc = await prisma.monHoc.findFirst({
        where: { id: parseInt(idMonHoc), idNguoiDung },
      });
      if (!monHoc) {
        return res.status(404).json({ message: 'Không tìm thấy môn học hoặc bạn không có quyền gắn deadline vào môn này' });
      }
    }

    const deadline = await updateActive(idNguoiDung, parseInt(id), {
        tieuDe: tieuDe?.trim(),
        checklist,
        moTa,
        hanChot: hanChot ? parseVietnamDate(hanChot) : undefined,
        doUuTien,
        trangThai,
        idMonHoc: idMonHoc !== undefined ? (idMonHoc ? parseInt(idMonHoc) : null) : undefined,
      }, hanChot);
    res.json({ message: 'Cập nhật thành công', deadline });
  } catch (error) {
    logError('[deadline]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server' });
  }
}

// Đánh dấu deadline đã hoàn thành
async function hoanThanhDeadline(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;

    const deadline = await updateActive(idNguoiDung, parseInt(id), { trangThai: DEADLINE.TRANG_THAI_HOAN_THANH });
    res.json({ message: 'Đã đánh dấu hoàn thành', deadline });
  } catch (error) {
    logError('[deadline]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server' });
  }
}

// Xóa deadline
async function xoaDeadline(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;

    const ketQua = await prisma.deadline.updateMany({ where: { id: parseInt(id), idNguoiDung, xoaLuc: null }, data: { xoaLuc: new Date() } });

    if (ketQua.count === 0) {
      return res.status(404).json({ message: 'Không tìm thấy deadline hoặc bạn không có quyền xóa' });
    }
    res.json({ message: 'Xóa deadline thành công' });
  } catch (error) {
    logError('[deadline]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server' });
  }
}

// Lấy deadline sắp tới (trong vòng N ngày)
async function deadlineSapToi(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const parsedDays = parseInt(req.query.soNgay, 10);
    const soNgay = Math.min(Math.max(Number.isFinite(parsedDays) ? parsedDays : 7, 1), 3650);

    const now = new Date();
    const gioiHan = new Date();
    gioiHan.setDate(now.getDate() + soNgay);

    const danhSach = await prisma.deadline.findMany({
      where: {
        idNguoiDung,
        xoaLuc: null,
        trangThai: { not: DEADLINE.TRANG_THAI_HOAN_THANH },
        ...(req.query.hocKy ? { OR: [{ monHoc: { hocKy: String(req.query.hocKy) } }, { idMonHoc: null }] } : {}),
        hanChot: { gte: now, lte: gioiHan },
      },
      include: { monHoc: true },
      orderBy: { hanChot: 'asc' },
    });

    res.json({ soNgay, deadlines: danhSach });
  } catch (error) {
    logError('[deadline]', error);
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Lỗi server' });
  }
}

module.exports = {
  themDeadline,
  layDanhSachDeadline,
  suaDeadline,
  hoanThanhDeadline,
  xoaDeadline,
  deadlineSapToi,
};
