const { categoryLabels } = require('../finance/category.service');
const prisma = require('../../prismaClient');
const { tinhGPAService, canhBaoMonNguyCoService } = require('../academic/academic.service');
const { thongKeTaiChinhService, kiemTraNganSachService } = require('../finance/finance.service');
const { vietnamParts, monthRange } = require('../../utils/date.util');
const { CHATBOT } = require('../../constants');
const { filterSemester, normalizeSemester } = require('../../utils/semester.util');
const { DEFAULT_GRADE_SCALE, GRADE_SCALE_PRESETS } = require('../../utils/grade.util');
const { dateKey, weekStart, plusDays, loadWeek } = require('../thoikhoabieu/adjustments.service');

const CHU_DE = ['hocTap', 'deadline', 'taiChinh', 'lichHoc'];

const ngan = value => String(value || '').slice(0, 160);
function layThuTrongTuan(date) { return vietnamParts(date).weekday + 1; }
function formatTien(value) { return Number(value).toLocaleString('vi-VN').replaceAll('.', ' ') + ' đ'; }
function chuanHoa(text) { return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd').replace(/\s+/g, ' ').trim(); }
function stripNounThuNhap(q) { return q.replace(/\bthu nhap\b/g, 'thunhap'); }
function pad2(n) { return String(n).padStart(2, '0'); }
function isValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || year < 1900 || year > 2100) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function maskSpecificDatesAndExtract(text, now = new Date()) {
  const q = chuanHoa(text);
  const vn = vietnamParts(now);
  const dates = [];
  // Temporarily protect explicit month/year expressions (e.g. "thang 1/2027") from date regexes,
  // then restore them into `masked` so month/year parsers still see them while dates stay masked out.
  const preserved = [];
  let masked = q.replace(/\b(?:thang|t)\s*(?:1[0-2]|0?[1-9])\s*[\/-]\s*(?:19|20)\d{2}\b/g, (m) => {
    const token = `__monthyr_${preserved.length}__`;
    preserved.push(m);
    return token;
  });

  const record = (year, month, day, raw) => {
    if (isValidCalendarDate(year, month, day)) {
      const iso = `${year}-${pad2(month)}-${pad2(day)}`;
      dates.push({ valid: true, year, month, day, iso, label: `${pad2(day)}/${pad2(month)}/${year}`, raw });
    } else {
      dates.push({ valid: false, raw });
    }
  };

  masked = masked.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, (m, y, mo, d) => {
    record(Number(y), Number(mo), Number(d), m);
    return ' ';
  });
  masked = masked.replace(/\b(\d{1,2})\s*([\/-])\s*(\d{1,2})\s*\2\s*(\d{4})\b/g, (m, d, _sep, mo, y) => {
    record(Number(y), Number(mo), Number(d), m);
    return ' ';
  });
  masked = masked.replace(/\bngay\s+(\d{1,2})\s*[\/-]\s*(\d{1,2})\b/g, (m, d, mo) => {
    record(vn.year, Number(mo), Number(d), `${d}/${mo}`);
    return ' ';
  });

  masked = masked.replace(/__monthyr_(\d+)__/g, (_, idx) => preserved[Number(idx)]);
  return { dates, masked };
}

function parseSpecificDates(text, now = new Date()) {
  return maskSpecificDatesAndExtract(text, now).dates;
}

function khoangTaiChinh(text, now = new Date()) {
  const range = khoangDeadline(text, now);
  if (!range) return null;
  if (range.invalidDate || range.clarification) return range;
  if (range.isSpecificDate) return range;
  return { ...range, key: 'range:' + dateKey(range.from) + ':' + dateKey(range.end) };
}

function gradeScaleLabel(gradeScale) {
  if (gradeScale?.scaleId === 'custom') return 'Bảng quy đổi tùy chỉnh';
  const id = gradeScale?.scaleId && GRADE_SCALE_PRESETS[gradeScale.scaleId] ? gradeScale.scaleId : DEFAULT_GRADE_SCALE;
  const preset = GRADE_SCALE_PRESETS[id] || GRADE_SCALE_PRESETS[DEFAULT_GRADE_SCALE];
  return gradeScale?.explicit ? preset.label : preset.label + ' (mặc định)';
}

function khoangDeadline(text, now = new Date()) {
  const folded = chuanHoa(text);
  const { dates } = maskSpecificDatesAndExtract(text, now);
  const span = /\btu\s+(?:ngay\s+)?(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{4})?)\s+(?:den|toi)\s+(?:ngay\s+)?(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}(?:[/-]\d{4})?)\b/.exec(folded);
  if (span) {
    const [first, last] = span.slice(1).map(s => parseSpecificDates('ngay ' + s, now)[0]);
    if (!first?.valid || !last?.valid || first.iso > last.iso) return { clarification: 'Khoảng ngày không hợp lệ. Hãy nhập ngày đầu và ngày cuối theo thứ tự tăng dần.' };
    return {
      from: new Date(first.iso + 'T00:00:00+07:00'),
      end: new Date(plusDays(last.iso, 1) + 'T00:00:00+07:00'),
      label: 'Từ ' + first.label + ' đến ' + last.label, key: 'range:' + first.iso + ':' + last.iso,
    };
  }
  if (dates.length > 1 || /\btu\s+(?:ngay\s+)?\d{1,4}[/-]\d{1,2}(?:[/-]\d{1,4})?\s+(?:den|toi)\b/.test(folded)) {
    return { clarification: 'Bạn muốn tra từ ngày nào đến ngày nào? Hãy ghi đủ hai ngày.' };
  }
  if (/\b(?:thu\s*(?:hai|ba|tu|bon|nam|sau|bay|[2-7])|chu nhat|cn)\b/.test(folded) && (dates.length || /\btuan (?:nay|sau|toi|truoc)\b/.test(folded))) {
    const day = khoangLich(text, now);
    if (day.clarification) return day;
    return { from: new Date(day.from + 'T00:00:00+07:00'), end: new Date(plusDays(day.to, 1) + 'T00:00:00+07:00'), label: day.label, isSpecificDate: true, key: 'date:' + day.from };
  }
  if (dates.length) {
    const first = dates[0];
    if (!first.valid) return { invalidDate: first.raw, key: `invalid:${first.raw}` };
    const nextDay = plusDays(first.iso, 1);
    return {
      from: new Date(first.iso + 'T00:00:00+07:00'),
      end: new Date(nextDay + 'T00:00:00+07:00'),
      label: 'Ngày ' + first.label,
      key: 'date:' + first.iso,
      isSpecificDate: true,
    };
  }
  const q = chuanHoa(text);
  const today = dateKey(now);
  let from, end, label;
  if (/tuan (?:nay|truoc|sau|toi)/.test(q)) {
    const offset = /tuan truoc/.test(q) ? -7 : /tuan (?:sau|toi)/.test(q) ? 7 : 0;
    from = plusDays(weekStart(today), offset);
    end = plusDays(from, 7);
    label = offset < 0 ? 'Tuần trước' : offset > 0 ? 'Tuần sau' : 'Tuần này';
  } else if (/hom nay|bua nay|\bmai\b|hom qua|bua qua|ngay kia/.test(q)) {
    const offset = /hom qua|bua qua/.test(q) ? -1 : /ngay kia/.test(q) ? 2 : /\bmai\b/.test(q) ? 1 : 0;
    from = plusDays(today, offset);
    end = plusDays(from, 1);
    label = offset < 0 ? 'Hôm qua' : offset === 2 ? 'Ngày kia' : offset > 0 ? 'Ngày mai' : 'Hôm nay';
  } else return null;
  return { from: new Date(from + 'T00:00:00+07:00'), end: new Date(end + 'T00:00:00+07:00'), label };
}

