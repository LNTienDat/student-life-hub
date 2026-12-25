/**
 * academic.service.test.js
 * Unit tests cho tầng Service của Học tập & Điểm số (Academic)
 */

const {
  tinhGPAService,
  canhBaoMonNguyCoService,
  duDoanDiemService,
} = require('../../src/modules/academic/academic.service');

describe('Academic Service Unit Tests', () => {
  describe('tinhGPAService()', () => {
    test('trả về 0 khi không có môn học nào', () => {
      const { gpa, chiTiet } = tinhGPAService([]);
      expect(gpa).toBe('0');
      expect(chiTiet).toEqual([]);
    });

    test('tính đúng GPA tích lũy có trọng số tín chỉ của các môn đã có điểm', () => {
      const mockMonHocs = [
        {
          ten: 'Giải tích 1',
          tinChi: 3,
          diems: [
            { diem: 8, trongSo: 30 },
            { diem: 9, trongSo: 70 },
          ], // TB môn = 8.7
        },
        {
          ten: 'Lập trình Web',
          tinChi: 4,
          diems: [
            { diem: 9, trongSo: 40 },
            { diem: 10, trongSo: 60 },
          ], // TB môn = 9.6
        },
        {
          ten: 'Giáo dục thể chất',
          tinChi: 1,
          diems: [], // Chưa có điểm -> không tính vào tổng tín chỉ
        },
      ];

      const { gpa, chiTiet } = tinhGPAService(mockMonHocs);

      // Tổng điểm * tín chỉ: 8.7 * 3 + 9.6 * 4 = 26.1 + 38.4 = 64.5
      // Tổng tín chỉ: 3 + 4 = 7
      // GPA: 64.5 / 7 = 9.214... -> '9.21'
      expect(gpa).toBe('9.21');
      expect(chiTiet).toHaveLength(3);
      expect(chiTiet[0].diemMon).toBe('8.70');
      expect(chiTiet[1].diemMon).toBe('9.60');
      expect(chiTiet[2].diemMon).toBeNull();
    });
  });

  describe('canhBaoMonNguyCoService()', () => {
    test('lọc ra đúng các môn học có điểm trung bình dưới ngưỡng cảnh báo (mặc định 5.0)', () => {
      const mockMonHocs = [
        {
          ten: 'Toán cao cấp',
          diems: [{ diem: 4.2, trongSo: 100 }],
        },
        {
          ten: 'Vật lý 1',
          diems: [{ diem: 4.8, trongSo: 50 }],
        },
        {
          ten: 'Tiếng Anh',
          diems: [{ diem: 7.5, trongSo: 100 }],
        },
        {
          ten: 'Triết học',
          diems: [], // Chưa chấm -> không coi là nguy cơ
        },
      ];

      const nguyCo = canhBaoMonNguyCoService(mockMonHocs);
      expect(nguyCo).toHaveLength(2);
      expect(nguyCo.map((m) => m.ten)).toEqual(['Toán cao cấp', 'Vật lý 1']);
      expect(nguyCo[0].diemHienTai).toBe('4.20');
      expect(nguyCo[1].diemHienTai).toBe('4.80');
    });

    test('hỗ trợ tùy biến ngưỡng điểm cảnh báo', () => {
      const mockMonHocs = [
        {
          ten: 'Lập trình C++',
          diems: [{ diem: 6.2, trongSo: 100 }],
        },
      ];
      // Ngưỡng 6.5 -> môn 6.2 sẽ bị cảnh báo
      const nguyCo = canhBaoMonNguyCoService(mockMonHocs, 6.5);
      expect(nguyCo).toHaveLength(1);
      expect(nguyCo[0].ten).toBe('Lập trình C++');
    });
  });

  test('weighted GPA uses B+, A, and F as 3.5, 4.0, and 0.0', () => {
    const twoSubjects = tinhGPAService([
      { ten: 'B+', tinChi: 3, tongKetDiemChu: 'B+', diems: [] },
      { ten: 'A', tinChi: 2, tongKetDiemChu: 'A', diems: [] },
    ]);
    expect(twoSubjects.gpaHe4).toBe('3.70');

    const withFail = tinhGPAService([
      { ten: 'B+', tinChi: 3, tongKetDiemChu: 'B+', diems: [] },
      { ten: 'A', tinChi: 2, tongKetDiemChu: 'A', diems: [] },
      { ten: 'F', tinChi: 1, tongKetDiemChu: 'F', diems: [] },
    ]);
    expect(withFail.gpaHe4).toBe('3.08');
    expect(withFail.gpaEligibleCredits).toBe(6);
    expect(withFail.credits4).toBe(6);
    expect(withFail.credits10).toBe(0);
  });

  test('keeps each school-published grade scale for the nine-course GPA acceptance case', () => {
    const rows = [
      ['AI', 3, 5.8, 2, 'C'],
      ['Multimedia', 2, 6.8, 2.5, 'C+'],
      ['Mobile', 2, 6.5, 2.5, 'C+'],
      ['Mobile lab', 1, 9.2, 4, 'A'],
      ['IT law', 2, 8.3, 3.5, 'B+'],
      ['Graphic design', 2, 6.1, 2, 'C'],
      ['Graphic design lab', 1, 7.2, 3, 'B'],
      ['Political economics', 2, 9.6, 4, 'A'],
      ['Party history', 2, 8.8, 3.5, 'B+'],
    ].map(([ten, tinChi, tongKetDiem10, tongKetDiem4, tongKetDiemChu]) => ({
      ten, tinChi, tongKetDiem10, tongKetDiem4, tongKetDiemChu, nguonDiem: 'tong_ket', diems: [],
    }));

    const result = tinhGPAService(rows);
    expect(result.gpa).toBe('7.41');
    expect(result.gpaHe4).toBe('2.88');
    expect(result.credits10).toBe(17);
    expect(result.credits4).toBe(17);
  });

  describe('duDoanDiemService()', () => {
    test('tính đúng điểm cần đạt khi mục tiêu hoàn toàn khả thi', () => {
      // Đã có giữa kỳ: 8.0 với trọng số 30% -> tongDaBiet = 8.0 * 0.3 = 2.4
      // Trọng số còn lại là 70% (cuối kỳ)
      // Mục tiêu đạt môn là 7.0
      // Điểm cần đạt = (7.0 - 2.4) / 0.7 = 4.6 / 0.7 = 6.57
      const ketQua = duDoanDiemService(2.4, 70, 7.0);
      expect(ketQua.diemCanDat).toBe('6.57');
      expect(ketQua.khaThi).toBe(true);
    });

    test('báo không khả thi khi mục tiêu đòi hỏi điểm > 10.0', () => {
      // Đã có 2.0 ở 50% trọng số -> tongDaBiet = 1.0
      // Còn lại 50% trọng số
      // Mục tiêu 8.0 -> cần đạt (8.0 - 1.0) / 0.5 = 14.0 (> 10)
      const ketQua = duDoanDiemService(1.0, 50, 8.0);
      expect(ketQua.diemCanDat).toBe('14.00');
      expect(ketQua.khaThi).toBe(false);
    });
  });

  describe('tinhGPAService() với điểm tổng kết & loại trừ GPA', () => {
    test('ưu tiên điểm tổng kết và bỏ điểm thành phần chưa đủ trọng số khỏi GPA', () => {
      const res = tinhGPAService([
        { ten: 'Điểm cũ đủ trọng số', tinChi: 2, nguonDiem: 'thanh_phan', diems: [{ diem: 8, trongSo: 100 }] },
        { ten: 'Điểm cũ chưa đủ trọng số', tinChi: 20, nguonDiem: 'thanh_phan', diems: [{ diem: 10, trongSo: 30 }] },
        { ten: 'Có điểm tổng kết', tinChi: 3, nguonDiem: 'thanh_phan', tongKetDiem10: 6.5, diems: [{ diem: 10, trongSo: 100 }] },
      ], '8_level');

      expect(res.credits10).toBe(5);
      expect(res.gpaEligibleCredits).toBe(5);
      expect(res.gpa).toBe('7.10');
      expect(res.chiTiet[2].diem10).toBe(6.5);
    });

    test('tính riêng từng hệ 10/4, giữ đúng nguồn điểm và bỏ qua môn không tính GPA', () => {
      const monHocs = [
        { ten: 'Toán', tinChi: 10, nguonDiem: 'thanh_phan', diems: [{ diem: 8.0, trongSo: 100 }] },
        { ten: 'Lập trình', tinChi: 3, nguonDiem: 'tong_ket', tongKetDiem4: 3.0, diems: [] },
        { ten: 'Giáo dục thể chất', tinChi: 2, nguonDiem: 'tong_ket', tongKetDiemChu: 'P', tichLuy: true, tinhVaoGpa: false, diems: [] },
      ];
      const res = tinhGPAService(monHocs, '8_level');
      expect(res.credits10).toBe(10);
      expect(res.credits4).toBe(13);
      expect(res.gpaEligibleCredits).toBe(13);
      expect(res.gpa).toBe('8.00');
      // (3.5 * 10 + 3.0 * 3) / 13 = 44 / 13 = 3.38
      expect(res.gpaHe4).toBe('3.38');
    });
  });
});
