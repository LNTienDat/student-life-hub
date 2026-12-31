const { logError } = require('../../utils/logError');
const { normalizeSemester, filterSemester } = require('../../utils/semester.util');
const { validText } = require('../../utils/validation.util');
const { serializable, httpError } = require('../../utils/transaction.util');
const prisma = require('../../prismaClient');
const PDFDocument = require('pdfkit');
const path = require('path');
const { resolveSubjectGrade, DEFAULT_GRADE_SCALE, GRADE_SCALE_PRESETS, parseCustomGradeTiers } = require('../../utils/grade.util');
const { ACADEMIC } = require('../../constants');
const { finiteNumber } = require('../../utils/number.util');
const {
  tinhGPAService,
  canhBaoMonNguyCoService,
} = require('./academic.service');

const VALID_SUMMARY_LETTER = /^[A-Z][+-]?$/;

function parseNullableScore(raw, maxVal, label) {
  if (raw === undefined) return undefined;
  if (raw === null || String(raw).trim() === '') return null;
  const num = Number(String(raw).replace(',', '.').trim());
  if (!Number.isFinite(num) || num < 0 || num > maxVal) {
    throw httpError(400, `${label} phải nằm trong khoảng 0 đến ${maxVal}.`);
  }
  return num;
}

function parseSummaryFields(body = {}, { partial = false, allowLegacyLetter = false } = {}) {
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
      if (!['A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F'].includes(upper) && !(partial && allowLegacyLetter)) {
        throw httpError(400, 'Điểm chữ tổng kết phải là A+, A, B+, B, C+, C, D+, D hoặc F.');
      }
      tongKetDiemChu = upper;
    }
  }

  let nguonDiem;
  if (body.nguonDiem !== undefined) {
    if (body.nguonDiem !== 'tong_ket') {
      throw httpError(400, 'LifeHub chỉ nhận điểm tổng kết cho môn học mới.');
    }
    nguonDiem = body.nguonDiem;
  } else if (!partial) {
    nguonDiem = 'tong_ket';
  }

  const out = {};
  if (tongKetDiem10 !== undefined) out.tongKetDiem10 = tongKetDiem10;
  if (tongKetDiem4 !== undefined) out.tongKetDiem4 = tongKetDiem4;
  if (tongKetDiemChu !== undefined) out.tongKetDiemChu = tongKetDiemChu;
  if (nguonDiem !== undefined) out.nguonDiem = nguonDiem;
  return out;
}

function validateSummaryConsistency(summary) {
  const { tongKetDiem10: diem10, tongKetDiem4: diem4, tongKetDiemChu: diemChu } = summary;
  if (diem10 != null && (!Number.isFinite(diem10) || diem10 < 0 || diem10 > 10)) {
    throw httpError(400, 'Điểm hệ 10 phải nằm trong khoảng 0 đến 10.');
  }
  if (diem4 != null && (!Number.isFinite(diem4) || diem4 < 0 || diem4 > 4)) {
    throw httpError(400, 'Điểm hệ 4 phải nằm trong khoảng 0 đến 4.');
  }
  if (diemChu != null && !['A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F'].includes(diemChu)) {
    throw httpError(400, 'Điểm chữ phải là A+, A, B+, B, C+, C, D+, D hoặc F.');
  }
}

function requestedGradeScale(req) {
  const requested = typeof req.query.scale === 'string' && req.query.scale ? req.query.scale : DEFAULT_GRADE_SCALE;
  if (requested !== 'custom') {
    if (!GRADE_SCALE_PRESETS[requested]) throw httpError(400, 'Thang điểm yêu cầu không hợp lệ.');
    return { scaleId: requested, customTiers: null };
  }
  const custom = parseCustomGradeTiers(req.query.customTiers);
  if (!custom.valid) throw httpError(400, 'Bảng điểm tùy chỉnh gửi lên không hợp lệ.');
  return { scaleId: 'custom', customTiers: custom.tiers };
}

