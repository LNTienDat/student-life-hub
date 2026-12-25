import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { createPwaClient } from '../src/pwa/client.js';

function workerHarness({ networkFails = false } = {}) {
  const handlers = {};
  const saved = new Map();
  const removed = [];
  const cache = {
    addAll: async (requests) => { for (const request of requests) saved.set(request.url, new Response('offline-fallback')); },
    match: async (request) => saved.get(typeof request === 'string' ? new URL(request, 'https://lifehub.test').href : request.url),
  };
  const self = { location: { origin: 'https://lifehub.test' }, addEventListener: (name, callback) => { handlers[name] = callback; }, clients: { claim: async () => {} }, skipWaiting: () => { self.skipped = true; } };
  class WorkerRequest extends Request { constructor(url, options) { super(new URL(url, self.location.origin), options); } }
  vm.runInNewContext(readFileSync(new URL('../pwa/service-worker.js', import.meta.url), 'utf8'), {
    self, URL, Request: WorkerRequest, Response,
    caches: { open: async () => cache, keys: async () => ['lifehub-public-old', 'unrelated-app'], delete: async (key) => removed.push(key) },
    fetch: async () => { if (networkFails) throw new Error('offline'); return new Response('network'); },
  });
  async function dispatch(name, properties = {}) {
    let work;
    handlers[name]({ ...properties, waitUntil: (promise) => { work = promise; }, respondWith: (promise) => { work = promise; } });
    return work;
  }
  return { self, saved, removed, dispatch };
}
test('service worker stores public fallback assets only and leaves API, authenticated, external and write requests untouched', async () => {
  const worker = workerHarness();
  await worker.dispatch('install');
  assert.equal(worker.saved.size, 3);
  assert.ok([...worker.saved.keys()].every((url) => /\/(icons\/[^/]+\.png|offline\.(html|js))$/.test(url)));
  for (const request of [
    { url: 'https://lifehub.test/api/academic/gpa', method: 'GET', headers: new Headers(), mode: 'cors' },
    { url: 'https://lifehub.test/dashboard', method: 'GET', headers: new Headers({ authorization: 'Bearer private' }), mode: 'navigate' },
    { url: 'https://other.test/dashboard', method: 'GET', headers: new Headers(), mode: 'navigate' },
    { url: 'https://lifehub.test/api/deadline', method: 'POST', headers: new Headers(), mode: 'cors' },
    { url: 'https://lifehub.test/tests/ui-preview.html', method: 'GET', headers: new Headers(), mode: 'navigate' },
    { url: 'https://lifehub.test/assets/app.js', method: 'GET', headers: new Headers(), mode: 'cors' },
  ]) assert.equal(await worker.dispatch('fetch', { request }), undefined);
});
test('offline deep links receive fallback; online navigations never write private responses to cache', async () => {
  const offline = workerHarness({ networkFails: true });
  await offline.dispatch('install');
  const request = { url: 'https://lifehub.test/deadline?private=123', method: 'GET', headers: new Headers(), mode: 'navigate' };
  assert.equal(await (await offline.dispatch('fetch', { request })).text(), 'offline-fallback');
  assert.equal(offline.saved.size, 3);
  const online = workerHarness();
  await online.dispatch('install');
  assert.equal(await (await online.dispatch('fetch', { request })).text(), 'network');
  assert.equal(online.saved.size, 3);
});
test('worker update only activates on user action and cleans only its own caches', async () => {
  const worker = workerHarness();
  await worker.dispatch('install');
  assert.equal(worker.self.skipped, undefined);
  await worker.dispatch('message', { data: { type: 'ACTIVATE_UPDATE' } });
  assert.equal(worker.self.skipped, true);
  await worker.dispatch('activate');
  assert.deepEqual(worker.removed, ['lifehub-public-old']);
});

