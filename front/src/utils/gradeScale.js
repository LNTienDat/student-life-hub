export const GRADE_SCALE_PRESETS = {
  '8_level': {
    id: '8_level',
    shortLabel: '8 bậc (A, B+, B, C+, C, D+, D, F)',
    label: 'Chuẩn 8 bậc BGD (có B+, C+, D+)',
    tiers: [
      { min10: 8.5, gpa4: 4.0, letter: 'A' },
      { min10: 8.0, gpa4: 3.5, letter: 'B+' },
      { min10: 7.0, gpa4: 3.0, letter: 'B' },
      { min10: 6.5, gpa4: 2.5, letter: 'C+' },
      { min10: 5.5, gpa4: 2.0, letter: 'C' },
      { min10: 5.0, gpa4: 1.5, letter: 'D+' },
      { min10: 4.0, gpa4: 1.0, letter: 'D' },
      { min10: 0.0, gpa4: 0.0, letter: 'F' },
    ],
  },
  '9_level': {
    id: '9_level',
    shortLabel: '9 bậc (có A+ & A)',
    label: 'Chuẩn 9 bậc (A+ = 4.0, A = 3.7)',
    tiers: [
      { min10: 9.0, gpa4: 4.0, letter: 'A+' },
      { min10: 8.5, gpa4: 3.7, letter: 'A' },
      { min10: 8.0, gpa4: 3.5, letter: 'B+' },
      { min10: 7.0, gpa4: 3.0, letter: 'B' },
      { min10: 6.5, gpa4: 2.5, letter: 'C+' },
      { min10: 5.5, gpa4: 2.0, letter: 'C' },
      { min10: 5.0, gpa4: 1.5, letter: 'D+' },
      { min10: 4.0, gpa4: 1.0, letter: 'D' },
      { min10: 0.0, gpa4: 0.0, letter: 'F' },
    ],
  },
  '5_level': {
    id: '5_level',
    shortLabel: '5 bậc cơ bản (A, B, C, D, F)',
    label: 'Chuẩn 5 bậc (A, B, C, D, F)',
    tiers: [
      { min10: 8.5, gpa4: 4.0, letter: 'A' },
      { min10: 7.0, gpa4: 3.0, letter: 'B' },
      { min10: 5.5, gpa4: 2.0, letter: 'C' },
      { min10: 4.0, gpa4: 1.0, letter: 'D' },
      { min10: 0.0, gpa4: 0.0, letter: 'F' },
    ],
  },
};

export const LETTER_GRADE_OPTIONS = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F'];
export const SUMMARY_LETTER_OPTIONS = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D+', 'D', 'F', 'P', 'M'];
const VALID_LETTER_PATTERN = /^[A-Z][+-]?$/;

const PREFS_KEY = 'slh:grade-prefs';

function resolvePrefsUserId(userId) {
  if (userId !== undefined && userId !== null && userId !== '') return String(userId);
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id != null) return String(parsed.id);
    }
  } catch { /* ignore */ }
  return '';
}

function getPrefsKey(userId) {
  const uid = resolvePrefsUserId(userId);
  return uid ? `${PREFS_KEY}:v1:${uid}` : PREFS_KEY;
}

export function clonePresetTiers(scaleId = '8_level') {
  const src = GRADE_SCALE_PRESETS[scaleId] || GRADE_SCALE_PRESETS['8_level'];
  return src.tiers.map((t) => ({ ...t }));
}