function batchGradeScale(raw = {}) {
  const scaleId = typeof raw.gradeScale === 'string' && raw.gradeScale ? raw.gradeScale : DEFAULT_GRADE_SCALE;
  if (scaleId !== 'custom') {
    if (!GRADE_SCALE_PRESETS[scaleId]) throw httpError(400, 'Thang điểm trong dòng nhập không hợp lệ.');
    return { scaleId, customTiers: null };
  }
  const custom = parseCustomGradeTiers(raw.customGradeTiers);
  if (!custom.valid) throw httpError(400, 'Bảng điểm tùy chỉnh trong dòng nhập không hợp lệ.');
  return { scaleId, customTiers: custom.tiers };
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

    const summary = parseSummaryFields({ ...req.body, nguonDiem: 'tong_ket' }, { partial: false });
    validateSummaryConsistency(summary);
    if (
      summary.nguonDiem === 'tong_ket' &&
      summary.tongKetDiem10 == null &&
      summary.tongKetDiem4 == null &&
      summary.tongKetDiemChu == null
    ) {
      return res.status(400).json({ message: 'Vui lòng nhập ít nhất một điểm tổng kết (hệ 10, hệ 4 hoặc điểm chữ).' });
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

    const summary = parseSummaryFields(req.body, { partial: true, allowLegacyLetter: true });
    const existing = await prisma.monHoc.findFirst({ where: { id: parseInt(id), idNguoiDung } });
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy môn học hoặc bạn không có quyền sửa' });
    }
    const hasSummaryGradeEdit = summary.tongKetDiem10 !== undefined || summary.tongKetDiem4 !== undefined || summary.tongKetDiemChu !== undefined;
    const nextSource = hasSummaryGradeEdit ? 'tong_ket' : summary.nguonDiem ?? existing.nguonDiem;
    const next10 = summary.tongKetDiem10 !== undefined ? summary.tongKetDiem10 : existing.tongKetDiem10;
    const next4 = summary.tongKetDiem4 !== undefined ? summary.tongKetDiem4 : existing.tongKetDiem4;
    const nextChu = summary.tongKetDiemChu !== undefined ? summary.tongKetDiemChu : existing.tongKetDiemChu;
    if (summary.tongKetDiem10 !== undefined || summary.tongKetDiem4 !== undefined || summary.tongKetDiemChu !== undefined) {
      validateSummaryConsistency({ tongKetDiem10: next10, tongKetDiem4: next4, tongKetDiemChu: nextChu });
    }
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
        ...(hasSummaryGradeEdit ? { nguonDiem: 'tong_ket' } : {}),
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

function diemThanhPhanKhongConHoTro(req, res) {
  return res.status(410).json({ message: 'LifeHub chỉ nhận điểm tổng kết. Nhập điểm hệ 10, hệ 4 hoặc điểm chữ trong thông tin môn học.' });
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
    const { scaleId, customTiers } = requestedGradeScale(req);
    const idNguoiDung = req.user.id;

    const monHocs = filterSemester(await prisma.monHoc.findMany({
      where: { idNguoiDung },
      include: { diems: true },
    }), req.query.hocKy);

    res.json(tinhGPAService(monHocs, scaleId, customTiers));
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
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

// CN13 - Xuất bảng điểm ra file PDF
async function xuatBangDiemPDF(req, res) {
  try {
    const { scaleId, customTiers } = requestedGradeScale(req);
    const idNguoiDung = req.user.id;

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { id: idNguoiDung } });
    const semester = normalizeSemester(req.query.hocKy);
    const monHocs = filterSemester(await prisma.monHoc.findMany({
      where: { idNguoiDung },
      include: { diems: true },
      orderBy: { hocKy: 'asc' },
    }), semester);

    // Tính điểm từng môn (thang 10, hệ 4 và điểm chữ theo quy chuẩn chọn, đồng bộ giữa tổng kết và thành phần)
    const gpaSummary = tinhGPAService(monHocs, scaleId, customTiers);
    const hangMonHoc = monHocs.map((mon) => {
      const resolved = resolveSubjectGrade(mon, scaleId, customTiers);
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
    const bottom = doc.page.height - doc.page.margins.bottom;
    const rowHeight = cells => Math.max(...cells.map((text, i) =>
      doc.heightOfString(text, { width: colWidths[i] - 6 }))) + 6;
    function drawRow(cells) {
      const y = doc.y;
      const height = rowHeight(cells);
      let x = startX;
      cells.forEach((text, i) => {
        doc.text(text, x, y, { width: colWidths[i] - 6 });
        x += colWidths[i];
      });
      doc.y = y + height;
    }
    function drawHeader() {
      doc.fontSize(10).font('FontViet-Bold');
      drawRow(['Môn học', 'Tín chỉ', 'Học kỳ', 'Thang 10', 'Hệ 4 / Chữ']);
      doc.font('FontViet');
    }
    drawHeader();

    hangMonHoc.forEach((mon) => {
      const r = mon.resolved;
      const col10 = r.diem10 !== null ? r.diem10.toFixed(2) : (r.sourceMode === 'tong_ket' ? 'Chưa có' : '-');
      const col4 = r.diem4 !== null
        ? `${r.diem4.toFixed(2)}${r.diemChu ? ` (${r.diemChu})` : ''}`
        : (r.diemChu || '-');
      const note = !r.includedInGpa ? ' [Không tính GPA]' : '';
      const rowData = [
        `${mon.ten}${note}`,
        String(mon.tinChi),
        mon.hocKy || '',
        col10,
        col4,
      ];
      if (doc.y + rowHeight(rowData) > bottom) {
        doc.addPage();
        drawHeader();
      }
      drawRow(rowData);
    });

    const scope10 = gpaSummary.credits10 > 0 && gpaSummary.credits10 < gpaSummary.gpaEligibleCredits
      ? ` (trên ${gpaSummary.credits10}/${gpaSummary.gpaEligibleCredits} tín chỉ)`
      : '';
    const scope4 = gpaSummary.credits4 > 0 && gpaSummary.credits4 < gpaSummary.gpaEligibleCredits
      ? ` (trên ${gpaSummary.credits4}/${gpaSummary.gpaEligibleCredits} tín chỉ)`
      : '';

    const label = semester ? `GPA học kỳ ${semester}` : 'GPA tích lũy';
    const summary = [
      `${label} (thang 10): ${gpaSummary.hasScale10Grades ? `${gpaSummary.gpa}${scope10}` : 'Chưa có dữ liệu'}`,
      `${label} (hệ 4): ${gpaSummary.hasScale4Grades ? `${gpaSummary.gpaHe4}${scope4}` : 'Chưa có dữ liệu'}`,
      `Tổng số tín chỉ tính GPA: ${gpaSummary.gpaEligibleCredits}`,
    ].join('\n');
    doc.font('FontViet-Bold').fontSize(12);
    const width = doc.page.width - startX - doc.page.margins.right;
    if (doc.y + 10 + doc.heightOfString(summary, { width }) > bottom) doc.addPage();
    doc.text(summary, startX, doc.y + 10, { width });

    doc.end();
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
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
      const gradeScale = batchGradeScale(raw);
      validateSummaryConsistency(summary, gradeScale.scaleId, gradeScale.customTiers);
      const hasSummaryInput =
        summary.tongKetDiem10 != null ||
        summary.tongKetDiem4 != null ||
        summary.tongKetDiemChu != null;
      if (!hasSummaryInput) {
        return res.status(400).json({ message: `Môn "${ten}" chưa có điểm tổng kết hợp lệ.` });
      }
      if (diems.length > 0) {
        return res.status(400).json({ message: `Môn "${ten}" chỉ được lưu điểm tổng kết, không nhập điểm thành phần.` });
      }
      if (raw?.replaceSummary !== undefined && typeof raw.replaceSummary !== 'boolean') {
        return res.status(400).json({ message: `Tùy chọn thay điểm cũ của môn "${ten}" không hợp lệ.` });
      }
      sanitized.push({
        ten,
        tinChi,
        hocKy,
        diems,
        summary,
        gradeScale,
        replaceSummary: raw.replaceSummary === true,
        partialSummary: parseSummaryFields(raw, { partial: true }),
      });
    }

    const subjectKey = (ten, hocKy) => `${ten.trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('vi')}::${normalizeSemester(hocKy).normalize('NFC').toLocaleLowerCase('vi')}`;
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

      const rowResults = [];
      const seen = new Set();
      for (const [index, item] of sanitized.entries()) {
        const key = subjectKey(item.ten, item.hocKy);
        const result = { row: index + 1, ten: item.ten, hocKy: item.hocKy, status: 'unchanged' };
        rowResults.push(result);
        if (seen.has(key)) {
          result.status = 'duplicate';
          continue;
        }
        seen.add(key);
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
          result.status = 'created';
          createdSubjects++;
          savedSemesters.add(subject.hocKy);
          if (hasSummaryInput) summarySavedIds.add(subject.id);
        } else if (hasSummaryInput) {
          savedSemesters.add(subject.hocKy);
          const updateData = item.replaceSummary
            ? {
                tongKetDiem10: item.summary.tongKetDiem10,
                tongKetDiem4: item.summary.tongKetDiem4,
                tongKetDiemChu: item.summary.tongKetDiemChu,
                nguonDiem: 'tong_ket',
              }
            : Object.fromEntries(
                ['tongKetDiem10', 'tongKetDiem4', 'tongKetDiemChu']
                  .filter((field) => subject[field] == null && item.partialSummary[field] != null)
                  .map((field) => [field, item.partialSummary[field]])
              );
          if (Object.entries(updateData).some(([field, value]) => subject[field] !== value)) {
            result.status = item.replaceSummary ? 'replaced' : 'filled';
            subject = await tx.monHoc.update({
              where: { id: subject.id },
              data: updateData,
              include: { diems: true },
            });
            existingMap.set(key, subject);
            summarySavedIds.add(subject.id);
            if (existingIds.has(subject.id)) updatedSubjectIds.add(subject.id);
          }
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
            if (result.status === 'unchanged') result.status = 'filled';
          }
        }
      }

      return {
        rowResults, createdSubjects,
        updatedSubjects: updatedSubjectIds.size,
        summarySubjects: summarySavedIds.size,
        createdGrades,
        skippedGrades,
        skippedDetails,
        semesters: [...savedSemesters],
      };
    });

    const changed = summary.createdSubjects + summary.updatedSubjects > 0;
    return res.status(201).json({ message: changed ? 'Đã lưu danh sách môn học và điểm số.' : 'Không có thay đổi. Điểm hiện có được giữ nguyên.', ...summary });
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
  diemThanhPhanKhongConHoTro,
  xoaDiem,
  tinhGPA,
  canhBaoMonNguyCo,
  xuatBangDiemPDF,
  nhapHangLoatMonVaDiem,
};
