/**
 * Quy đổi, tính toán điểm theo các quy chuẩn thang điểm đại học (10 / 4 / chữ)
 */

const GRADE_SCALE_PRESETS = {
  '8_level': {
    id: '8_level',
    label: 'Chuẩn 8 bậc (A, B+, B, C+, C, D+, D, F)',
    tiers: [
      { min10: 8.5, max10: 10.0, gpa4: 4.0, letter: 'A', mid10: 9.0 },
      { min10: 8.0, max10: 8.49, gpa4: 3.5, letter: 'B+', mid10: 8.2 },
      { min10: 7.0, max10: 7.99, gpa4: 3.0, letter: 'B', mid10: 7.4 },
      { min10: 6.5, max10: 6.99, gpa4: 2.5, letter: 'C+', mid10: 6.7 },
      { min10: 5.5, max10: 6.49, gpa4: 2.0, letter: 'C', mid10: 5.9 },
      { min10: 5.0, max10: 5.49, gpa4: 1.5, letter: 'D+', mid10: 5.2 },
      { min10: 4.0, max10: 4.99, gpa4: 1.0, letter: 'D', mid10: 4.4 },
      { min10: 0.0, max10: 3.99, gpa4: 0.0, letter: 'F', mid10: 2.0 },
    ],
  },
  '9_level': {
    id: '9_level',
    label: 'Chuẩn 9 bậc (có A+)',
    tiers: [
      { min10: 9.0, max10: 10.0, gpa4: 4.0, letter: 'A+', mid10: 9.5 },
      { min10: 8.5, max10: 8.99, gpa4: 3.7, letter: 'A', mid10: 8.7 },
      { min10: 8.0, max10: 8.49, gpa4: 3.5, letter: 'B+', mid10: 8.2 },
      { min10: 7.0, max10: 7.99, gpa4: 3.0, letter: 'B', mid10: 7.4 },
      { min10: 6.5, max10: 6.99, gpa4: 2.5, letter: 'C+', mid10: 6.7 },
      { min10: 5.5, max10: 6.49, gpa4: 2.0, letter: 'C', mid10: 5.9 },
      { min10: 5.0, max10: 5.49, gpa4: 1.5, letter: 'D+', mid10: 5.2 },
      { min10: 4.0, max10: 4.99, gpa4: 1.0, letter: 'D', mid10: 4.4 },
      { min10: 0.0, max10: 3.99, gpa4: 0.0, letter: 'F', mid10: 2.0 },
    ],
  },
  '5_level': {
    id: '5_level',
    label: 'Chuẩn 5 bậc cơ bản (A, B, C, D, F)',
    tiers: [
      { min10: 8.5, max10: 10.0, gpa4: 4.0, letter: 'A', mid10: 9.0 },
      { min10: 7.0, max10: 8.49, gpa4: 3.0, letter: 'B', mid10: 7.7 },
      { min10: 5.5, max10: 6.99, gpa4: 2.0, letter: 'C', mid10: 6.2 },
      { min10: 4.0, max10: 5.49, gpa4: 1.0, letter: 'D', mid10: 4.7 },
      { min10: 0.0, max10: 3.99, gpa4: 0.0, letter: 'F', mid10: 2.0 },
    ],
  },
};

function getScaleTiers(scaleId = '5_level') {
  return (GRADE_SCALE_PRESETS[scaleId] || GRADE_SCALE_PRESETS['5_level']).tiers;
}

/**
 * Tính điểm trung bình một môn học từ danh sách các điểm
 * @param {Array} diems - Mảng các { diem, trongSo }
 * @returns {{ diemTrungBinh: number, tongTrongSo: number }}
 */
function tinhDiemMon(diems) {
  if (!diems || diems.length === 0) return { diemTrungBinh: 0, tongTrongSo: 0 };
  const tongTrongSo = diems.reduce((sum, d) => sum + d.trongSo, 0);
  if (tongTrongSo === 0) return { diemTrungBinh: 0, tongTrongSo: 0 };
  const tongDiemCoTrongSo = diems.reduce((sum, d) => sum + d.diem * d.trongSo, 0);
  const diemTrungBinh = Math.round((tongDiemCoTrongSo / tongTrongSo) * 100) / 100;
  return { diemTrungBinh, tongTrongSo };
}

/**
 * Quy đổi điểm hệ 10 sang hệ 4 (mặc định 8 bậc, hỗ trợ truyền scaleId)
 */
function quyDoiHe4(diem10, scaleId = '8_level') {
  const num = Number(diem10);
  if (!Number.isFinite(num) || num < 0) return 0;
  const tiers = getScaleTiers(scaleId);
  const matched = tiers.find((tier) => num >= tier.min10);
  return matched ? matched.gpa4 : 0;
}

function quyDoiDiemChu(diem10, scaleId = '8_level') {
  const num = Number(diem10);
  if (!Number.isFinite(num) || num < 0) return 'F';
  const tiers = getScaleTiers(scaleId);
  const matched = tiers.find((tier) => num >= tier.min10);
  return matched ? matched.letter : 'F';
}

