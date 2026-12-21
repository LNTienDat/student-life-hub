const { logError } = require('../../utils/logError');
const { normalizeSemester, filterSemester } = require('../../utils/semester.util');
const { validText } = require('../../utils/validation.util');
const { serializable, httpError } = require('../../utils/transaction.util');
const prisma = require('../../prismaClient');
const PDFDocument = require('pdfkit');
const path = require('path');
const { resolveSubjectGrade } = require('../../utils/grade.util');
const { ACADEMIC } = require('../../constants');
const { finiteNumber } = require('../../utils/number.util');
const {
  tinhGPAService,
  canhBaoMonNguyCoService,
  gpaTheoKyService,
  duDoanDiemService,
} = require('./academic.service');

const VALID_SUMMARY_LETTER = /^[A-Z][+-]?$/;

function parseNullableScore(raw, maxVal, label) {
  if (raw === undefined) return undefined;
  if (raw === null || String(raw).trim() === '') return null;
  const num = Number(String(raw).replace(',', '.').trim());
  if (!Number.isFinite(num) || num < 0 || num > maxVal) {
    throw httpError(400, `${label} phải nằm trong khoảng 0 đến ${maxVal}.`);
  }
  return Math.round(num * 100) / 100;
}

function parseSummaryFields(body = {}, { partial = false } = {}) {
  const tongKetDiem10 = parseNullableScore(body.tongKetDiem10, 10, 'Điểm hệ 10');
  const tongKetDiem4 = parseNullableScore(body.tongKetDiem4, 4, 'Điểm hệ 4');

  let tongKetDiemChu;
  if (body.tongKetDiemChu !== undefined) {
    if (body.tongKetDiemChu === null || String(body.tongKetDiemChu).trim() === '') {
      tongKetDiemChu = null;
    } else {
      const upper = String(body.tongKetDiemChu).trim().toUpperCase();
      if (upper.length > 4 || !VALID_SUMMARY_LETTER.test(upper)) {
        throw httpError(400, 'Điểm chữ tổng kết không hợp lệ.');
      }
      tongKetDiemChu = upper;
    }
  }

  let tichLuy;
  if (body.tichLuy !== undefined) {
    if (body.tichLuy === null) tichLuy = null;
    else if (typeof body.tichLuy === 'boolean') tichLuy = body.tichLuy;
    else throw httpError(400, 'Trạng thái tích lũy không hợp lệ.');
  }

  let tinhVaoGpa;
  if (body.tinhVaoGpa !== undefined) {
    if (typeof body.tinhVaoGpa === 'boolean') tinhVaoGpa = body.tinhVaoGpa;
    else throw httpError(400, 'Tùy chọn tính GPA không hợp lệ.');
  } else if (!partial) {
    tinhVaoGpa = true;
  }

  let nguonDiem;
  if (body.nguonDiem !== undefined) {
    if (!['thanh_phan', 'tong_ket'].includes(body.nguonDiem)) {
      throw httpError(400, 'Nguồn điểm môn học không hợp lệ.');
    }
    nguonDiem = body.nguonDiem;
  } else if (!partial) {
    nguonDiem = (tongKetDiem10 != null || tongKetDiem4 != null || tongKetDiemChu != null) ? 'tong_ket' : 'thanh_phan';
  }

  const out = {};
  if (tongKetDiem10 !== undefined) out.tongKetDiem10 = tongKetDiem10;
  if (tongKetDiem4 !== undefined) out.tongKetDiem4 = tongKetDiem4;
  if (tongKetDiemChu !== undefined) out.tongKetDiemChu = tongKetDiemChu;
  if (tichLuy !== undefined) out.tichLuy = tichLuy;
  if (tinhVaoGpa !== undefined) out.tinhVaoGpa = tinhVaoGpa;
  if (nguonDiem !== undefined) out.nguonDiem = nguonDiem;
  return out;
}

// Font Unicode nhúng sẵn trong project (không phụ thuộc hệ điều hành) —
// bản trước dùng đường dẫn font hệ thống Windows (C:\Windows\Fonts\...),
// chỉ chạy đúng trên máy Windows của người viết code, còn deploy lên
// server Linux thật (Render, Railway...) sẽ âm thầm mất dấu tiếng Việt.
const duongDanFontThuong = path.join(__dirname, '../../assets/fonts/BeVietnamPro-Regular.ttf');
const duongDanFontDam = path.join(__dirname, '../../assets/fonts/BeVietnamPro-Bold.ttf');