function extractDeadlineFilters(text) {
  const q = chuanHoa(text);
  const pendingPattern = /\b(?:chua\s+(?:xong|hoan thanh|hoan tat|lam|nop|kip)|khong\s+hoan thanh|(?:can|phai|se|con phai|con can|sap)\s+(?:lam\s+)?(?:hoan thanh|hoan tat|lam|nop|xong)|(?:hoan thanh|xong)\s+chua|con lai|dang lam|con no|cho xu ly|dang cho)\b/g;
  const hasPending = pendingPattern.test(q);
  // Remove pending phrases before checking completed phrases so "chưa xong" never triggers "xong" alone.
  const withoutPending = q.replace(new RegExp(pendingPattern.source, 'g'), ' ');
  const hasCompleted = /\b(?:da\s+(?:xong|hoan thanh|hoan tat|lam|nop)|(?:xong|hoan thanh|hoan tat)\s+roi|(?:da\s+)?done)\b/.test(withoutPending)
    || /\b(?:xong|hoan thanh|hoan tat)\b/.test(withoutPending);

  let trangThai;
  let statusText = '';
  let bothStatuses = false;
  if (hasPending && hasCompleted) {
    trangThai = undefined;
    statusText = 'đã xong và chưa xong';
    bothStatuses = true;
  } else if (hasPending) {
    trangThai = { not: 'hoan_thanh' };
    statusText = 'chưa xong';
  } else if (hasCompleted) {
    trangThai = 'hoan_thanh';
    statusText = 'đã xong';
  }

  const qForPriority = q
    .replace(/\bco\s+(?:quan trong|khan cap|gap)\s+(?:khong|ko|k)\b/g, ' ')
    .replace(/\b(?:muc\s+(?:do\s+)?)?uu tien\s+(?:nhu\s+)?(?:the nao|ra sao|gi|nao)\b/g, ' ')
    .replace(/\bmuc do\s+(?:uu tien|quan trong)\b/g, ' ');
  let doUuTien;
  let priorityText = '';
  if (
    /\b(?:deadline|viec|cong viec|bai|nhiem vu)\s+(?:nao\s+)?(?:rat\s+)?(?:uu tien cao|khan cap|quan trong|gap)\b/.test(qForPriority)
    || /\b(?:chi|loc|xem|tim|cac|nhung)\s+(?:deadline|viec|cong viec|nhiem vu)?\s*(?:uu tien cao|khan cap|quan trong)\b/.test(qForPriority)
    || /\b(?:uu tien cao|khan cap)\s+(?:nao|chua xong|da xong)\b/.test(qForPriority)
    || /\buu tien\s+cao\b/.test(qForPriority)
  ) {
    doUuTien = 'cao';
    priorityText = 'khẩn cấp';
  } else if (
    /\buu tien\s+thap\b/.test(qForPriority)
    || /\b(?:deadline|viec|cong viec|nhiem vu)\s+(?:nao\s+)?(?:muc\s+)?thap\b/.test(qForPriority)
  ) {
    doUuTien = 'thap';
    priorityText = 'ưu tiên thấp';
  } else if (
    /\buu tien\s+binh thuong\b/.test(qForPriority)
    || /\b(?:deadline|viec|cong viec|nhiem vu)\s+(?:nao\s+)?binh thuong\b/.test(qForPriority)
  ) {
    doUuTien = 'binh_thuong';
    priorityText = 'bình thường';
  }

  const filterLabel = [priorityText, statusText].filter(Boolean).join(', ');
  return { doUuTien, trangThai, filterLabel, bothStatuses };
}

async function layDeadlineTheoKy(userId, text, now = new Date()) {
  const period = khoangDeadline(text, now);
  if (!period) return null;
  if (period.clarification) return period.clarification;
  if (period.invalidDate) {
    return { label: 'Ngày ' + period.invalidDate, invalidDate: period.invalidDate, total: 0, items: [] };
  }
  const filters = extractDeadlineFilters(text);
  const where = { idNguoiDung: userId, xoaLuc: null, hanChot: { gte: period.from, lt: period.end } };
  if (filters.doUuTien) where.doUuTien = filters.doUuTien;
  if (filters.trangThai) where.trangThai = filters.trangThai;
  const [items, total] = await Promise.all([
    prisma.deadline.findMany({ where, orderBy: { hanChot: 'asc' }, take: 30,
      select: { tieuDe: true, hanChot: true, doUuTien: true, trangThai: true } }),
    prisma.deadline.count({ where }),
  ]);
  return {
    label: period.label,
    ...(filters.filterLabel ? { filterLabel: filters.filterLabel } : {}),
    total,
    items: items.map(d => ({
      tieuDe: ngan(d.tieuDe), hanChot: d.hanChot.toISOString(),
      uuTien: d.doUuTien === 'cao' ? 'Khẩn cấp' : d.doUuTien === 'thap' ? 'Thấp' : 'Bình thường',
      hoanThanh: d.trangThai === 'hoan_thanh',
    })),
  };
}

async function layThuChiTheoKy(userId, text, now = new Date()) {
  const period = khoangTaiChinh(text, now);
  if (!period) return null;
  if (period.clarification) return period.clarification;
  if (period.invalidDate) {
    return `Ngày ${period.invalidDate} không hợp lệ. Bạn vui lòng kiểm tra lại ngày/tháng/năm.`;
  }
  const q = chuanHoa(text).replace(/\bthu\s*(?:hai|ba|tu|nam|sau|bay|[2-7])\b/g, '');
  const asksExpense = /\b(?:chi|tieu)\b/.test(q);
  const asksIncome = /\bthu\b/.test(q);
  const byCategory = asksExpense && !asksIncome && /\b(?:gi|khoan nao|danh muc nao)\b/.test(q);
  const rows = await prisma.giaoDich.groupBy({
    by: byCategory ? ['loai', 'danhMuc'] : ['loai'],
    where: { idNguoiDung: userId, ngayGiaoDich: { gte: period.from, lt: period.end }, ...(byCategory ? { loai: 'chi' } : {}) },
    _sum: { soTien: true }, _count: { _all: true },
  });
  if (byCategory) {
    if (!rows.length) return period.label + ' bạn chưa có khoản chi nào.';
    const labels = await categoryLabels(userId);
    const categories = rows.sort((a, b) => b._sum.soTien - a._sum.soTien)
      .map(row => formatTien(row._sum.soTien) + ' (' + (labels['chi:' + row.danhMuc] || labels[row.danhMuc] || 'Khác') + ')');
    return period.label + ' bạn đã chi ' + categories.join(', ') + '.';
  }
  if (!rows.length) return period.label + ' chưa có giao dịch nào.';
  const totals = thongKeTaiChinhService(rows.map(row => ({ loai: row.loai, soTien: row._sum.soTien })));
  if (asksExpense && !asksIncome) return period.label + ' bạn đã chi ' + formatTien(totals.tongChi) + '.';
  if (asksIncome && !asksExpense) return period.label + ' bạn đã thu ' + formatTien(totals.tongThu) + '.';
  return period.label + ' bạn đã chi ' + formatTien(totals.tongChi) + ', thu ' + formatTien(totals.tongThu) + '.';
}

function khoangLich(text, now = new Date()) {
  const q = chuanHoa(text), today = dateKey(now);
  const dates = parseSpecificDates(q, now);
  if (dates.length > 1) return { clarification: 'Bạn muốn xem lịch ngày nào? Hãy hỏi từng ngày hoặc tách các ngày bằng từ “và”.' };
  const exact = dates[0];
  if (exact && !exact.valid) return { clarification: 'Ngày ' + exact.raw + ' không hợp lệ. Hãy kiểm tra lại ngày, tháng và năm.' };
  const days = { hai: 2, ba: 3, tu: 4, bon: 4, nam: 5, sau: 6, bay: 7 };
  const dow = /\b(?:thu\s*(hai|ba|tu|bon|nam|sau|bay|[2-7])|chu nhat|cn)\b/.exec(q);
  const weekday = dow && (dow[1] ? days[dow[1]] || Number(dow[1]) : 8);
  const week = /\btuan (truoc|sau|toi|nay)\b/.exec(q);
  const shift = !week || week[1] === 'nay' ? 0 : week[1] === 'truoc' ? -7 : 7;
  const monday = plusDays(weekStart(today), shift);
  if (exact) {
    if (weekday && plusDays(weekStart(exact.iso), weekday - 2) !== exact.iso) {
      return { clarification: 'Thứ và ngày ' + exact.label + ' không khớp. Bạn muốn xem lịch theo thứ hay theo ngày?' };
    }
    return { from: exact.iso, to: exact.iso, label: 'Ngày ' + exact.label };
  }
  if (weekday) {
    let day = plusDays(monday, weekday - 2);
    if (!week && day < today) day = plusDays(day, 7);
    const label = (weekday === 8 ? 'Chủ nhật' : 'Thứ ' + weekday) + ' ' + day.split('-').reverse().join('/');
    return { from: day, to: day, label };
  }
  if (week) return { from: monday, to: plusDays(monday, 6), label: shift === 0 ? 'Tuần này' : shift > 0 ? 'Tuần sau' : 'Tuần trước' };
  const offset = /hom qua|bua qua/.test(q) ? -1 : /ngay kia/.test(q) ? 2 : /\bmai\b/.test(q) ? 1 : 0;
  const day = plusDays(today, offset);
  return { from: day, to: day, label: offset === -1 ? 'Hôm qua' : offset === 1 ? 'Ngày mai' : offset === 2 ? 'Ngày kia' : 'Hôm nay' };
}

