import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcSubjectAverage10,
  toGpa4,
  toLetterGrade,
  convertInputTo10,
  classifyGpa4,
  classifyGpa10,
  roundGpa,
  calcOverallGpa,
  validateCustomTiers,
  loadGradePrefs,
  saveGradePrefs,
  resolveSubjectGrade,
  validateSummaryInputs,
} from '../src/utils/gradeScale.js';

test('toGpa4 and toLetterGrade respect 8-level and 9-level university grading scales', () => {
  assert.equal(toGpa4(8.2, '8_level'), 3.5);
  assert.equal(toLetterGrade(8.2, '8_level'), 'B+');
  assert.equal(toGpa4(6.6, '8_level'), 2.5);
  assert.equal(toLetterGrade(6.6, '8_level'), 'C+');
  assert.equal(toGpa4(8.7, '9_level'), 3.7);
  assert.equal(toLetterGrade(9.1, '9_level'), 'A+');
  assert.equal(toGpa4(8.2, '5_level'), 3.0);
});

test('convertInputTo10 handles scale 10, scale 4, and letter grades consistently', () => {
  assert.equal(convertInputTo10('8.5', '10', '8_level'), 8.5);
  assert.equal(convertInputTo10('3.5', '4', '8_level'), 8);
  assert.equal(convertInputTo10('B+', 'letter', '8_level'), 8);
  assert.equal(convertInputTo10('A+', 'letter', '9_level'), 9);
  assert.equal(Number.isNaN(convertInputTo10('4.5', '4', '8_level')), true);
});

test('calcOverallGpa summarizes credits, GPA 10/4, passed, and risk subjects accurately', () => {
  const subjects = [
    { ten: 'Toán', tinChi: 3, diems: [{ diem: 8.5, trongSo: 100 }] },
    { ten: 'Lý', tinChi: 2, diems: [{ diem: 4.5, trongSo: 100 }] },
    { ten: 'Anh', tinChi: 2, diems: [] },
  ];
  const res = calcOverallGpa(subjects, '8_level');
  assert.equal(res.hasGrades, true);
  assert.equal(res.gradedCredits, 5);
  assert.equal(res.totalCredits, 7);
  assert.equal(res.gpa10, 6.9);
  // (4.0 * 3 + 1.0 * 2) / 5 = 14 / 5 = 2.8
  assert.equal(res.gpa4, 2.8);
  assert.equal(res.passedCount, 2);
  assert.equal(res.riskCount, 1);
  assert.equal(classifyGpa4(3.25), 'Giỏi');
  assert.equal(classifyGpa4(3.595), 'Xuất sắc');
  assert.equal(classifyGpa4(3.6), 'Xuất sắc');
  assert.equal(classifyGpa4(3.2), 'Giỏi');
  assert.equal(classifyGpa4(2.5), 'Khá');
  assert.equal(classifyGpa4(2.0), 'Trung bình');
  assert.equal(classifyGpa4(1.0), 'Yếu');
  assert.equal(classifyGpa4(0.99), 'Kém');
  assert.equal(classifyGpa10(8.995), 'Xuất sắc');
  assert.equal(classifyGpa10(9.0), 'Xuất sắc');
  assert.equal(classifyGpa10(8.0), 'Giỏi');
  assert.equal(classifyGpa10(7.0), 'Khá');
  assert.equal(classifyGpa10(5.0), 'Trung bình');
  assert.equal(classifyGpa10(4.0), 'Yếu');
  assert.equal(classifyGpa10(3.99), 'Kém');
  assert.equal(calcSubjectAverage10(subjects[0].diems).totalWeight, 100);
});

test('validateCustomTiers and custom university scale work with localStorage persistence', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  try {
    const bad = validateCustomTiers([{ letter: 'A', min10: 8.5, gpa4: 4.0 }]);
    assert.equal(bad.valid, false);

    const custom = validateCustomTiers([
      { letter: 'A', min10: 8.0, gpa4: 4.0 },
      { letter: 'B', min10: 6.5, gpa4: 3.0 },
      { letter: 'C', min10: 5.0, gpa4: 2.0 },
      { letter: 'F', min10: 0, gpa4: 0 },
    ]);
    assert.equal(custom.valid, true);

    saveGradePrefs({
      scaleId: 'custom',
      displayMode: 'both',
      inputScale: '10',
      customTiers: custom.tiers,
    });
    const loaded = loadGradePrefs();
    assert.equal(loaded.scaleId, 'custom');
    assert.equal(loaded.displayMode, '10');
    assert.equal(toGpa4(8.1, 'custom'), 4.0);
    assert.equal(toLetterGrade(8.1, 'custom'), 'A');
    assert.equal(toGpa4(4.5, 'custom'), 0);
  } finally {
    delete globalThis.localStorage;
  }
});