/**
 * Quy đổi đầu vào (thang 10, thang 4, hoặc điểm chữ) về điểm hệ 10 chuẩn (0..10)
 */
function convertInputToScale10({ value, inputScale = '10', gradeScale = '8_level' }) {
  if (inputScale === 'letter') {
    const cleanLetter = String(value || '').trim().toUpperCase();
    const tiers = getScaleTiers(gradeScale);
    const found = tiers.find((t) => t.letter === cleanLetter)
      || Object.values(GRADE_SCALE_PRESETS).flatMap((p) => p.tiers).find((t) => t.letter === cleanLetter);
    return found ? found.min10 : NaN;
  }

  const num = Number(String(value ?? '').replace(',', '.').trim());
  if (!Number.isFinite(num)) return NaN;

  if (inputScale === '4') {
    if (num < 0 || num > 4) return NaN;
    if (num === 0) return 0;
    const tiers = getScaleTiers(gradeScale).filter((t) => t.gpa4 > 0).sort((a, b) => a.gpa4 - b.gpa4);
    if (num >= tiers[tiers.length - 1].gpa4) return tiers[tiers.length - 1].min10;
    for (let i = 0; i < tiers.length; i++) {
      if (num <= tiers[i].gpa4) {
        if (i === 0) {
          return Math.round(((num / tiers[0].gpa4) * tiers[0].min10) * 100) / 100;
        }
        const prev = tiers[i - 1];
        const curr = tiers[i];
        const ratio = (num - prev.gpa4) / (curr.gpa4 - prev.gpa4);
        return Math.round((prev.min10 + ratio * (curr.min10 - prev.min10)) * 100) / 100;
      }
    }
    return Math.round((num * 2.5) * 100) / 100;
  }

  if (num < 0 || num > 10) return NaN;
  return Math.round(num * 100) / 100;
}

function findTierBy10(diem10, tiers) {
  return tiers.find((tier) => diem10 >= tier.min10) || tiers[tiers.length - 1];
}

function findLetterBy4(diem4, tiers) {
  const num = Number(diem4);
  if (!Number.isFinite(num)) return null;
  const matches = tiers.filter((t) => Math.abs(t.gpa4 - num) < 0.01);
  if (matches.length === 1) return matches[0].letter;
  if (Math.abs(num) < 0.01) return 'F';
  return null;
}

/**
 * Hợp nhất và phân giải nguồn điểm (Thành phần vs Trường công bố) cho 1 môn học.
 * Giữ nguyên điểm gốc trường công bố, không suy đoán ngược hệ 10 từ hệ 4/chữ.
 */
