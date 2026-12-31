import process from 'node:process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { transactionQuery, financeSummary, localDateInput } from '../src/pages/taichinh/financeUtils.js';

test('finance filters use the API search, page and month contract', () => {
  assert.deepEqual(transactionQuery({
    timKiem: '  sách  ', locLoai: 'chi', locDanhMuc: 'khac',
    chiThangNay: true, thang: 10, nam: 2026,
  }, 3), { trang: 3, soLuong: 10, q: 'sách', loai: 'chi', danhMuc: 'khac', thang: 10, nam: 2026 });
  assert.deepEqual(transactionQuery({ chiThangNay: false, thang: 10, nam: 2026 }), { trang: 1, soLuong: 10 });
  assert.deepEqual(transactionQuery({
    timKiem: 'cà phê',
    locLoai: 'chi',
    tuNgay: '2026-12-01',
    denNgay: '2026-12-07',
    chiThangNay: true,
    thang: 12,
    nam: 2026,
  }, 2, 20), {
    trang: 2,
    soLuong: 20,
    q: 'cà phê',
    loai: 'chi',
    tuNgay: '2026-12-01',
    denNgay: '2026-12-07',
  });
});

test('a finance refresh preserves API budgets and refreshes trends with totals', () => {
  const budget = { id: 1, danhMuc: 'an_uong', soTienToiDa: 1000000, daChi: 80000 };
  const trend = { thang: 'T10/26', thu: 0, chi: 80000 };
  assert.deepEqual(financeSummary({ tongChi: 80000 }, { ketQua: [budget] }, { xuHuong: [trend] }), {
    thongKe: { tongChi: 80000 }, nganSachs: [budget], xuHuong: [trend],
  });
});