export function validateCustomTiers(tiers) {
  if (!Array.isArray(tiers) || tiers.length < 2) {
    return { valid: false, error: 'Cần ít nhất 2 bậc điểm (bao gồm bậc 0.0).' };
  }
  const normalized = [];
  const seenLetters = new Set();
  const seenMins = new Set();

  for (const row of tiers) {
    const letter = String(row?.letter || '').trim().toUpperCase().slice(0, 4);
    const min10 = Number(String(row?.min10 ?? '').replace(',', '.'));
    const gpa4 = Number(String(row?.gpa4 ?? '').replace(',', '.'));
    if (!letter) return { valid: false, error: 'Tên điểm chữ không được để trống.' };
    if (!Number.isFinite(min10) || min10 < 0 || min10 > 10) {
      return { valid: false, error: 'Ngưỡng thang 10 phải nằm trong khoảng 0 đến 10.' };
    }
    if (!Number.isFinite(gpa4) || gpa4 < 0 || gpa4 > 4) {
      return { valid: false, error: 'Điểm hệ 4 phải nằm trong khoảng 0 đến 4.' };
    }
    const rMin = Math.round(min10 * 100) / 100;
    const rGpa = Math.round(gpa4 * 100) / 100;
    if (seenLetters.has(letter)) return { valid: false, error: `Điểm chữ "${letter}" bị trùng.` };
    if (seenMins.has(rMin)) return { valid: false, error: `Ngưỡng ${rMin} bị trùng.` };
    seenLetters.add(letter);
    seenMins.add(rMin);
    normalized.push({ min10: rMin, gpa4: rGpa, letter });
  }

  normalized.sort((a, b) => b.min10 - a.min10);
  if (normalized[normalized.length - 1].min10 !== 0) {
    return { valid: false, error: 'Phải có bậc thấp nhất bắt đầu từ 0 (ví dụ F = 0).' };
  }
  for (let i = 0; i < normalized.length - 1; i++) {
    if (normalized[i].gpa4 < normalized[i + 1].gpa4) {
      return { valid: false, error: 'Điểm hệ 4 cần giảm dần theo ngưỡng điểm thang 10.' };
    }
  }
  return { valid: true, tiers: normalized };
}

export function loadGradePrefs(userId) {
  const fallback = {
    scaleId: '8_level',
    displayMode: '10',
    inputScale: '10',
    customTiers: clonePresetTiers('8_level'),
  };
  try {
    const key = getPrefsKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const scaleValid = parsed?.scaleId === 'custom' || Boolean(GRADE_SCALE_PRESETS[parsed?.scaleId]);
    const customCheck = validateCustomTiers(parsed?.customTiers);
    return {
      scaleId: scaleValid ? parsed.scaleId : '8_level',
      displayMode: parsed?.displayMode === '4' ? '4' : '10',
      inputScale: ['10', '4', 'letter'].includes(parsed?.inputScale) ? parsed.inputScale : '10',
      customTiers: customCheck.valid ? customCheck.tiers : fallback.customTiers,
    };
  } catch {
    return fallback;
  }
}

export function saveGradePrefs(prefs, userId) {
  try {
    localStorage.setItem(getPrefsKey(userId), JSON.stringify(prefs));
  } catch { /* Optional preference */ }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event('slh:grade-prefs'));
  }
}

export function getScaleLabel(scaleId = '8_level') {
  if (scaleId === 'custom') return 'Tùy chỉnh theo trường';
  return (GRADE_SCALE_PRESETS[scaleId] || GRADE_SCALE_PRESETS['8_level']).shortLabel;
}

export function getScaleTiers(scaleId = '8_level', customTiersOverride = null) {
  if (scaleId === 'custom') {
    const candidate = customTiersOverride || loadGradePrefs().customTiers;
    const check = validateCustomTiers(candidate);
    return check.valid ? check.tiers : GRADE_SCALE_PRESETS['8_level'].tiers;
  }
  return (GRADE_SCALE_PRESETS[scaleId] || GRADE_SCALE_PRESETS['8_level']).tiers;
}

export function calcSubjectAverage10(diems) {
  if (!Array.isArray(diems) || !diems.length) return { diem10: null, totalWeight: 0 };
  let weightedSum = 0;
  let totalWeight = 0;
  for (const d of diems) {
    const score = Number(d.diem);
    const weight = Number(d.trongSo);
    if (!Number.isFinite(score) || !Number.isFinite(weight) || weight <= 0) continue;
    weightedSum += score * weight;
    totalWeight += weight;
  }
  if (totalWeight <= 0) return { diem10: null, totalWeight: 0 };
  return {
    diem10: roundGpa(weightedSum / totalWeight),
    totalWeight: roundGpa(totalWeight),
  };
}

