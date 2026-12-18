const {
  CURATED_DATASET,
  VERIFIED_YEARS,
  parseIcsAllDayRange,
  parseIcsEvents,
  upsertHolidayEvents,
  getHolidaysInRange,
} = require('../../src/modules/holidays/vietnamHolidays.service');

describe('Vietnam holiday dataset & synchronization service', () => {
  test('includes fixed solar and verified lunar dates across 2025-2028', async () => {
    expect(VERIFIED_YEARS).toEqual([2025, 2026, 2027, 2028]);
    expect(CURATED_DATASET.length).toBeGreaterThan(20);

    const jan2026 = await getHolidaysInRange({ from: '2026-01-01', to: '2026-01-01' });
    expect(jan2026.holidays.map((h) => h.code)).toContain('vn-2026-tet-duong-lich');

    const tet2025 = await getHolidaysInRange({ from: '2025-01-29', to: '2025-01-29' });
    expect(tet2025.holidays.some((h) => h.code === 'vn-2025-tet-nguyen-dan')).toBe(true);

    const tet2026 = await getHolidaysInRange({ from: '2026-02-17', to: '2026-02-17' });
    expect(tet2026.holidays.some((h) => h.code === 'vn-2026-tet-nguyen-dan')).toBe(true);

    const hungKings2026 = await getHolidaysInRange({ from: '2026-04-26', to: '2026-04-27' });
    expect(hungKings2026.holidays.map((h) => h.code)).toEqual(
      expect.arrayContaining(['vn-2026-gio-to-hung-vuong', 'vn-2026-gio-to-nghi-bu'])
    );

    const hungKings2027 = await getHolidaysInRange({ from: '2027-04-16', to: '2027-04-16' });
    expect(hungKings2027.holidays.some((h) => h.code === 'vn-2027-gio-to-hung-vuong')).toBe(true);

    // 2027 dataset keeps statutory dates without speculative public-sector extension strings
    const tet2027 = await getHolidaysInRange({ from: '2027-02-01', to: '2027-02-15' });
    expect(tet2027.holidays.map((h) => h.code)).toEqual(['vn-2027-tet-nguyen-dan']);
    expect(tet2027.holidays[0].description.vi).not.toMatch(/dự kiến/i);
  });

  test('ICS parser converts exclusive all-day DTEND to inclusive Vietnam date', () => {
    expect(parseIcsAllDayRange('20260101', '20260102')).toEqual({
      startDate: '2026-01-01',
      endDate: '2026-01-01',
    });
    expect(parseIcsAllDayRange('20260216', '20260220')).toEqual({
      startDate: '2026-02-16',
      endDate: '2026-02-19',
    });

    const parsed = parseIcsEvents([
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'UID:vn-2026-tet-duong-lich',
      'DTSTART;VALUE=DATE:20260101',
      'DTEND;VALUE=DATE:20260102',
      'SUMMARY:Tết Dương lịch (Đã cập nhật)',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n'));

    expect(parsed).toHaveLength(1);
    expect(parsed[0].endDate).toBe('2026-01-01');

    const upserted = upsertHolidayEvents(CURATED_DATASET, parsed);
    const matching = upserted.filter((h) => h.code === 'vn-2026-tet-duong-lich');
    expect(matching).toHaveLength(1);
    expect(matching[0].name.vi).toBe('Tết Dương lịch (Đã cập nhật)');
  });

  test('falls back to saved verified dataset on external failure and flags unverified years', async () => {
    const failedSync = await getHolidaysInRange({
      from: '2026-01-01',
      to: '2026-01-31',
      externalLoader: async () => { throw new Error('Network down'); },
    });
    expect(failedSync.fallbackUsed).toBe(true);
    expect(failedSync.holidays.some((h) => h.code === 'vn-2026-tet-duong-lich')).toBe(true);

    const futureYear = await getHolidaysInRange({ from: '2030-01-01', to: '2030-01-31' });
    expect(futureYear.unverifiedYears).toContain(2030);
    expect(futureYear.holidays).toHaveLength(0);
  });
});