function resolveSubjectGrade(mon, scaleId = '8_level', customTiersOverride = null) {
  const tiers = Array.isArray(customTiersOverride) && customTiersOverride.length >= 2
    ? customTiersOverride
    : getScaleTiers(scaleId);
  const { diemTrungBinh: compAvg, tongTrongSo: totalWeight } = tinhDiemMon(mon?.diems);
  const hasComponents = totalWeight > 0;
  const compComplete = Math.abs(totalWeight - 100) < 1e-8;
  const comp10 = hasComponents ? compAvg : null;

  const raw10 = mon?.tongKetDiem10;
  const hasOfficial10 = raw10 !== null && raw10 !== undefined && raw10 !== '' && Number.isFinite(Number(raw10));
  const off10 = hasOfficial10 ? Math.round(Number(raw10) * 100) / 100 : null;

  const raw4 = mon?.tongKetDiem4;
  const hasOfficial4 = raw4 !== null && raw4 !== undefined && raw4 !== '' && Number.isFinite(Number(raw4));
  const off4 = hasOfficial4 ? Math.round(Number(raw4) * 100) / 100 : null;

  const cleanLetter = typeof mon?.tongKetDiemChu === 'string' && mon.tongKetDiemChu.trim()
    ? mon.tongKetDiemChu.trim().toUpperCase()
    : null;
  const hasOfficialAny = hasOfficial10 || hasOfficial4 || Boolean(cleanLetter);

  let sourceMode = 'none';
  if (mon?.nguonDiem === 'tong_ket' && hasOfficialAny) sourceMode = 'tong_ket';
  else if (hasComponents && mon?.nguonDiem !== 'tong_ket') sourceMode = 'thanh_phan';
  else if (hasOfficialAny) sourceMode = 'tong_ket';
  else if (hasComponents) sourceMode = 'thanh_phan';

  const findLetterTier = (letter) => tiers.find((t) => String(t.letter).toUpperCase() === letter) || null;
  const isSpecialPass = cleanLetter === 'P' || cleanLetter === 'M';

  let diem10 = null;
  let diem4 = null;
  let diemChu = null;
  let source10 = 'missing';
  let source4 = 'missing';
  let sourceLetter = 'missing';
  const conflicts = [];

  if (sourceMode === 'tong_ket') {
    diem10 = off10;
    source10 = hasOfficial10 ? 'official' : 'missing';

    if (hasOfficial4) {
      diem4 = off4;
      source4 = 'official';
    } else if (hasOfficial10) {
      diem4 = findTierBy10(off10, tiers).gpa4;
      source4 = 'converted';
    } else if (cleanLetter) {
      if (isSpecialPass) {
        diem4 = null;
        source4 = 'pass_fail';
      } else {
        const matched = findLetterTier(cleanLetter);
        if (matched) {
          diem4 = matched.gpa4;
          source4 = 'converted';
        } else {
          diem4 = null;
          source4 = 'unmapped_letter';
        }
      }
    }

    if (cleanLetter) {
      diemChu = cleanLetter;
      sourceLetter = 'official';
    } else if (hasOfficial10) {
      diemChu = findTierBy10(off10, tiers).letter;
      sourceLetter = 'converted';
    } else if (hasOfficial4) {
      const inferredLetter = findLetterBy4(off4, tiers);
      diemChu = inferredLetter;
      sourceLetter = inferredLetter ? 'converted' : 'missing';
    }

    if (hasOfficial10 && hasOfficial4) {
      const expected4 = findTierBy10(off10, tiers).gpa4;
      if (Math.abs(expected4 - off4) > 0.05) {
        conflicts.push(`Hệ 4 trường công bố (${off4}) khác mức quy đổi từ ${off10}/10 (${expected4}).`);
      }
    }
    if (hasOfficial10 && cleanLetter && !isSpecialPass) {
      const expectedLetter = findTierBy10(off10, tiers).letter;
      if (expectedLetter !== cleanLetter) {
        conflicts.push(`Điểm chữ công bố (${cleanLetter}) khác mức quy đổi (${expectedLetter}).`);
      }
    }
    if (!hasOfficial10 && hasOfficial4 && cleanLetter && !isSpecialPass) {
      const matched = findLetterTier(cleanLetter);
      if (!matched) {
        conflicts.push(`Điểm chữ (${cleanLetter}) chưa có ánh xạ trong bảng quy đổi hiện tại.`);
      } else if (Math.abs(matched.gpa4 - off4) > 0.05) {
        conflicts.push(`Điểm chữ (${cleanLetter}) và hệ 4 (${off4}) khác với bảng quy đổi hiện tại.`);
      }
    }
    if (!hasOfficial4 && cleanLetter && !isSpecialPass && !findLetterTier(cleanLetter)) {
      conflicts.push(`Điểm chữ (${cleanLetter}) chưa có ánh xạ trong bảng quy đổi hiện tại.`);
    }
  } else if (sourceMode === 'thanh_phan') {
    diem10 = comp10;
    source10 = 'component';
    const tier = findTierBy10(comp10, tiers);
    diem4 = tier.gpa4;
    source4 = 'converted';
    diemChu = tier.letter;
    sourceLetter = 'converted';

    if (hasOfficialAny) {
      if (hasOfficial10 && Math.abs(off10 - comp10) > 0.05) {
        conflicts.push(`Điểm thành phần tạm tính (${comp10}/10) khác kết quả công bố (${off10}/10).`);
      } else if (hasOfficial4 && Math.abs(off4 - diem4) > 0.05) {
        conflicts.push(`Hệ 4 tạm tính (${diem4}) khác hệ 4 công bố (${off4}).`);
      }
    }
  }

  const passingTier = tiers.filter((t) => t.gpa4 > 0).sort((a, b) => a.min10 - b.min10)[0];
  const minPass10 = passingTier ? passingTier.min10 : 4.0;

  let quaMon = null;
  if (sourceMode !== 'none') {
    if (sourceMode === 'tong_ket' && isSpecialPass) quaMon = true;
    else if (diem4 !== null) quaMon = diem4 > 0;
    else if (diem10 !== null) quaMon = diem10 >= minPass10;
  }

  const includedInGpa = mon?.tinhVaoGpa !== false && !(sourceMode === 'tong_ket' && isSpecialPass);
  let tichLuy = null;
  if (mon?.tichLuy === true || mon?.tichLuy === false) {
    tichLuy = mon.tichLuy;
  } else if (sourceMode === 'tong_ket' || (sourceMode === 'thanh_phan' && compComplete)) {
    tichLuy = quaMon === true;
  }

  return {
    sourceMode,
    hasComponents,
    compComplete,
    comp10,
    totalWeight,
    hasOfficialAny,
    off10,
    off4,
    offLetter: cleanLetter,
    diem10,
    diem4,
    diemChu,
    source10,
    source4,
    sourceLetter,
    unmappedLetter: source4 === 'unmapped_letter',
    isSpecialPass,
    quaMon,
    tichLuy,
    includedInGpa,
    conflicts,
  };
}

module.exports = {
  GRADE_SCALE_PRESETS,
  tinhDiemMon,
  quyDoiHe4,
  quyDoiDiemChu,
  convertInputToScale10,
  resolveSubjectGrade,
};
