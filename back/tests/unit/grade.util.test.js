const { tinhDiemMon, quyDoiHe4, quyDoiDiemChu, convertInputToScale10, resolveSubjectGrade } = require('../../src/utils/grade.util');

describe('Grade Util Tests', () => {
  describe('tinhDiemMon()', () => {
    test('trả về 0 khi không có cột điểm nào', () => {
      expect(tinhDiemMon([])).toEqual({ diemTrungBinh: 0, tongTrongSo: 0 });
      expect(tinhDiemMon(null)).toEqual({ diemTrungBinh: 0, tongTrongSo: 0 });
    });

    test('tính đúng điểm trung bình khi đủ 100% trọng số', () => {
      const diems = [
        { diem: 8, trongSo: 30 },
        { diem: 9, trongSo: 70 },
      ];
      const ketQua = tinhDiemMon(diems);
      expect(ketQua.tongTrongSo).toBe(100);
      expect(ketQua.diemTrungBinh).toBe(8.7);
    });

    test('chuẩn hóa chính xác khi môn học mới chấm một phần trọng số (tránh tụt GPA dở dang)', () => {
      // Chỉ mới có điểm chuyên cần 10% và giữa kỳ 20%
      const diems = [
        { diem: 9, trongSo: 10 },
        { diem: 8, trongSo: 20 },
      ];
      const ketQua = tinhDiemMon(diems);
      // (9*10 + 8*20) / (10 + 20) = 250 / 30 = 8.33
      expect(ketQua.tongTrongSo).toBe(30);
      expect(ketQua.diemTrungBinh).toBe(8.33);
    });
  });

  describe('quyDoiHe4() 5_level', () => {
    test('quy đổi điểm xuất sắc/giỏi (>= 8.5 -> 4.0)', () => {
      expect(quyDoiHe4(10, '5_level')).toBe(4.0);
      expect(quyDoiHe4(8.5, '5_level')).toBe(4.0);
    });

    test('quy đổi điểm khá (7.0 - 8.4 -> 3.0)', () => {
      expect(quyDoiHe4(8.4, '5_level')).toBe(3.0);
      expect(quyDoiHe4(7.0, '5_level')).toBe(3.0);
    });

    test('quy đổi điểm trung bình khá (5.5 - 6.9 -> 2.0)', () => {
      expect(quyDoiHe4(6.9, '5_level')).toBe(2.0);
      expect(quyDoiHe4(5.5, '5_level')).toBe(2.0);
    });

    test('quy đổi điểm trung bình (4.0 - 5.4 -> 1.0)', () => {
      expect(quyDoiHe4(5.4, '5_level')).toBe(1.0);
      expect(quyDoiHe4(4.0, '5_level')).toBe(1.0);
    });

    test('quy đổi điểm liệt / rớt môn (< 4.0 -> 0.0)', () => {
      expect(quyDoiHe4(3.9, '5_level')).toBe(0);
      expect(quyDoiHe4(0, '5_level')).toBe(0);
    });
  });

  describe('8-level / 9-level scales & input conversion', () => {
    test('quy đổi đúng chuẩn 8 bậc (có B+, C+, D+) và điểm chữ', () => {
      expect(quyDoiHe4(8.2, '8_level')).toBe(3.5);
      expect(quyDoiDiemChu(8.2, '8_level')).toBe('B+');
      expect(quyDoiHe4(6.7, '8_level')).toBe(2.5);
      expect(quyDoiDiemChu(6.7, '8_level')).toBe('C+');
      expect(quyDoiHe4(5.1, '8_level')).toBe(1.5);
      expect(quyDoiDiemChu(5.1, '8_level')).toBe('D+');
      expect(quyDoiHe4(8.7, '9_level')).toBe(4.0);
      expect(quyDoiDiemChu(8.5, '9_level')).toBe('A');
      expect(quyDoiDiemChu(8.499, '9_level')).toBe('B+');
      expect(quyDoiHe4(8.499, '9_level')).toBe(3.5);
      expect(quyDoiDiemChu(9.2, '9_level')).toBe('A+');
    });

    test('convertInputToScale10 giữ nguyên điểm hệ 10 và không đoán ngược điểm hệ 4/chữ', () => {
      expect(convertInputToScale10({ value: '8.499', inputScale: '10' })).toBe(8.499);
      expect(Number.isNaN(convertInputToScale10({ value: '3.5', inputScale: '4', gradeScale: '8_level' }))).toBe(true);
      expect(Number.isNaN(convertInputToScale10({ value: 'B+', inputScale: 'letter', gradeScale: '8_level' }))).toBe(true);
      expect(Number.isNaN(convertInputToScale10({ value: 'A+', inputScale: 'letter', gradeScale: '9_level' }))).toBe(true);
      expect(Number.isNaN(convertInputToScale10({ value: '4.5', inputScale: '4' }))).toBe(true);
    });
  });

  test('LifeHub default grade boundaries map to the requested nine-letter table', () => {
    const expected = [
      [0, 'F', 0], [4, 'D', 1], [5, 'D+', 1.5], [5.5, 'C', 2],
      [6.5, 'C+', 2.5], [7, 'B', 3], [8, 'B+', 3.5],
      [8.5, 'A', 4], [9, 'A+', 4], [10, 'A+', 4],
    ];
    for (const [score, letter, gpa4] of expected) {
      expect(quyDoiDiemChu(score)).toBe(letter);
      expect(quyDoiHe4(score)).toBe(gpa4);
    }
  });

  describe('resolveSubjectGrade()', () => {
    test('giữ nguyên cả 3 cột công bố mà không so chéo với thang quy đổi đã chọn', () => {
      const mon = {
        ten: 'Nguyên lý hệ điều hành',
        tinChi: 2,
        nguonDiem: 'tong_ket',
        tongKetDiem10: 5.6,
        tongKetDiem4: 2.0,
        tongKetDiemChu: 'C',
        diems: [],
      };
      const r8 = resolveSubjectGrade(mon, '8_level');
      expect(r8.sourceMode).toBe('tong_ket');
      expect(r8.diem10).toBe(5.6);
      expect(r8.diem4).toBe(2.0);
      expect(r8.diemChu).toBe('C');
      expect(r8.conflicts).toEqual([]);

      const customTiers = [
        { min10: 8.5, gpa4: 4.0, letter: 'A' },
        { min10: 6.0, gpa4: 3.0, letter: 'B' },
        { min10: 0, gpa4: 0, letter: 'F' },
      ];
      const rCustom = resolveSubjectGrade(mon, 'custom', customTiers);
      expect(rCustom.off10).toBe(5.6);
      expect(rCustom.off4).toBe(2.0);
      expect(rCustom.offLetter).toBe('C');
      expect(rCustom.conflicts).toEqual([]);

      const universityGrades = resolveSubjectGrade({
        nguonDiem: 'tong_ket', tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+', diems: [],
      }, 'custom', customTiers);
      expect(universityGrades.off10).toBe(8.8);
      expect(universityGrades.off4).toBe(3.5);
      expect(universityGrades.offLetter).toBe('B+');
      expect(universityGrades.conflicts).toEqual([]);
    });

    test('không suy đoán ngược hệ 10 khi chỉ nhập hệ 4 hoặc chữ; báo chữ chưa có ánh xạ', () => {
      const only4 = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiem4: 3.0 }, '8_level');
      expect(only4.diem10).toBeNull();
      expect(only4.source10).toBe('missing');
      expect(only4.diem4).toBe(3.0);

      const unmapped = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiemChu: 'A+' }, '8_level');
      expect(unmapped.diem4).toBeNull();
      expect(unmapped.unmappedLetter).toBe(true);
    });

    test('phân loại trước khi làm tròn và giữ chính xác điểm hệ 10 có phần lẻ', () => {
      const below = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiem10: 8.499, diems: [] });
      expect(below.off10).toBe(8.499);
      expect(below.diemChu).toBe('B+');
      expect(below.diem4).toBe(3.5);
      const boundary = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiem10: 8.5, diems: [] });
      expect(boundary.diemChu).toBe('A');
      expect(boundary.diem4).toBe(4.0);
      const ambiguous = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiem4: 4.0, diems: [] });
      expect(ambiguous.diemChu).toBeNull();
      expect(ambiguous.diem10).toBeNull();
    });

    test('giữ hệ 4 không nằm trong bảng làm điểm gốc và chỉ suy ra chữ khi khớp chính xác', () => {
      const exactTier = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiem4: 3.5, diems: [] });
      expect(exactTier.diem4).toBe(3.5);
      expect(exactTier.diemChu).toBe('B+');
      expect(exactTier.diem10).toBeNull();

      const arbitrary = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiem4: 3.7, diems: [] });
      expect(arbitrary.diem4).toBe(3.7);
      expect(arbitrary.diemChu).toBeNull();
      expect(arbitrary.diem10).toBeNull();

      const almostTier = resolveSubjectGrade({ nguonDiem: 'tong_ket', tongKetDiem4: 3.5001, diems: [] });
      expect(almostTier.diem4).toBe(3.5001);
      expect(almostTier.diemChu).toBeNull();
      expect(almostTier.diem10).toBeNull();
    });
  });
});