test('finance date input follows the local calendar before the UTC day changes', () => {
  const previous = process.env.TZ;
  process.env.TZ = 'Asia/Bangkok';
  try {
    const date = new Date('2026-10-19T17:30:00.000Z');
    assert.equal(date.toISOString().slice(0, 10), '2026-10-19');
    assert.equal(localDateInput(date), '2026-10-20');
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});


test('money entry groups digits while preserving the exact amount sent to the API', async () => {
  const { moneyDigits, formatMoneyInput } = await import('../src/utils/moneyInput.js');
  for (const amount of ['', '1', '100000', '1500000', '999999999999']) {
    const displayed = formatMoneyInput(amount);
    assert.equal(moneyDigits(displayed), amount);
    if (amount) assert.equal(Number(moneyDigits(displayed)), Number(amount));
  }
  assert.equal(formatMoneyInput('100000'), '100 000');
  assert.equal(formatMoneyInput('1500000'), '1 500 000');
  assert.equal(moneyDigits('100\u00a0000'), '100000');
});

test('money entry rejects negative, decimal, exponential and nonnumeric values rather than changing their meaning', async () => {
  const { moneyDigits } = await import('../src/utils/moneyInput.js');
  for (const invalid of ['-100', '1.5', '1,5', '1e6', '100abc', 'Infinity']) assert.equal(moneyDigits(invalid), null);
});

test('money entry keeps a caret next to the same digit when grouping changes', async () => {
  const { moneyCaret } = await import('../src/utils/moneyInput.js');
  assert.equal(moneyCaret('1 234 567', 0), 0);
  assert.equal(moneyCaret('1 234 567', 1), 1);
  assert.equal(moneyCaret('1 234 567', 4), 5);
  assert.equal(moneyCaret('1 234 567', 7), 9);
});

test('finance period navigation handles year boundaries and rejects invalid values', async () => {
  const { readFinancePeriod, shiftFinancePeriod } = await import('../src/pages/taichinh/financeUtils.js');
  assert.deepEqual(readFinancePeriod('2026-01'), { thang: 1, nam: 2026 });
  for (const invalid of ['', '2026-13', '2026-1', '0999-12', '10000-01']) assert.equal(readFinancePeriod(invalid), null);
  assert.equal(shiftFinancePeriod('2026-01', -1), '2025-12');
  assert.equal(shiftFinancePeriod('2026-12', 1), '2027-01');
  assert.equal(shiftFinancePeriod('1000-01', -1), null);
  assert.equal(shiftFinancePeriod('9999-12', 1), null);
});
test('new transactions default to the viewed month, not silently to today in another month', async () => {
  const { defaultTransactionDate } = await import('../src/pages/taichinh/financeUtils.js');
  const now = new Date('2026-10-23T18:00:00Z');
  assert.equal(defaultTransactionDate('2026-10', now), '2026-10-24');
  assert.equal(defaultTransactionDate('2026-01', now), '2026-01-01');
});
test('editing preserves exact original timestamp unless the calendar date changes', async () => {
  const { transactionDraft, transactionPayload } = await import('../src/pages/taichinh/financeUtils.js');
  const original = { id: 1, loai: 'chi', danhMuc: 'an_uong', soTien: 20000, ngayGiaoDich: '2026-01-14T18:30:00.000Z', moTa: 'Lunch' };
  const draft = transactionDraft(original, '2026-01');
  assert.equal(draft.ngayGiaoDich, '2026-01-15');
  assert.equal(transactionPayload({ ...draft, soTien: '35000' }, original).ngayGiaoDich, original.ngayGiaoDich);
  assert.equal(transactionPayload({ ...draft, ngayGiaoDich: '2026-02-15' }, original).ngayGiaoDich, '2026-02-15');
  for (const soTien of ['0', '-1', '1.5', '9007199254740993']) assert.throws(() => transactionPayload({ ...draft, soTien }, original));
  assert.throws(() => transactionPayload({ ...draft, ngayGiaoDich: '2026-02-30' }, original));
});
test('finance dates remain in Vietnam time on devices in other timezones', () => {
  const old = process.env.TZ; process.env.TZ = 'America/Los_Angeles';
  try { assert.equal(localDateInput(new Date('2026-01-31T17:01:00Z')), '2026-02-01'); }
  finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
});

test('shared date labels follow Vietnam time instead of the device timezone', async () => {
  const { dinhDangNgay } = await import('../src/utils/formatters.js');
  const old = process.env.TZ; process.env.TZ = 'America/Los_Angeles';
  try { assert.equal(dinhDangNgay('2026-01-31T17:30:00Z'), '01/02/2026'); }
  finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
});

test('switching transaction type clears incompatible categories but keeps compatible or all-type filters', async () => {
  const { updateTransactionFilters } = await import('../src/pages/taichinh/financeUtils.js');
  const categories=[{ma:'an_uong',loai:'chi'},{ma:'khac',loai:'thu'},{ma:'khac',loai:'chi'},{ma:'custom_old',loai:'chi',daAn:true}];
  const filters={timKiem:'cơm',locLoai:'chi',locDanhMuc:'an_uong'};
  assert.equal(updateTransactionFilters(filters,'locLoai','thu',categories).locDanhMuc,'');
  assert.equal(filters.locDanhMuc,'an_uong');
  assert.equal(updateTransactionFilters({...filters,locDanhMuc:'khac'},'locLoai','thu',categories).locDanhMuc,'khac');
  assert.equal(updateTransactionFilters({...filters,locDanhMuc:'custom_old'},'locLoai','',categories).locDanhMuc,'custom_old');
  assert.equal(updateTransactionFilters(filters,'timKiem','cafe',categories).locDanhMuc,'an_uong');
});

test('transaction templates validate, deduplicate, persist and format labels cleanly', async () => {
  const {
    createTransactionTemplate,
    upsertTransactionTemplate,
    removeTransactionTemplate,
    loadTransactionTemplates,
    saveTransactionTemplates,
    formatTemplateLabel,
  } = await import('../src/pages/taichinh/transactionTemplates.js');

  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  assert.throws(() => createTransactionTemplate({ moTa: '   ', soTien: 30000, loai: 'chi', danhMuc: 'an_uong' }));
  assert.throws(() => createTransactionTemplate({ moTa: 'Ăn', soTien: 0, loai: 'chi', danhMuc: 'an_uong' }));

  const ăn = createTransactionTemplate({ moTa: ' Ăn ', soTien: 30000, loai: 'chi', danhMuc: 'an_uong' });
  const xang = createTransactionTemplate({ moTa: 'Đổ xăng', soTien: 50000, loai: 'chi', danhMuc: 'di_lai' });
  assert.equal(formatTemplateLabel(ăn, 'vi-VN'), 'Ăn · 30.000 đ');
  assert.equal(formatTemplateLabel(xang, 'vi-VN'), 'Đổ xăng · 50.000 đ');

  let list = upsertTransactionTemplate([], ăn);
  list = upsertTransactionTemplate(list, xang);
  list = upsertTransactionTemplate(list, { ...ăn, id: 'dup-id' });
  assert.equal(list.length, 2);
  assert.equal(list[0].moTa, 'Ăn');

  saveTransactionTemplates(42, list, mockStorage);
  const loaded = loadTransactionTemplates(42, mockStorage);
  assert.equal(loaded.length, 2);
  assert.equal(loaded[0].soTien, 30000);

  const afterDelete = removeTransactionTemplate(loaded, xang.id);
  saveTransactionTemplates(42, afterDelete, mockStorage);
  assert.equal(loadTransactionTemplates(42, mockStorage).length, 1);
});

test('template manager prefs pin up to 5, preserve pin order, and unify built-in/custom deletion', async () => {
  const {
    BUILTIN_TEMPLATES,
    MAX_PINNED_TEMPLATES,
    createTransactionTemplate,
    buildOrderedTemplates,
    promoteTemplateInOrder,
    moveTemplateInOrder,
    togglePinTemplate,
    loadTemplatePrefs,
    saveTemplatePrefs,
  } = await import('../src/pages/taichinh/transactionTemplates.js');

  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
  };

  const custom1 = createTransactionTemplate({ moTa: 'Ăn sáng', soTien: 30000, loai: 'chi', danhMuc: 'an_uong' });
  const custom2 = createTransactionTemplate({ moTa: 'Trà sữa', soTien: 45000, loai: 'chi', danhMuc: 'an_uong' });
  const prefs0 = loadTemplatePrefs(99, mockStorage);
  assert.deepEqual(prefs0, { hiddenBuiltinIds: [], deletedBuiltinIds: [], orderIds: [], pinnedIds: null });

  const initial = buildOrderedTemplates({ userTemplates: [custom1, custom2], prefs: prefs0, locale: 'vi-VN' });
  assert.equal(initial.templates.length, 2 + BUILTIN_TEMPLATES.length);
  assert.equal(initial.pinnedTemplates.length, MAX_PINNED_TEMPLATES);
  assert.equal(initial.templates[0].id, custom1.id);
  assert.equal(initial.templates[0].saved, true);

  // Max 5 pin enforcement + unpin + re-pin
  const blocked = togglePinTemplate(initial.pinnedIds, BUILTIN_TEMPLATES[3].id, MAX_PINNED_TEMPLATES);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'limit_reached');

  const unpinned = togglePinTemplate(initial.pinnedIds, custom2.id, MAX_PINNED_TEMPLATES);
  assert.equal(unpinned.ok, true);
  assert.equal(unpinned.pinnedIds.length, 4);

  const repinned = togglePinTemplate(unpinned.pinnedIds, BUILTIN_TEMPLATES[3].id, MAX_PINNED_TEMPLATES);
  assert.equal(repinned.ok, true);
  assert.equal(repinned.pinnedIds.length, 5);
  assert.equal(repinned.pinnedIds[4], BUILTIN_TEMPLATES[3].id);

  const promotedOrder = promoteTemplateInOrder(
    prefs0.orderIds,
    'builtin:ca_phe_25k',
    initial.templates.map((t) => t.id)
  );
  assert.equal(promotedOrder[0], 'builtin:ca_phe_25k');

  const movedOrder = moveTemplateInOrder(promotedOrder, custom1.id, -1);
  assert.deepEqual(movedOrder.slice(0, 2), [custom1.id, 'builtin:ca_phe_25k']);

  // Legacy hiddenBuiltinIds stays deleted on migration + pinnedIds persists
  saveTemplatePrefs(99, { hiddenBuiltinIds: ['builtin:gui_xe_5k'], orderIds: movedOrder, pinnedIds: repinned.pinnedIds }, mockStorage);
  const reloadedPrefs = loadTemplatePrefs(99, mockStorage);
  const reloaded = buildOrderedTemplates({ userTemplates: [custom1, custom2], prefs: reloadedPrefs, locale: 'vi-VN' });
  assert.equal(reloaded.templates.some((t) => t.id === 'builtin:gui_xe_5k'), false);
  assert.deepEqual(reloaded.pinnedIds, repinned.pinnedIds.filter((id) => id !== 'builtin:gui_xe_5k'));
});