// Thêm môn học mới
async function themMonHoc(req, res) {
  try {
    const { ten, tinChi, hocKy } = req.body;
    const idNguoiDung = req.user.id;

    if (!validText(ten) || !tinChi || !validText(hocKy)) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ tên môn, tín chỉ, học kỳ' });
    }
    const tinChiSo = finiteNumber(tinChi);
    if (!Number.isInteger(tinChiSo) || tinChiSo < ACADEMIC.MIN_TIN_CHI_MON || tinChiSo > ACADEMIC.MAX_TIN_CHI_MON) {
      return res.status(400).json({ message: `Số tín chỉ phải là số nguyên dương hợp lý (từ ${ACADEMIC.MIN_TIN_CHI_MON} đến ${ACADEMIC.MAX_TIN_CHI_MON})` });
    }

    const allowEmptySubject = req.body.allowEmptySubject === true;
    const summary = parseSummaryFields({ ...req.body, nguonDiem: req.body.nguonDiem ?? 'tong_ket' }, { partial: false });
    if (
      summary.nguonDiem === 'tong_ket' &&
      summary.tongKetDiem10 == null &&
      summary.tongKetDiem4 == null &&
      summary.tongKetDiemChu == null &&
      !allowEmptySubject
    ) {
      return res.status(400).json({ message: 'Vui lòng nhập ít nhất một cột điểm tổng kết (hệ 10, hệ 4 hoặc điểm chữ).' });
    }

    const monHoc = await prisma.monHoc.create({
      data: { ten: ten.trim(), tinChi: tinChiSo, hocKy: normalizeSemester(hocKy), idNguoiDung, ...summary },
      include: { diems: true },
    });

    res.status(201).json({ message: 'Thêm môn học thành công', monHoc });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Lấy danh sách môn học của user
async function layDanhSachMonHoc(req, res) {
  try {
    const idNguoiDung = req.user.id;

    const danhSach = filterSemester(await prisma.monHoc.findMany({
      where: { idNguoiDung },
      include: { diems: true },
      orderBy: { ngayTao: 'desc' },
    }), req.query.hocKy);

    res.json({ monHocs: danhSach });
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Sửa môn học — chỉ cho sửa nếu môn học thuộc về đúng người đang đăng nhập
async function suaMonHoc(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;
    const { ten, tinChi, hocKy, trangThai } = req.body;
    if ((ten !== undefined && !validText(ten)) || (hocKy !== undefined && !validText(hocKy)) || (trangThai !== undefined && !['active', 'completed', 'inactive'].includes(trangThai))) return res.status(400).json({ message: 'Thông tin môn học không hợp lệ' });

    if (tinChi !== undefined && (!Number.isInteger(finiteNumber(tinChi)) || finiteNumber(tinChi) < ACADEMIC.MIN_TIN_CHI_MON || finiteNumber(tinChi) > ACADEMIC.MAX_TIN_CHI_MON)) {
      return res.status(400).json({ message: `Số tín chỉ phải là số nguyên dương hợp lý (tối đa ${ACADEMIC.MAX_TIN_CHI_MON})` });
    }

    const summary = parseSummaryFields(req.body, { partial: true });
    const existing = await prisma.monHoc.findFirst({ where: { id: parseInt(id), idNguoiDung } });
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy môn học hoặc bạn không có quyền sửa' });
    }

    const nextSource = summary.nguonDiem ?? existing.nguonDiem;
    const next10 = summary.tongKetDiem10 !== undefined ? summary.tongKetDiem10 : existing.tongKetDiem10;
    const next4 = summary.tongKetDiem4 !== undefined ? summary.tongKetDiem4 : existing.tongKetDiem4;
    const nextChu = summary.tongKetDiemChu !== undefined ? summary.tongKetDiemChu : existing.tongKetDiemChu;
    if (
      nextSource === 'tong_ket' &&
      next10 == null &&
      next4 == null &&
      nextChu == null
    ) {
      return res.status(400).json({ message: 'Vui lòng nhập ít nhất một cột điểm tổng kết (hệ 10, hệ 4 hoặc điểm chữ).' });
    }

    const monHoc = await prisma.monHoc.update({
      where: { id: existing.id },
      data: {
        ten: ten?.trim(),
        tinChi: tinChi !== undefined ? finiteNumber(tinChi) : undefined,
        hocKy: hocKy === undefined ? undefined : normalizeSemester(hocKy),
        trangThai,
        ...summary,
      },
      include: { diems: true },
    });

    res.json({ message: 'Cập nhật thành công', monHoc });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Xóa môn học — chỉ cho xóa nếu môn học thuộc về đúng người đang đăng nhập
async function xoaMonHoc(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;

    const ketQua = await prisma.monHoc.deleteMany({ where: { id: parseInt(id), idNguoiDung } });

    if (ketQua.count === 0) {
      return res.status(404).json({ message: 'Không tìm thấy môn học hoặc bạn không có quyền xóa' });
    }
    res.json({ message: 'Xóa môn học thành công' });
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Thêm điểm cho môn học — chỉ cho thêm nếu môn học thuộc về đúng người đang đăng nhập
async function themDiem(req, res) {
  try {
    const idMonHoc = Number(req.body.idMonHoc || req.params.idMonHoc);
    const { loaiDanhGia, diem, trongSo } = req.body;
    if (!Number.isSafeInteger(idMonHoc) || idMonHoc <= 0 || !validText(loaiDanhGia) || !Number.isFinite(finiteNumber(diem)) || finiteNumber(diem) < 0 || finiteNumber(diem) > 10 || !Number.isFinite(finiteNumber(trongSo)) || finiteNumber(trongSo) <= 0 || finiteNumber(trongSo) > 100) return res.status(400).json({ message: 'Điểm, trọng số hoặc loại đánh giá không hợp lệ' });
    const diemMoi = await serializable(prisma, async tx => {
      const mon = await tx.monHoc.findFirst({ where: { id: idMonHoc, idNguoiDung: req.user.id }, include: { diems: true } });
      if (!mon) throw httpError(404, 'Không tìm thấy môn học hoặc bạn không có quyền thêm điểm');
      if ((mon.diems || []).reduce((sum, d) => sum + d.trongSo, 0) + finiteNumber(trongSo) > 100 + 1e-8) throw httpError(400, 'Tổng trọng số các cột điểm không được vượt quá 100%');
      return tx.diem.create({ data: { idMonHoc, loaiDanhGia: loaiDanhGia.trim(), diem: finiteNumber(diem), trongSo: finiteNumber(trongSo) } });
    });
    res.status(201).json({ message: 'Thêm điểm thành công', diem: diemMoi });
  } catch (error) { res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Chưa lưu được điểm. Vui lòng thử lại.' }); }
}

async function suaDiem(req, res) {
  try {
    const { loaiDanhGia, diem, trongSo } = req.body;
    if ((loaiDanhGia !== undefined && !validText(loaiDanhGia)) || (diem !== undefined && (!Number.isFinite(finiteNumber(diem)) || finiteNumber(diem) < 0 || finiteNumber(diem) > 10)) || (trongSo !== undefined && (!Number.isFinite(finiteNumber(trongSo)) || finiteNumber(trongSo) <= 0 || finiteNumber(trongSo) > 100))) return res.status(400).json({ message: 'Điểm hoặc trọng số không hợp lệ' });
    const result = await serializable(prisma, async tx => {
      const current = await tx.diem.findFirst({ where: { id: Number(req.params.id), monHoc: { idNguoiDung: req.user.id } }, include: { monHoc: { include: { diems: true } } } });
      if (!current) throw httpError(404, 'Không tìm thấy điểm hoặc bạn không có quyền sửa');
      const weight = trongSo === undefined ? current.trongSo : finiteNumber(trongSo);
      const total = current.monHoc.diems.filter(d => d.id !== current.id).reduce((sum, d) => sum + d.trongSo, weight);
      if (total > 100 + 1e-8) throw httpError(400, 'Tổng trọng số các cột điểm không được vượt quá 100%');
      return tx.diem.update({ where: { id: current.id }, data: { loaiDanhGia: loaiDanhGia?.trim(), diem: diem === undefined ? undefined : finiteNumber(diem), trongSo: weight } });
    });
    res.json({ message: 'Cập nhật điểm thành công', diem: result });
  } catch (error) { res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Chưa lưu được điểm. Vui lòng thử lại.' }); }
}

async function xoaDiem(req, res) {
  try {
    const { id } = req.params;
    const idNguoiDung = req.user.id;

    const diemHienTai = await prisma.diem.findFirst({
      where: {
        id: parseInt(id),
        monHoc: { idNguoiDung },
      },
    });

    if (!diemHienTai) {
      return res.status(404).json({ message: 'Không tìm thấy điểm hoặc bạn không có quyền xóa' });
    }

    await prisma.diem.delete({
      where: { id: parseInt(id) },
    });

    res.json({ message: 'Xóa điểm thành công' });
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Tính GPA của user
async function tinhGPA(req, res) {
  try {
    const idNguoiDung = req.user.id;

    const monHocs = filterSemester(await prisma.monHoc.findMany({
      where: { idNguoiDung },
      include: { diems: true },
    }), req.query.hocKy);

    res.json(tinhGPAService(monHocs, req.query.scale || '8_level'));
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Dự đoán điểm cần đạt ở đầu điểm còn thiếu để đạt mục tiêu
async function duDoanDiem(req, res) {
  try {
    const { idMonHoc } = req.params;
    const idNguoiDung = req.user.id;
    const { mucTieu, trongSoConLai } = req.body;

    if (mucTieu === undefined || trongSoConLai === undefined) {
      return res.status(400).json({ message: 'Vui lòng nhập mục tiêu và trọng số còn lại' });
    }
    if (!Number.isFinite(finiteNumber(mucTieu)) || finiteNumber(mucTieu) < 0 || finiteNumber(mucTieu) > ACADEMIC.THANG_DIEM_MAX) {
      return res.status(400).json({ message: `Điểm mục tiêu phải nằm trong khoảng 0 đến ${ACADEMIC.THANG_DIEM_MAX}` });
    }
    if (!Number.isFinite(finiteNumber(trongSoConLai)) || finiteNumber(trongSoConLai) <= 0 || finiteNumber(trongSoConLai) > ACADEMIC.TONG_TRONG_SO_CHUAN) {
      return res.status(400).json({ message: `Trọng số còn lại phải lớn hơn 0 và không vượt quá ${ACADEMIC.TONG_TRONG_SO_CHUAN}` });
    }

    const monHoc = await prisma.monHoc.findFirst({
      where: { id: parseInt(idMonHoc), idNguoiDung },
      include: { diems: true },
    });

    if (!monHoc) {
      return res.status(404).json({ message: 'Không tìm thấy môn học' });
    }
    if (monHoc.nguonDiem === 'tong_ket') {
      return res.status(400).json({ message: 'Môn đã dùng điểm tổng kết chính thức, không sử dụng dự đoán điểm thành phần.' });
    }

    // Tổng điểm đã đạt được từ các đầu điểm hiện có (quy theo trọng số)
    const tongDaBiet = monHoc.diems.reduce(
      (sum, d) => sum + d.diem * (d.trongSo / 100),
      0
    );

    const ketQua = duDoanDiemService(tongDaBiet, trongSoConLai, mucTieu);
    res.json(ketQua);
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Cảnh báo các môn có nguy cơ điểm thấp
async function canhBaoMonNguyCo(req, res) {
  try {
    const idNguoiDung = req.user.id;
    let nguong = ACADEMIC.DEFAULT_NGUONG_CANH_BAO;
    if (req.query.nguong !== undefined && String(req.query.nguong).trim() !== '') {
      const parsedNguong = finiteNumber(req.query.nguong);
      if (!Number.isFinite(parsedNguong) || parsedNguong < ACADEMIC.THANG_DIEM_MIN || parsedNguong > ACADEMIC.THANG_DIEM_MAX) {
        return res.status(400).json({ message: `Ngưỡng cảnh báo phải từ ${ACADEMIC.THANG_DIEM_MIN} đến ${ACADEMIC.THANG_DIEM_MAX}` });
      }
      nguong = parsedNguong;
    }

    const monHocs = filterSemester(await prisma.monHoc.findMany({
      where: { idNguoiDung },
      include: { diems: true },
    }), req.query.hocKy);

    const monNguyCo = canhBaoMonNguyCoService(monHocs, nguong);
    res.json({ nguong, monNguyCo });
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// GPA theo từng học kỳ
async function gpaTheoKy(req, res) {
  try {
    const idNguoiDung = req.user.id;
    const monHocs = filterSemester(await prisma.monHoc.findMany({
      where: { idNguoiDung },
      include: { diems: true },
    }), req.query.hocKy);

    const theoKy = gpaTheoKyService(monHocs, req.query.scale || '8_level');
    res.json({ theoKy });
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// CN13 - Xuất bảng điểm ra file PDF
async function xuatBangDiemPDF(req, res) {
  try {
    const idNguoiDung = req.user.id;

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { id: idNguoiDung } });
    const monHocs = filterSemester(await prisma.monHoc.findMany({
      where: { idNguoiDung },
      include: { diems: true },
      orderBy: { hocKy: 'asc' },
    }), req.query.hocKy);

    // Tính điểm từng môn (thang 10, hệ 4 và điểm chữ theo quy chuẩn chọn, đồng bộ giữa tổng kết và thành phần)
    const scaleId = typeof req.query.scale === 'string' && req.query.scale ? req.query.scale : '8_level';
    const gpaSummary = tinhGPAService(monHocs, scaleId);
    const hangMonHoc = monHocs.map((mon) => {
      const resolved = resolveSubjectGrade(mon, scaleId);
      return { ...mon, resolved };
    });

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    doc.registerFont('FontViet', duongDanFontThuong);
    doc.registerFont('FontViet-Bold', duongDanFontDam);
    doc.font('FontViet');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="bang-diem.pdf"`);
    doc.pipe(res);

    doc.fontSize(18).font('FontViet-Bold').text('BẢNG ĐIỂM SINH VIÊN', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(11).font('FontViet').text(`Họ tên: ${nguoiDung?.ten || ''}`);
    doc.text(`Email: ${nguoiDung?.email || ''}`);
    if (nguoiDung?.truong) doc.text(`Trường: ${nguoiDung.truong}`);
    if (nguoiDung?.nganh) doc.text(`Ngành: ${nguoiDung.nganh}`);
    doc.text(`Ngày xuất: ${new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}`);
    doc.moveDown();

    const startX = 40;
    const colWidths = [200, 48, 82, 70, 95];
    doc.fontSize(10).font('FontViet-Bold');
    let y = doc.y;
    ['Môn học', 'Tín chỉ', 'Học kỳ', 'Thang 10', 'Hệ 4 / Chữ'].forEach((h, i) => {
      const x = startX + colWidths.slice(0, i).reduce((a, b) => a + b, 0);
      doc.text(h, x, y, { width: colWidths[i] });
    });
    doc.moveDown(0.5);
    doc.font('FontViet');

    hangMonHoc.forEach((mon) => {
      y = doc.y;
      if (y > 740) {
        doc.addPage();
        y = doc.y;
      }
      const r = mon.resolved;
      const col10 = r.diem10 !== null ? r.diem10.toFixed(2) : (r.sourceMode === 'tong_ket' ? 'Chưa có' : '-');
      const col4 = r.diem4 !== null
        ? `${r.diem4.toFixed(1)}${r.diemChu ? ` (${r.diemChu})` : ''}`
        : (r.diemChu || '-');
      const note = !r.includedInGpa ? ' [Không tính GPA]' : '';
      const rowData = [
        `${mon.ten}${note}`,
        String(mon.tinChi),
        mon.hocKy || '',
        col10,
        col4,
      ];
      let maxY = y;
      rowData.forEach((val, i) => {
        const x = startX + colWidths.slice(0, i).reduce((a, b) => a + b, 0);
        doc.text(val, x, y, { width: colWidths[i] });
        if (doc.y > maxY) maxY = doc.y;
      });
      doc.y = maxY + 6;
    });

    const scope10 = gpaSummary.credits10 > 0 && gpaSummary.credits10 < gpaSummary.gpaEligibleCredits
      ? ` (trên ${gpaSummary.credits10}/${gpaSummary.gpaEligibleCredits} tín chỉ)`
      : '';
    const scope4 = gpaSummary.credits4 > 0 && gpaSummary.credits4 < gpaSummary.gpaEligibleCredits
      ? ` (trên ${gpaSummary.credits4}/${gpaSummary.gpaEligibleCredits} tín chỉ)`
      : '';

    doc.moveDown();
    doc.font('FontViet-Bold').fontSize(12).text(`GPA tích lũy (thang 10): ${gpaSummary.hasScale10Grades ? `${gpaSummary.gpa}${scope10}` : 'Chưa có dữ liệu'}`);
    doc.text(`GPA tích lũy (hệ 4): ${gpaSummary.hasScale4Grades ? `${gpaSummary.gpaHe4}${scope4}` : 'Chưa có dữ liệu'}`);
    doc.text(`Tổng số tín chỉ tính GPA: ${gpaSummary.gpaEligibleCredits}`);

    doc.end();
  } catch (error) {
    logError('[academic]', error);
    res.status(500).json({ message: 'Không thể xuất bảng điểm' });
  }
}

async function nhapHangLoatMonVaDiem(req, res) {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length || items.length > 100) {
      return res.status(400).json({ message: 'Chọn từ 1 đến 100 môn học để lưu.' });
    }

    const sanitized = [];
    for (const raw of items) {
      const ten = typeof raw?.ten === 'string' ? raw.ten.trim() : '';
      const hocKy = typeof raw?.hocKy === 'string' ? normalizeSemester(raw.hocKy) : '';
      const tinChi = finiteNumber(raw?.tinChi);
      if (!ten || ten.length > 100 || !hocKy || hocKy.length > 100 || !Number.isInteger(tinChi) || tinChi < ACADEMIC.MIN_TIN_CHI_MON || tinChi > ACADEMIC.MAX_TIN_CHI_MON) {
        return res.status(400).json({ message: `Thông tin môn "${ten || 'trống'}" không hợp lệ (kiểm tra tên, học kỳ, tín chỉ 1–${ACADEMIC.MAX_TIN_CHI_MON}).` });
      }
      const rawGrades = Array.isArray(raw?.diems) ? raw.diems : [];
      const diems = [];
      let sumWeight = 0;
      for (const g of rawGrades) {
        const loaiDanhGia = typeof g?.loaiDanhGia === 'string' ? g.loaiDanhGia.trim().slice(0, 60) : '';
        const diem = finiteNumber(g?.diem);
        const trongSo = finiteNumber(g?.trongSo);
        if (!loaiDanhGia || !Number.isFinite(diem) || diem < 0 || diem > 10 || !Number.isFinite(trongSo) || trongSo <= 0 || trongSo > 100) {
          return res.status(400).json({ message: `Cột điểm "${loaiDanhGia || 'trống'}" của môn "${ten}" không hợp lệ.` });
        }
        sumWeight += trongSo;
        diems.push({ loaiDanhGia, diem: Math.round(diem * 100) / 100, trongSo: Math.round(trongSo * 100) / 100 });
      }
      if (sumWeight > 100 + 1e-8) {
        return res.status(400).json({ message: `Tổng trọng số điểm của môn "${ten}" vượt quá 100%.` });
      }
      const summary = parseSummaryFields(raw, { partial: false });
      const hasSummaryInput =
        summary.tongKetDiem10 != null ||
        summary.tongKetDiem4 != null ||
        summary.tongKetDiemChu != null;
      const allowEmptySubject = Boolean(raw?.allowEmptySubject);
      if (!hasSummaryInput && !diems.length && !allowEmptySubject) {
        return res.status(400).json({ message: `Môn "${ten}" chưa có điểm. Chọn "Chỉ thêm môn" nếu muốn lưu riêng tên môn.` });
      }
      sanitized.push({ ten, tinChi, hocKy, diems, summary, partialSummary: parseSummaryFields(raw, { partial: true }) });
    }

    const subjectKey = (ten, hocKy) => `${ten.normalize('NFC').toLocaleLowerCase('vi')}::${normalizeSemester(hocKy).normalize('NFC').toLocaleLowerCase('vi')}`;
    const gradeKey = (label) => String(label || '').trim().normalize('NFC').toLocaleLowerCase('vi');

    const summary = await serializable(prisma, async (tx) => {
      const existing = await tx.monHoc.findMany({
        where: { idNguoiDung: req.user.id },
        include: { diems: true },
      });
      const existingMap = new Map(existing.map((m) => [subjectKey(m.ten, m.hocKy), m]));
      const existingIds = new Set(existing.map((m) => m.id));
      const updatedSubjectIds = new Set();
      const summarySavedIds = new Set();
      const savedSemesters = new Set();
      const skippedDetails = [];
      let createdSubjects = 0;
      let createdGrades = 0;
      let skippedGrades = 0;

      for (const item of sanitized) {
        const key = subjectKey(item.ten, item.hocKy);
        let subject = existingMap.get(key);
        const hasSummaryInput =
          item.summary.tongKetDiem10 != null ||
          item.summary.tongKetDiem4 != null ||
          item.summary.tongKetDiemChu != null;
        if (!subject) {
          subject = await tx.monHoc.create({
            data: { ten: item.ten, tinChi: item.tinChi, hocKy: item.hocKy, idNguoiDung: req.user.id, ...item.summary },
            include: { diems: true },
          });
          existingMap.set(key, subject);
          createdSubjects++;
          savedSemesters.add(subject.hocKy);
          if (hasSummaryInput) summarySavedIds.add(subject.id);
        } else if (hasSummaryInput) {
          const updateData = {
            ...(item.partialSummary.tongKetDiem10 != null ? { tongKetDiem10: item.partialSummary.tongKetDiem10 } : {}),
            ...(item.partialSummary.tongKetDiem4 != null ? { tongKetDiem4: item.partialSummary.tongKetDiem4 } : {}),
            ...(item.partialSummary.tongKetDiemChu != null ? { tongKetDiemChu: item.partialSummary.tongKetDiemChu } : {}),
            ...(item.partialSummary.tichLuy !== undefined ? { tichLuy: item.partialSummary.tichLuy } : {}),
            ...(item.partialSummary.tinhVaoGpa !== undefined ? { tinhVaoGpa: item.partialSummary.tinhVaoGpa } : {}),
            ...(item.partialSummary.nguonDiem !== undefined ? { nguonDiem: item.partialSummary.nguonDiem } : {}),
          };
          subject = await tx.monHoc.update({
            where: { id: subject.id },
            data: updateData,
            include: { diems: true },
          });
          existingMap.set(key, subject);
          savedSemesters.add(subject.hocKy);
          summarySavedIds.add(subject.id);
          if (existingIds.has(subject.id)) updatedSubjectIds.add(subject.id);
        } else {
          savedSemesters.add(subject.hocKy);
        }

        if (item.diems.length) {
          const currentLabels = new Set((subject.diems || []).map((d) => gradeKey(d.loaiDanhGia)));
          let currentWeight = (subject.diems || []).reduce((sum, d) => sum + Number(d.trongSo), 0);
          let addedForThisSubject = 0;

          for (const g of item.diems) {
            const gKey = gradeKey(g.loaiDanhGia);
            if (currentLabels.has(gKey)) {
              skippedGrades++;
              skippedDetails.push({
                tenMon: subject.ten,
                loaiDanhGia: g.loaiDanhGia,
                lyDo: 'Trùng tên cột điểm đã có',
              });
              continue;
            }
            if (currentWeight + g.trongSo > 100 + 1e-8) {
              skippedGrades++;
              skippedDetails.push({
                tenMon: subject.ten,
                loaiDanhGia: g.loaiDanhGia,
                lyDo: 'Tổng trọng số vượt quá 100%',
              });
              continue;
            }
            const created = await tx.diem.create({
              data: { idMonHoc: subject.id, loaiDanhGia: g.loaiDanhGia, diem: g.diem, trongSo: g.trongSo },
            });
            subject.diems.push(created);
            currentLabels.add(gKey);
            currentWeight += g.trongSo;
            createdGrades++;
            addedForThisSubject++;
          }
          if (addedForThisSubject > 0 && existingIds.has(subject.id)) {
            updatedSubjectIds.add(subject.id);
          }
        }
      }

      return {
        createdSubjects,
        updatedSubjects: updatedSubjectIds.size,
        summarySubjects: summarySavedIds.size,
        createdGrades,
        skippedGrades,
        skippedDetails,
        semesters: [...savedSemesters],
      };
    });

    return res.status(201).json({ message: 'Đã lưu danh sách môn học và điểm số.', ...summary });
  } catch (error) {
    logError('[academic]', error);
    return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : 'Chưa lưu được danh sách môn học.' });
  }
}

module.exports = {
  themMonHoc,
  layDanhSachMonHoc,
  suaMonHoc,
  xoaMonHoc,
  themDiem,
  suaDiem,
  xoaDiem,
  tinhGPA,
  duDoanDiem,
  canhBaoMonNguyCo,
  gpaTheoKy,
  xuatBangDiemPDF,
  nhapHangLoatMonVaDiem,
};
