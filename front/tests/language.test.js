import test from 'node:test';
import assert from 'node:assert/strict';
import { t, setLanguage, getLanguage, getLocale, subscribeLanguage } from '../src/i18n/language.js';
import { validateAvatarFile, MAX_AVATAR_FILE } from '../src/utils/avatar.js';
test('language changes translate interface copy and placeholders, with a Vietnamese default and safe fallback', () => {
  setLanguage('vi'); assert.equal(t('Lịch học'), 'Lịch học');
  let changes=0; const stop=subscribeLanguage(()=>changes++);
  setLanguage('en'); assert.equal(getLocale(),'en-GB'); assert.equal(t('Lịch học'),'Schedule'); assert.equal(t(' Hồ sơ '),' Profile ');
  assert.equal(t('Hồ sơ của {0}','Tiến Đạt'),'Profile of Tiến Đạt');
  assert.equal(t('Còn 3 ngày'),'3 days left');
  assert.equal(t('Chia chi tiêu thông minh'),'Smart budget split');
  assert.equal(t('Gợi ý chi đều ({0} ngày còn lại)', 10),'Suggested even spend (10 days left)');
  assert.equal(t('Giao dịch tuần {0} – {1}', '07/12', '13/12'),'Transactions for week 07/12 – 13/12');
  assert.equal(t('Tên riêng không có trong từ điển'),'Tên riêng không có trong từ điển');
  setLanguage('invalid'); assert.equal(getLanguage(),'en'); assert.equal(changes,1); stop(); setLanguage('vi');
});
test('avatar uploads reject non-raster, oversized and missing files before decoding', () => {
  for(const type of ['image/jpeg','image/png','image/webp'])assert.doesNotThrow(()=>validateAvatarFile({type,size:100}));
  assert.throws(()=>validateAvatarFile({type:'image/svg+xml',size:100}));
  assert.throws(()=>validateAvatarFile({type:'image/jpeg',size:MAX_AVATAR_FILE+1}));
  assert.throws(()=>validateAvatarFile(null));
});

import { formatVietnamClock } from '../src/utils/vietnamClock.js';
import { addDays, monday, msUntilNextVietnamMidnight, shortVietnamDate } from '../src/pages/thoikhoabieu/weekUtils.js';

test('formatVietnamClock formats Asia/Ho_Chi_Minh wide and compact strings and flips day at VN midnight', () => {
  const beforeMidnight = new Date('2026-12-14T16:59:59Z'); // 23:59:59 Mon Dec 14 in VN
  const afterMidnight = new Date('2026-12-14T17:00:00Z'); // 00:00:00 Tue Dec 15 in VN

  const viBefore = formatVietnamClock(beforeMidnight, 'vi');
  assert.equal(viBefore.isoDate, '2026-12-14');
  assert.equal(viBefore.wideDate, 'Thứ Hai, 14 tháng 12');
  assert.equal(viBefore.timeFull, '23:59:59');
  assert.equal(viBefore.wide, 'Thứ Hai, 14 tháng 12 · 23:59:59');
  assert.equal(viBefore.compact, 'T2, 14/12 · 23:59');

  const viAfter = formatVietnamClock(afterMidnight, 'vi');
  assert.equal(viAfter.isoDate, '2026-12-15');
  assert.equal(viAfter.wideDate, 'Thứ Ba, 15 tháng 12');
  assert.equal(viAfter.timeFull, '00:00:00');
  assert.equal(viAfter.wide, 'Thứ Ba, 15 tháng 12 · 00:00:00');
  assert.equal(viAfter.compact, 'T3, 15/12 · 00:00');

  const enAfter = formatVietnamClock(afterMidnight, 'en');
  assert.equal(enAfter.wideDate, 'Tuesday, Dec 15');
  assert.equal(enAfter.wide, 'Tuesday, Dec 15 · 00:00:00');
  assert.equal(enAfter.compact, 'Tue, 15/12 · 00:00');
});

test('weekUtils handles cross-month, cross-year, Sunday weeks, and VN midnight countdown accurately', () => {
  // Cross-month week containing Wed 2026-12-02 starts Mon 2026-11-30 and ends Sun 2026-12-06
  assert.equal(monday('2026-12-02'), '2026-11-30');
  assert.equal(shortVietnamDate('2026-11-30'), '30/11');
  assert.equal(addDays('2026-11-30', 6), '2026-12-06');

  // Cross-year week containing Sunday 2027-01-03 starts Mon 2026-12-28
  assert.equal(monday('2027-01-03'), '2026-12-28');
  assert.equal(addDays('2026-12-28', 6), '2027-01-03');
  assert.equal(shortVietnamDate('2027-01-03'), '03/01');

  // Previous/next weeks have different full dates for the same weekday
  const todayIso = '2026-12-15';
  assert.notEqual(addDays(todayIso, -7), todayIso);
  assert.notEqual(addDays(todayIso, 7), todayIso);

  // At 23:59:59.500 VN (16:59:59.500Z), midnight wait is ~1000ms (minimum clamp)
  const nearMidnight = new Date('2026-12-14T16:59:59.500Z');
  assert.equal(msUntilNextVietnamMidnight(nearMidnight), 1000);

  // At 00:00:00.000 VN (17:00:00.000Z), midnight wait is 24h + 50ms
  const justAfterMidnight = new Date('2026-12-14T17:00:00.000Z');
  assert.equal(msUntilNextVietnamMidnight(justAfterMidnight), 86400050);
});