test('persistTransactionTemplates and persistTemplatePrefs report storage failures cleanly', async () => {
  const {
    createTransactionTemplate,
    persistTransactionTemplates,
    persistTemplatePrefs,
  } = await import('../src/pages/taichinh/transactionTemplates.js');

  const failingStorage = {
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  const workingStorage = {
    setItem() {},
  };

  const sample = createTransactionTemplate({ moTa: 'Trà đá', soTien: 5000, loai: 'chi', danhMuc: 'an_uong' });
  const tplFail = persistTransactionTemplates(7, [sample], failingStorage);
  assert.equal(tplFail.persisted, false);
  assert.equal(tplFail.templates.length, 1);

  const prefsFail = persistTemplatePrefs(7, { hiddenBuiltinIds: ['builtin:gui_xe_5k'], orderIds: [] }, failingStorage);
  assert.equal(prefsFail.persisted, false);
  assert.deepEqual(prefsFail.prefs.hiddenBuiltinIds, ['builtin:gui_xe_5k']);

  assert.equal(persistTransactionTemplates(7, [sample], workingStorage).persisted, true);
  assert.equal(persistTemplatePrefs(7, { hiddenBuiltinIds: [], orderIds: [] }, workingStorage).persisted, true);
});

test('migrateTemplatesCategory moves templates in deleted category to khac cleanly', async () => {
  const { createTransactionTemplate, migrateTemplatesCategory } = await import('../src/pages/taichinh/transactionTemplates.js');
  const coffee = createTransactionTemplate({ moTa: 'Cà phê đặc biệt', soTien: 35000, loai: 'chi', danhMuc: 'custom_coffee' });
  const thuOther = createTransactionTemplate({ moTa: 'Khác thu', soTien: 90000, loai: 'thu', danhMuc: 'custom_coffee' });
  const unchanged = createTransactionTemplate({ moTa: 'Phở', soTien: 40000, loai: 'chi', danhMuc: 'an_uong' });

  const result = migrateTemplatesCategory([coffee, thuOther, unchanged], 'chi', 'custom_coffee', 'khac');
  assert.equal(result.movedCount, 1);
  assert.equal(result.templates[0].danhMuc, 'khac');
  assert.equal(result.templates[1].danhMuc, 'custom_coffee');
  assert.equal(result.templates[2].danhMuc, 'an_uong');
});


test('createFinancePeriodLoader cancels stale month requests, ignores out-of-order responses, and isolates block errors', async () => {
  const { createFinancePeriodLoader } = await import('../src/pages/taichinh/financePeriodLoader.js');
  const cache = new Map();
  const deferreds = {};
  const signals = {};
  const defer = (key) => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    deferreds[key] = { resolve, reject };
    return promise;
  };

  const loader = createFinancePeriodLoader({
    fetchStats: (m, y, { signal }) => { signals[`stats:${y}-${m}`] = signal; return defer(`stats:${y}-${m}`); },
    fetchBudgets: (m, y) => defer(`budgets:${y}-${m}`),
    fetchTrend: (n, m, y) => defer(`trend:${y}-${m}`),
    fetchForecast: (m, y) => defer(`forecast:${y}-${m}`),
    getCache: (k) => cache.get(k),
    setCache: (k, v) => cache.set(k, v),
  });

  // Uncached initial state must be null + loading: true (never 0)
  assert.deepEqual(loader.initialBlock('finance_stats:1:2028-06'), { data: null, loading: true, error: '' });

  let activeKey = '1:2026-03:0:0';
  const committed = { stats: null, budgets: null, trend: null };

  const abortMarch = loader.loadPeriod({
    accountId: 1,
    period: '2026-03',
    thang: 3,
    nam: 2026,
    isActive: (k) => k === activeKey,
    onBlockUpdate: (block, patch) => { committed[block] = patch; },
  });

  // Rapidly switch to 2028-06 before March responds
  await Promise.resolve();
  abortMarch();
  assert.equal(signals['stats:2026-3'].aborted, true);

  activeKey = '1:2028-06:0:0';
  loader.loadPeriod({
    accountId: 1,
    period: '2028-06',
    thang: 6,
    nam: 2028,
    isActive: (k) => k === activeKey,
    onBlockUpdate: (block, patch) => { committed[block] = patch; },
  });

  // June resolves first; trend fails independently
  await Promise.resolve();
  deferreds['stats:2028-6'].resolve({ data: { tongThu: 5000000, tongChi: 1000000, soDu: 4000000 } });
  deferreds['budgets:2028-6'].resolve({ data: { ketQua: [{ id: 1, danhMuc: 'an_uong', soTienToiDa: 2000000 }] } });
  deferreds['trend:2028-6'].reject(new Error('Trend failed'));
  deferreds['forecast:2028-6'].resolve({ data: null });

  // Late March response arrives out of order
  deferreds['stats:2026-3'].resolve({ data: { tongThu: 999, tongChi: 0, soDu: 999 } });

  await new Promise((r) => setTimeout(r, 0));

  assert.equal(committed.stats.data.tongThu, 5000000);
  assert.equal(committed.budgets.data.length, 1);
  assert.equal(committed.budgets.error, '');
  assert.match(committed.trend.error, /Chưa tải được biểu đồ/);
  assert.equal(loader.initialBlock('finance_stats:1:2028-06').loading, false);
  assert.equal(cache.has('finance_stats:1:2026-03'), false);
});