export function toGpa4(diem10, scaleId = '8_level', customTiersOverride = null) {
  const num = Number(diem10);
  if (!Number.isFinite(num) || num < 0) return 0;
  const tiers = getScaleTiers(scaleId, customTiersOverride);
  const found = tiers.find((t) => num >= t.min10);
  return found ? found.gpa4 : 0;
}

export function toLetterGrade(diem10, scaleId = '8_level', customTiersOverride = null) {
  const num = Number(diem10);
  if (!Number.isFinite(num) || num < 0) return 'F';
  const tiers = getScaleTiers(scaleId, customTiersOverride);
  const found = tiers.find((t) => num >= t.min10);
  return found ? found.letter : 'F';
}

export function convertInputTo10(value, inputScale = '10', scaleId = '8_level', customTiersOverride = null) {
  if (inputScale === 'letter') {
    const upper = String(value ?? '').trim().toUpperCase();
    const tiers = getScaleTiers(scaleId, customTiersOverride);
    const found = tiers.find((t) => t.letter === upper)
      || Object.values(GRADE_SCALE_PRESETS).flatMap((p) => p.tiers).find((t) => t.letter === upper);
    return found ? found.min10 : NaN;
  }
  const num = Number(String(value ?? '').replace(',', '.').trim());
  if (!Number.isFinite(num)) return NaN;
  if (inputScale === '4') {
    if (num < 0 || num > 4) return NaN;
    if (num === 0) return 0;
    const tiers = getScaleTiers(scaleId, customTiersOverride).filter((t) => t.gpa4 > 0).sort((a, b) => a.gpa4 - b.gpa4);
    if (!tiers.length) return NaN;
    if (num >= tiers[tiers.length - 1].gpa4) return tiers[tiers.length - 1].min10;
    for (let i = 0; i < tiers.length; i++) {
      if (num <= tiers[i].gpa4) {
        if (i === 0) return Math.round(((num / tiers[0].gpa4) * tiers[0].min10) * 100) / 100;
        const prev = tiers[i - 1];
        const curr = tiers[i];
        const ratio = (num - prev.gpa4) / (curr.gpa4 - prev.gpa4);
        return Math.round((prev.min10 + ratio * (curr.min10 - prev.min10)) * 100) / 100;
      }
    }
  }
  if (num < 0 || num > 10) return NaN;
  return Math.round(num * 100) / 100;
}

export function roundGpa(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n === 0) return 0;
  // Bù sai số biểu diễn IEEE-754 tại mốc nửa phần trăm (.xx5, ví dụ 53.97 / 6 = 8.994999999999999)
  return Math.round(n * 100 + Math.sign(n) * 1e-10) / 100;
}

export function classifyGpa4(gpa4) {
  const rounded = roundGpa(gpa4);
  if (rounded === null) return '';
  if (rounded >= 3.6) return 'Xuất sắc';
  if (rounded >= 3.2) return 'Giỏi';
  if (rounded >= 2.5) return 'Khá';
  if (rounded >= 2.0) return 'Trung bình';
  if (rounded >= 1.0) return 'Yếu';
  return 'Kém';
}

export function classifyGpa10(gpa10) {
  const rounded = roundGpa(gpa10);
  if (rounded === null) return '';
  if (rounded >= 9.0) return 'Xuất sắc';
  if (rounded >= 8.0) return 'Giỏi';
  if (rounded >= 7.0) return 'Khá';
  if (rounded >= 5.0) return 'Trung bình';
  if (rounded >= 4.0) return 'Yếu';
  return 'Kém';
}

function findTierBy10(diem10, tiers) {
  return tiers.find((t) => diem10 >= t.min10) || tiers[tiers.length - 1];
}

function findLetterBy4(diem4, tiers) {
  const num = Number(diem4);
  if (!Number.isFinite(num)) return null;
  const matches = tiers.filter((t) => Math.abs(t.gpa4 - num) < 0.01);
  if (matches.length === 1) return matches[0].letter;
  if (Math.abs(num) < 0.01) return 'F';
  return null;
}

