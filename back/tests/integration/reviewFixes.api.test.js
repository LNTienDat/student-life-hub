const request = require('supertest');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const app = require('../../app');
const prisma = require('../../src/prismaClient');

let user;
const ids = [];

const call = (m, p, body) => {
  const r = request(app)[m]('/api' + p).set('Authorization', 'Bearer ' + user.token);
  return body === undefined ? r : r.send(body);
};

beforeAll(async () => {
  const url = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) {
    throw new Error('Test DB required');
  }
  const u = await prisma.nguoiDung.create({
    data: {
      ten: 'Review Fixes API',
      email: `review-fixes-${randomUUID()}@example.invalid`,
      matKhau: 'test-only',
      hocKyHienTai: 'HK1 2026-2027',
    },
  });
  ids.push(u.id);
  user = {
    ...u,
    token: jwt.sign(
      { id: u.id, matKhauDoiLuc: u.matKhauDoiLuc.getTime() },
      process.env.JWT_SECRET,
      { expiresIn: '10m' },
    ),
  };
});

afterAll(async () => {
  await prisma.nguoiDung.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

test('POST /deadline with idYeuCauTao is idempotent and GET /deadline rejects array trangThai with 400', async () => {
  const reqId = '0123456789abcdef0123456789abcdef';
  const payload = {
    tieuDe: 'Idempotent QuickEntry Test',
    hanChot: new Date(Date.now() + 86400000).toISOString(),
    doUuTien: 'cao',
    idYeuCauTao: reqId,
  };

  const first = await call('post', '/deadline', payload);
  expect(first.status).toBe(201);

  const replay = await call('post', '/deadline', payload);
  expect(replay.status).toBe(200);
  expect(replay.body.replayed).toBe(true);
  expect(replay.body.deadline.id).toBe(first.body.deadline.id);

  const count = await prisma.deadline.count({ where: { idNguoiDung: user.id, idYeuCauTao: reqId } });
  expect(count).toBe(1);

  const badQuery = await call('get', '/deadline?trangThai=chua_xong&trangThai=hoan_thanh');
  expect(badQuery.status).toBe(400);
});

test('POST /tai-lieu/:id/tao-on-tap enforces explicit AI consent and defaults to local extractor', async () => {
  const resDefault = await call('post', '/tai-lieu/huong-dan-lifehub/tao-on-tap', { soLuong: 4 });
  expect(resDefault.status).toBe(200);
  expect(resDefault.body.engine).toBe('local-rag-extractor');

  const resWithoutConsent = await call('post', '/tai-lieu/huong-dan-lifehub/tao-on-tap', {
    soLuong: 4,
    dungAI: true,
  });
  expect(resWithoutConsent.status).toBe(200);
  expect(resWithoutConsent.body.engine).toBe('local-rag-extractor');
});

test('deleting a renamed built-in category clears tenChuanHoa so reusing that display name never 500s', async () => {
  const renamed = await call('put', '/finance/danh-muc/an_uong', {
    loai: 'chi',
    ten: 'Cơm hàng quán',
  });
  expect(renamed.status).toBe(200);

  const deleted = await call('delete', '/finance/danh-muc/an_uong?loai=chi');
  expect(deleted.status).toBe(200);

  const created = await call('post', '/finance/danh-muc', {
    loai: 'chi',
    ten: 'Cơm hàng quán',
  });
  expect(created.status).toBe(201);
  expect(created.body.danhMuc.ten).toBe('Cơm hàng quán');
});

test('PUT /academic/mon-hoc/:id rejects clearing all summary scores even when nguonDiem is omitted', async () => {
  const created = await call('post', '/academic/mon-hoc', {
    ten: 'Kiểm thử điểm tổng kết',
    tinChi: 3,
    hocKy: 'HK1 2026-2027',
    nguonDiem: 'tong_ket',
    tongKetDiem10: 8.5,
  });
  expect(created.status).toBe(201);

  const cleared = await call('put', '/academic/mon-hoc/' + created.body.monHoc.id, {
    tongKetDiem10: null,
    tongKetDiem4: null,
    tongKetDiemChu: null,
  });
  expect(cleared.status).toBe(400);
});

test('academic API preserves precision and independent school grades including B+', async () => {
  const exact = await call('post', '/academic/mon-hoc', {
    ten: 'Môn ranh giới 8.499',
    tinChi: 3,
    hocKy: 'HK1 2026-2027',
    tongKetDiem10: 8.499,
  });
  expect(exact.status).toBe(201);
  expect(Number(exact.body.monHoc.tongKetDiem10)).toBeCloseTo(8.499, 3);

  const withPlus = await call('post', '/academic/mon-hoc', {
    ten: 'Môn điểm chữ cộng',
    tinChi: 2,
    hocKy: 'HK1 2026-2027',
    tongKetDiemChu: 'B+',
  });
  expect(withPlus.status).toBe(201);
  const edited = await call('put', `/academic/mon-hoc/${withPlus.body.monHoc.id}`, { tongKetDiemChu: 'C+' });
  expect(edited.status).toBe(200);
  expect(edited.body.monHoc.tongKetDiemChu).toBe('C+');

  const schoolGrade = await call('post', '/academic/mon-hoc', {
    ten: 'Môn theo thang điểm riêng của trường',
    tinChi: 2,
    hocKy: 'HK1 2026-2027',
    tongKetDiem10: 8.86,
    tongKetDiemChu: 'B+',
  });
  expect(schoolGrade.status).toBe(201);
  expect(schoolGrade.body.monHoc).toMatchObject({ tongKetDiem10: 8.86, tongKetDiemChu: 'B+' });
});

test('transcript batch import requires summary-only grades and makes existing-score replacement explicit', async () => {
  const existing = await call('post', '/academic/mon-hoc', {
    ten: 'Môn nhập ảnh đã có điểm',
    tinChi: 2,
    hocKy: 'HK1 2026-2027',
    tongKetDiem10: 8.86,
  });
  expect(existing.status).toBe(201);
  const id = existing.body.monHoc.id;

  const components = await call('post', '/academic/mon-hoc/import-batch', {
    items: [{ ten: 'Môn thành phần bị chặn', tinChi: 2, hocKy: 'HK1 2026-2027', tongKetDiem10: 8, diems: [{ loaiDanhGia: 'Giữa kỳ', diem: 8, trongSo: 30 }] }],
  });
  expect(components.status).toBe(400);

  async function importScores(scores) {
    const result = await call('post', '/academic/mon-hoc/import-batch', {
      items: [{ ten: 'Môn nhập ảnh đã có điểm', tinChi: 2, hocKy: 'HK1 2026-2027', ...scores }],
    });
    expect(result.status).toBe(201);
    return prisma.monHoc.findUnique({ where: { id } });
  }
  const filled = await importScores({ tongKetDiem10: 7, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' });
  expect(filled).toMatchObject({ tongKetDiem10: 8.86, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' });
  const partial = await importScores({ replaceSummary: true, tongKetDiemChu: 'A' });
  expect(partial).toMatchObject({ tongKetDiem10: 8.86, tongKetDiem4: 3.5, tongKetDiemChu: 'A' });
  const replaced = await importScores({
    replaceSummary: true, tongKetDiem10: null, tongKetDiem4: null, tongKetDiemChu: 'B+',
  });
  expect(replaced).toMatchObject({ tongKetDiem10: null, tongKetDiem4: null, tongKetDiemChu: 'B+' });
});

test('GET /thong-bao formats scale-4-only risk subjects cleanly without null/10', async () => {
  const created = await call('post', '/academic/mon-hoc', {
    ten: 'Môn chỉ nhập hệ 4',
    tinChi: 3,
    hocKy: 'HK1 2026-2027',
    nguonDiem: 'tong_ket',
    tongKetDiem4: 0.5,
  });
  expect(created.status).toBe(201);

  const notifRes = await call('get', '/thong-bao');
  expect(notifRes.status).toBe(200);
  const item = notifRes.body.thongBaos.find((n) => n.id === `hoctap-${created.body.monHoc.id}`);
  expect(item).toBeDefined();
  expect(item.moTa).toContain('/4');
  expect(item.moTa).not.toContain('null/10');
});
