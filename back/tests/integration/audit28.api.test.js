const request = require('supertest');
const jwt = require('jsonwebtoken');
const { randomUUID, randomBytes } = require('node:crypto');
const app = require('../../app');
const prisma = require('../../src/prismaClient');
const key = () => randomBytes(16).toString('hex');
const users = [];
const call = (path, data, method = 'post', u = users[0]) =>
  request(app)[method]('/api/' + path).set('Authorization', 'Bearer ' + u.token).send(data);

beforeAll(async () => {
  const db = new URL(process.env.DATABASE_URL);
  if (!['localhost','127.0.0.1'].includes(db.hostname) || !db.pathname.endsWith('_test')) throw Error('Isolated DB required');
  for (let i = 0; i < 2; i++) {
    const u = await prisma.nguoiDung.create({ data: { ten: 'QA', email: randomUUID() + '@example.invalid', matKhau: 'test-only' } });
    users.push({ ...u, token: jwt.sign({ id: u.id, matKhauDoiLuc: u.matKhauDoiLuc.getTime() }, process.env.JWT_SECRET, { expiresIn: '10m' }) });
  }
});
afterAll(async () => {
  await prisma.nguoiDung.deleteMany({ where: { id: { in: users.map(u => u.id) } } });
  await prisma.$disconnect();
});

test('LH02: concurrent retries, separate expenses and owner isolation', async () => {
  const path = 'finance/giao-dich';
  const input = { loai: 'chi', soTien: 55000, danhMuc: 'an_uong', idYeuCauTao: key() };
  const pair = await Promise.all([call(path, input), call(path, input)]);
  expect(pair.map(r => r.status).sort()).toEqual([200, 201]);
  expect(pair[0].body.giaoDich.id).toBe(pair[1].body.giaoDich.id);
  const where = { idNguoiDung: users[0].id };
  expect(await prisma.giaoDich.aggregate({ where, _sum: { soTien: true } })).toMatchObject({ _sum: { soTien: 55000 } });
  expect((await call(path, { ...input, soTien: 65000 })).status).toBe(409);
  expect((await call(path, input, 'post', users[1])).status).toBe(201);
  expect((await call(path, { ...input, idYeuCauTao: key() })).status).toBe(201);
  expect(await prisma.giaoDich.count({ where })).toBe(2);
});

test('LH06: keep official scores, fill blanks, report duplicates and replace only on demand', async () => {
  const save = items => call('academic/mon-hoc/import-batch', { items });
  const row = { ten: 'Lập trình', tinChi: 3, hocKy: 'HK1 - 2026', tongKetDiem10: 5 };
  expect((await save([row])).body.rowResults[0].status).toBe('created');
  const next = { ...row, hocKy: 'hk1–2026', tongKetDiem10: 9 };
  expect((await save([next, next])).body.rowResults.map(r => r.status)).toEqual(['unchanged', 'duplicate']);
  const get = () => prisma.monHoc.findFirst({ where: { idNguoiDung: users[0].id } });
  expect((await get()).tongKetDiem10).toBe(5);
  expect((await save([{ ...next, tongKetDiem4: 2 }])).body.rowResults[0].status).toBe('filled');
  expect((await get()).tongKetDiem10).toBe(5);
  expect((await save([{ ...next, replaceSummary: true, tongKetDiem4: 4, tongKetDiemChu: 'A' }])).body.rowResults[0].status).toBe('replaced');
  expect(await get()).toMatchObject({ tongKetDiem10: 9, tongKetDiem4: 4, tongKetDiemChu: 'A' });
});

test('LH12 + LH14: no silent draft loss and validate merged exam hours', async () => {
  const input = { tieuDe: 'Java', hanChot: '2026-12-29T08:00', moTa: JSON.stringify({ __slhMeta: 1, isExam: true, examEndTime: '10:00' }), idYeuCauTao: key() };
  const created = await call('deadline', input);
  expect(created.status).toBe(201);
  expect((await call('deadline', input)).body.replayed).toBe(true);
  expect((await call('deadline', { ...input, tieuDe: 'Changed' })).status).toBe(409);
  const path = 'deadline/' + created.body.deadline.id;
  for (const hanChot of ['2026-12-29', '2026-12-29T10:00', '2026-12-29T11:00']) {
    expect((await call(path, { hanChot }, 'put')).status).toBe(400);
  }
  expect((await call(path, { hanChot: '2026-12-29T09:59' }, 'put')).status).toBe(200);
  expect((await call('deadline', input)).body.replayed).toBe(true);
});