test('reopening the same period after cancellation loads all four blocks and shares only live requests', async () => {
  const { createFinancePeriodLoader } = await import('../src/pages/taichinh/financePeriodLoader.js');
  const requests = [];
  const cache = new Map();
  const fetchBlock = (...args) => new Promise(resolve => {
    requests.push({ signal: args.at(-1).signal, resolve });
  });
  const loader = createFinancePeriodLoader({
    fetchStats: fetchBlock, fetchBudgets: fetchBlock, fetchTrend: fetchBlock, fetchForecast: fetchBlock,
    setCache: (key, value) => cache.set(key, value),
  });
  const updates = [];
  const open = name => loader.loadPeriod({
    accountId: 1, period: '2026-12', thang: 12, nam: 2026,
    isActive: () => true,
    onBlockUpdate: block => updates.push(name + ':' + block),
  });
  const closeOld = open('old');
  closeOld();
  const closeFirst = open('first');
  open('second');
  await Promise.resolve();
  closeFirst();
  const live = requests.filter(request => !request.signal.aborted);
  assert.equal(live.length, 4);
  for (const request of live) request.resolve({ data: { tongThu: 500000, ketQua: [], xuHuong: [] } });
  await new Promise(resolve => setTimeout(resolve, 0));
  for (const request of requests) request.resolve({ data: { tongThu: 999 } });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(updates.sort(), ['second:budgets', 'second:forecast', 'second:stats', 'second:trend']);
  assert.equal(cache.get('finance_stats:1:2026-12').tongThu, 500000);
});