function detectFinancePeriods(q, curMonth, curYear) {
  const months = [];
  const years = [];
  const seenMonths = new Set();
  const seenYears = new Set();
  const addMonth = (month, year, isCurrent = false) => {
    const key = `${month}:${year ?? 'any'}`;
    if (!seenMonths.has(key)) {
      seenMonths.add(key);
      months.push({ month, year, isCurrent });
    }
  };
  const addYear = (year) => {
    if (!seenYears.has(year)) {
      seenYears.add(year);
      years.push(year);
    }
  };

  if (/\bthang nay\b/.test(q)) addMonth(curMonth, curYear, true);
  if (/\bthang (?:sau|toi)\b/.test(q)) {
    addMonth(curMonth === 12 ? 1 : curMonth + 1, curMonth === 12 ? curYear + 1 : curYear);
  }
  if (/\bthang truoc\b/.test(q)) {
    addMonth(curMonth === 1 ? 12 : curMonth - 1, curMonth === 1 ? curYear - 1 : curYear);
  }

  let qRemaining = maskSpecificDatesAndExtract(q).masked;
  const monthRegex = /\b(?:thang|t)\s*(1[0-2]|0?[1-9])(?:\s*(?:\/|-|nam)\s*(20\d{2}|19\d{2}))?\b/g;
  qRemaining = qRemaining.replace(monthRegex, (_, m, y) => {
    addMonth(Number(m), y ? Number(y) : /\bngan sach\b/.test(q) ? curYear : null);
    return ' ';
  });

  if (/\bnam nay\b/.test(qRemaining)) addYear(curYear);
  if (/\bnam (?:sau|toi)\b/.test(qRemaining)) addYear(curYear + 1);
  if (/\bnam (?:ngoai|truoc)\b/.test(qRemaining)) addYear(curYear - 1);

  const yearRegex = /\b(?:nam\s+)?(20\d{2}|19\d{2})\b/g;
  let ym;
  while ((ym = yearRegex.exec(qRemaining)) !== null) {
    addYear(Number(ym[1]));
  }

  // If a single month without explicit year is paired with a single standalone year (e.g. "tháng 10 năm 2026"),
  // let the year scope apply when the query didn't separate them by conjunctions.
  if (months.length === 1 && months[0].year === null && years.length === 1 && !/\b(?:va|con|voi)\b|,/.test(q)) {
    months[0].year = years[0];
    years.length = 0;
  }

  return { months, years };
}

function detectFinanceScope(text, now = new Date()) {
  const q = chuanHoa(text);
  const financePeriod = khoangTaiChinh(q, now);
  if (financePeriod) {
    if (financePeriod.invalidDate) return { kind: 'date', key: financePeriod.key };
    return financePeriod.isSpecificDate
      ? { kind: 'date', key: financePeriod.key }
      : { kind: 'range' };
  }
  const vn = vietnamParts(now);
  const { months, years } = detectFinancePeriods(q, vn.month, vn.year);
  const hasExplicitAllTime = /(?:tat ca|toan bo|toan)\s+thoi gian|toan bo lich su|tat ca cac nam|moi thoi gian|cac nam|tu truoc/.test(q);
  if (hasExplicitAllTime && (months.length > 0 || years.length > 0)) return { kind: 'multi' };
  if (months.length === 1 && years.length === 0) {
    const m = months[0];
    if (m.year != null) return { kind: 'month', month: m.month, year: m.year, isCurrent: m.isCurrent };
    return { kind: 'multi' };
  }
  if (years.length === 1 && months.length === 0) {
    return { kind: 'year', year: years[0] };
  }
  if (months.length > 0 || years.length > 0) return { kind: 'multi' };
  if (/toan bo|tat ca|toan thoi gian|lich su|cac nam|tu truoc|tong hop/.test(q)) return { kind: 'allTime' };
  return null;
}

// Data mode only handles periods it actually queries.
function timChuDe(text) {
  const q = chuanHoa(text);
  const qForVerb = stripNounThuNhap(q);
  // Bypass data mode for queries regarding admissions, universities, or external advice:
  if (/diem chuan|diem trung tuyen|diem xet tuyen|diem san|tuyen sinh|dai hoc|cao dang|truong |thi tot nghiep|on thi|nganh hoc|khoi thi/.test(q)) return [];
  if (/tu van|goi y|ke hoach|lam sao|nen |cach |huong dan|la gi|cong thuc|tinh (?:sao|the nao)|tinh .*the nao|\b(?:nhap|them|sua|xoa|quet)\b|muc tieu|tiet kiem|thang truoc|thang sau|thang toi|nam ngoai|nam sau|nam toi|nam truoc|thang \d|thang mot|thang hai|thang ba/.test(qForVerb)) return [];
  const deadline = /\b(?:deadline|han chot|han nop|sap den han|qua han|cong viec|nhiem vu|viec\s+(?:nao|gi|can\s+(?:lam|nop|hoan thanh|hoan tat)|phai\s+(?:lam|nop|hoan thanh|hoan tat)|(?:rat\s+)?(?:khan cap|quan trong|gap)|uu tien(?:\s+(?:cao|thap|binh thuong))?|chua\s+(?:xong|hoan thanh|hoan tat|lam|nop)|da\s+(?:xong|hoan thanh|hoan tat|lam|nop)|binh thuong|muc thap|thap)|bai\s+(?:can |phai )?nop)\b/.test(q);
  const schedule = /\b(?:tkb|lich hoc|buoi hoc|tiet hoc|thoi khoa bieu|hoc (?:mon )?(?:gi|di|nao)|(?:mai|hom nay) .*?(?:hoc|lich)|(?:mai|hom nay) (?:hoc|lich))\b/.test(q);
  const finance = /thu chi|chi tieu|(?:chi|tieu|thu) (?:het |duoc )?(?:bao nhieu|may dong)|\b(?:chi|tieu) (?:tien |cho |cai )?(?:gi|khoan nao)\b|con bao nhieu tien|tong chi|tong thu|thu nhap|so du|ngan sach|tai chinh/.test(q);
  // Explicit dates must stay on the requested personal-data topic.
  const hasSlashOrIsoDate = /\b\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?\b/.test(q) || /\b\d{4}-\d{1,2}-\d{1,2}\b/.test(q);
  if (hasSlashOrIsoDate) {
    const { dates } = maskSpecificDatesAndExtract(text);
    if (!dates.length) return [];
    const datedTopics = [];
    if (deadline) datedTopics.push('deadline');
    if (finance) datedTopics.push('taiChinh');
    if (schedule) datedTopics.push('lichHoc');
    return datedTopics;
  }
  const historical = /hom qua|bua qua|ngay kia|tuan truoc|tuan sau|tuan toi|tuan nay/.test(q);
  if (historical) {
    const topics = [];
    if (deadline) topics.push('deadline');
    if (finance) topics.push('taiChinh');
    if (schedule || /\b(?:hoc|lich)\b/.test(q)) topics.push('lichHoc');
    return topics;
  }
  const topics = [];
  if ((/(?:bao nhieu|may) mon(?: hoc)?\b/.test(q) && !schedule) || /\bgpa\b|mon nguy co|\bdiem (?:mon|hoc|tich luy|trung binh|cua toi|tong ket)\b|\bbang diem\b|\bdiem so\b/.test(q) || (/diem/.test(q) && !/chuan|san|tuyen|thi/.test(q))) topics.push('hocTap');
  if (deadline) topics.push('deadline');
  if (finance) topics.push('taiChinh');
  if (schedule) topics.push('lichHoc');
  return topics;
}