export function resolveSubjectGrade(mon, scaleId = '8_level', customTiersOverride = null) {
  const tiers = getScaleTiers(scaleId, customTiersOverride);
  const { diem10: compAvg, totalWeight } = calcSubjectAverage10(mon?.diems);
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

export function validateSummaryInputs({ diem10 = '', diem4 = '', diemChu = '' } = {}, scaleId = '8_level', customTiersOverride = null) {
  const s10 = String(diem10 ?? '').trim();
  const s4 = String(diem4 ?? '').trim();
  const sLetter = String(diemChu ?? '').trim().toUpperCase();

  if (!s10 && !s4 && !sLetter) {
    return { valid: false, error: 'Nhập ít nhất một kết quả tổng kết (hệ 10, hệ 4 hoặc điểm chữ).' };
  }

  let parsed10 = null;
  if (s10) {
    parsed10 = Number(s10.replace(',', '.'));
    if (!Number.isFinite(parsed10) || parsed10 < 0 || parsed10 > 10) {
      return { valid: false, error: 'Điểm hệ 10 phải nằm trong khoảng 0 đến 10.' };
    }
    parsed10 = Math.round(parsed10 * 100) / 100;
  }

  let parsed4 = null;
  if (s4) {
    parsed4 = Number(s4.replace(',', '.'));
    if (!Number.isFinite(parsed4) || parsed4 < 0 || parsed4 > 4) {
      return { valid: false, error: 'Điểm hệ 4 phải nằm trong khoảng 0 đến 4.' };
    }
    parsed4 = Math.round(parsed4 * 100) / 100;
  }

  let cleanLetter = null;
  if (sLetter) {
    if (sLetter.length > 4 || !VALID_LETTER_PATTERN.test(sLetter)) {
      return { valid: false, error: 'Điểm chữ không hợp lệ (ví dụ A, B+, C, F).' };
    }
    if (!['P', 'M'].includes(sLetter) && parsed4 === null) {
      const tiers = getScaleTiers(scaleId, customTiersOverride);
      if (!tiers.some((t) => String(t.letter).toUpperCase() === sLetter)) {
        return {
          valid: false,
          error: `Điểm chữ "${sLetter}" chưa có ánh xạ trong bảng quy đổi hiện tại — hãy đổi bảng quy đổi hoặc bổ sung điểm hệ 4.`,
        };
      }
    }
    cleanLetter = sLetter;
  }

  return { valid: true, tongKetDiem10: parsed10, tongKetDiem4: parsed4, tongKetDiemChu: cleanLetter };
}

export function calcOverallGpa(monHocs = [], scaleId = '8_level', customTiersOverride = null) {
  let sum10 = 0;
  let credits10 = 0;
  let sum4 = 0;
  let credits4 = 0;
  let gpaEligibleCredits = 0;
  let accumulatedCredits = 0;
  let totalCredits = 0;
  let passedCount = 0;
  let riskCount = 0;

  for (const mon of monHocs) {
    const credits = Number(mon?.tinChi) || 0;
    totalCredits += credits;
    const resolved = resolveSubjectGrade(mon, scaleId, customTiersOverride);
    if (resolved.tichLuy === true && credits > 0) accumulatedCredits += credits;
    if (resolved.sourceMode === 'none' || credits <= 0) continue;

    if (resolved.quaMon === true) passedCount++;
    if (
      (resolved.diem10 !== null && resolved.diem10 < 5.0) ||
      (resolved.quaMon === false)
    ) {
      riskCount++;
    }

    if (!resolved.includedInGpa) continue;
    gpaEligibleCredits += credits;
    if (resolved.diem10 !== null) {
      sum10 += resolved.diem10 * credits;
      credits10 += credits;
    }
    if (resolved.diem4 !== null) {
      sum4 += resolved.diem4 * credits;
      credits4 += credits;
    }
  }

  return {
    hasGrades: credits10 > 0 || credits4 > 0,
    hasScale10Grades: credits10 > 0,
    hasScale4Grades: credits4 > 0,
    gpa10: credits10 > 0 ? roundGpa(sum10 / credits10) : null,
    gpa4: credits4 > 0 ? roundGpa(sum4 / credits4) : null,
    credits10,
    credits4,
    gpaEligibleCredits,
    accumulatedCredits,
    gradedCredits: gpaEligibleCredits,
    totalCredits,
    passedCount,
    riskCount,
  };
}