test('LH03 + LH08: deletions survive a stale PUT, old reset epochs cannot write', async () => {
  const card = { id: '1', docId: '1', matTruoc: 'Q', matSau: 'A', createdAt: '2026-10-01T00:00:00Z' };
  const original = { version: 1, cards: [card], totalReviews: 9 };
  const put = data => call('sync/sm2', data, 'put');
  expect((await put(original)).status).toBe(200);
  expect((await put({ ...original, cards: [], deleted: [{ key: '1::q', deletedAt: '2026-11-01T00:00:00Z' }] })).status).toBe(200);
  expect((await put(original)).body.deck.cards).toEqual([]);
  expect((await put({ ...original, cards: [{ ...card, createdAt: '2026-11-02T00:00:00Z' }] })).body.deck.cards).toHaveLength(1);
  const model = { version: 1, tasks: { finance_chi: { userSamples: 1 }, finance_thu: {}, deadline_priority: {} } };
  for (const [path, name, old] of [['sync/sm2', 'deck', original], ['sync/edge-ai', 'model', model]]) {
    const reset = await call(path, undefined, 'delete');
    const { resetAt } = reset.body[name];
    expect(resetAt).toBeGreaterThan(0);
    expect((await call(path, old, 'put')).status).toBe(409);
    const fresh = name === 'deck' ? { version: 1, cards: [], totalReviews: 0 } : model;
    expect((await call(path, { ...fresh, resetAt }, 'put')).body[name].resetAt).toBe(resetAt);
    expect((await call(path, old, 'put')).status).toBe(409);
    const latest = (await call(path, undefined, 'get')).body[name];
    expect(latest.resetAt).toBe(resetAt);
    if (name === 'deck') expect(latest.totalReviews).toBe(0);
  }
});

test('LH18: both endpoints inclusive, VN midnight boundaries and weekday filtering', async () => {
  const { layDeadlineTheoKy, layThuChiTheoKy, khoangDeadline } = require('../../src/modules/chatbot/chatbot.service');
  const now = new Date('2026-12-27T12:00:00+07:00');
  const idNguoiDung = users[1].id;
  for (const [day, time] of [[28, '00:00:00'], [30, '23:59:59'], [31, '00:00:00']]) {
    await prisma.deadline.create({ data: { idNguoiDung, tieuDe: 'DA' + day, hanChot: new Date('2026-12-' + day + 'T' + time + '+07:00') } });
  }
  for (const day of [21, 23]) {
    await prisma.giaoDich.create({ data: { idNguoiDung, loai: 'chi', soTien: day * 1000, danhMuc: 'khac', ngayGiaoDich: new Date('2026-12-' + day + 'T00:00+07:00') } });
  }
  expect((await layDeadlineTheoKy(idNguoiDung, 'Thứ hai tuần sau có deadline nào?', now)).items.map(i => i.tieuDe)).toEqual(['DA28']);
  expect((await layDeadlineTheoKy(idNguoiDung, 'Từ 28/12/2026 tới 30/12/2026 có deadline nào?', now)).total).toBe(2);
  expect(await layThuChiTheoKy(idNguoiDung, 'Thứ hai tuần này chi bao nhiêu?', now)).toContain('21 000');
  expect(khoangDeadline('Từ 30/12/2026 đến 28/12/2026', now).clarification).toBeTruthy();
});

test('LH13: canonical duplicates skip but a real collision rolls back the batch', async () => {
  const idNguoiDung = users[0].id;
  const upload = lines => call('imports/commit', {
    kind: 'timetable', filename: 'schedule.csv',
    content: Buffer.from('tenMon,thu,gioBatDau,gioKetThuc,phongHoc,giangVien,hocKy\n' + lines.join('\n')).toString('base64'),
  });
  await prisma.thoiKhoaBieu.create({data:{idNguoiDung,tenMon:'Java - Lab',thu:2,gioBatDau:'07:00',gioKetThuc:'09:00',phongHoc:'A1',giangVien:'ABC',hocKy:'HK1-2026'}});
  const result = await upload(['Java – Lab,2,07:00,09:00,A1,ABC,HK1 - 2026','Python,3,07:00,09:00,P2,ABC,HK1-2026']);
  expect(result.status).toBeLessThan(300);
  expect((await upload(['Java - Lab,2,07:00,09:00,A2,ABC,HK1-2026','Math,4,07:00,09:00,P2,ABC,HK1-2026'])).status).toBe(409);
  expect(await prisma.thoiKhoaBieu.count({where:{idNguoiDung}})).toBe(2);
});
