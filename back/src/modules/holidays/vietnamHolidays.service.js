const DATASET_VERSION = '2026.12.14';
const UPDATED_AT = '2026-12-14';
const DEFAULT_SOURCE = 'Bộ luật Lao động Việt Nam 2019 & lịch nghỉ công bố';
const VERIFIED_YEARS = [2025, 2026, 2027, 2028];

const LUNAR_VERIFIED_ENTRIES = {
  2025: [
    {
      code: 'vn-2025-tet-nguyen-dan',
      startDate: '2025-01-28',
      endDate: '2025-01-31',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Tết Nguyên đán Ất Tỵ', en: 'Lunar New Year (Tet)' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Tết Cổ truyền (29 tháng Chạp – Mùng 3 Tết; Mùng 1 Tết nhằm ngày 29/01/2025 Dương lịch). Khối hành chính sự nghiệp nghỉ 9 ngày liên tục từ 25/01 đến 02/02/2025.',
        en: 'Traditional Lunar New Year (Tet Day 1 falls on 2025-01-29). Public-sector holiday span: Jan 25 – Feb 2, 2025.',
      },
    },
    {
      code: 'vn-2025-tet-nghi-them-dau',
      startDate: '2025-01-25',
      endDate: '2025-01-27',
      eventType: 'nghi_bu',
      name: { vi: 'Nghỉ Tết Nguyên đán (đợt nghỉ công chức)', en: 'Tet Break (Public Sector)' },
      scope: { vi: 'Khối hành chính sự nghiệp (sinh viên theo lịch trường)', en: 'Public sector (students follow school notice)' },
      description: {
        vi: 'Ngày cuối tuần và cận Tết trong đợt nghỉ Tết Ất Tỵ 9 ngày (25/01 – 02/02/2025) theo lịch công bố.',
        en: 'Leading days of the official 9-day Tet break (Jan 25 – Feb 2, 2025).',
      },
    },
    {
      code: 'vn-2025-tet-nghi-them-cuoi',
      startDate: '2025-02-01',
      endDate: '2025-02-02',
      eventType: 'nghi_bu',
      name: { vi: 'Nghỉ Tết Nguyên đán (Mùng 4–5 Tết)', en: 'Tet Break (Days 4–5)' },
      scope: { vi: 'Khối hành chính sự nghiệp (sinh viên theo lịch trường)', en: 'Public sector (students follow school notice)' },
      description: {
        vi: 'Mùng 4 và Mùng 5 Tết trong đợt nghỉ Tết Ất Tỵ 2025.',
        en: 'Days 4 and 5 of the 2025 Lunar New Year holiday.',
      },
    },
    {
      code: 'vn-2025-gio-to-hung-vuong',
      startDate: '2025-04-07',
      endDate: '2025-04-07',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Giỗ Tổ Hùng Vương', en: 'Hung Kings Commemoration Day' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Mùng 10 tháng 3 Âm lịch (Thứ Hai, 07/04/2025 Dương lịch).',
        en: '10th day of the 3rd lunar month (Monday, Apr 7, 2025).',
      },
    },
  ],
  2026: [
    {
      code: 'vn-2026-tet-nguyen-dan',
      startDate: '2026-02-16',
      endDate: '2026-02-19',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Tết Nguyên đán Bính Ngọ', en: 'Lunar New Year (Tet)' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Tết Cổ truyền (29 tháng Chạp – Mùng 3 Tết; Mùng 1 Tết nhằm Thứ Ba 17/02/2026 Dương lịch). Khối hành chính sự nghiệp nghỉ 9 ngày từ 14/02 đến 22/02/2026.',
        en: 'Traditional Lunar New Year (Tet Day 1 falls on Tuesday, Feb 17, 2026). Official public-sector break runs Feb 14 – Feb 22, 2026.',
      },
    },
    {
      code: 'vn-2026-tet-nghi-them-dau',
      startDate: '2026-02-14',
      endDate: '2026-02-15',
      eventType: 'nghi_bu',
      name: { vi: 'Nghỉ Tết Nguyên đán (cận Tết)', en: 'Tet Break (Pre-Tet Weekend)' },
      scope: { vi: 'Khối hành chính sự nghiệp (sinh viên theo lịch trường)', en: 'Public sector (students follow school notice)' },
      description: {
        vi: 'Hai ngày đầu (27–28 tháng Chạp) trong kỳ nghỉ Tết Nguyên đán Bính Ngọ 2026.',
        en: 'Pre-Tet weekend in the official 2026 Tet holiday schedule.',
      },
    },
    {
      code: 'vn-2026-tet-nghi-them-cuoi',
      startDate: '2026-02-20',
      endDate: '2026-02-22',
      eventType: 'nghi_bu',
      name: { vi: 'Nghỉ Tết Nguyên đán (Mùng 4–6 Tết)', en: 'Tet Break (Days 4–6)' },
      scope: { vi: 'Khối hành chính sự nghiệp (sinh viên theo lịch trường)', en: 'Public sector (students follow school notice)' },
      description: {
        vi: 'Các ngày cuối kỳ nghỉ Tết Nguyên đán Bính Ngọ (14/02 – 22/02/2026).',
        en: 'Closing days of the 2026 Lunar New Year break.',
      },
    },
    {
      code: 'vn-2026-gio-to-hung-vuong',
      startDate: '2026-04-26',
      endDate: '2026-04-26',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Giỗ Tổ Hùng Vương', en: 'Hung Kings Commemoration Day' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Mùng 10 tháng 3 Âm lịch (Chủ Nhật, 26/04/2026 Dương lịch).',
        en: '10th day of the 3rd lunar month (Sunday, Apr 26, 2026).',
      },
    },
    {
      code: 'vn-2026-gio-to-nghi-bu',
      startDate: '2026-04-27',
      endDate: '2026-04-27',
      eventType: 'nghi_bu',
      name: { vi: 'Nghỉ bù Giỗ Tổ Hùng Vương', en: 'Hung Kings Compensatory Day Off' },
      scope: { vi: 'Toàn quốc (nghỉ bù do trùng Chủ Nhật)', en: 'Nationwide (compensatory day for Sunday)' },
      description: {
        vi: 'Nghỉ bù vào Thứ Hai (27/04/2026) do Giỗ Tổ Hùng Vương trùng Chủ Nhật theo Bộ luật Lao động.',
        en: 'Compensatory Monday off because Hung Kings Day falls on Sunday.',
      },
    },
  ],
  2027: [
    {
      code: 'vn-2027-tet-nguyen-dan',
      startDate: '2027-02-05',
      endDate: '2027-02-09',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Tết Nguyên đán Đinh Mùi', en: 'Lunar New Year (Tet)' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: '5 ngày nghỉ Tết chính thức theo Điều 112 Bộ luật Lao động 2019 (Mùng 1 Tết nhằm Thứ Bảy 06/02/2027). Lịch nghỉ bù/hoán đổi của cơ quan, trường học theo thông báo chính thức hàng năm.',
        en: '5 statutory Tet days under the 2019 Labor Code (Tet Day 1 falls on Saturday, Feb 6, 2027). Additional compensatory/school schedule changes depend on official yearly announcements.',
      },
    },
    {
      code: 'vn-2027-gio-to-hung-vuong',
      startDate: '2027-04-16',
      endDate: '2027-04-16',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Giỗ Tổ Hùng Vương', en: 'Hung Kings Commemoration Day' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Mùng 10 tháng 3 Âm lịch (Thứ Sáu, 16/04/2027 Dương lịch).',
        en: '10th day of the 3rd lunar month (Friday, Apr 16, 2027).',
      },
    },
  ],
  2028: [
    {
      code: 'vn-2028-tet-nguyen-dan',
      startDate: '2028-01-25',
      endDate: '2028-01-29',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Tết Nguyên đán Mậu Thân', en: 'Lunar New Year (Tet)' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Tết Cổ truyền (Mùng 1 Tết nhằm Thứ Tư 26/01/2028 Dương lịch). Đợt nghỉ bù cụ thể sẽ cập nhật sau quyết định của Chính phủ.',
        en: 'Traditional Lunar New Year (Tet Day 1 falls on Wednesday, Jan 26, 2028). Exact compensatory days depend on official decree.',
      },
    },
    {
      code: 'vn-2028-gio-to-hung-vuong',
      startDate: '2028-04-04',
      endDate: '2028-04-04',
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Giỗ Tổ Hùng Vương', en: 'Hung Kings Commemoration Day' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Mùng 10 tháng 3 Âm lịch (Thứ Ba, 04/04/2028 Dương lịch).',
        en: '10th day of the 3rd lunar month (Tuesday, Apr 4, 2028).',
      },
    },
  ],
};