test('resolveSubjectGrade, validateSummaryInputs, and calcOverallGpa handle official summary grades', () => {
  assert.equal(validateSummaryInputs({ diem10: '', diem4: '', diemChu: '' }).valid, false);
  assert.equal(validateSummaryInputs({ diem10: '11', diem4: '', diemChu: '' }).valid, false);
  assert.equal(validateSummaryInputs({ diem10: '', diem4: '4.5', diemChu: '' }).valid, false);
  assert.equal(validateSummaryInputs({ diem10: '', diem4: '', diemChu: 'A+' }, '8_level').valid, false);
  assert.equal(validateSummaryInputs({ diem10: '5.6', diem4: '2', diemChu: 'c' }, '8_level').valid, true);

  const mixed = [
    { ten: 'CSDL', tinChi: 10, nguonDiem: 'thanh_phan', diems: [{ diem: 8.5, trongSo: 100 }] },
    { ten: 'Web', tinChi: 3, nguonDiem: 'tong_ket', tongKetDiem4: 3.0, diems: [] },
    { ten: 'TD', tinChi: 2, nguonDiem: 'tong_ket', tongKetDiemChu: 'P', tichLuy: true, tinhVaoGpa: false, diems: [] },
  ];
  const ov = calcOverallGpa(mixed, '8_level');
  assert.equal(ov.credits10, 10);
  assert.equal(ov.credits4, 13);
  assert.equal(ov.gpaEligibleCredits, 13);
  assert.equal(ov.accumulatedCredits, 15);
  assert.equal(ov.gpa10, 8.5);
  // (4.0 * 10 + 3.0 * 3) / 13 = 49 / 13 = 3.77
  assert.equal(ov.gpa4, 3.77);

  const only4 = resolveSubjectGrade(mixed[1], '8_level');
  assert.equal(only4.diem10, null);
  assert.equal(only4.source10, 'missing');
  assert.equal(only4.diem4, 3.0);

  const legacyOnly = [
    { ten: 'Điểm cũ đủ trọng số', tinChi: 2, nguonDiem: 'thanh_phan', diems: [{ diem: 8, trongSo: 100 }] },
    { ten: 'Điểm cũ chưa đủ trọng số', tinChi: 20, nguonDiem: 'thanh_phan', diems: [{ diem: 10, trongSo: 30 }] },
    { ten: 'Có điểm tổng kết', tinChi: 3, nguonDiem: 'thanh_phan', tongKetDiem10: 6.5, diems: [{ diem: 10, trongSo: 100 }] },
  ];
  const legacyOverview = calcOverallGpa(legacyOnly, '8_level');
  assert.equal(legacyOverview.gradedCredits, 5);
  assert.equal(legacyOverview.gpa10, 7.1);
  assert.equal(resolveSubjectGrade(legacyOnly[2], '8_level').diem10, 6.5);
});

test('grade preferences stay isolated per account in localStorage', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
  };
  try {
    store.set('user', JSON.stringify({ id: 101 }));
    saveGradePrefs({ scaleId: '9_level', displayMode: '4', inputScale: '10', customTiers: validateCustomTiers([{ letter: 'A', min10: 8.5, gpa4: 4 }, { letter: 'F', min10: 0, gpa4: 0 }]).tiers });
    assert.equal(loadGradePrefs().scaleId, '9_level');
    assert.equal(loadGradePrefs().displayMode, '4');

    store.set('user', JSON.stringify({ id: 202 }));
    assert.equal(loadGradePrefs().scaleId, '8_level');
    assert.equal(loadGradePrefs().displayMode, '10');
  } finally {
    delete globalThis.localStorage;
  }
});

test('calcOverallGpa rounds half-cent IEEE-754 boundary (7.02*1 + 9.39*5)/6 = 8.995 to 9.00 Xuất sắc without premature rounding', () => {
  const boundarySubjects = [
    { ten: 'Môn 1', tinChi: 1, nguonDiem: 'tong_ket', tongKetDiem10: 7.02, diems: [] },
    { ten: 'Môn 2', tinChi: 5, nguonDiem: 'tong_ket', tongKetDiem10: 9.39, diems: [] },
  ];
  const boundaryOverview = calcOverallGpa(boundarySubjects, '8_level');
  assert.equal(boundaryOverview.gpa10, 9.0);
  assert.equal(classifyGpa10(boundaryOverview.gpa10), 'Xuất sắc');

  // Below half-cent must stay at 8.99 -> Giỏi (must not round up prematurely)
  const belowBoundarySubjects = [
    { ten: 'Môn 1', tinChi: 1, nguonDiem: 'tong_ket', tongKetDiem10: 7.01, diems: [] },
    { ten: 'Môn 2', tinChi: 5, nguonDiem: 'tong_ket', tongKetDiem10: 9.39, diems: [] },
  ];
  const belowOverview = calcOverallGpa(belowBoundarySubjects, '8_level');
  assert.equal(belowOverview.gpa10, 8.99);
  assert.equal(classifyGpa10(belowOverview.gpa10), 'Giỏi');
  assert.equal(roundGpa(8.9949), 8.99);
  assert.equal(classifyGpa10(8.9949), 'Giỏi');

  // Scale 4 half-cent boundary: (3.59*1 + 3.60*1)/2 = 3.595 -> 3.60 Xuất sắc vs 3.5949 -> 3.59 Giỏi
  const scale4Boundary = [
    { ten: 'Môn A', tinChi: 1, nguonDiem: 'tong_ket', tongKetDiem4: 3.59, diems: [] },
    { ten: 'Môn B', tinChi: 1, nguonDiem: 'tong_ket', tongKetDiem4: 3.60, diems: [] },
  ];
  const ov4 = calcOverallGpa(scale4Boundary, '8_level');
  assert.equal(ov4.gpa4, 3.6);
  assert.equal(classifyGpa4(ov4.gpa4), 'Xuất sắc');
  assert.equal(roundGpa(3.5949), 3.59);
  assert.equal(classifyGpa4(3.5949), 'Giỏi');
});
