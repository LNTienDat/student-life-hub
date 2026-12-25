import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { preview } from 'vite';

const api = createServer((request, response) => {
  response.writeHead(200, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify({ path: request.url, ok: true }));
});
let app;
try {
  await new Promise((resolve, reject) => { api.once('error', reject); api.listen(0, '127.0.0.1', resolve); });
  app = await preview({ preview: { host: '127.0.0.1', port: 0, open: false, proxy: { '/api': { target: `http://127.0.0.1:${api.address().port}`, changeOrigin: true } } } });
  const origin = `http://127.0.0.1:${app.httpServer.address().port}`;
  const index = await fetch(`${origin}/`);
  assert.equal(index.status, 200);
  const html = await index.text();
  assert.match(html, /icons\/app\.svg/);
  assert.doesNotMatch(html, /manifest\.webmanifest|apple-touch-icon/);
  const legacyManifest = await fetch(`${origin}/manifest.webmanifest`);
  assert.ok(!legacyManifest.headers.get('content-type')?.includes('application/manifest+json'));
  const worker = await fetch(`${origin}/sw.js`);
  assert.ok(worker.headers.get('content-type').includes('javascript'));
  assert.ok(!(await worker.text()).includes('__BUILD_VERSION__'));
  const offline = await fetch(`${origin}/offline.html`);
  assert.ok((await offline.text()).includes('Chưa có kết nối mạng'));
  const deepLink = await fetch(`${origin}/deadline`);
  assert.doesNotMatch(await deepLink.text(), /manifest\.webmanifest|apple-touch-icon/);
  const proxy = await fetch(`${origin}/api/health`);
  assert.deepEqual(await proxy.json(), { path: '/api/health', ok: true });
  console.log('PASS: web entry has no install manifest, worker/offline page, SPA deep links and same-origin API proxy.');
} finally {
  if (app) { app.httpServer.closeAllConnections(); await new Promise((resolve) => app.httpServer.close(resolve)); }
  api.closeAllConnections();
  if (api.listening) await new Promise((resolve) => api.close(resolve));
}