function buildSolarHolidaysForYear(year) {
  return [
    {
      code: `vn-${year}-tet-duong-lich`,
      startDate: `${year}-01-01`,
      endDate: `${year}-01-01`,
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Tết Dương lịch', en: "New Year's Day" },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: `Ngày đầu năm mới Dương lịch (${String(year)}).`,
        en: `Gregorian New Year's Day (${String(year)}).`,
      },
    },
    {
      code: `vn-${year}-giai-phong-mien-nam`,
      startDate: `${year}-04-30`,
      endDate: `${year}-04-30`,
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Ngày Giải phóng miền Nam', en: 'Reunification Day' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Ngày Giải phóng miền Nam, thống nhất đất nước 30/4.',
        en: 'Reunification Day (April 30).',
      },
    },
    {
      code: `vn-${year}-quoc-te-lao-dong`,
      startDate: `${year}-05-01`,
      endDate: `${year}-05-01`,
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Ngày Quốc tế Lao động', en: "International Workers' Day" },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Ngày Quốc tế Lao động 1/5.',
        en: "International Workers' Day (May 1).",
      },
    },
    {
      code: `vn-${year}-quoc-khanh`,
      startDate: `${year}-09-02`,
      endDate: `${year}-09-02`,
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: 'Quốc khánh', en: 'Vietnam National Day' },
      scope: { vi: 'Toàn quốc', en: 'Nationwide' },
      description: {
        vi: 'Ngày Quốc khánh nước CHXHCN Việt Nam 2/9.',
        en: 'Vietnam National Day (September 2).',
      },
    },
  ];
}

