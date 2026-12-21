/**
 * academic.service.js
 * Tầng nghiệp vụ (Service Layer) cho module Học tập & Điểm số
 * Tách biệt thuật toán tính toán điểm khỏi tầng Controller.
 */

const { normalizeSemester } = require('../../utils/semester.util');
const { resolveSubjectGrade } = require('../../utils/grade.util');
const { ACADEMIC } = require('../../constants');

function roundGpa(value) {
  return Math.round(value * 100 + Math.sign(value) * 1e-10) / 100;
}

/**
 * Tính điểm trung bình tích lũy GPA tổng thể từ danh sách môn học (cả hệ 10 và hệ 4)
 * Hỗ trợ riêng từng hệ, tách điểm trường công bố và điểm thành phần.
 * @param {Array} monHocs - Danh sách môn học kèm mảng diems và dữ liệu tổng kết
 * @returns {{ gpa: string, gpaHe4: string, chiTiet: Array, hasGrades: boolean, credits10: number, credits4: number, gpaEligibleCredits: number }}
 */
function tinhGPAService(monHocs, scaleId = '5_level', customTiers = null) {
  let tongDiem10TinChi = 0;
  let tongTinChi10 = 0;
  let tongDiem4TinChi = 0;
  let tongTinChi4 = 0;
  let gpaEligibleCredits = 0;

  const chiTiet = monHocs.map((mon) => {
    const resolved = resolveSubjectGrade(mon, scaleId, customTiers);
    const credits = Number(mon.tinChi) || 0;

    const gradeReady = resolved.sourceMode === 'tong_ket' || (resolved.sourceMode === 'thanh_phan' && resolved.compComplete);
    if (gradeReady && resolved.includedInGpa && credits > 0) {
      gpaEligibleCredits += credits;
      if (resolved.diem10 !== null) {
        tongDiem10TinChi += resolved.diem10 * credits;
        tongTinChi10 += credits;
      }
      if (resolved.diem4 !== null) {
        tongDiem4TinChi += resolved.diem4 * credits;
        tongTinChi4 += credits;
      }
    }

    return {
      ten: mon.ten,
      tinChi: mon.tinChi,
      diemMon: resolved.diem10 !== null ? resolved.diem10.toFixed(2) : '0.00',
      diemHe4: resolved.diem4 !== null ? resolved.diem4.toFixed(1) : '0.0',
      diem10: resolved.diem10,
      diem4: resolved.diem4,
      diemChu: resolved.diemChu,
      sourceMode: resolved.sourceMode,
      includedInGpa: resolved.includedInGpa,
    };
  });

  const gpa = tongTinChi10 > 0 ? roundGpa(tongDiem10TinChi / tongTinChi10).toFixed(2) : '0';
  const gpaHe4 = tongTinChi4 > 0 ? roundGpa(tongDiem4TinChi / tongTinChi4).toFixed(2) : '0';
  return {
    gpa,
    gpaHe4,
    chiTiet,
    hasGrades: tongTinChi10 > 0 || tongTinChi4 > 0,
    hasScale10Grades: tongTinChi10 > 0,
    hasScale4Grades: tongTinChi4 > 0,
    credits10: tongTinChi10,
    credits4: tongTinChi4,
    gpaEligibleCredits,
  };
}

/**
 * Lọc danh sách các môn có nguy cơ điểm thấp dưới ngưỡng cảnh báo
 * @param {Array} monHocs - Danh sách môn học
 * @param {number} nguong - Ngưỡng điểm cảnh báo (mặc định 5.0)
 * @returns {Array} Danh sách môn có nguy cơ
 */
function canhBaoMonNguyCoService(monHocs, nguong = ACADEMIC.DEFAULT_NGUONG_CANH_BAO) {
  return monHocs
    .map((mon) => {
      const resolved = resolveSubjectGrade(mon, '8_level');
      return {
        id: mon.id,
        ten: mon.ten,
        diem10: resolved.diem10,
        diem4: resolved.diem4,
        sourceMode: resolved.sourceMode,
        diemHienTai: resolved.diem10 !== null ? resolved.diem10.toFixed(2) : null,
        tongTrongSoDaCham: resolved.totalWeight,
      };
    })
    .filter((mon) => mon.sourceMode !== 'none' && (
      (mon.diem10 !== null && mon.diem10 < nguong) ||
      (mon.diem10 === null && mon.diem4 !== null && mon.diem4 <= 1.0)
    ));
}

/**
 * Tính điểm GPA theo từng học kỳ (hỗ trợ cả tổng kết và thành phần, từng hệ độc lập)
 * @param {Array} monHocs - Danh sách môn học
 * @returns {Array} Mảng các { hocKy, gpa, gpaHe4 }
 */
function gpaTheoKyService(monHocs, scaleId = '5_level', customTiers = null) {
  const theoKy = {};

  monHocs.forEach((source) => {
    const mon = { ...source, hocKy: normalizeSemester(source.hocKy) };
    const resolved = resolveSubjectGrade(mon, scaleId, customTiers);
    const credits = Number(mon.tinChi) || 0;
    const gradeReady = resolved.sourceMode === 'tong_ket' || (resolved.sourceMode === 'thanh_phan' && resolved.compComplete);
    if (!gradeReady || !resolved.includedInGpa || credits <= 0) return;
    if (resolved.diem10 === null && resolved.diem4 === null) return;

    if (!theoKy[mon.hocKy]) {
      theoKy[mon.hocKy] = { tongDiem10: 0, tinChi10: 0, tongDiem4: 0, tinChi4: 0 };
    }
    if (resolved.diem10 !== null) {
      theoKy[mon.hocKy].tongDiem10 += resolved.diem10 * credits;
      theoKy[mon.hocKy].tinChi10 += credits;
    }
    if (resolved.diem4 !== null) {
      theoKy[mon.hocKy].tongDiem4 += resolved.diem4 * credits;
      theoKy[mon.hocKy].tinChi4 += credits;
    }
  });

  return Object.entries(theoKy).map(([hocKy, data]) => ({
    hocKy,
    gpa: data.tinChi10 > 0 ? roundGpa(data.tongDiem10 / data.tinChi10).toFixed(2) : null,
    gpaHe4: data.tinChi4 > 0 ? roundGpa(data.tongDiem4 / data.tinChi4).toFixed(2) : null,
  }));
}

/**
 * Dự đoán điểm cần đạt ở đầu điểm còn thiếu để đạt mục tiêu
 * @param {number} tongDaBiet - Tổng điểm có trọng số các cột đã có
 * @param {number} trongSoConLai - Trọng số phần trăm còn thiếu (0 - 100)
 * @param {number} mucTieu - Điểm mục tiêu thang 10
 * @returns {{ mucTieu: number, tongDaDat: string, diemCanDat: string, khaThi: boolean }}
 */
function duDoanDiemService(tongDaBiet, trongSoConLai, mucTieu) {
  const trongSoConLaiSo = parseFloat(trongSoConLai) / 100;
  const mucTieuSo = parseFloat(mucTieu);

  const diemCanDat = (mucTieuSo - tongDaBiet) / trongSoConLaiSo;

  return {
    mucTieu: mucTieuSo,
    tongDaDat: tongDaBiet.toFixed(2),
    diemCanDat: diemCanDat.toFixed(2),
    khaThi: diemCanDat <= ACADEMIC.THANG_DIEM_MAX && diemCanDat >= ACADEMIC.THANG_DIEM_MIN,
  };
}

module.exports = {
  tinhGPAService,
  canhBaoMonNguyCoService,
  gpaTheoKyService,
  duDoanDiemService,
};
