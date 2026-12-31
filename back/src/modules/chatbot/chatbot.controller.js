const { normalize } = require('../rag/rag.text');
const { answerDocumentQuestion } = require('../rag/rag.service');
const { CHATBOT } = require('../../constants');
const { GRADE_SCALE_PRESETS, parseCustomGradeTiers, DEFAULT_GRADE_SCALE } = require('../../utils/grade.util');
const { normalizeSemester } = require('../../utils/semester.util');
const {
  layThuChiTheoKy,
  layDuLieuSinhVien,
  layDeadlineTheoKy,
  timChuDe,
  traLoiDuLieu,
  detectFinanceScope,
  detectFinancePeriods,
  detectRequestedGradeScales,
  findRequestedSemesters,
  resolveSemesterQuery,
  collectWarningsForSemesters,
  matchesCourseName,
  khoangDeadline,
  khoangTaiChinh,
  khoangLich,
  maskSpecificDatesAndExtract,
  extractDeadlineFilters,
} = require('./chatbot.service');
const { cauHinhAI, hoiGemini, filterHistoryForAI } = require('./gemini.service');
const { isActionCommandIntent, proposeAgentAction, suggestClarification } = require('./agent.service');

const lifeHubGuide = require('../rag/lifehub-guide');

function answerLifeHubHelp(q) {
  if (/^(?:xin chao|chao(?: ban)?|hello|hi|ban (?:lam|giup) duoc gi|lifehub co (?:gi|chuc nang gi))[?!. ]*$/.test(q)) {
    return { nguon: 'goi_y', traLoi: 'Mình có thể xem lịch học, deadline, GPA và thu chi của bạn. Bạn cũng có thể hỏi cách dùng LifeHub hoặc chọn tài liệu để hỏi về nội dung.' };
  }
  const rules = [
    [/quen (?:mat khau|mk)|(?:dat|lay) lai (?:mat khau|mk)/, 11],
    [/(?:xoa|bo|an)\s+(?:danh muc|nhom chi|nhom thu)|danh muc.*(?:mat|giu|xoa)\s+ngan sach|xoa danh muc.*ngan sach/, 10],
    [/(?:quet\s+(?:anh|tkb|thoi khoa bieu|lich hoc|lich)|(?:nhap|doc)\s+(?:tkb|thoi khoa bieu|lich hoc|lich)\s+tu\s+anh|(?:tkb|thoi khoa bieu|lich hoc|lich)\s+tu\s+anh)/, 3],
    [/(?:gpa|diem trung binh).*(?:tinh (?:ra sao|the nao|sao)|tinh theo)|(?:cach tinh|tinh nhu the nao).*gpa|(?:them mon|nhap diem).*(?:o dau|the nao|ra sao)|(?:lam sao|cach|huong dan).*(?:them mon|nhap diem)/, 1],
    [/(?:cach|lam sao|huong dan).*tao deadline|tao deadline.*(?:the nao|o dau)/, 2],
    [/(?:lich hoc|tkb).*(?:bi trung|trung gio)/, 4],
  ];
  const page = rules.find(([pattern]) => pattern.test(q))?.[1];
  const chunk = lifeHubGuide.cacDoan.find(item => item.trang === page);
  if (!chunk) return null;
  return { nguon: 'tai_lieu', traLoi: chunk.noiDung.split('\n').slice(1).join('\n') || chunk.noiDung,
    thamKhao: [{ ma: 'S1', idTaiLieu: lifeHubGuide.id, tieuDe: lifeHubGuide.tieuDe, tenTep: lifeHubGuide.tenTep, trang: page, doan: chunk.thuTu, noiDung: chunk.noiDung }] };
}

function isFinancePeriodQuery(text) {
  const q = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd').toLowerCase();
  const qForVerb = q.replace(/\bthu nhap\b/g, 'thunhap');
  if (/tu van|goi y|ke hoach|lam sao|cach |huong dan|nhu the nao|\b(?:nhap|them|sua|xoa|quet)\b/.test(qForVerb)) return false;
  const hasFinance = /thu chi|chi tieu|(?:chi|tieu|thu) (?:het |duoc )?(?:bao nhieu|may dong)|con bao nhieu tien|tong chi|tong thu|thu nhap|so du|ngan sach|tai chinh|giao dich/.test(q);
  if (!hasFinance) return false;
  if (typeof maskSpecificDatesAndExtract === 'function' && maskSpecificDatesAndExtract(text).dates.length > 0) return true;
  const hasPeriod = /thang truoc|thang sau|thang toi|thang nay|nam nay|nam ngoai|nam sau|nam toi|nam truoc|\b(?:thang|t)\s*(?:1[0-2]|0?[1-9])\b|\b(?:19|20)\d{2}\b|toan bo|tat ca|toan thoi gian|lich su|cac nam|hom nay|bua nay|hom qua|bua qua|ngay mai|ngay kia|tuan nay|tuan truoc|tuan sau|tuan toi/.test(q);
  return hasPeriod;
}

function resolvePeriodFollowUp(question, priorTopic) {
  if (priorTopic === 'lichHoc' && /^(?:(?:con|vay|the) )?(?:(?:thu\s*(?:[2-7]|hai|ba|tu|bon|nam|sau|bay)|chu nhat|cn)(?: tuan (?:nay|truoc|toi|sau))?|(?:ngay )?(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{4})?))(?: thi sao)?[?!. ]*$/.test(normalize(question.trim()))) {
    return 'Lịch học ' + question.replace(/^(?:còn|con)\s+/i, '');
  }
  const match = /^(?:vay |the )?(?:con )?(hom nay|hom qua|bua qua|mai|ngay mai|ngay kia|tuan nay|tuan sau|tuan toi|tuan truoc|thang nay|thang truoc|thang sau|thang toi|nam nay|nam ngoai|nam sau|nam toi|nam truoc|tat ca thoi gian|toan bo thoi gian|toan thoi gian|(?:thang|t)\s*(?:1[0-2]|0?[1-9])(?:\s*[\/-]\s*(?:19|20)\d{2})?|nam\s+(?:19|20)\d{2})(?: thi sao)?[?!. ]*$/.exec(normalize(question.trim()));
  if (!match) return question;
  if (!['lichHoc', 'deadline', 'taiChinh'].includes(priorTopic)) return question;
  const period = match[1];
  const label = { lichHoc: 'Lịch học', deadline: 'Deadline', taiChinh: 'Thu chi' }[priorTopic];
  const isFinanceOnlyPeriod = period.startsWith('thang') || /^t\s*\d/.test(period) || period.startsWith('nam') || period.includes('thoi gian');
  if (isFinanceOnlyPeriod && priorTopic !== 'taiChinh') return question;
  return label + ' của tôi ' + period;
}