function buildVerifiedDataset() {
  const events = [];
  for (const year of VERIFIED_YEARS) {
    const raw = [...buildSolarHolidaysForYear(year), ...(LUNAR_VERIFIED_ENTRIES[year] || [])];
    for (const item of raw) {
      events.push({
        ...item,
        year,
        allDay: true,
        source: DEFAULT_SOURCE,
        updatedAt: UPDATED_AT,
      });
    }
  }
  return events.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.code.localeCompare(b.code));
}

const CURATED_DATASET = buildVerifiedDataset();

/**
 * Shift a YYYY-MM-DD calendar string by delta days using pure UTC date math
 * (never local browser/server offset) so calendar dates stay exact across timezones.
 */
function shiftCalendarIso(iso, deltaDays) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function normalizeIcsDate(raw) {
  const match = String(raw || '').trim().match(/^(\d{4})(\d{2})(\d{2})(?:T|$)/);
  if (!match) return '';
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Parse ICS DTSTART/DTEND into inclusive Vietnam calendar dates (startDate, endDate).
 * RFC 5545 all-day DTEND is exclusive (e.g. DTSTART=20260101 DTEND=20260102 -> 2026-01-01).
 */
function parseIcsAllDayRange(dtStartRaw, dtEndRaw) {
  const startDate = normalizeIcsDate(dtStartRaw);
  if (!startDate) return null;
  const rawEnd = normalizeIcsDate(dtEndRaw);
  if (!rawEnd || rawEnd <= startDate) {
    return { startDate, endDate: startDate };
  }
  const inclusiveEnd = shiftCalendarIso(rawEnd, -1);
  return {
    startDate,
    endDate: inclusiveEnd >= startDate ? inclusiveEnd : startDate,
  };
}

/**
 * Parse unfolded VEVENT blocks from an ICS text payload into normalized holiday records.
 */
function parseIcsEvents(icsText, { source = 'External ICS', updatedAt = UPDATED_AT } = {}) {
  const unfolded = String(icsText || '').replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
  const out = [];
  for (const block of blocks) {
    const uid = block.match(/^UID[^:]*:(.+)$/m)?.[1]?.trim();
    const summary = block.match(/^SUMMARY[^:]*:(.+)$/m)?.[1]?.trim();
    const dtStart = block.match(/^DTSTART[^:]*:(.+)$/m)?.[1]?.trim();
    const dtEnd = block.match(/^DTEND[^:]*:(.+)$/m)?.[1]?.trim();
    const desc = block.match(/^DESCRIPTION[^:]*:(.+)$/m)?.[1]?.trim() || '';
    const range = parseIcsAllDayRange(dtStart, dtEnd);
    if (!uid || !summary || !range) continue;
    out.push({
      code: uid,
      year: Number(range.startDate.slice(0, 4)),
      startDate: range.startDate,
      endDate: range.endDate,
      allDay: true,
      eventType: 'nghi_le_chinh_thuc',
      name: { vi: summary, en: summary },
      scope: { vi: 'Theo nguồn đồng bộ', en: 'Synced feed' },
      description: { vi: desc || summary, en: desc || summary },
      source,
      updatedAt,
    });
  }
  return out;
}

/**
 * Upsert incoming holiday records keyed by stable event code so re-syncing never creates duplicates.
 */
function upsertHolidayEvents(baseEvents = [], incomingEvents = []) {
  const byCode = new Map();
  for (const item of baseEvents) {
    if (item?.code) byCode.set(item.code, item);
  }
  for (const item of incomingEvents) {
    if (!item?.code || !item.startDate) continue;
    const prev = byCode.get(item.code);
    byCode.set(item.code, prev ? { ...prev, ...item } : item);
  }
  return [...byCode.values()].sort(
    (a, b) => a.startDate.localeCompare(b.startDate) || a.code.localeCompare(b.code)
  );
}

function yearsInRange(fromIso, toIso) {
  const startYear = Number(fromIso.slice(0, 4));
  const endYear = Number(toIso.slice(0, 4));
  const years = [];
  for (let y = startYear; y <= endYear; y += 1) years.push(y);
  return years;
}

async function getHolidaysInRange({ from, to, year, externalLoader } = {}) {
  const rangeStart = from || (year ? `${year}-01-01` : `${new Date().getFullYear()}-01-01`);
  const rangeEnd = to || (year ? `${year}-12-31` : `${new Date().getFullYear()}-12-31`);

  let dataset = CURATED_DATASET;
  let fallbackUsed = false;

  if (typeof externalLoader === 'function') {
    try {
      const incoming = await externalLoader({ from: rangeStart, to: rangeEnd });
      if (Array.isArray(incoming) && incoming.length > 0) {
        dataset = upsertHolidayEvents(CURATED_DATASET, incoming);
      }
    } catch {
      fallbackUsed = true;
      dataset = CURATED_DATASET;
    }
  }

  const touchedYears = yearsInRange(rangeStart, rangeEnd);
  const unverifiedYears = touchedYears.filter((y) => !VERIFIED_YEARS.includes(y));
  const holidays = dataset.filter(
    (item) => item.endDate >= rangeStart && item.startDate <= rangeEnd
  );

  return {
    datasetVersion: DATASET_VERSION,
    source: DEFAULT_SOURCE,
    updatedAt: UPDATED_AT,
    verifiedYears: VERIFIED_YEARS,
    unverifiedYears,
    fallbackUsed,
    holidays,
  };
}

module.exports = {
  DATASET_VERSION,
  VERIFIED_YEARS,
  CURATED_DATASET,
  shiftCalendarIso,
  parseIcsAllDayRange,
  parseIcsEvents,
  upsertHolidayEvents,
  getHolidaysInRange,
};
