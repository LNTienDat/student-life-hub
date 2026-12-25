const { logError } = require('../../utils/logError');
const { serializable, httpError } = require('../../utils/transaction.util');
const { findOverlap, formatConflictMessage } = require('./conflicts');
const { normalizeSemester, filterSemester } = require('../../utils/semester.util');
const { loadWeek, assertNoDatedConflicts } = require('./adjustments.service');
const prisma = require('../../prismaClient');
const { THOIKHOABIEU } = require('../../constants');
const { finiteNumber } = require('../../utils/number.util');

// Kiểm tra thứ (2=Thứ 2 ... 8=Chủ nhật) và giờ kết thúc phải sau giờ bắt đầu.
function validateBuoiHoc({ tenMon, thu, gioBatDau, gioKetThuc, phongHoc, giangVien }) {
  if (tenMon !== undefined && (typeof tenMon !== 'string' || !tenMon.trim() || tenMon.length > THOIKHOABIEU.MAX_TEN_MON_LENGTH)) {
    return `Tên môn học cần có từ 1 đến ${THOIKHOABIEU.MAX_TEN_MON_LENGTH} ký tự`;
  }
  if (phongHoc != null && (typeof phongHoc !== 'string' || phongHoc.length > THOIKHOABIEU.MAX_PHONG_HOC_LENGTH)) {
    return `Phòng học không được vượt quá ${THOIKHOABIEU.MAX_PHONG_HOC_LENGTH} ký tự`;
  }
  if (giangVien != null && (typeof giangVien !== 'string' || giangVien.length > THOIKHOABIEU.MAX_GIANG_VIEN_LENGTH)) {
    return `Tên giảng viên không được vượt quá ${THOIKHOABIEU.MAX_GIANG_VIEN_LENGTH} ký tự`;
  }
  if (thu !== undefined) {
    const thuSo = finiteNumber(thu);
    if (!Number.isInteger(thuSo) || thuSo < THOIKHOABIEU.THU_MIN || thuSo > THOIKHOABIEU.THU_MAX) {
      return `Thứ không hợp lệ (chỉ nhận giá trị từ ${THOIKHOABIEU.THU_MIN} đến ${THOIKHOABIEU.THU_MAX})`;
    }
  }
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  if ([gioBatDau, gioKetThuc].some((value) => value !== undefined && (typeof value !== 'string' || !timePattern.test(value)))) {
    return 'Giờ học phải đúng định dạng HH:mm (từ 00:00 đến 23:59)';
  }
  if (gioBatDau && gioKetThuc && gioKetThuc <= gioBatDau) {
    return 'Giờ kết thúc phải sau giờ bắt đầu';
  }
  return null;
}

// Thêm 1 buổi học vào thời khóa biểu
async function themBuoiHoc(req, res) {
  try {
    const { tenMon, thu, gioBatDau, gioKetThuc, phongHoc, giangVien, hocKy = '' } = req.body;
    if (!tenMon || !thu || !gioBatDau || !gioKetThuc || typeof hocKy !== 'string' || hocKy.length > 100) return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin buổi học hợp lệ' });
    const invalid = validateBuoiHoc(req.body);
    if (invalid) return res.status(400).json({ message: invalid });
    const data = { idNguoiDung: req.user.id, tenMon: tenMon.trim(), thu: finiteNumber(thu), gioBatDau, gioKetThuc, phongHoc, giangVien, hocKy: normalizeSemester(hocKy) };
    const buoiHoc = await serializable(prisma, async tx => {
      const others = await tx.thoiKhoaBieu.findMany({ where: { idNguoiDung: req.user.id, thu: data.thu } });
      const conflict = findOverlap(data, others);
      if (conflict) throw httpError(409, `${formatConflictMessage(conflict)}. Hãy chọn giờ khác.`);
      const made=await tx.thoiKhoaBieu.create({ data });
      await assertNoDatedConflicts(tx,req.user.id,[made.id]);
      return made;
    });
    res.status(201).json({ message: 'Thêm buổi học thành công', buoiHoc });
  } catch (error) {
    if (!error.statusCode) {
      try {
        const others = await prisma.thoiKhoaBieu.findMany({ where: { idNguoiDung: req.user.id, thu: finiteNumber(req.body?.thu) } });
        const conflict = findOverlap({ thu: finiteNumber(req.body?.thu), gioBatDau: req.body?.gioBatDau, gioKetThuc: req.body?.gioKetThuc }, others);
        if (conflict) return res.status(409).json({ message: `${formatConflictMessage(conflict)}. Hãy chọn giờ khác.` });
      } catch (lookupError) {
        logError('[thoikhoabieu]', lookupError);
      }
    }
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Chưa lưu được lịch học. Vui lòng thử lại.' });
  }
}