function resolveGradeScaleOption(body) {
  const raw = body?.thangDiem && typeof body.thangDiem === 'object' && !Array.isArray(body.thangDiem)
    ? body.thangDiem
    : (body?.scale !== undefined ? { scale: body.scale, customTiers: body.customTiers } : null);
  if (!raw) return null;
  const scaleId = typeof (raw.scale ?? raw.scaleId) === 'string' && (raw.scale ?? raw.scaleId)
    ? (raw.scale ?? raw.scaleId)
    : DEFAULT_GRADE_SCALE;
  if (scaleId !== 'custom') {
    if (!GRADE_SCALE_PRESETS[scaleId]) throw Object.assign(new Error('Thang điểm yêu cầu không hợp lệ.'), { statusCode: 400, code: 'CHATBOT_SCALE' });
    return { scaleId, customTiers: null, explicit: true };
  }
  const custom = parseCustomGradeTiers(raw.customTiers);
  if (!custom.valid) throw Object.assign(new Error('Bảng điểm tùy chỉnh gửi lên không hợp lệ.'), { statusCode: 400, code: 'CHATBOT_SCALE' });
  return { scaleId: 'custom', customTiers: custom.tiers, explicit: true };
}

const PERIOD_PATTERN_LIST = [
  /\b(?:thang|t)\s*(?:1[0-2]|0?[1-9])\s*[\/-]\s*(?:19|20)\d{2}\b/g,
  /\b(?:ngay\s+)?\d{4}-\d{1,2}-\d{1,2}\b/g,
  /\b(?:ngay\s+)?\d{1,2}\s*[\/-]\s*\d{1,2}\s*[\/-]\s*\d{4}\b/g,
  /\bngay\s+\d{1,2}\s*[\/-]\s*\d{1,2}\b/g,
  /\b(?:thang|t)\s*(?:1[0-2]|0?[1-9])\s+nam\s+(?:19|20)\d{2}\b/g,
  /\b(?:thang|t)\s*(?:1[0-2]|0?[1-9])\b/g,
  /\b(?:thang nay|thang truoc|thang sau|thang toi)\b/g,
  /\b(?:nam nay|nam ngoai|nam sau|nam toi|nam truoc)\b/g,
  /\bnam\s+(?:19|20)\d{2}\b/g,
  /\b(?:19|20)\d{2}\b/g,
  /\b(?:tat ca thoi gian|toan bo thoi gian|toan thoi gian|toan bo lich su|tat ca cac nam|moi thoi gian)\b/g,
  /\b(?:tuan nay|tuan truoc|tuan sau|tuan toi)\b/g,
  /\b(?:hom qua|bua qua|hom nay|bua nay|ngay mai|ngay kia|mai)\b/g,
];

function extractAllPeriodPhrases(text) {
  let remaining = normalize(text);
  const found = [];
  for (const baseRe of PERIOD_PATTERN_LIST) {
    const re = new RegExp(baseRe.source, 'g');
    remaining = remaining.replace(re, (match, offset) => {
      found.push({ pos: offset, phrase: match.trim() });
      return ' '.repeat(match.length);
    });
  }
  return {
    phrases: found.sort((a, b) => a.pos - b.pos).map(f => f.phrase),
    remainder: remaining.replace(/[?!.,;:()]+/g, ' ').replace(/\s+/g, ' ').trim(),
  };
}

function isFinanceOnlyPeriod(phrase) {
  const p = normalize(phrase);
  return p.startsWith('thang') || /^t\s*\d/.test(p) || p.startsWith('nam') || /^(?:19|20)\d{2}$/.test(p)
    || p.includes('thoi gian') || p.includes('lich su') || p.includes('cac nam');
}

