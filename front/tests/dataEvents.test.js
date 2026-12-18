import test from 'node:test';
import assert from 'node:assert/strict';
import { clearCachePrefix, getCache, peekCache, setCache } from '../src/services/apiCache.js';
import { notifyDataChanged, subscribeDataChanges } from '../src/services/dataEvents.js';
import api from '../src/services/api.js';

test('successful mutations clear stale caches; preview, reads, prediction and failed writes do not', async () => {
  globalThis.window = Object.assign(new EventTarget(), { location: { pathname: '/', href: '/' } });
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const saved = new Map();
  globalThis.localStorage = { getItem: (key) => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) };
  let changes = 0;
  const stop = subscribeDataChanges(() => changes++);
  api.defaults.adapter = async (config) => ({ data: {}, status: 200, statusText: 'OK', headers: {}, config });
  setCache('dashboard_cache', { gpa: 'old' });
  await api.get('/academic/gpa');
  await api.post('/imports/preview');
  await api.post('/imports/ocr-ai');
  await api.post('/academic/mon-hoc/1/du-doan');
  assert.equal(changes, 0);
  assert.ok(getCache('dashboard_cache'));
  await api.put('/academic/diem/1', { diem: 9 });
  assert.equal(changes, 1);
  assert.equal(getCache('dashboard_cache'), null);
  setCache('dashboard_cache', { gpa: 'stale' });
  await api.post('/planner/apply-deadlines', { sessions: [] });
  assert.equal(changes, 2);
  assert.equal(getCache('dashboard_cache'), null);
  api.defaults.adapter = async () => { throw new Error('offline'); };
  await assert.rejects(api.post('/deadline', {}));
  assert.equal(changes, 2);
  let requests = 0;
  api.defaults.adapter = async () => { requests++; throw new Error('should not send'); };
  window.navigator = { onLine: false };
  await assert.rejects(api.post('/deadline', {}), (error) => error.code === 'ERR_NETWORK');
  assert.equal(requests, 0);
  window.navigator.onLine = true;
  setCache('finance_cache', { stale: true });
  const event = Object.assign(new Event('storage'), { key: 'slh:data-changed' });
  window.dispatchEvent(event);
  assert.equal(changes, 3);
  assert.equal(getCache('finance_cache'), null);
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(changes, 3);
  document.visibilityState = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(changes, 4);
  stop(); notifyDataChanged();
  assert.equal(changes, 4);
});

test('external-only listeners refresh other tabs and foreground return without repeating own writes', () => {
  globalThis.window = Object.assign(new EventTarget(), { location: { pathname: '/' } });
  globalThis.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  globalThis.localStorage = { setItem() {} };
  let changes = 0;
  const stop = subscribeDataChanges(() => changes++, { externalOnly: true });
  notifyDataChanged(); assert.equal(changes, 0);
  document.visibilityState = 'hidden';
  window.dispatchEvent(Object.assign(new Event('storage'), { key: 'slh:data-changed' }));
  assert.equal(changes, 0);
  document.visibilityState = 'visible'; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(changes, 1);
  window.dispatchEvent(Object.assign(new Event('storage'), { key: 'slh:data-changed' }));
  assert.equal(changes, 2); stop();
});

test('apiCache supports peekCache stale reads and prefix invalidation with LRU bound', () => {
  setCache('finance_groups:u1:a', { total: 1 });
  setCache('finance_groups:u1:b', { total: 2 });
  setCache('finance_groups:u2:a', { total: 3 });

  const peek = peekCache('finance_groups:u1:a');
  assert.equal(peek.stale, false);
  assert.deepEqual(peek.value, { total: 1 });

  setCache('finance_groups:u1:expired', { total: 9 }, -10);
  const expiredPeek = peekCache('finance_groups:u1:expired');
  assert.equal(expiredPeek.stale, true);
  assert.deepEqual(expiredPeek.value, { total: 9 });
  assert.equal(getCache('finance_groups:u1:expired'), null);

  clearCachePrefix('finance_groups:u1:');
  assert.equal(peekCache('finance_groups:u1:b'), null);
  assert.deepEqual(peekCache('finance_groups:u2:a')?.value, { total: 3 });

  for (let i = 0; i < 125; i += 1) {
    setCache(`lru:${i}`, i);
  }
  assert.equal(peekCache('lru:0'), null);
  assert.equal(peekCache('lru:124')?.value, 124);
  clearCachePrefix('lru:');
  clearCachePrefix('finance_groups:u2:');
});