function browserHarness({ enabled = true, secure = true } = {}) {
  const window = Object.assign(new EventTarget(), { isSecureContext: secure, location: { reload: () => { window.reloads++; } }, reloads: 0 });
  const waiting = { postMessage: (message) => { waiting.message = message; } };
  const registration = Object.assign(new EventTarget(), { waiting, update: async () => {} });
  const serviceWorker = Object.assign(new EventTarget(), { register: async () => registration });
  const navigator = { onLine: true, serviceWorker };
  return { window, registration, serviceWorker, client: createPwaClient({ window, navigator, enabled }) };
}
test('install prompts are ignored; worker update reload needs an explicit user request', async () => {
  const { window, client, serviceWorker } = browserHarness();
  client.start(); await Promise.resolve();
  window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }));
  window.dispatchEvent(new Event('appinstalled'));
  assert.deepEqual(Object.keys(client.getSnapshot()).sort(), ['online', 'updateReady']);
  serviceWorker.dispatchEvent(new Event('controllerchange'));
  assert.equal(window.reloads, 0);
  assert.equal(client.applyUpdate(), true);
  serviceWorker.dispatchEvent(new Event('controllerchange'));
  assert.equal(window.reloads, 1);
  client.dispose();
});
test('network status updates and subscriptions clean up; dev and insecure origins do not register workers', async () => {
  const { client, window } = browserHarness({ enabled: false });
  let changes = 0;
  client.subscribe(() => changes++); client.start(); client.start();
  window.dispatchEvent(new Event('offline'));
  assert.equal(client.getSnapshot().online, false);
  window.dispatchEvent(new Event('online'));
  assert.equal(client.getSnapshot().online, true);
  assert.equal(changes, 2);
  assert.equal(client.applyUpdate(), false);
  client.dispose(); window.dispatchEvent(new Event('offline'));
  assert.equal(changes, 2);
  const insecure = browserHarness({ secure: false });
  insecure.client.start(); await Promise.resolve();
  assert.equal(insecure.client.applyUpdate(), false);
  insecure.client.dispose();
});
test('an already-installing worker is observed without missing the updatefound event', async () => {
  const { client, registration, serviceWorker } = browserHarness();
  registration.waiting = null;
  registration.installing = Object.assign(new EventTarget(), { state: 'installing' });
  serviceWorker.controller = {};
  client.start(); await Promise.resolve();
  assert.equal(client.getSnapshot().updateReady, false);
  registration.installing.state = 'installed';
  registration.waiting = registration.installing;
  registration.installing.dispatchEvent(new Event('statechange'));
  assert.equal(client.getSnapshot().updateReady, true);
  client.dispose();
});
test('first installation and a worker that already activated do not leave a stale update banner', async () => {
  const { client, registration, serviceWorker, window } = browserHarness();
  registration.waiting = null;
  const worker = Object.assign(new EventTarget(), { state: 'installing' });
  registration.installing = worker;
  client.start(); await Promise.resolve();
  serviceWorker.controller = worker;
  worker.state = 'installed';
  worker.dispatchEvent(new Event('statechange'));
  assert.equal(client.getSnapshot().updateReady, false);
  registration.waiting = { postMessage() {} };
  registration.dispatchEvent(new Event('updatefound'));
  worker.dispatchEvent(new Event('statechange'));
  assert.equal(client.getSnapshot().updateReady, true);
  registration.waiting = null;
  serviceWorker.dispatchEvent(new Event('controllerchange'));
  assert.equal(client.getSnapshot().updateReady, false);
  assert.equal(window.reloads, 0);
  registration.waiting = { postMessage() {} };
  worker.dispatchEvent(new Event('statechange'));
  registration.waiting = null;
  assert.equal(client.applyUpdate(), false);
  assert.equal(client.getSnapshot().updateReady, false);
  assert.equal(window.reloads, 0);
  client.dispose();
});
test('web entry keeps its favicon but has no install manifest; production bundle contains a versioned worker', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /icons\/app\.svg/);
  assert.doesNotMatch(html, /manifest\.webmanifest|apple-touch-icon/);
  assert.equal(existsSync(new URL('../public/manifest.webmanifest', import.meta.url)), false);
  const dist = new URL('../dist/sw.js', import.meta.url);
  assert.ok(existsSync(dist), 'Run npm run build before this test.');
  assert.ok(!readFileSync(dist, 'utf8').includes('__BUILD_VERSION__'));
});

test('service worker serves offline fallback for /on-tap and dynamic app routes', async () => {
  const offline = workerHarness({ networkFails: true });
  await offline.dispatch('install');
  for (const path of ['/on-tap', '/tai-lieu/42']) {
    const request = { url: `https://lifehub.test${path}`, method: 'GET', headers: new Headers(), mode: 'navigate' };
    const response = await offline.dispatch('fetch', { request });
    assert.equal(await response.clone().text(), 'offline-fallback');
  }
  const previewReq = { url: 'https://lifehub.test/tests/ui-preview.html', method: 'GET', headers: new Headers(), mode: 'navigate' };
  assert.equal(await offline.dispatch('fetch', { request: previewReq }), undefined);
});