test('trend chart axis uses priority linear ticks and scales for small, medium and large amounts', async () => {
  const { computeTrendAxis, formatTrendAxisTick, normalizeTrendRows } = await import('../src/pages/taichinh/financeTrendAxis.js');

  // All zero months -> clean 100k ceiling
  assert.deepEqual(computeTrendAxis([{ thang: 'T9/26', thu: 0, chi: 0 }]), {
    domainMax: 100000,
    ticks: [0, 50000, 100000],
  });

  // Small amounts (< 200k) -> 50k / 100k ticks
  assert.deepEqual(computeTrendAxis([{ thang: 'T9/26', thu: 45000, chi: 12000 }]), {
    domainMax: 50000,
    ticks: [0, 25000, 50000],
  });
  assert.deepEqual(computeTrendAxis([{ thang: 'T9/26', thu: 150000, chi: 80000 }]), {
    domainMax: 200000,
    ticks: [0, 100000, 200000],
  });

  // Up to 2M -> priority ticks 0, 200k, 500k, 2tr
  assert.deepEqual(computeTrendAxis([{ thang: 'T9/26', thu: 1500000, chi: 1200000 }]), {
    domainMax: 2000000,
    ticks: [0, 200000, 500000, 2000000],
  });

  // Above 2M up to 5M (e.g. 3,336,666) -> 5M ceiling with 0, 200k, 500k, 2tr, 5tr
  assert.deepEqual(computeTrendAxis([{ thang: 'T12/26', thu: 2950000, chi: 3336666 }]), {
    domainMax: 5000000,
    ticks: [0, 200000, 500000, 2000000, 5000000],
  });

  // Above 5M -> raises ceiling cleanly
  assert.deepEqual(computeTrendAxis([{ thang: 'T12/26', thu: 6200000, chi: 1500000 }]), {
    domainMax: 10000000,
    ticks: [0, 1000000, 3000000, 5000000, 10000000],
  });

  // Compact tick labels
  assert.equal(formatTrendAxisTick(0), '0 đ');
  assert.equal(formatTrendAxisTick(200000), '200k');
  assert.equal(formatTrendAxisTick(500000), '500k');
  assert.equal(formatTrendAxisTick(1000000), '1tr');
  assert.equal(formatTrendAxisTick(3000000), '3tr');

  // Confirmed 0 stays 0 while missing/loading/error stays null
  assert.deepEqual(
    normalizeTrendRows([
      { thang: 'T9/26', thu: 0, chi: 0 },
      { thang: 'T10/26', thu: null, chi: 500000 },
      { thang: 'T11/26', thu: 1000000, chi: 0, error: true },
    ]),
    [
      { thang: 'T9/26', thu: 0, chi: 0 },
      { thang: 'T10/26', thu: null, chi: 500000 },
      { thang: 'T11/26', thu: null, chi: null, error: true },
    ],
  );
});