async function layThoiKhoaBieu(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const danhSach = filterSemester(await prisma.thoiKhoaBieu.findMany({
      where: { idNguoiDung },
      orderBy: [{ thu: 'asc' }, { gioBatDau: 'asc' }],
    }), req.query.hocKy, true);
    if(req.query.tuNgay)return res.json(await loadWeek(prisma,idNguoiDung,danhSach,String(req.query.tuNgay)));
    res.json({ thoiKhoaBieu: danhSach });
  } catch (error) {
    logError('[thoikhoabieu]', error);
    res.status(error.statusCode||500).json({ message:error.statusCode?error.message:'Lỗi server' });
  }
}

// Sửa 1 buổi học
async function suaBuoiHoc(req, res) {
  try {
    const id = Number(req.params.id);
    const input = Object.fromEntries(['tenMon', 'thu', 'gioBatDau', 'gioKetThuc', 'phongHoc', 'giangVien', 'hocKy'].filter(key => req.body[key] !== undefined).map(key => [key, req.body[key]]));
    if (!Object.keys(input).length || (input.hocKy !== undefined && (typeof input.hocKy !== 'string' || input.hocKy.length > 100))) return res.status(400).json({ message: 'Thông tin cập nhật không hợp lệ' });
    const buoiHoc = await serializable(prisma, async tx => {
      const current = await tx.thoiKhoaBieu.findFirst({ where: { id, idNguoiDung: req.user.id } });
      if (!current) throw httpError(404, 'Không tìm thấy buổi học hoặc bạn không có quyền sửa');
      const data = { ...current, ...input };
      const invalid = validateBuoiHoc(data);
      if (invalid) throw httpError(400, invalid);
      data.thu = finiteNumber(data.thu);
      const others = await tx.thoiKhoaBieu.findMany({ where: { idNguoiDung: req.user.id, thu: data.thu, id: { not: id } } });
      const conflict = findOverlap(data, others);
      if (conflict) throw httpError(409, `${formatConflictMessage(conflict)}. Hãy chọn giờ khác.`);
      if (input.thu !== undefined) {
        input.thu = finiteNumber(input.thu);
        if(input.thu!==current.thu&&await tx.dieuChinhLich.count({where:{idBuoiHoc:id}}))throw httpError(409,'Buổi này có điều chỉnh theo ngày. Hoàn tác các điều chỉnh trước khi đổi thứ của lịch lặp.');
      }
      if (input.tenMon !== undefined) input.tenMon = input.tenMon.trim();
      if (input.hocKy !== undefined) input.hocKy = normalizeSemester(input.hocKy);
      await tx.thoiKhoaBieu.updateMany({ where: { id, idNguoiDung: req.user.id }, data: input });
      await assertNoDatedConflicts(tx,req.user.id,[id]);
      return tx.thoiKhoaBieu.findUnique({ where: { id } });
    });
    res.json({ message: 'Cập nhật thành công', buoiHoc });
  } catch (error) { res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Chưa lưu được lịch học. Vui lòng thử lại.' }); }
}

async function xoaBuoiHoc(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;

    const ketQua = await prisma.thoiKhoaBieu.deleteMany({ where: { id: parseInt(id), idNguoiDung } });

    if (ketQua.count === 0) {
      return res.status(404).json({ message: 'Không tìm thấy buổi học hoặc bạn không có quyền xóa' });
    }
    res.json({ message: 'Xóa buổi học thành công' });
  } catch (error) {
    logError('[thoikhoabieu]', error);
    res.status(error.statusCode||500).json({ message:error.statusCode?error.message:'Lỗi server' });
  }
}


async function xoaNhieuBuoiHoc(req, res) {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000 ||
      ids.some(id => !Number.isSafeInteger(id) || id <= 0 || id > 2147483647) ||
      new Set(ids).size !== ids.length) {
    return res.status(400).json({ message: 'Chọn từ 1 đến 1.000 buổi học hợp lệ, không trùng nhau.' });
  }
  try {
    const result = await serializable(prisma, async tx => {
      const where = { idNguoiDung: req.user.id, id: { in: ids } };
      const count = await tx.thoiKhoaBieu.count({ where });
      if (count !== ids.length) throw httpError(409, 'Danh sách lịch đã thay đổi hoặc có buổi không thuộc tài khoản. Hãy tải lại trước khi xóa.');
      return tx.thoiKhoaBieu.deleteMany({ where });
    });
    res.json({ message: 'Đã xóa các buổi học đã chọn.', count: result.count });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Chưa xóa được lịch học. Hãy thử lại.' });
  }
}

module.exports = {
  themBuoiHoc,
  layThoiKhoaBieu,
  suaBuoiHoc,
  xoaBuoiHoc,
  xoaNhieuBuoiHoc,
};