function isStandalonePeriodSegment(segText) {
  const { phrases, remainder } = extractAllPeriodPhrases(segText);
  if (!phrases.length) return false;
  const cleaned = remainder
    .replace(/\b(?:thi sao|the nao|ra sao|nhu the nao|thi|vay|the|con|la|cua toi|cua minh|cua em|toi|minh|em|co|khong|ko|k|nua)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length === 0;
}

function stripPeriodsPreserveIntent(segText) {
  let remaining = normalize(segText);
  for (const baseRe of PERIOD_PATTERN_LIST) {
    remaining = remaining.replace(new RegExp(baseRe.source, 'g'), ' ');
  }
  return remaining
    .replace(/\b(?:thi sao|vay|the)\b/g, ' ')
    .replace(/[?!.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function financePeriodKeyForText(text) {
  const fn = typeof khoangTaiChinh === 'function' ? khoangTaiChinh : (typeof khoangDeadline === 'function' ? khoangDeadline : null);
  const range = fn ? fn(text) : null;
  if (range) return range.key || (range.invalidDate ? `invalid:${range.invalidDate}` : (range.from ? `range:${range.from.toISOString()}` : ''));
  const scope = typeof detectFinanceScope === 'function' ? detectFinanceScope(text) : null;
  if (!scope) return 'default';
  if (scope.kind === 'month') return `month:${scope.year}-${scope.month}`;
  if (scope.kind === 'year') return `year:${scope.year}`;
  if (scope.kind === 'date') return scope.key;
  return scope.kind;
}

function clauseDedupeKey(clause) {
  const topic = clause.topics.length === 1 ? clause.topics[0] : clause.topics.join('+');
  const q = normalize(clause.text);
  if (topic === 'taiChinh') {
    const wantsBudget = /\bngan sach\b/.test(q) ? '1' : '0';
    return `taiChinh|${financePeriodKeyForText(clause.text)}|${wantsBudget}`;
  }
  if (topic === 'deadline') {
    const range = typeof khoangDeadline === 'function' ? khoangDeadline(clause.text) : null;
    const pKey = range?.clarification || (range ? (range.invalidDate ? `invalid:${range.invalidDate}` : `${range.label}:${range.from.toISOString()}`) : 'open');
    const df = typeof extractDeadlineFilters === 'function' ? extractDeadlineFilters(clause.text) : {};
    return `deadline|${pKey}|${df.doUuTien || ''}|${df.filterLabel || ''}`;
  }
  if (topic === 'lichHoc') {
    const range = khoangLich(clause.text);
    return 'lichHoc|' + (range.clarification || range.from + '/' + range.to);
  }
  return `${topic}|${q}`;
}

function splitTopicClauses(question) {
  const rawParts = String(question || '')
    // These two nouns share the trailing period, e.g. “thu chi và ngân sách tháng trước”.
    .replace(/(thu chi|chi tiêu|chi tieu|tổng chi|tong chi|ngân sách|ngan sach)\s+(?:và|va)\s+(?=ngân sách|ngan sach|thu chi|chi tiêu|chi tieu)/gi, '$1 ')
    .split(/\s*(?:[;&]|(?<!\d),(?!\d)\s*(?:còn\s+)?|\s+(?:và|va|còn)\s+|\s+con\s+(?!bao nhieu|lai|no|thieu|may|gi\b))\s*/i)
    .map(s => s.trim())
    .filter(Boolean);
  if (rawParts.length < 2) return null;

  const segments = rawParts.map((part) => {
    const topics = topicsFor(part);
    const { phrases } = extractAllPeriodPhrases(part);
    const standalone = !topics.length && isStandalonePeriodSegment(part);
    const hasOpenScope = /\b(?:sap toi|qua han|tich luy|toan bo|tat ca|toan thoi gian|lich su)\b/.test(normalize(part));
    return { text: part, topics, phrases, standalone, hasOpenScope };
  });

  if (!segments.some(s => s.topics.length > 0)) return null;

  const output = [];
  let pendingStandalone = [];
  let activePeriod = null;
  let activeTopics = null;
  let activeTopicText = '';

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.standalone) {
      const hasUpcomingTopic = segments.slice(i + 1).some(s => s.topics.length > 0);
      if (activeTopics && !hasUpcomingTopic) {
        // Trailing standalone period(s) emitted in order (e.g. "Thu chi hôm nay, ngày 01/12/2026 và ngày 26/12/2026?").
        for (const p of seg.phrases) {
          if (isFinanceOnlyPeriod(p) && !activeTopics.includes('taiChinh')) {
            return {
              clarification: {
                nguon: 'goi_y',
                traLoi: `Bạn muốn xem thông tin gì cho **${p}** (ví dụ: thu/chi ${p})?`,
              },
            };
          }
          const baseBody = stripPeriodsPreserveIntent(activeTopicText) || (activeTopics.includes('taiChinh') ? 'thu chi' : activeTopics[0]);
          output.push({ text: `${p} ${baseBody}`.trim(), topics: activeTopics });
          activePeriod = p;
        }
        continue;
      }
      pendingStandalone.push(...seg.phrases);
      continue;
    }

    if (!seg.topics.length) {
      // Handle a follow-up clause that specifies a new period + deadline status/priority modifier
      // (e.g. "Tuần này có deadline nào đã xong và tuần sau chưa xong?").
      if (seg.phrases.length > 0 && activeTopics?.includes('deadline') && typeof extractDeadlineFilters === 'function') {
        const mod = extractDeadlineFilters(seg.text);
        if ((mod.filterLabel || mod.bothStatuses) && seg.phrases.every(p => !isFinanceOnlyPeriod(p))) {
          output.push({ text: seg.text, topics: ['deadline'] });
          activePeriod = seg.phrases.at(-1);
        }
      }
      continue;
    }

    if (pendingStandalone.length > 0) {
      if (seg.phrases.length > 0) {
        // Leading standalone period(s) sharing the following topic segment's intent
        // (e.g. "Hôm nay và hôm qua tôi chi bao nhiêu?", "Tuần này và tuần sau có deadline nào?").
        const bodyWithoutPeriod = stripPeriodsPreserveIntent(seg.text) || seg.text;
        for (const p of pendingStandalone) {
          if (!isFinanceOnlyPeriod(p) || seg.topics.includes('taiChinh')) {
            output.push({ text: `${p} ${bodyWithoutPeriod}`.trim(), topics: seg.topics });
          }
        }
        pendingStandalone = [];
        activePeriod = seg.phrases.at(-1);
        output.push({ text: seg.text, topics: seg.topics });
      } else {
        // Check if multiple standalone periods precede multiple distinct topic segments without explicit pairing.
        const upcomingNoPeriodTopics = [];
        for (let k = i; k < segments.length; k++) {
          if (!segments[k].topics.length) break;
          if (!segments[k].phrases.length && !segments[k].hasOpenScope) upcomingNoPeriodTopics.push(segments[k]);
          else break;
        }
        if (pendingStandalone.length >= 2 && upcomingNoPeriodTopics.length >= 2) {
          return {
            clarification: {
              nguon: 'goi_y',
              traLoi: `Mình thấy nhiều mốc thời gian (${pendingStandalone.join(', ')}) đi cùng nhiều chủ đề nên chưa rõ mốc nào áp dụng cho mục nào. Bạn tách rõ từng vế giúp mình nhé.`,
            },
          };
        }
        activePeriod = pendingStandalone.at(-1);
        pendingStandalone = [];
        const canInherit = !seg.hasOpenScope && (!isFinanceOnlyPeriod(activePeriod) || seg.topics.includes('taiChinh'));
        output.push({ text: canInherit ? `${activePeriod} ${seg.text}` : seg.text, topics: seg.topics });
      }
    } else if (seg.phrases.length > 0) {
      activePeriod = seg.phrases.at(-1);
      output.push({ text: seg.text, topics: seg.topics });
    } else if (activePeriod && !seg.hasOpenScope && (!isFinanceOnlyPeriod(activePeriod) || seg.topics.includes('taiChinh'))) {
      output.push({ text: `${activePeriod} ${seg.text}`, topics: seg.topics });
    } else {
      output.push({ text: seg.text, topics: seg.topics });
    }

    activeTopics = seg.topics;
    activeTopicText = seg.text;
  }

  // Handle any leftover trailing standalone periods if there were remaining non-topic segments between.
  if (pendingStandalone.length > 0 && activeTopics) {
    for (const p of pendingStandalone) {
      if (isFinanceOnlyPeriod(p) && !activeTopics.includes('taiChinh')) {
        return {
          clarification: {
            nguon: 'goi_y',
            traLoi: `Bạn muốn xem thông tin gì cho **${p}** (ví dụ: thu/chi ${p})?`,
          },
        };
      }
      const baseBody = stripPeriodsPreserveIntent(activeTopicText) || (activeTopics.includes('taiChinh') ? 'thu chi' : activeTopics[0]);
      output.push({ text: `${p} ${baseBody}`.trim(), topics: activeTopics });
    }
  }

  // Deduplicate identical (topic, period, filter) clauses so "Hôm nay thu bao nhiêu và chi bao nhiêu?" answers once.
  const deduped = [];
  const seenKeys = new Set();
  for (const item of output) {
    const key = clauseDedupeKey(item);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(item);
  }

  const sawMultipleOrLeadingStandalone = segments.some(s => s.standalone);
  if (deduped.length < 2 && !sawMultipleOrLeadingStandalone) return null;
  return deduped;
}

function topicsFor(question) {
  const topics = timChuDe(question);
  return topics.length ? topics : (isFinancePeriodQuery(question) ? ['taiChinh'] : []);
}

// Exact lookups already have a scoped answer. Avoid sending them for a second paraphrase.
function isDirectLookup(question, topics) {
  if (topics.length !== 1) return false;
  const q = normalize(question);
  if (/\b(?:phan tich|so sanh|danh gia|vi sao|tai sao|giai thich|goi y|tu van|ke hoach|sap xep|nen|chi tiet|huong dan|du doan|du bao|cach lam|cho mon|cua mon)\b/.test(q)) return false;
  if (topics[0] === 'lichHoc' || topics[0] === 'deadline') return true;
  return topics[0] === 'taiChinh' && typeof khoangTaiChinh === 'function' &&
    /\b(?:chi tieu|chi|thu nhap|thu|giao dich)\b/.test(q) && !/\b(?:ngan sach|so du)\b/.test(q) &&
    Boolean(khoangTaiChinh(question));
}

const EMPTY_DATA_FALLBACK = 'Chưa tạo được câu trả lời phù hợp cho yêu cầu này. Bạn thử nêu rõ hơn học kỳ, hệ điểm hoặc khoảng thời gian cần xem nhé.';

function buildMinimalHocTapForAI(h, question) {
  const q = normalize(question);
  const wantsCumulative = /\btich luy\b/.test(q);
  const wantsCurrentSem = !wantsCumulative && /\b(?:hoc ky nay|ky nay|hoc ky hien tai|hk nay)\b/.test(q);
  const explicitSems = (!wantsCurrentSem && !wantsCumulative && typeof findRequestedSemesters === 'function')
    ? findRequestedSemesters(q, h)
    : [];
  const requestedSems = wantsCurrentSem
    ? (h.hocKyHienTai ? [normalizeSemester(h.hocKyHienTai)] : [])
    : explicitSems;
  const requestedScales = typeof detectRequestedGradeScales === 'function'
    ? detectRequestedGradeScales(q)
    : ['10', '4'];
  const wants10 = requestedScales.includes('10');
  const wants4 = requestedScales.includes('4');
  const trimCourse = (m) => {
    const entry = { ten: m.ten, hocKy: m.hocKy, isSpecialPass: m.isSpecialPass, includedInGpa: m.includedInGpa };
    if (wants10 || m.diem10 != null && !wants4) {
      if (m.diem10 != null) { entry.diem10 = m.diem10; entry.source10 = m.source10; }
    }
    if (wants4) {
      if (m.diem4 != null) { entry.diem4 = m.diem4; entry.source4 = m.source4; }
    }
    if (m.diemChu != null && (m.isSpecialPass || (!wants10 && !wants4) || /diem chu|mon /.test(q))) {
      entry.diemChu = m.diemChu;
      entry.sourceLetter = m.sourceLetter;
    }
    return entry;
  };
  const trimGpaEntry = (info) => {
    const entry = { hocKy: info.hocKy, soMon: info.soMon };
    if (wants10) entry.gpa = info.gpa;
    if (wants4) { entry.gpaHe4 = info.gpaHe4; entry.hasConverted4 = info.hasConverted4; }
    return entry;
  };

  if (wantsCurrentSem && !h.hocKyHienTai) {
    return {
      hocKyHienTai: '',
      cacHocKy: (h.gpaTheoHocKy || []).map(s => s.hocKy).filter(Boolean),
      thangDiem: h.thangDiem,
      trongSoLoi: h.trongSoLoi,
    };
  }

  const allNamed = typeof matchesCourseName === 'function'
    ? (h.monHoc || []).filter(m => m.ten && matchesCourseName(q, m.ten))
    : [];
  const warnings = (requestedSems.length && typeof collectWarningsForSemesters === 'function')
    ? collectWarningsForSemesters(h, requestedSems)
    : null;

  if (requestedSems.length) {
    const semSet = new Set(requestedSems.map(s => normalizeSemester(s)));
    const scopedCourses = (h.monHoc || []).filter(m => semSet.has(normalizeSemester(m.hocKy)));
    const namedInScope = allNamed.filter(m => semSet.has(normalizeSemester(m.hocKy)));
    const monHoc = (namedInScope.length ? namedInScope : scopedCourses).map(trimCourse);
    return {
      hocKyHienTai: semSet.has(normalizeSemester(h.hocKyHienTai)) ? h.hocKyHienTai : undefined,
      hocKyPhamVi: requestedSems,
      gpaTheoHocKy: (h.gpaTheoHocKy || []).filter(s => semSet.has(normalizeSemester(s.hocKy))).map(trimGpaEntry),
      thangDiem: h.thangDiem,
      monHoc,
      monNguyCo: warnings || [],
      trongSoLoi: h.trongSoLoi,
    };
  }

  if (allNamed.length) {
    const namedSems = [...new Set(allNamed.map(m => normalizeSemester(m.hocKy)).filter(Boolean))];
    return {
      monHoc: allNamed.map(trimCourse),
      thangDiem: h.thangDiem,
      monNguyCo: (typeof collectWarningsForSemesters === 'function' ? collectWarningsForSemesters(h, namedSems) : []),
      trongSoLoi: h.trongSoLoi,
    };
  }

  const cumulative = { thangDiem: h.thangDiem, soMon: h.soMon, monNguyCo: h.monNguyCo || [], trongSoLoi: h.trongSoLoi };
  if (wants10) cumulative.gpa = h.gpa;
  if (wants4) { cumulative.gpaHe4 = h.gpaHe4; cumulative.hasConverted4 = h.hasConverted4; }
  return cumulative;
}

function buildMinimalTaiChinhForAI(f, question, financeScope) {
  const q = normalize(question);
  const wantsBudget = /\bngan sach\b/.test(q);
  const budgetField = wantsBudget && (!financeScope || financeScope.kind === 'month')
    ? { nganSach: f.nganSach } : {};

  if (financeScope?.kind === 'month') {
    if (financeScope.month === f.thang && financeScope.year === f.nam) {
      return {
        thang: f.thang,
        nam: f.nam,
        tongThu: f.tongThu,
        tongChi: f.tongChi,
        soDu: f.soDu,
        soGiaoDich: f.soGiaoDich,
        ...budgetField,
      };
    }
    const match = (f.cacThangCoGiaoDich || []).find(m => m.thang === financeScope.month && m.nam === financeScope.year);
    return match
      ? {
        thang: match.thang,
        nam: match.nam,
        tongThu: match.tongThu,
        tongChi: match.tongChi,
        soDu: match.soDu,
        soGiaoDich: match.soGiaoDich,
        chiTheoDanhMuc: match.chiTheoDanhMuc,
        ...budgetField,
      }
      : {
        thang: financeScope.month,
        nam: financeScope.year,
        tongThu: 0,
        tongChi: 0,
        soDu: 0,
        soGiaoDich: 0,
        ...budgetField,
      };
  }

  if (financeScope?.kind === 'year') {
    const yearEntry = (f.theoNam || []).find(y => y.nam === financeScope.year);
    return {
      nam: financeScope.year,
      theoNam: yearEntry ? [yearEntry] : [],
      cacThangCoGiaoDich: (f.cacThangCoGiaoDich || []).filter(m => m.nam === financeScope.year),
      ...budgetField,
    };
  }

  if (financeScope?.kind === 'allTime') {
    return {
      toanThoiGian: f.toanThoiGian,
      theoNam: f.theoNam || [],
      cacThangCoGiaoDich: f.cacThangCoGiaoDich || [],
      ...budgetField,
    };
  }

  if (financeScope?.kind === 'multi' && typeof detectFinancePeriods === 'function') {
    const { months, years } = detectFinancePeriods(q, f.thang, f.nam);
    const matchedMonths = [];
    const seen = new Set();
    let includeCurrent = false;
    for (const mReq of months) {
      if (mReq.isCurrent) {
        includeCurrent = true;
        continue;
      }
      for (const m of (f.cacThangCoGiaoDich || []).filter(item => item.thang === mReq.month && (mReq.year ? item.nam === mReq.year : true))) {
        const key = `${m.nam}-${m.thang}`;
        if (!seen.has(key)) { seen.add(key); matchedMonths.push(m); }
      }
    }
    const yearSet = new Set(years);
    for (const m of (f.cacThangCoGiaoDich || []).filter(item => yearSet.has(item.nam))) {
      const key = `${m.nam}-${m.thang}`;
      if (!seen.has(key)) { seen.add(key); matchedMonths.push(m); }
    }
    const hasExplicitAllTime = /(?:tat ca|toan bo|toan)\s+thoi gian|toan bo lich su|tat ca cac nam|moi thoi gian|cac nam|tu truoc/.test(q);
    return {
      ...(includeCurrent ? { thang: f.thang, nam: f.nam, tongThu: f.tongThu, tongChi: f.tongChi, soDu: f.soDu, soGiaoDich: f.soGiaoDich } : {}),
      ...(hasExplicitAllTime && f.toanThoiGian ? { toanThoiGian: f.toanThoiGian } : {}),
      ...(years.length || hasExplicitAllTime ? { theoNam: hasExplicitAllTime ? (f.theoNam || []) : (f.theoNam || []).filter(y => yearSet.has(y.nam)) } : {}),
      cacThangCoGiaoDich: hasExplicitAllTime ? (f.cacThangCoGiaoDich || []) : matchedMonths,
      ...budgetField,
    };
  }

  return f;
}

function buildMinimalClauseData(data, { question, deadlinePeriod, financeDayWeekText, financeScope, hasSecondaryFinancePeriod }) {
  const minimal = {};
  if (data.hocTap) {
    minimal.hocTap = buildMinimalHocTapForAI(data.hocTap, question);
  }
  if (deadlinePeriod) {
    minimal.deadline = { period: deadlinePeriod };
  } else if (data.deadline) {
    minimal.deadline = data.deadline;
  }
  if (financeDayWeekText) {
    minimal.taiChinhKy = financeDayWeekText;
  }
  if (data.taiChinh && (!financeDayWeekText || hasSecondaryFinancePeriod)) {
    minimal.taiChinh = buildMinimalTaiChinhForAI(data.taiChinh, question, financeScope);
  }
  if (data.lichHoc) {
    const refDate = data.capNhatLuc ? new Date(data.capNhatLuc) : new Date();
    const period = typeof khoangLich === 'function' ? khoangLich(question, refDate) : null;
    if (period) {
      minimal.lichHoc = {
        hocKy: data.lichHoc.hocKy,
        tuNgay: period.from,
        denNgay: period.to,
        lich: (data.lichHoc.lich || []).filter(c => c.ngay >= period.from && c.ngay <= period.to),
        biGioiHan: data.lichHoc.biGioiHan,
      };
    } else {
      minimal.lichHoc = data.lichHoc;
    }
  }
  return minimal;
}

async function resolveDataQuery(userId, topics, question, gradeScaleOption = null, { includeRawData = false } = {}) {
  const trimmed = question.trim();
  const dayOrWeekPeriod = typeof khoangDeadline === 'function' ? khoangDeadline(trimmed) : null;
  const financePeriod = typeof khoangTaiChinh === 'function' ? khoangTaiChinh(trimmed) : dayOrWeekPeriod;
  const hasDeadlinePeriod = topics.includes('deadline') && Boolean(dayOrWeekPeriod) && typeof layDeadlineTheoKy === 'function';
  const hasFinanceDayWeekOrDate = topics.includes('taiChinh') && Boolean(financePeriod) && typeof layThuChiTheoKy === 'function';

  if ((hasDeadlinePeriod || hasFinanceDayWeekOrDate) && dayOrWeekPeriod?.clarification) {
    return { nguon: 'goi_y', traLoi: dayOrWeekPeriod.clarification, clarification: true, capNhatLuc: new Date().toISOString() };
  }
  const deadlinePeriod = hasDeadlinePeriod ? await layDeadlineTheoKy(userId, trimmed) : null;
  const financeDayWeekText = hasFinanceDayWeekOrDate ? await layThuChiTheoKy(userId, trimmed) : null;

  const qForSecondary = typeof maskSpecificDatesAndExtract === 'function'
    ? maskSpecificDatesAndExtract(trimmed).masked
    : normalize(trimmed);
  const hasSecondaryFinancePeriod = hasFinanceDayWeekOrDate
    && /\b(?:thang\s+(?:nay|sau|toi|truoc|\d+)|t\s*\d+|nam\s+(?:nay|ngoai|sau|toi|truoc|\d{4})|(?:19|20)\d{2})\b/.test(qForSecondary);
  const remainingTopics = topics.filter(t => !(t === 'deadline' && deadlinePeriod) && !(t === 'taiChinh' && financeDayWeekText && !hasSecondaryFinancePeriod));
  const financeScope = remainingTopics.includes('taiChinh') && typeof detectFinanceScope === 'function'
    ? detectFinanceScope(trimmed)
    : null;
  const deadlineFilters = remainingTopics.includes('deadline') && typeof extractDeadlineFilters === 'function'
    ? extractDeadlineFilters(trimmed)
    : null;

  const dataOptions = {};
  const at = new Date();
  function clarify(message) {
    return { nguon: 'goi_y', traLoi: message, capNhatLuc: at.toISOString(), clarification: true };
  }
  if (remainingTopics.includes('lichHoc') && typeof khoangLich === 'function') {
    const range = khoangLich(trimmed, at);
    if (range.clarification) return clarify(range.clarification);
    dataOptions.scheduleRange = range;
  }
  if (gradeScaleOption) dataOptions.gradeScale = gradeScaleOption;
  if (financeScope) dataOptions.financeScope = financeScope;
  if (deadlineFilters && (deadlineFilters.doUuTien || deadlineFilters.trangThai || deadlineFilters.bothStatuses)) {
    dataOptions.deadlineFilters = deadlineFilters;
  }
  const hasDataOptions = Object.keys(dataOptions).length > 0;

  let data;
  if (remainingTopics.length) {
    data = hasDataOptions
      ? await layDuLieuSinhVien(userId, remainingTopics, at, dataOptions)
      : await layDuLieuSinhVien(userId, remainingTopics);
  } else {
    data = { capNhatLuc: new Date().toISOString() };
  }

  if (data.hocTap && typeof resolveSemesterQuery === 'function'
    && !/\b(?:tich luy|hoc ky nay|ky nay|hoc ky hien tai|hk nay)\b/.test(normalize(trimmed))) {
    const selection = resolveSemesterQuery(trimmed, data.hocTap);
    if (selection.clarification) return clarify(selection.clarification);
  }
  const answerParts = [];
  if (deadlinePeriod || remainingTopics.length) {
    const textReply = traLoiDuLieu({ ...data, ...(deadlinePeriod ? { deadline: { period: deadlinePeriod } } : {}) }, question);
    if (textReply && textReply.trim()) answerParts.push(textReply.trim());
  }
  if (financeDayWeekText && financeDayWeekText.trim()) answerParts.push(financeDayWeekText.trim());

  const finalText = answerParts.join('\n').trim() || EMPTY_DATA_FALLBACK;
  const response = {
    nguon: 'du_lieu',
    chuDe: topics.length === 1 ? topics[0] : null,
    traLoi: finalText,
    capNhatLuc: data.capNhatLuc,
  };
  if (includeRawData) {
    response._raw = {
      cauHoi: trimmed,
      chuDe: topics,
      tomTatChinhXac: finalText,
      duLieu: buildMinimalClauseData(data, { question: trimmed, deadlinePeriod, financeDayWeekText, financeScope, hasSecondaryFinancePeriod }),
    };
  }
  return response;
}

function isClearPersonalDataQuery(q) {
  if (/\b(?:toi|minh|cua em|cua toi|cua minh|em co|minh co|toi co)\b/.test(q)) return true;
  if (/\b(?:gpa|diem trung binh|mon nguy co|bang diem|so du|ngan sach|thu chi|chi tieu|tong thu|tong chi|thu nhap|deadline|han chot|han nop|tkb|thoi khoa bieu|lich hoc)\b/.test(q)) {
    return true;
  }
  if (/\b(?:hom nay|bua nay|hom qua|bua qua|ngay mai|ngay kia|tuan (?:nay|sau|toi|truoc)|thang (?:nay|sau|toi|truoc|\d+)|t\s*(?:1[0-2]|0?[1-9])|nam (?:nay|ngoai|sau|toi|truoc|\d{4})|hoc ky (?:nay|hien tai|\d+)|ky nay|hk\s*\d+|tich luy|toan thoi gian|tat ca thoi gian|toan bo thoi gian)\b/.test(q)) {
    return true;
  }
  return false;
}

function aiFallbackNotice(code) {
  if (code === 'CHATBOT_QUOTA') {
    return 'Nhà cung cấp AI đang hết hạn mức hoặc quá tải (không phải giới hạn số tin nhắn của LifeHub); đây là kết quả tra cứu trực tiếp.';
  }
  if (code === 'CHATBOT_TIMEOUT') {
    return 'AI phản hồi quá lâu; đây là kết quả tra cứu trực tiếp.';
  }
  return 'AI tạm không phản hồi; đây là kết quả tra cứu trực tiếp.';
}

function parseDocScope(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const idTaiLieu = raw.idTaiLieu !== undefined && raw.idTaiLieu !== null ? String(raw.idTaiLieu).trim().slice(0, 64) : '';
  const phamVi = raw.phamVi === 'tat_ca' ? 'tat_ca' : 'tai_lieu';
  const trang = Number.isInteger(Number(raw.trang)) && Number(raw.trang) > 0 ? Number(raw.trang) : 0;
  const doan = Number.isInteger(Number(raw.doan)) && Number(raw.doan) > 0 ? Number(raw.doan) : 0;
  if (!idTaiLieu) return null;
  return { idTaiLieu, phamVi, trang, doan };
}

function parsePriorSources(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && item.idTaiLieu !== undefined && Number.isInteger(Number(item.doan)) && Number(item.doan) > 0)
    .slice(0, 4)
    .map((item) => ({ idTaiLieu: String(item.idTaiLieu).slice(0, 64), doan: Number(item.doan) }));
}

function trangThaiChatbot(req, res) {
  const { sanSang, model } = cauHinhAI();
  res.set('Cache-Control', 'no-store');
  return res.json({ aiSanSang: sanSang, model, duLieuSanSang: true, ragSanSang: true, agentSanSang: true, coCheRag: 'hybrid-bm25-vector-64d-verified' });
}

async function guiTinNhan(req, res) {
  res.set('Cache-Control', 'no-store');
  const {
    tinNhan: input,
    lichSu = [],
    cheDo = 'du_lieu',
    dongYGuiAI,
    dungDuLieuCaNhan = false,
    dungAI = false,
    nguCanhTaiLieu = null,
    lichSuTaiLieu = [],
    nguonTruoc = [],
  } = req.body || {};
  let tinNhan = input;
  const rawDungAI = req.body?.dungAI;

  if (typeof tinNhan !== 'string' || !tinNhan.trim() || tinNhan.length > CHATBOT.MAX_MESSAGE_LENGTH) return res.status(400).json({ message: 'Nhập câu hỏi từ 1 đến 2000 ký tự.' });
  if (!['auto', 'du_lieu', 'ai', 'tai_lieu'].includes(cheDo) || typeof dungDuLieuCaNhan !== 'boolean') return res.status(400).json({ message: 'Chế độ trò chuyện không hợp lệ.' });
  if (!Array.isArray(lichSu) || lichSu.length > CHATBOT.MAX_HISTORY_LENGTH || lichSu.some(t => !t || !['user', 'bot'].includes(t.vaiTro) || typeof t.noiDung !== 'string' || !t.noiDung.trim() || t.noiDung.length > CHATBOT.MAX_MESSAGE_LENGTH || (t.coDuLieuCaNhan !== undefined && typeof t.coDuLieuCaNhan !== 'boolean')) || lichSu.reduce((n, t) => n + t.noiDung.length, 0) > CHATBOT.MAX_HISTORY_CHARACTERS) return res.status(400).json({ message: 'Lịch sử trò chuyện quá dài hoặc không hợp lệ. Hãy bắt đầu cuộc trò chuyện mới.' });
  const safeLichSu = typeof filterHistoryForAI === 'function' ? filterHistoryForAI(lichSu, dungDuLieuCaNhan) : lichSu;

  const docScope = parseDocScope(nguCanhTaiLieu);
  const priorSources = parsePriorSources(nguonTruoc);
  const ragOpts = {
    nguCanhTaiLieu: docScope,
    lichSuTaiLieu: Array.isArray(lichSuTaiLieu) ? lichSuTaiLieu : [],
    nguonTruoc: priorSources,
  };

  try {
    const gradeScaleOption = resolveGradeScaleOption(req.body);

    if (cheDo === 'auto') {
      if (!docScope && !/tai lieu|van ban|giao trinh/.test(normalize(tinNhan))) {
        const guideAnswer = answerLifeHubHelp(normalize(tinNhan));
        if (guideAnswer) return res.json(guideAnswer);
      }
      if (isActionCommandIntent(tinNhan)) {
        const proposal = await proposeAgentAction({
          tinNhan: tinNhan.trim(),
          dungAI: dungAI === true,
          dongYGuiAI: dongYGuiAI === true,
        });
        if (proposal) return res.json(proposal);
      }

      const scopedDocActive = Boolean(docScope?.idTaiLieu && docScope.phamVi !== 'tat_ca');
      tinNhan = resolvePeriodFollowUp(tinNhan, req.body.chuDeTruoc);
      const q = normalize(tinNhan);
      const refersToDocument = /\b(?:theo tai lieu|trong tai lieu|tai lieu|van ban|doan (?:nay|tren|van)|trong bai|theo bai|giao trinh|trang \d+|muc \d+|chuong \d+|noi dung (?:nay|tren|file)|file (?:nay|pdf|docx)|tep (?:nay|pdf|docx)|quy dinh|quy che)\b/.test(q);
      const ownContext = isClearPersonalDataQuery(q);
      if (!refersToDocument && (!scopedDocActive || ownContext)) {
        const clauses = splitTopicClauses(tinNhan);
        if (clauses?.clarification) return res.json(clauses.clarification);
        const topics = clauses ? [...new Set(clauses.flatMap(c => c.topics))] : topicsFor(tinNhan);
        const useAI = dungAI === true && dongYGuiAI === true && dungDuLieuCaNhan === true && cauHinhAI().sanSang &&
          (clauses?.length > 1 || !isDirectLookup(tinNhan, topics));
        const hasScopedHelpers = typeof layDeadlineTheoKy === 'function' || typeof layThuChiTheoKy === 'function' || typeof detectFinanceScope === 'function';

        if (clauses && !useAI) {
          const results = await Promise.all(clauses.map(c => resolveDataQuery(req.user.id, c.topics, c.text, gradeScaleOption)));
          return res.json({
            nguon: 'du_lieu',
            chuDe: topics.length === 1 ? topics[0] : null,
            traLoi: results.map(r => r.traLoi).filter(Boolean).join('\n').trim() || EMPTY_DATA_FALLBACK,
            capNhatLuc: results.at(-1)?.capNhatLuc || new Date().toISOString(),
          });
        }

        if (topics.length) {
          if (useAI) {
            if (hasScopedHelpers) {
              const items = clauses || [{ text: tinNhan, topics }];
              const results = await Promise.all(items.map(c => resolveDataQuery(req.user.id, c.topics, c.text, gradeScaleOption, { includeRawData: true })));
              const exactLocalReply = results.map(r => r.traLoi).filter(Boolean).join('\n').trim() || EMPTY_DATA_FALLBACK;
              const capNhatLuc = results.at(-1)?.capNhatLuc || new Date().toISOString();
              if (results.some(r => r.clarification)) {
                return res.json({ nguon: 'goi_y', traLoi: exactLocalReply, capNhatLuc });
              }
              const scopedSummary = {
                capNhatLuc,
                muiGio: 'Asia/Ho_Chi_Minh',
                phamVi: 'Dữ liệu đã lọc đúng theo từng vế, kỳ thời gian và bộ lọc của câu hỏi.',
                cacVe: results.map(r => r._raw),
              };
              try {
                const answer = await hoiGemini({ tinNhan: tinNhan.trim(), lichSu: safeLichSu, duLieu: scopedSummary });
                return res.json({ ...answer, nguon: 'ai', chuDe: topics.length === 1 ? topics[0] : null, coDuLieuCaNhan: true, capNhatLuc });
              } catch (error) {
                if (typeof error.code !== 'string' || !error.code.startsWith('CHATBOT_')) throw error;
                // Reuse the exact scoped local result so timeout/quota never drops periods or filters.
                return res.json({ nguon: 'du_lieu', chuDe: topics.length === 1 ? topics[0] : null, traLoi: exactLocalReply + '\n' + aiFallbackNotice(error.code), capNhatLuc });
              }
            }
            const data = gradeScaleOption
              ? await layDuLieuSinhVien(req.user.id, undefined, new Date(), { gradeScale: gradeScaleOption })
              : await layDuLieuSinhVien(req.user.id);
            try {
              const answer = await hoiGemini({ tinNhan: tinNhan.trim(), lichSu: safeLichSu, duLieu: data });
              return res.json({ ...answer, nguon: 'ai', chuDe: topics.length === 1 ? topics[0] : null, coDuLieuCaNhan: true, capNhatLuc: data.capNhatLuc });
            } catch (error) {
              if (typeof error.code !== 'string' || !error.code.startsWith('CHATBOT_')) throw error;
              const selected = { ...data, hocTap: topics.includes('hocTap') ? data.hocTap : undefined, deadline: topics.includes('deadline') ? data.deadline : undefined, taiChinh: topics.includes('taiChinh') ? data.taiChinh : undefined, lichHoc: topics.includes('lichHoc') ? data.lichHoc : undefined };
              return res.json({ nguon: 'du_lieu', chuDe: topics.length === 1 ? topics[0] : null, traLoi: (traLoiDuLieu(selected, tinNhan) || EMPTY_DATA_FALLBACK) + '\n' + aiFallbackNotice(error.code), capNhatLuc: data.capNhatLuc });
            }
          }
          return res.json(await resolveDataQuery(req.user.id, topics, tinNhan, gradeScaleOption));
        }
      }

      const document = await answerDocumentQuestion(req.user.id, tinNhan.trim(), { ...ragOpts, dungAI: false, dongYGuiAI: false });
      if (scopedDocActive && !refersToDocument && !ownContext && topicsFor(tinNhan).length > 0 && document.thamKhao?.length) {
        return res.json({
          nguon: 'goi_y',
          traLoi: 'Bạn đang mở tài liệu nên mình chưa chắc bạn muốn tra cứu **dữ liệu cá nhân LifeHub** hay **nội dung trong tài liệu đang mở**. Bạn chọn giúp mình nhé:',
          goiY: [
            { label: 'Xem dữ liệu cá nhân', prompt: tinNhan.trim(), forceMode: 'du_lieu' },
            { label: 'Tìm trong tài liệu đang mở', prompt: tinNhan.trim(), forceMode: 'tai_lieu' },
          ],
          thamKhao: [],
        });
      }
      if (document.thamKhao?.length) {
        if (dungAI === true && dongYGuiAI === true && cauHinhAI().sanSang) {
          const ragAnswer = await answerDocumentQuestion(req.user.id, tinNhan.trim(), { ...ragOpts, dungAI: true, dongYGuiAI: true });
          // Never fall back silently to general AI when document excerpts exist (prevents hallucinated citations).
          return res.json(ragAnswer);
        }
        return res.json(document);
      }

      if (scopedDocActive) {
        return res.json({
          ...document,
          canXacNhanKienThucChung: cauHinhAI().sanSang && rawDungAI !== false && dongYGuiAI === true,
          coTheMoRongThuVien: true,
        });
      }

      const clarification = suggestClarification(tinNhan.trim());
      if (clarification) return res.json(clarification);
      if (!cauHinhAI().sanSang || rawDungAI === false || dongYGuiAI !== true) return res.json({ nguon: 'tai_lieu', traLoi: document.traLoi + (cauHinhAI().sanSang ? ' Nếu muốn nhận gợi ý từ AI, bạn có thể bật trong Tùy chọn trợ lý.' : ' Hiện tư vấn AI chưa được bật; tra cứu dữ liệu và tài liệu vẫn dùng được.'), thamKhao: [] });
      const data = dungDuLieuCaNhan
        ? (gradeScaleOption ? await layDuLieuSinhVien(req.user.id, undefined, new Date(), { gradeScale: gradeScaleOption }) : await layDuLieuSinhVien(req.user.id))
        : null;
      const answer = await hoiGemini({ tinNhan: tinNhan.trim(), lichSu: safeLichSu, duLieu: data });
      return res.json({ ...answer, nguon: 'ai', coDuLieuCaNhan: dungDuLieuCaNhan, capNhatLuc: data?.capNhatLuc });
    }
    if (cheDo === 'tai_lieu') return res.json(await answerDocumentQuestion(req.user.id, tinNhan.trim(), { ...ragOpts, dungAI, dongYGuiAI }));
    if (cheDo === 'du_lieu') {
      tinNhan = resolvePeriodFollowUp(tinNhan, req.body.chuDeTruoc);
      const clauses = splitTopicClauses(tinNhan);
      if (clauses?.clarification) return res.json(clauses.clarification);
      if (clauses) {
        const results = await Promise.all(clauses.map(c => resolveDataQuery(req.user.id, c.topics, c.text, gradeScaleOption)));
        const allTopics = [...new Set(clauses.flatMap(c => c.topics))];
        return res.json({
          nguon: 'du_lieu',
          chuDe: allTopics.length === 1 ? allTopics[0] : null,
          traLoi: results.map(r => r.traLoi).filter(Boolean).join('\n').trim() || EMPTY_DATA_FALLBACK,
          capNhatLuc: results.at(-1)?.capNhatLuc || new Date().toISOString(),
        });
      }
      const topics = topicsFor(tinNhan);
      if (!topics.length) return res.json({ nguon: 'du_lieu', traLoi: 'Mình tra cứu được GPA, deadline quá hạn và 7 ngày tới, thu/chi (hôm nay, hôm qua, ngày cụ thể DD/MM/YYYY, tuần này/trước/sau, tháng này, các tháng trước/sau, từng năm và toàn bộ thời gian), lịch học theo thứ, ngày cụ thể hoặc tuần. Để tư vấn hoặc lập kế hoạch, bật AI trong Tùy chọn trợ lý.' });
      return res.json(await resolveDataQuery(req.user.id, topics, tinNhan, gradeScaleOption));
    }
    if (dongYGuiAI !== true) return res.status(400).json({ code: 'CHATBOT_CONSENT', message: 'Vui lòng đồng ý gửi câu hỏi đến Google trước khi dùng AI.' });
    if (!cauHinhAI().sanSang) return res.status(503).json({ code: 'CHATBOT_NOT_CONFIGURED', message: 'Phần tư vấn AI chưa được bật. Bạn vẫn có thể chọn Xem dữ liệu để tra cứu.' });
    const data = dungDuLieuCaNhan
      ? (gradeScaleOption ? await layDuLieuSinhVien(req.user.id, undefined, new Date(), { gradeScale: gradeScaleOption }) : await layDuLieuSinhVien(req.user.id))
      : null;
    const answer = await hoiGemini({ tinNhan: tinNhan.trim(), lichSu: safeLichSu, duLieu: data });
    return res.json({ ...answer, nguon: 'ai', coDuLieuCaNhan: dungDuLieuCaNhan, capNhatLuc: data?.capNhatLuc, kienThucChung: true });
  } catch (error) {
    if (['auto', 'tai_lieu'].includes(cheDo) && error.statusCode) return res.status(error.statusCode).json({ code: error.code || 'CHATBOT_DOCUMENT', message: error.message });
    if (typeof error.code === 'string' && error.code.startsWith('CHATBOT_')) return res.status(error.statusCode).json({ code: error.code, message: error.message });
    return res.status(503).json({ code: 'CHATBOT_DATA', message: 'Chưa đọc được dữ liệu của bạn. Hãy thử lại sau; mình chưa gửi câu hỏi đến AI.' });
  }
}

module.exports = { guiTinNhan, trangThaiChatbot };