function vietnamDateOnly(date) {
  const p = vietnamParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

function tongHopTaiChinhLichSu(allTransactions, labels) {
  if (!Array.isArray(allTransactions) || !allTransactions.length) {
    return {
      toanThoiGian: { tongThu: 0, tongChi: 0, soDu: 0, soGiaoDich: 0, tuNgay: null, denNgay: null },
      theoNam: [],
      cacThangCoGiaoDich: [],
    };
  }
  const byYear = new Map();
  const byMonth = new Map();
  let minDay = null;
  let maxDay = null;
  for (const tx of allTransactions) {
    const p = vietnamParts(tx.ngayGiaoDich);
    const day = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
    if (!minDay || day < minDay) minDay = day;
    if (!maxDay || day > maxDay) maxDay = day;
    if (!byYear.has(p.year)) byYear.set(p.year, []);
    byYear.get(p.year).push(tx);
    const monthKey = `${p.year}-${String(p.month).padStart(2, '0')}`;
    if (!byMonth.has(monthKey)) byMonth.set(monthKey, { thang: p.month, nam: p.year, list: [], chiCat: new Map() });
    const entry = byMonth.get(monthKey);
    entry.list.push(tx);
    if (tx.loai === 'chi') {
      const catName = labels['chi:' + tx.danhMuc] || labels[tx.danhMuc] || 'Khác';
      entry.chiCat.set(catName, (entry.chiCat.get(catName) || 0) + Number(tx.soTien || 0));
    }
  }
  const overall = thongKeTaiChinhService(allTransactions);
  const theoNam = [...byYear.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([nam, list]) => {
      const s = thongKeTaiChinhService(list);
      return { nam, tongThu: s.tongThu, tongChi: s.tongChi, soDu: s.soDu, soGiaoDich: list.length };
    });
  const cacThangCoGiaoDich = [...byMonth.values()]
    .sort((a, b) => (b.nam - a.nam) || (b.thang - a.thang))
    .slice(0, 36)
    .map(m => {
      const s = thongKeTaiChinhService(m.list);
      return {
        thang: m.thang,
        nam: m.nam,
        tongThu: s.tongThu,
        tongChi: s.tongChi,
        soDu: s.soDu,
        soGiaoDich: m.list.length,
        chiTheoDanhMuc: [...m.chiCat.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([danhMuc, soTien]) => ({ danhMuc, soTien })),
      };
    });
  return {
    toanThoiGian: { tongThu: overall.tongThu, tongChi: overall.tongChi, soDu: overall.soDu, soGiaoDich: allTransactions.length, tuNgay: minDay || vietnamDateOnly(allTransactions[0].ngayGiaoDich), denNgay: maxDay || vietnamDateOnly(allTransactions[0].ngayGiaoDich) },
    theoNam,
    cacThangCoGiaoDich,
  };
}

function buildMonthEntryFromGroups(groups, month, year, labels) {
  if (!Array.isArray(groups) || !groups.length) return null;
  const transactions = groups.map(g => ({ loai: g.loai, danhMuc: g.danhMuc, soTien: g._sum.soTien || 0 }));
  const stats = thongKeTaiChinhService(transactions);
  const chiCat = new Map();
  let count = 0;
  for (const g of groups) {
    count += g._count?._all || 0;
    if (g.loai === 'chi') {
      const catName = labels['chi:' + g.danhMuc] || labels[g.danhMuc] || 'Khác';
      chiCat.set(catName, (chiCat.get(catName) || 0) + Number(g._sum?.soTien || 0));
    }
  }
  return {
    thang: month,
    nam: year,
    tongThu: stats.tongThu,
    tongChi: stats.tongChi,
    soDu: stats.soDu,
    soGiaoDich: count,
    chiTheoDanhMuc: [...chiCat.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([danhMuc, soTien]) => ({ danhMuc, soTien })),
  };
}

function summarizeHocTapScope(courses, scaleId, customTiers, hocKy = '') {
  const { gpa, gpaHe4, chiTiet, hasScale4Grades, hasScale10Grades } = tinhGPAService(courses, scaleId, customTiers);
  const hasConverted4 = chiTiet.some(m => m.includedInGpa && m.diem4 !== null && m.source4 === 'converted');
  return {
    hocKy,
    gpa: hasScale10Grades ? gpa : null,
    gpaHe4: hasScale4Grades ? gpaHe4 : null,
    hasConverted4,
    soMon: courses.length,
    chiTiet,
  };
}

// All reads use the authenticated user. No raw transactions, email, password, IDs or notes enter the AI summary.
async function layDuLieuSinhVien(userId, topics = CHU_DE, now = new Date(), options = {}) {
  const vn = vietnamParts(now);
  const { from, to } = monthRange(vn.month, vn.year);
  const tomorrow = new Date(now.getTime() + 86400000);
  const nextWeek = new Date(now.getTime() + CHATBOT.CONTEXT_DEADLINE_DAYS * 86400000);
  const gradeScale = options?.gradeScale || { scaleId: DEFAULT_GRADE_SCALE, customTiers: null, explicit: false };
  const financeScope = options?.financeScope || null;
  const result = { capNhatLuc: now.toISOString(), muiGio: 'Asia/Ho_Chi_Minh', phamVi: 'GPA/deadline: tất cả học kỳ; thu/chi: tháng hiện tại kèm tổng hợp toàn thời gian, từng năm và các tháng có phát sinh giao dịch; lịch học: tuần trước, tuần này và tuần sau của kỳ đang học, có điều chỉnh theo ngày. Lịch dự kiến, không phải điểm danh.' };
  const needsProfile = topics.includes('hocTap') || topics.includes('lichHoc');
  const profilePromise = needsProfile
    ? prisma.nguoiDung.findUnique({ where: { id: userId }, select: { hocKyHienTai: true } })
    : Promise.resolve(null);
  const jobs = [];
  if (topics.includes('hocTap')) jobs.push((async () => {
    const [profile, courses] = await Promise.all([
      profilePromise,
      prisma.monHoc.findMany({
        where: { idNguoiDung: userId },
        select: {
          ten: true,
          hocKy: true,
          tinChi: true,
          tongKetDiem10: true,
          tongKetDiem4: true,
          tongKetDiemChu: true,
          tinhVaoGpa: true,
          nguonDiem: true,
          diems: { select: { diem: true, trongSo: true } },
        },
      }),
    ]);
    const hocKyHienTai = normalizeSemester(profile?.hocKyHienTai);
    const overall = summarizeHocTapScope(courses, gradeScale.scaleId, gradeScale.customTiers);
    const semesterKeys = [...new Set([
      ...(hocKyHienTai ? [hocKyHienTai] : []),
      ...courses.map(c => normalizeSemester(c.hocKy)).filter(Boolean),
    ])];
    const gpaTheoHocKy = semesterKeys.map((sem) => {
      const semCourses = filterSemester(courses, sem);
      const summary = summarizeHocTapScope(semCourses, gradeScale.scaleId, gradeScale.customTiers, sem);
      return {
        hocKy: sem,
        gpa: summary.gpa,
        gpaHe4: summary.gpaHe4,
        hasConverted4: summary.hasConverted4,
        soMon: summary.soMon,
      };
    });
    const mapNguyCo = m => ({
      ten: ngan(m.ten),
      hocKy: ngan(m.hocKy || ''),
      diem: m.diemHienTai ? `${m.diemHienTai}/10` : (m.diem4 !== null ? `${m.diem4}/4` : null),
    });
    const monNguyCoTheoHocKy = Object.fromEntries(semesterKeys.map((sem) => {
      const semCourses = filterSemester(courses, sem);
      return [sem, canhBaoMonNguyCoService(semCourses, undefined, gradeScale.scaleId, gradeScale.customTiers).slice(0, 5).map(mapNguyCo)];
    }));
    result.hocTap = {
      hocKyHienTai,
      gpa: overall.gpa,
      gpaHe4: overall.gpaHe4,
      hasConverted4: overall.hasConverted4,
      gpaTheoHocKy,
      thangDiem: {
        id: gradeScale.scaleId,
        nhan: gradeScaleLabel(gradeScale),
        macDinh: !gradeScale.explicit,
      },
      soMon: courses.length,
      monHoc: overall.chiTiet.map(({ ten, hocKy, diem10, diem4, diemChu, source10, source4, sourceLetter, isSpecialPass, includedInGpa }) => ({
        ten: ngan(ten),
        hocKy: ngan(normalizeSemester(hocKy)),
        diem10,
        diem4,
        diemChu,
        source10,
        source4,
        sourceLetter,
        isSpecialPass,
        includedInGpa,
      })),
      monNguyCo: canhBaoMonNguyCoService(courses, undefined, gradeScale.scaleId, gradeScale.customTiers).slice(0, 5).map(mapNguyCo),
      monNguyCoTheoHocKy,
      trongSoLoi: courses.some(m => m.diems.reduce((sum, d) => sum + d.trongSo, 0) > 100.000001),
    };
  })());
  if (topics.includes('deadline')) jobs.push((async () => {
    const df = options?.deadlineFilters || {};
    const select = { tieuDe: true, hanChot: true, doUuTien: true, trangThai: true };
    const clean = d => ({
      tieuDe: ngan(d.tieuDe),
      hanChot: d.hanChot.toISOString(),
      uuTien: d.doUuTien === 'cao' ? 'Khẩn cấp' : d.doUuTien === 'thap' ? 'Thấp' : 'Bình thường',
      hoanThanh: d.trangThai === 'hoan_thanh',
    });
    if (df.trangThai === 'hoan_thanh' || df.bothStatuses) {
      const where = { idNguoiDung: userId, xoaLuc: null };
      if (df.trangThai === 'hoan_thanh') where.trangThai = 'hoan_thanh';
      if (df.doUuTien) where.doUuTien = df.doUuTien;
      const [items, total] = await Promise.all([
        prisma.deadline.findMany({ where, orderBy: { hanChot: 'desc' }, take: 30, select }),
        prisma.deadline.count({ where }),
      ]);
      result.deadline = {
        mode: df.bothStatuses ? 'all' : 'completed',
        filterLabel: df.filterLabel || (df.bothStatuses ? 'đã xong và chưa xong' : 'đã xong'),
        total,
        items: items.map(clean),
      };
      return;
    }
    const base = { idNguoiDung: userId, xoaLuc: null, trangThai: df.trangThai || { not: 'hoan_thanh' } };
    if (df.doUuTien) base.doUuTien = df.doUuTien;
    const overdue = { ...base, hanChot: { lt: now } };
    const upcoming = { ...base, hanChot: { gte: now, lte: nextWeek } };
    const [quaHan, sapToi, tongQuaHan, tongSapToi] = await Promise.all([
      prisma.deadline.findMany({ where: overdue, orderBy: { hanChot: 'asc' }, take: 5, select }),
      prisma.deadline.findMany({ where: upcoming, orderBy: { hanChot: 'asc' }, take: 5, select }),
      prisma.deadline.count({ where: overdue }), prisma.deadline.count({ where: upcoming }),
    ]);
    result.deadline = {
      ...(df.filterLabel ? { filterLabel: df.filterLabel } : {}),
      tongQuaHan, tongSapToi, soNgaySapToi: CHATBOT.CONTEXT_DEADLINE_DAYS,
      quaHan: quaHan.map(clean), sapToi: sapToi.map(clean),
    };
  })());
  if (topics.includes('taiChinh')) jobs.push((async () => {
    const isSingleMonthScope = financeScope?.kind === 'month';
    const isCurrentMonthScope = isSingleMonthScope && financeScope.month === vn.month && financeScope.year === vn.year;
    const isOtherMonthScope = isSingleMonthScope && !isCurrentMonthScope;
    const isYearScope = financeScope?.kind === 'year';

    let historyPromise = Promise.resolve([]);
    if (isOtherMonthScope) {
      const targetRange = monthRange(financeScope.month, financeScope.year);
      historyPromise = prisma.giaoDich.groupBy({
        by: ['loai', 'danhMuc'],
        where: { idNguoiDung: userId, ngayGiaoDich: { gte: targetRange.from, lt: targetRange.to } },
        _sum: { soTien: true },
        _count: { _all: true },
      });
    } else if (!isCurrentMonthScope && typeof prisma.giaoDich.findMany === 'function') {
      const where = { idNguoiDung: userId };
      if (isYearScope) {
        const yearFrom = monthRange(1, financeScope.year).from;
        const yearTo = monthRange(1, financeScope.year + 1).from;
        where.ngayGiaoDich = { gte: yearFrom, lt: yearTo };
      }
      historyPromise = prisma.giaoDich.findMany({
        where,
        select: { loai: true, danhMuc: true, soTien: true, ngayGiaoDich: true },
        orderBy: { ngayGiaoDich: 'desc' },
      });
    }

    const budgetMonth = isSingleMonthScope ? financeScope.month : vn.month;
    const budgetYear = isSingleMonthScope ? financeScope.year : vn.year;
    const [groups, budgets, labels, scopedData] = await Promise.all([
      prisma.giaoDich.groupBy({ by: ['loai', 'danhMuc'], where: { idNguoiDung: userId, ngayGiaoDich: { gte: from, lt: to } }, _sum: { soTien: true }, _count: { _all: true } }),
      prisma.nganSach.findMany({ where: { idNguoiDung: userId, thang: budgetMonth, nam: budgetYear }, select: { danhMuc: true, soTienToiDa: true } }),
      categoryLabels(userId),
      historyPromise,
    ]);
    const transactions = groups.map(g => ({ loai: g.loai, danhMuc: g.danhMuc, soTien: g._sum.soTien || 0 }));
    const { tongThu, tongChi, soDu } = thongKeTaiChinhService(transactions);
    let historySummary = {};
    if (isCurrentMonthScope) {
      const currentEntry = buildMonthEntryFromGroups(groups, vn.month, vn.year, labels);
      historySummary = { cacThangCoGiaoDich: currentEntry ? [currentEntry] : [] };
    } else if (isOtherMonthScope) {
      const targetEntry = buildMonthEntryFromGroups(scopedData, financeScope.month, financeScope.year, labels);
      historySummary = { cacThangCoGiaoDich: targetEntry ? [targetEntry] : [] };
    } else if (Array.isArray(scopedData) && scopedData.length > 0) {
      historySummary = tongHopTaiChinhLichSu(scopedData, labels);
    }
    const expenseGroups = isOtherMonthScope ? scopedData : groups;
    const expenses = expenseGroups.filter(g => g.loai === 'chi')
      .map(g => ({ danhMuc: g.danhMuc, soTien: g._sum.soTien || 0 }));
    result.taiChinh = {
      thang: vn.month, nam: vn.year, tongThu, tongChi, soDu, soGiaoDich: groups.reduce((sum, g) => sum + (g._count?._all || 0), 0),
      nganSach: kiemTraNganSachService(budgets, expenses).map(b => ({
        thang: budgetMonth, nam: budgetYear, conLai: b.hanMuc - b.daChi, danhMuc: labels['chi:' + b.danhMuc] || labels[b.danhMuc] || 'Khác', hanMuc: b.hanMuc, daChi: b.daChi, vuot: b.vuotNganSach })),
      ...historySummary,
    };
  })());
  if (topics.includes('lichHoc')) jobs.push((async () => {
    const [profile, rows] = await Promise.all([
      profilePromise,
      prisma.thoiKhoaBieu.findMany({ where: { idNguoiDung: userId }, orderBy: { gioBatDau: 'asc' } }),
    ]);
    const hocKy = normalizeSemester(profile?.hocKyHienTai);
    const base = filterSemester(rows, hocKy, true);
    const today = dateKey(now), next = dateKey(tomorrow);
    const range = options.scheduleRange;
    const start = weekStart(range?.from || today);
    const weeks = await Promise.all((range ? [0] : [-7, 0, 7]).map(offset =>
      loadWeek(prisma, userId, base, plusDays(start, offset))));
    const clean = c => ({ ngay: c.ngayHoc, mon: ngan(c.tenMon), batDau: c.gioBatDau, ketThuc: c.gioKetThuc, phong: ngan(c.phongHoc), hocKy: ngan(c.hocKy) });
    const all = weeks.flatMap(w => w.thoiKhoaBieu).map(clean)
      .filter(c => !range || (c.ngay >= range.from && c.ngay <= range.to));
    result.lichHoc = { hocKy: ngan(hocKy), tuNgay: weeks[0].tuNgay, denNgay: weeks.at(-1).denNgay, lich: all.slice(0, 150), biGioiHan: all.length > 150, homNay: all.filter(c => c.ngay === today), ngayMai: all.filter(c => c.ngay === next) };
  })());
  await Promise.all(jobs);
  return result;
}

function formatChiDanhMuc(list) {
  if (!list?.length) return '';
  return ' Chi theo danh mục: ' + list.map(c => c.danhMuc + ' ' + formatTien(c.soTien)).join(', ') + '.';
}

function budgetLines(f, months, years, allTime) {
  if (allTime || years.length || months.length > 1) return ['Ngân sách được đặt theo tháng. Bạn muốn xem tháng và năm nào?'];
  const month = months[0]?.month ?? f.thang;
  const year = months[0]?.year ?? f.nam;
  const budgets = f.nganSach.filter(b => b.thang === month && b.nam === year);
  if (!budgets.length) return ['Bạn chưa đặt ngân sách tháng ' + month + '/' + year + '.'];
  return ['**Ngân sách tháng ' + month + '/' + year + '**', ...budgets.map(b =>
    '- ' + b.danhMuc + ': đã chi ' + formatTien(b.daChi) + '/' + formatTien(b.hanMuc)
    + (b.conLai < 0 ? ', vượt ' : ', còn lại ') + formatTien(Math.abs(b.conLai)) + '.')];
}

function answerFinanceData(f, q) {
  const parts = [];
  const { months: reqMonths, years: reqYears } = detectFinancePeriods(q, f.thang, f.nam);
  const hasSpecificPeriod = reqMonths.length > 0 || reqYears.length > 0;
  const wantsAllTime = !hasSpecificPeriod && /toan bo|tat ca|toan thoi gian|lich su|cac nam|tu truoc|tong hop/.test(q);

  if (hasSpecificPeriod) {
    for (const mReq of reqMonths) {
      if (mReq.isCurrent) {
        parts.push('**Thu/chi tháng ' + f.thang + '/' + f.nam + '**', 'Thu: ' + formatTien(f.tongThu) + ' · Chi: ' + formatTien(f.tongChi), 'Số dư trong tháng: **' + formatTien(f.soDu) + '** (thu trừ chi).');
        if (!f.soGiaoDich) parts.push('Chưa có giao dịch trong tháng này.');
        continue;
      }
      const matches = (f.cacThangCoGiaoDich || []).filter(m => m.thang === mReq.month && (mReq.year ? m.nam === mReq.year : true));
      if (matches.length) {
        for (const m of matches.slice(0, 3)) {
          parts.push('**Thu/chi tháng ' + m.thang + '/' + m.nam + '** (' + m.soGiaoDich + ' giao dịch)');
          parts.push('Thu: ' + formatTien(m.tongThu) + ' · Chi: ' + formatTien(m.tongChi) + ' · Số dư: **' + formatTien(m.soDu) + '**.' + formatChiDanhMuc(m.chiTheoDanhMuc));
        }
      } else {
        const label = mReq.month + (mReq.year ? '/' + mReq.year : '');
        parts.push('Chưa có giao dịch nào trong tháng ' + label + '.');
        if (f.cacThangCoGiaoDich?.length) {
          parts.push('Các tháng có dữ liệu: ' + f.cacThangCoGiaoDich.slice(0, 6).map(m => 'T' + m.thang + '/' + m.nam).join(', ') + '.');
        }
      }
    }

    for (const targetYear of reqYears) {
      const yearSummary = (f.theoNam || []).find(y => y.nam === targetYear);
      if (yearSummary) {
        parts.push('**Thu/chi năm ' + yearSummary.nam + '** (' + yearSummary.soGiaoDich + ' giao dịch)');
        parts.push('Thu: ' + formatTien(yearSummary.tongThu) + ' · Chi: ' + formatTien(yearSummary.tongChi) + ' · Số dư: **' + formatTien(yearSummary.soDu) + '**.');
        const monthsInYear = (f.cacThangCoGiaoDich || []).filter(m => m.nam === targetYear);
        if (monthsInYear.length) {
          parts.push('Chi tiết các tháng: ' + monthsInYear.map(m => 'T' + m.thang + ' (Thu ' + formatTien(m.tongThu) + ', Chi ' + formatTien(m.tongChi) + ')').join('; ') + '.');
        }
      } else {
        parts.push('Chưa có giao dịch nào trong năm ' + targetYear + '.');
        if (f.theoNam?.length) {
          parts.push('Các năm có dữ liệu: ' + f.theoNam.map(y => y.nam).join(', ') + '.');
        }
      }
    }

    if (/ngan sach/.test(q)) parts.push(...budgetLines(f, reqMonths, reqYears, wantsAllTime));
    return parts;
  }

  const hasOtherPeriodTx = (f.toanThoiGian?.soGiaoDich || 0) > (f.soGiaoDich || 0);

  if (!wantsAllTime || !f.toanThoiGian?.soGiaoDich) {
    parts.push('**Thu/chi tháng ' + f.thang + '/' + f.nam + '**', 'Thu: ' + formatTien(f.tongThu) + ' · Chi: ' + formatTien(f.tongChi), 'Số dư trong tháng: **' + formatTien(f.soDu) + '** (thu trừ chi).');
    if (!f.soGiaoDich) parts.push('Chưa có giao dịch trong tháng này.');
  }
  if ((wantsAllTime || !f.soGiaoDich || hasOtherPeriodTx) && f.toanThoiGian?.soGiaoDich) {
    const all = f.toanThoiGian;
    parts.push('**Tổng hợp toàn bộ thời gian** (' + all.soGiaoDich + ' giao dịch' + (all.tuNgay && all.denNgay ? ', từ ' + all.tuNgay + ' đến ' + all.denNgay : '') + ')');
    parts.push('Thu: ' + formatTien(all.tongThu) + ' · Chi: ' + formatTien(all.tongChi) + ' · Số dư: **' + formatTien(all.soDu) + '**');
    if (f.theoNam?.length) {
      parts.push('Theo năm: ' + f.theoNam.map(y => y.nam + ' (Thu ' + formatTien(y.tongThu) + ', Chi ' + formatTien(y.tongChi) + ', ' + y.soGiaoDich + ' GD)').join('; ') + '.');
    }
    if (f.cacThangCoGiaoDich?.length) {
      parts.push('Các tháng có giao dịch gần nhất: ' + f.cacThangCoGiaoDich.slice(0, 12).map(m => 'T' + m.thang + '/' + m.nam + ' (Thu ' + formatTien(m.tongThu) + ', Chi ' + formatTien(m.tongChi) + ')').join('; ') + '.');
    }
  }
  if (/ngan sach/.test(q)) parts.push(...budgetLines(f, reqMonths, reqYears, wantsAllTime));
  return parts;
}

function detectRequestedGradeScales(q) {
  const idx10 = q.search(/\b(?:he|thang)\s*10\b/);
  const idx4 = q.search(/\b(?:he|thang)\s*4\b/);
  if (idx10 === -1 && idx4 === -1) return ['10', '4'];
  if (idx10 !== -1 && idx4 !== -1) return idx4 < idx10 ? ['4', '10'] : ['10', '4'];
  return idx10 !== -1 ? ['10'] : ['4'];
}

// Match the complete school year before matching a shorter HK number.
function resolveSemesterQuery(question, h) {
  const known = [...new Set([h.hocKyHienTai, ...(h.gpaTheoHocKy || []).map(s => s.hocKy)]
    .map(normalizeSemester).filter(Boolean))].sort((a, b) => b.length - a.length);
  const fold = value => chuanHoa(value).replace(/[–—]/g, '-').replace(/\s*([-\/])\s*/g, '$1');
  const numberYear = /\b(?:hk|hoc ky|ky)\s*(\d+)(?:\s*[-\/,]?\s*(?:nam(?: hoc)?\s*)?((?:19|20)\d{2})(?:\s*[-\/]\s*((?:19|20)\d{2}))?)?\b/;
  const terms = known.map(name => ({ name, match: numberYear.exec(fold(name)) }));
  let q = fold(question).replace(/\b(?:he|thang)\s*(?:10|4|100)\b/g, ' ');
  const found = new Map();
  let clarification = '';
  function add(name, pos) {
    if (!found.has(name)) found.set(name, pos);
  }
  function choose(num, year, end, pos) {
    const key = 'HK' + num + (year ? ' ' + year + (end ? '-' + end : '') : '');
    if (!year && (known.includes('HK' + num) || known.includes(num))) {
      add(known.includes('HK' + num) ? 'HK' + num : num, pos);
      return;
    }
    const matches = terms.filter(t => t.match && t.match[1] === num &&
      (!year || t.match[2] === year) && (!end || t.match[3] === end));
    if (matches.length > 1) {
      clarification = 'Bạn muốn xem học kỳ nào trong các kỳ sau? ' + matches.map(t => t.name).join(', ') + '.';
    } else add(matches[0]?.name || key, pos);
  }
  // Keep a whole exact label, including the year. Leave bare HK1 for the list parser below.
  for (const name of known) {
    const label = fold(name);
    if (/^(?:(?:hk|hoc ky|ky)\s*)?\d+$/.test(label)) continue;
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    q = q.replace(new RegExp('(?<![a-z0-9])' + escaped + '(?![a-z0-9]|[-/]\\d)', 'g'), (token, pos) => {
      add(name, pos);
      return ' '.repeat(token.length);
    });
  }
  q = q.replace(new RegExp(numberYear.source, 'g'), (raw, num, year, end, pos) => {
    if (!year) return raw;
    choose(num, year, end, pos);
    return ' '.repeat(raw.length);
  });
  const list = /\b(?:hk|hoc ky|ky)\s*(\d+(?:[-\/]\d+)?(?:\s*(?:,|va|cung|voi|&)\s*\d+(?:[-\/]\d+)?)*)\b/g;
  for (const m of q.matchAll(list)) {
    const numbers = m[1].split(/\s*(?:,|va|cung|voi|&)\s*/);
    numbers.forEach((num, index) => {
      if (index && /^(?:19|20)\d{2}$/.test(num)) return;
      choose(num, null, null, m.index + index);
    });
  }
  return { semesters: [...found.keys()].sort((a,b) => found.get(a) - found.get(b)), clarification };
}

function findRequestedSemesters(q, h) {
  return resolveSemesterQuery(q, h).semesters;
}

function formatGpaLines(scopeLabel, info, requestedScales, scaleLabel) {
  const lines = [];
  for (const sc of requestedScales) {
    if (sc === '10') {
      lines.push(info?.gpa == null
        ? (scopeLabel ? `Chưa có điểm để tính GPA hệ 10 trong học kỳ ${scopeLabel}.` : 'Chưa có điểm để tính GPA hệ 10.')
        : (scopeLabel ? `GPA học kỳ ${scopeLabel} hệ 10: **${info.gpa}/10**.` : `GPA tích lũy hệ 10: **${info.gpa}/10**.`));
    } else {
      lines.push(info?.gpaHe4 == null
        ? (scopeLabel ? `Chưa có điểm để tính GPA hệ 4 trong học kỳ ${scopeLabel}.` : 'Chưa có điểm để tính GPA hệ 4.')
        : (scopeLabel
          ? `GPA học kỳ ${scopeLabel} hệ 4: **${info.gpaHe4}/4**${info.hasConverted4 ? ` (có điểm Quy đổi theo LifeHub · ${scaleLabel})` : ''}.`
          : `GPA tích lũy hệ 4: **${info.gpaHe4}/4**${info.hasConverted4 ? ` (có điểm Quy đổi theo LifeHub · ${scaleLabel})` : ''}.`));
    }
  }
  return lines;
}

function collectWarningsForSemesters(h, semesters) {
  const seen = new Set();
  const list = [];
  for (const sem of semesters) {
    for (const m of (h.monNguyCoTheoHocKy?.[sem] || [])) {
      const key = `${m.ten}|${m.hocKy}|${m.diem}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(m);
      }
    }
  }
  return list;
}

function matchesCourseName(q, courseName) {
  const normCourse = chuanHoa(courseName).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!normCourse) return false;
  const paddedQ = ' ' + q.replace(/[^a-z0-9]+/g, ' ') + ' ';
  if (normCourse === 'tin') {
    const withoutThongTin = paddedQ.replace(/ thong tin /g, ' ');
    return withoutThongTin.includes(' tin ') || paddedQ.includes(' mon tin ');
  }
  return paddedQ.includes(' ' + normCourse + ' ');
}

function formatCourseScores(m, scaleLabel) {
  const prefix = m.ten + (m.hocKy ? ' (' + m.hocKy + ')' : '');
  if (m.isSpecialPass && m.diemChu) {
    return `${prefix}: ${m.diemChu} (trường công bố, không tính vào GPA).`;
  }
  const presentSources = [
    m.diem10 != null ? m.source10 : null,
    m.diem4 != null ? m.source4 : null,
    m.diemChu != null ? m.sourceLetter : null,
  ].filter(Boolean);
  if (!presentSources.length) {
    return `${prefix}: chưa có điểm.`;
  }
  if (presentSources.every(s => s === 'official')) {
    const raw = [m.diem10 != null && `${m.diem10}/10`, m.diem4 != null && `${m.diem4}/4`, m.diemChu].filter(Boolean);
    return `${prefix}: ${raw.join(' · ')} (trường công bố).`;
  }
  const tagFor = src => src === 'converted' ? 'Quy đổi theo LifeHub' : src === 'component' ? 'tính từ điểm thành phần' : 'trường công bố';
  const items = [];
  let hasConverted = false;
  if (m.diem10 != null) {
    items.push(`${m.diem10}/10 (${tagFor(m.source10)})`);
  } else if (m.diemChu != null || m.diem4 != null) {
    items.push(`chưa có điểm hệ 10 (không suy ngược từ ${m.diemChu != null ? 'điểm chữ' : 'hệ 4'})`);
  }
  if (m.diem4 != null) {
    if (m.source4 === 'converted') hasConverted = true;
    items.push(`${m.diem4}/4 (${tagFor(m.source4)})`);
  }
  if (m.diemChu != null) {
    if (m.sourceLetter === 'converted') hasConverted = true;
    items.push(`${m.diemChu} (${tagFor(m.sourceLetter)})`);
  }
  return `${prefix}: ${items.join(' · ')}.${hasConverted ? ` Đang dùng bảng quy đổi: ${scaleLabel}.` : ''}`;
}

function traLoiDuLieu(data, text) {
  const parts = [];
  if (data.hocTap) {
    const h = data.hocTap;
    const q = chuanHoa(text);
    const scaleLabel = h.thangDiem?.nhan || GRADE_SCALE_PRESETS[DEFAULT_GRADE_SCALE].label + ' (mặc định)';
    const wantsCumulative = /\btich luy\b/.test(q);
    const wantsCurrentSem = !wantsCumulative && /\b(?:hoc ky nay|ky nay|hoc ky hien tai|hk nay)\b/.test(q);
    const selection = wantsCurrentSem || wantsCumulative ? { semesters: [] } : resolveSemesterQuery(q, h);
    if (selection.clarification) return selection.clarification;
    const explicitSems = selection.semesters;
    const requestedSems = wantsCurrentSem
      ? (h.hocKyHienTai ? [normalizeSemester(h.hocKyHienTai)] : [])
      : explicitSems;
    const requestedScales = detectRequestedGradeScales(q);
    const allNamed = (h.monHoc || []).filter(m => m.ten && matchesCourseName(q, m.ten));
    let namedCourses = allNamed;
    let missedCourseInSem = false;

    let warningCourses = [];
    if (wantsCurrentSem && !h.hocKyHienTai) {
      const available = (h.gpaTheoHocKy || []).map(s => s.hocKy).filter(Boolean);
      const example = allNamed.length ? `Điểm môn ${allNamed[0].ten} HK1` : (/(?:bao nhieu|may) mon/.test(q) ? 'Số môn HK1' : 'GPA HK1');
      parts.push(
        'Bạn đang chọn xem tất cả học kỳ nên chưa rõ "học kỳ này" là kỳ nào.'
        + (available.length ? ' Hiện có: ' + available.join(', ') + '.' : '')
        + ` Hãy chọn học kỳ hiện tại hoặc hỏi cụ thể (ví dụ: ${example}, GPA tích lũy).`
      );
      warningCourses = [];
    } else {
      if (namedCourses.length && requestedSems.length) {
        const scoped = namedCourses.filter(m => requestedSems.includes(normalizeSemester(m.hocKy)));
        if (scoped.length) namedCourses = scoped;
        else {
          namedCourses = [];
          missedCourseInSem = true;
        }
      }

      if (missedCourseInSem) {
        parts.push(`Không có môn ${allNamed[0].ten} trong học kỳ ${requestedSems.join(', ')}.`);
        warningCourses = collectWarningsForSemesters(h, requestedSems);
      } else if (namedCourses.length) {
        for (const m of namedCourses) parts.push(formatCourseScores(m, scaleLabel));
        warningCourses = requestedSems.length
          ? collectWarningsForSemesters(h, requestedSems)
          : collectWarningsForSemesters(h, [...new Set(namedCourses.map(m => normalizeSemester(m.hocKy)).filter(Boolean))]);
      } else if (/diem (?:cua )?mon /.test(q)) {
        parts.push('Bạn muốn xem điểm môn nào? Hãy dùng tên môn trong mục Học tập.');
        warningCourses = requestedSems.length ? collectWarningsForSemesters(h, requestedSems) : (h.monNguyCo || []);
      } else if (/(?:bao nhieu|may) mon/.test(q)) {
        if (requestedSems.length) {
          for (const sem of requestedSems) {
            const semInfo = (h.gpaTheoHocKy || []).find(s => normalizeSemester(s.hocKy) === sem);
            parts.push('Bạn có ' + (semInfo?.soMon || 0) + ' môn học trong học kỳ ' + sem + '.');
          }
          warningCourses = collectWarningsForSemesters(h, requestedSems);
        } else {
          parts.push('Bạn có ' + h.soMon + ' môn học trong tất cả học kỳ.');
          warningCourses = h.monNguyCo || [];
        }
      } else if (requestedSems.length) {
        for (const sem of requestedSems) {
          const semInfo = (h.gpaTheoHocKy || []).find(s => normalizeSemester(s.hocKy) === sem);
          parts.push(...formatGpaLines(sem, semInfo, requestedScales, scaleLabel));
        }
        warningCourses = collectWarningsForSemesters(h, requestedSems);
      } else {
        parts.push(...formatGpaLines('', h, requestedScales, scaleLabel));
        warningCourses = h.monNguyCo || [];
      }
      if (h.trongSoLoi) parts.push('Có môn có tổng trọng số vượt 100%. Hãy sửa trọng số trước khi dùng kết quả GPA.');
    }
    if (warningCourses.length) {
      parts.push('Môn có điểm thấp cần chú ý: ' + warningCourses.map(m => m.ten + (m.hocKy ? ' (' + m.hocKy + ')' : '') + ' (' + m.diem + ')').join(', ') + '.');
    }
  }
  if (data.deadline) {
    const d = data.deadline;
    if (d.period) {
      const period = d.period;
      if (period.invalidDate) {
        parts.push(`Ngày ${period.invalidDate} không hợp lệ. Bạn vui lòng kiểm tra lại ngày/tháng/năm.`);
      } else {
        const heading = period.filterLabel ? `${period.label} (${period.filterLabel})` : period.label;
        parts.push('**' + heading + ': ' + period.total + ' công việc**');
        for (const item of period.items) parts.push('- ' + item.tieuDe + ' — ' +
          new Date(item.hanChot).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) +
          ' (' + item.uuTien + (item.hoanThanh ? ', đã hoàn thành' : ', chưa hoàn thành') + ')');
        if (period.total > period.items.length) parts.push('Mở Deadline để xem các việc còn lại.');
      }
    } else if (d.mode === 'completed' || d.mode === 'all') {
      const modeTitle = d.mode === 'all' ? 'Tất cả thời gian' : 'Đã hoàn thành';
      parts.push('**' + modeTitle + ' (' + d.filterLabel + (d.mode === 'all' ? '' : ', tất cả thời gian') + '): ' + d.total + ' công việc**');
      for (const item of d.items) parts.push('- ' + item.tieuDe + ' — ' +
        new Date(item.hanChot).toLocaleDateString('vi-VN', { timeZone: data.muiGio || 'Asia/Ho_Chi_Minh' }) +
        ' (' + item.uuTien + (item.hoanThanh ? ', đã hoàn thành' : ', chưa hoàn thành') + ')');
      if (d.total > d.items.length) parts.push('Mở Deadline để xem các việc còn lại.');
    } else {
      const filterSuffix = d.filterLabel ? ` (lọc: ${d.filterLabel})` : '';
      parts.push('**' + d.tongQuaHan + ' việc quá hạn · ' + d.tongSapToi + ' việc trong ' + d.soNgaySapToi + ' ngày tới' + filterSuffix + '**');
      const format = (item, label) => '- ' + label + ': ' + item.tieuDe + ' — ' + new Date(item.hanChot).toLocaleDateString('vi-VN', { timeZone: data.muiGio }) + ' (' + item.uuTien + ')';
      parts.push(...d.quaHan.map(item => format(item, 'Quá hạn')), ...d.sapToi.map(item => format(item, 'Sắp tới')));
      if (d.tongQuaHan > 5 || d.tongSapToi > 5) parts.push('Hiển thị tối đa 5 việc mỗi nhóm. Mở Deadline để xem đầy đủ.');
    }
  }
  if (data.taiChinh) {
    parts.push(...answerFinanceData(data.taiChinh, chuanHoa(text)));
  }
  if (data.lichHoc) {
    const period = khoangLich(text, new Date(data.capNhatLuc));
    if (period.clarification) return [...parts, period.clarification].join('\n');
    const title = period.label;
    const classes = (data.lichHoc.lich || []).filter(c => c.ngay >= period.from && c.ngay <= period.to);
    const scope = data.lichHoc.hocKy ? ' (' + data.lichHoc.hocKy + ')' : '';
    parts.push(classes.length ? '**' + title + ': ' + classes.length + ' buổi học**\n' + classes.map(c => '- ' + c.ngay.split('-').reverse().join('/') + ' · ' + c.batDau + '–' + c.ketThuc + ': ' + c.mon + (c.phong ? ' · ' + c.phong : '') + (c.hocKy ? ' · ' + c.hocKy : '')).join('\n') : title + ' bạn không có lịch học' + scope + '.');
    if (data.lichHoc.biGioiHan) parts.push('Danh sách được giới hạn 150 buổi; mở Lịch học để xem đầy đủ.');
    if (/hom qua|bua qua|tuan truoc/.test(chuanHoa(text))) parts.push('Đây là lịch dự kiến theo dữ liệu hiện có, không xác nhận bạn đã tham gia buổi học.');
  }
  return parts.join('\n');
}
module.exports = {
  layThuChiTheoKy,
  layDuLieuSinhVien,
  layDeadlineTheoKy,
  timChuDe,
  traLoiDuLieu,
  layThuTrongTuan,
  formatTien,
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
  parseSpecificDates,
  maskSpecificDatesAndExtract,
  extractDeadlineFilters,
  chuanHoa,
};
