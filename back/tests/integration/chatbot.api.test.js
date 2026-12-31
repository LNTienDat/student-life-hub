const request = require('supertest');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const app = require('../../app');
const prisma = require('../../src/prismaClient');
const { monthRange, vietnamParts } = require('../../src/utils/date.util');
const ids = [];
let a, b;
const originalFetch = global.fetch;
const oldEnv = { ...process.env };
const ask = (who, body) => request(app).post('/api/chatbot/hoi-dap').set('Authorization', 'Bearer ' + who.token).send(body);
async function account() {
  const user = await prisma.nguoiDung.create({ data: { ten: 'Chatbot test', email: 'chatbot-' + randomUUID() + '@example.invalid', matKhau: 'test-only-placeholder' } });
  ids.push(user.id);
  return { ...user, token: jwt.sign({ id: user.id, matKhauDoiLuc: user.matKhauDoiLuc.getTime() }, process.env.JWT_SECRET, { expiresIn: '10m' }) };
}
beforeAll(async () => {
  const db = new URL(process.env.DATABASE_URL);
  if (!['127.0.0.1', 'localhost'].includes(db.hostname) || !/test|audit/.test(db.pathname)) throw new Error('Isolated test database required');
  a = await account(); b = await account();
  const vn = vietnamParts(), { from, to } = monthRange(vn.month, vn.year);
  await prisma.giaoDich.createMany({ data: [
    { idNguoiDung: a.id, loai: 'thu', danhMuc: 'luong', soTien: 100001, ngayGiaoDich: from, moTa: 'Private raw note' },
    { idNguoiDung: a.id, loai: 'chi', danhMuc: 'an_uong', soTien: 20000, ngayGiaoDich: from },
    { idNguoiDung: a.id, loai: 'thu', danhMuc: 'luong', soTien: 777777, ngayGiaoDich: to },
    { idNguoiDung: b.id, loai: 'thu', danhMuc: 'luong', soTien: 999999, ngayGiaoDich: from },
  ] });
  await prisma.deadline.createMany({ data: [
    { idNguoiDung: a.id, tieuDe: 'My overdue', hanChot: new Date(Date.now() - 86400000) },
    { idNguoiDung: b.id, tieuDe: 'Other account secret', hanChot: new Date(Date.now() - 86400000) },
  ] });
});
beforeEach(() => {
  global.fetch = jest.fn(() => { throw new Error('No external API calls allowed'); });
  process.env.CHATBOT_AI_ENABLED = 'false';
});
afterAll(async () => {
  global.fetch = originalFetch; process.env = { ...oldEnv };
  if (ids.length) await prisma.nguoiDung.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});
test('status and chat require authentication', async () => {
  expect((await request(app).get('/api/chatbot/trang-thai')).status).toBe(401);
  expect((await request(app).post('/api/chatbot/hoi-dap').send({ tinNhan: 'GPA' })).status).toBe(401);
});
test('exact current-month totals exclude next-month and other-user transactions', async () => {
  const res = await ask(a, { tinNhan: 'Tháng này chi bao nhiêu?', idNguoiDung: b.id });
  expect(res.status).toBe(200); expect(res.body.nguon).toBe('du_lieu');
  expect(res.body.traLoi).toContain('100 001 đ'); expect(res.body.traLoi).toContain('80 001 đ');
  expect(res.body.traLoi).not.toMatch(/777 777|999 999|Private raw note/);
  expect(res.headers['cache-control']).toBe('no-store');
  expect(global.fetch).not.toHaveBeenCalled();
});
test('overdue deadlines belong only to the JWT account', async () => {
  const res = await ask(a, { tinNhan: 'Deadline sắp tới?' });
  expect(res.body.traLoi).toContain('My overdue'); expect(res.body.traLoi).not.toContain('Other account secret');
});
test('AI configuration is distinct from working local data mode', async () => {
  const res = await ask(a, { tinNhan: 'Gợi ý cách học', cheDo: 'ai', dongYGuiAI: true });
  expect(res.status).toBe(503); expect(res.body.code).toBe('CHATBOT_NOT_CONFIGURED');
  expect(global.fetch).not.toHaveBeenCalled();
});
test('opt-in context reaches only mocked Google, contains no raw notes or identity', async () => {
  process.env.CHATBOT_AI_ENABLED = 'true';
  process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
  process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Gợi ý minh họa từ bộ giả lập.' }] } }] }) });
  const res = await ask(a, { tinNhan: 'Gợi ý kế hoạch', cheDo: 'ai', dongYGuiAI: true, dungDuLieuCaNhan: true, idNguoiDung: b.id });
  expect(res.status).toBe(200); expect(res.body.nguon).toBe('ai');
  const payload = global.fetch.mock.calls[0][1].body;
  expect(payload).toContain('My overdue'); expect(payload).toContain('80001');
  expect(payload).not.toContain('Other account secret'); expect(payload).not.toContain('Private raw note');
  expect(payload).not.toContain(a.email); expect(payload).not.toContain(a.matKhau);
});

test.each([
  ['quota', { ok: false, status: 429 }, 429, 'CHATBOT_QUOTA'],
  ['timeout', Object.assign(new Error('private-provider-detail'), { name: 'TimeoutError' }), 504, 'CHATBOT_TIMEOUT'],
  ['invalid response', { ok: true, json: async () => { throw Error('private-provider-detail'); } }, 502, 'CHATBOT_PROVIDER'],
])('AI %s leaves local lookup and authenticated session usable', async (label, simulated, status, code) => {
  process.env.CHATBOT_AI_ENABLED='true'; process.env.GEMINI_API_KEY='test-only-not-a-real-key-2026';
  process.env.GEMINI_MODEL='gemini-3.5-flash-lite';
  if(simulated instanceof Error) global.fetch.mockRejectedValueOnce(simulated); else global.fetch.mockResolvedValueOnce(simulated);
  const response=await ask(a,{tinNhan:'Gợi ý kế hoạch học tập',cheDo:'ai',dongYGuiAI:true,dungDuLieuCaNhan:false});
  expect(response.status).toBe(status); expect(response.body.code).toBe(code);
  expect(JSON.stringify(response.body)).not.toMatch(/private-provider-detail|test-only-not-a-real-key/);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const local=await ask(a,{tinNhan:'Tháng này chi bao nhiêu?'});
  expect(local.status).toBe(200); expect(local.body.nguon).toBe('du_lieu'); expect(local.body.traLoi).toContain('80 001 đ');
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect((await request(app).get('/api/auth/ho-so').set('Authorization','Bearer '+a.token)).status).toBe(200);
});

test('weekly deadline question from the chat panel reads the signed-in account even with a document selected', async () => {
  await prisma.deadline.createMany({ data: [
    { idNguoiDung: a.id, tieuDe: 'Nộp bài kiểm thử', doUuTien: 'cao', hanChot: new Date() },
    { idNguoiDung: b.id, tieuDe: 'Việc riêng tài khoản B', hanChot: new Date() },
  ] });
  const res = await ask(a, { cheDo: 'auto', tinNhan: 'Tuần này tôi có deadline nào không, có quan trọng không',
    nguCanhTaiLieu: { idTaiLieu: 'huong-dan-lifehub', phamVi: 'tai_lieu' } });
  expect(res.status).toBe(200);
  expect(res.body.nguon).toBe('du_lieu');
  expect(res.body.traLoi).toContain('Nộp bài kiểm thử');
  expect(res.body.traLoi).toContain('Khẩn cấp');
  expect(res.body.traLoi).not.toContain('Việc riêng tài khoản B');
});

const { guiTinNhan } = require('../../src/modules/chatbot/chatbot.controller');
const askDirect = async (who, body) => {
  const res = {
    statusCode: 200,
    headers: {},
    set(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(payload) { this.body = payload; return this; },
  };
  await guiTinNhan({ user: { id: who.id }, body }, res);
  return res;
};

describe('18-question acceptance & isolation suite on fixed clock (26/12/2026 VN)', () => {
  let u1, u2;
  const fixedNow = new Date('2026-12-26T10:00:00+07:00');
  const realDate = Date;

  beforeAll(async () => {
    u1 = await account();
    u2 = await account();
    await prisma.nguoiDung.update({ where: { id: u1.id }, data: { hocKyHienTai: 'HK2', hocKyDaLuu: ['HK1', 'HK2'] } });
    await prisma.nguoiDung.update({ where: { id: u2.id }, data: { hocKyHienTai: 'HK1', hocKyDaLuu: ['HK1'] } });

    await prisma.monHoc.createMany({ data: [
      { idNguoiDung: u1.id, ten: 'Toán', tinChi: 3, hocKy: 'HK1', tongKetDiem10: 6, nguonDiem: 'tong_ket' },
      { idNguoiDung: u1.id, ten: 'Tin', tinChi: 3, hocKy: 'HK2', tongKetDiem10: 9, nguonDiem: 'tong_ket' },
      { idNguoiDung: u2.id, ten: 'Sinh', tinChi: 3, hocKy: 'HK1', tongKetDiem10: 5, nguonDiem: 'tong_ket' },
    ] });

    await prisma.deadline.createMany({ data: [
      { idNguoiDung: u1.id, tieuDe: 'Nộp bài', hanChot: new realDate('2026-12-26T17:00:00+07:00'), doUuTien: 'cao', trangThai: 'dang_dien_hanh' },
      { idNguoiDung: u1.id, tieuDe: 'Đọc sách', hanChot: new realDate('2026-12-25T17:00:00+07:00'), doUuTien: 'thap', trangThai: 'hoan_thanh' },
      { idNguoiDung: u2.id, tieuDe: 'Việc riêng tài khoản U2', hanChot: new realDate('2026-12-26T17:00:00+07:00'), doUuTien: 'cao', trangThai: 'dang_dien_hanh' },
    ] });

    await prisma.giaoDich.createMany({ data: [
      { idNguoiDung: u1.id, loai: 'chi', danhMuc: 'an_uong', soTien: 80000, ngayGiaoDich: new realDate('2026-12-01T10:00:00+07:00') },
      { idNguoiDung: u1.id, loai: 'chi', danhMuc: 'an_uong', soTien: 20000, ngayGiaoDich: new realDate('2026-12-26T10:00:00+07:00') },
      { idNguoiDung: u1.id, loai: 'chi', danhMuc: 'an_uong', soTien: 50000, ngayGiaoDich: new realDate('2027-01-02T10:00:00+07:00') },
      { idNguoiDung: u2.id, loai: 'thu', danhMuc: 'luong', soTien: 900000, ngayGiaoDich: new realDate('2026-12-26T10:00:00+07:00') },
    ] });

    await prisma.taiLieuRag.create({
      data: {
        idNguoiDung: u1.id,
        tieuDe: 'Sổ tay quy chế mẫu',
        tenTep: 'quyche.txt',
        bamNoiDung: 'hash-' + randomUUID(),
        soKyTu: 120,
        soTrang: 1,
        cacDoan: [{ thuTu: 1, trang: 1, noiDung: 'Sinh viên nộp học phí trước ngày 15 hàng tháng theo thông báo phòng tài vụ.' }],
      },
    });
  });

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    jest.setSystemTime(fixedNow);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('direct schedule, deadline and expense questions stay short even with AI enabled', async () => {
    process.env.CHATBOT_AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    const lookup = async (who, tinNhan) => {
      const res = await askDirect(who, { tinNhan, cheDo: 'auto', dungAI: true, dongYGuiAI: true, dungDuLieuCaNhan: true });
      expect(res.body.nguon).toBe('du_lieu');
      return res.body.traLoi;
    };
    expect(await lookup(u1, 'Ngày mai có lịch học gì không?')).toBe('Ngày mai bạn không có lịch học (HK2).');
    expect(await lookup(u1, 'Ngày mai, tôi có lịch học không?')).toBe('Ngày mai bạn không có lịch học (HK2).');
    expect(await lookup(u2, 'hôm nay tao có chi tiêu cái gì không')).toBe('Hôm nay bạn chưa có khoản chi nào.');
    expect(await lookup(u1, 'Hôm nay tao có chi tiêu cái gì không?')).toBe('Hôm nay bạn đã chi 20 000 đ (Ăn uống).');
    expect(await lookup(u1, 'Hôm nay đã chi bao nhiêu?')).toBe('Hôm nay bạn đã chi 20 000 đ.');
    const answer = await lookup(u1, 'Hôm nay có deadline nào không?');
    expect(answer).toContain('Nộp bài');
    expect(answer).not.toMatch(/Chào bạn|Chúc bạn|Bạn có thể|Đọc sách/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('passes all 18 report questions in auto mode without external AI', async () => {
    const check = async (q, assertFn) => {
      const res = await askDirect(u1, { cheDo: 'auto', tinNhan: q });
      expect(res.statusCode).toBe(200);
      assertFn(res.body);
      expect(global.fetch).not.toHaveBeenCalled();
      return res.body;
    };

    await check('Tuần này tôi có deadline nào không, có quan trọng không', (b) => {
      expect(b.traLoi).toContain('Nộp bài');
      expect(b.traLoi).toContain('Đọc sách');
      expect(b.traLoi).toContain('Khẩn cấp');
      expect(b.traLoi).toContain('Thấp');
    });
    await check('Tuần này có deadline khẩn cấp nào chưa xong?', (b) => {
      expect(b.traLoi).toContain('Nộp bài');
      expect(b.traLoi).not.toContain('Đọc sách');
    });
    await check('Tuần này chi bao nhiêu?', (b) => expect(b.traLoi).toContain('20 000 đ'));
    await check('Tuần này có deadline nào và chi bao nhiêu?', (b) => {
      expect(b.traLoi).toContain('Nộp bài');
      expect(b.traLoi).toContain('20 000 đ');
      expect(b.traLoi).not.toContain('100 000 đ');
      expect(b.traLoi).not.toContain('150 000 đ');
    });
    const nextMonth = await check('Thu chi tháng sau?', (b) => {
      expect(b.traLoi).toContain('1/2027');
      expect(b.traLoi).toContain('50 000 đ');
      expect(b.traLoi).not.toContain('12/2026');
    });
    await check('Thu chi tháng 1/2027?', (b) => expect(b.traLoi).toContain('50 000 đ'));
    const curMonth = await check('Tổng hợp thu chi tháng này', (b) => {
      expect(b.traLoi).toContain('12/2026');
      expect(b.traLoi).toContain('100 000 đ');
      expect(b.traLoi).not.toContain('150 000 đ');
    });
    await check('Năm nay tôi chi bao nhiêu?', (b) => {
      expect(b.traLoi).toContain('**Thu/chi năm 2026**');
      expect(b.traLoi).toContain('100 000 đ');
    });
    await check('GPA học kỳ này hệ 10?', (b) => {
      expect(b.traLoi).toContain('HK2');
      expect(b.traLoi).toContain('9.00/10');
      expect(b.traLoi).not.toContain('7.50');
    });
    await check('GPA tích lũy hệ 10?', (b) => expect(b.traLoi).toContain('7.50/10'));
    await check('Điểm môn Tin của tôi?', (b) => {
      expect(b.traLoi).toContain('9/10 (trường công bố)');
      expect(b.traLoi).toContain('4/4 (Quy đổi theo LifeHub)');
      expect(b.traLoi).toContain('A+ (Quy đổi theo LifeHub)');
    });
    await check('Ngày kia có deadline nào?', (b) => expect(b.traLoi).toContain('0 công việc'));
    await check('Tuần này thu chi bao nhiêu?', (b) => {
      expect(b.traLoi).toContain('chi 20 000 đ');
      expect(b.traLoi).toContain('thu 0 đ');
    });
    await check('Ngày mai có lịch học gì không?', (b) => expect(b.traLoi).toContain('HK2'));
    await check('Hôm nay tôi thu nhập bao nhiêu?', (b) => {
      expect(b.nguon).toBe('du_lieu');
      expect(b.traLoi).toContain('thu 0 đ');
    });
    await check('Bữa qua tôi chi bao nhiêu?', (b) => {
      expect(b.traLoi).toContain('Hôm qua chưa có giao dịch nào.');
    });
    await check('Quên mật khẩu thì làm gì?', (b) => expect(b.traLoi).toContain('email đã đăng ký'));
    await check('Xóa danh mục có mất ngân sách không?', (b) => {
      expect(b.nguon).toBe('tai_lieu');
      expect(b.traLoi).toContain('ngân sách gắn với danh mục đó cũng bị xóa');
      expect(b.traLoi).not.toContain('giữ giao dịch và ngân sách cũ');
      expect(b.thamKhao?.[0]?.trang).toBe(10);
    });

    // Follow-up & multi-period & unaccented checks
    const followUp = await askDirect(u1, { cheDo: 'auto', tinNhan: 'còn tháng sau?', chuDeTruoc: curMonth.chuDe });
    expect(followUp.body.traLoi).toContain('1/2027');
    expect(followUp.body.traLoi).toContain('50 000 đ');
    expect(nextMonth.chuDe).toBe('taiChinh');

    const unaccented = await askDirect(u1, { cheDo: 'auto', tinNhan: 'tuan nay co deadline khan cap nao chua xong?' });
    expect(unaccented.body.traLoi).toContain('Nộp bài');
    expect(unaccented.body.traLoi).not.toContain('Đọc sách');

    const twoPeriods = await askDirect(u1, { cheDo: 'auto', tinNhan: 'Tuần này có deadline nào và tháng sau chi bao nhiêu?' });
    expect(twoPeriods.body.traLoi).toContain('Nộp bài');
    expect(twoPeriods.body.traLoi).toContain('1/2027');
    expect(twoPeriods.body.traLoi).toContain('50 000 đ');

    const allTime = await askDirect(u1, { cheDo: 'auto', tinNhan: 'Thu chi tất cả thời gian?' });
    expect(allTime.body.traLoi).toContain('150 000 đ');
  });

  test('isolates second account, supports open document citations, action proposals, custom scale validation, and AI timeout safety', async () => {
    // Second account sees only its own data
    const u2Gpa = await askDirect(u2, { cheDo: 'auto', tinNhan: 'GPA học kỳ này hệ 10?' });
    expect(u2Gpa.body.traLoi).toContain('HK1');
    expect(u2Gpa.body.traLoi).toContain('5.00/10');
    const u2Finance = await askDirect(u2, { cheDo: 'auto', tinNhan: 'Tuần này thu chi bao nhiêu?' });
    expect(u2Finance.body.traLoi).toContain('thu 900 000 đ');
    expect(u2Finance.body.traLoi).not.toContain('20 000 đ');

    // Open document + citation + AI off / AI timeout via HTTP endpoint
    const doc = await prisma.taiLieuRag.findFirst({ where: { idNguoiDung: u1.id } });
    const docOffline = await ask(u1, {
      cheDo: 'auto',
      tinNhan: 'Học phí nộp trước ngày mấy?',
      nguCanhTaiLieu: { idTaiLieu: String(doc.id), phamVi: 'tai_lieu' },
    });
    expect(docOffline.status).toBe(200);
    expect(docOffline.body.nguon).toBe('tai_lieu');
    expect(docOffline.body.thamKhao?.[0]?.noiDung).toContain('ngày 15 hàng tháng');

    // Action command still returns confirmation proposal without mutating DB
    const actionRes = await ask(u1, { cheDo: 'auto', tinNhan: 'Nhập khoản chi 35k ăn trưa' });
    expect(actionRes.status).toBe(200);
    expect(actionRes.body.nguon).toBe('agent');
    expect(actionRes.body.hanhDong?.tool).toBe('create_transaction');

    // Custom grade scale works and invalid scale returns 400
    const customScaleRes = await ask(u1, {
      cheDo: 'auto',
      tinNhan: 'GPA tích lũy hệ 4?',
      thangDiem: {
        scale: 'custom',
        customTiers: [
          { min10: 8.5, gpa4: 4.0, letter: 'A' },
          { min10: 5.5, gpa4: 2.5, letter: 'C+' },
          { min10: 0, gpa4: 0, letter: 'F' },
        ],
      },
    });
    expect(customScaleRes.status).toBe(200);
    expect(customScaleRes.body.traLoi).toContain('3.25/4');

    const badScaleRes = await ask(u1, {
      cheDo: 'auto',
      tinNhan: 'GPA?',
      thangDiem: { scale: 'invalid_scale' },
    });
    expect(badScaleRes.status).toBe(400);

    // Simulated AI timeout with consent returns 504; without consent never calls fetch
    const noConsent = await ask(u1, { cheDo: 'ai', tinNhan: 'Tư vấn học tập', dongYGuiAI: false, dungDuLieuCaNhan: true });
    expect(noConsent.status).toBe(400);
    expect(global.fetch).not.toHaveBeenCalled();

    process.env.CHATBOT_AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    global.fetch.mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
    const timedOut = await ask(u1, { cheDo: 'ai', tinNhan: 'Lập kế hoạch học', dongYGuiAI: true, dungDuLieuCaNhan: false });
    expect(timedOut.status).toBe(504);
    expect(timedOut.body.code).toBe('CHATBOT_TIMEOUT');
  });
});

describe('02B regression suite (A1-A2, D1-D3, T1-T6, G1-G6, R1) on fixed clock (26/12/2026 VN)', () => {
  let u;
  const fixedNow = new Date('2026-12-26T10:00:00+07:00');
  const realDate = Date;

  async function seedBaseSample() {
    await prisma.monHoc.deleteMany({ where: { idNguoiDung: u.id } });
    await prisma.deadline.deleteMany({ where: { idNguoiDung: u.id } });
    await prisma.giaoDich.deleteMany({ where: { idNguoiDung: u.id } });
    await prisma.thoiKhoaBieu.deleteMany({ where: { idNguoiDung: u.id } });
    await prisma.nguoiDung.update({
      where: { id: u.id },
      data: { hocKyHienTai: 'HK2', hocKyDaLuu: ['HK1', 'HK2'] },
    });
    await prisma.monHoc.createMany({ data: [
      { idNguoiDung: u.id, ten: 'Toán', tinChi: 3, hocKy: 'HK1', tongKetDiem10: 6, nguonDiem: 'tong_ket' },
      { idNguoiDung: u.id, ten: 'Tin', tinChi: 3, hocKy: 'HK2', tongKetDiem10: 9, nguonDiem: 'tong_ket' },
    ] });
    await prisma.deadline.createMany({ data: [
      { idNguoiDung: u.id, tieuDe: 'Nộp bài', hanChot: new realDate('2026-12-26T17:00:00+07:00'), doUuTien: 'cao', trangThai: 'dang_dien_hanh' },
      { idNguoiDung: u.id, tieuDe: 'Đọc sách', hanChot: new realDate('2026-12-25T17:00:00+07:00'), doUuTien: 'thap', trangThai: 'hoan_thanh' },
    ] });
    await prisma.giaoDich.createMany({ data: [
      { idNguoiDung: u.id, loai: 'chi', danhMuc: 'an_uong', soTien: 80000, ngayGiaoDich: new realDate('2026-12-01T10:00:00+07:00') },
      { idNguoiDung: u.id, loai: 'chi', danhMuc: 'an_uong', soTien: 20000, ngayGiaoDich: new realDate('2026-12-26T10:00:00+07:00') },
      { idNguoiDung: u.id, loai: 'chi', danhMuc: 'an_uong', soTien: 50000, ngayGiaoDich: new realDate('2027-01-02T10:00:00+07:00') },
    ] });
  }

  beforeAll(async () => {
    u = await account();
    await prisma.taiLieuRag.create({
      data: {
        idNguoiDung: u.id,
        tieuDe: 'Tài liệu học phí mẫu',
        tenTep: 'hocphi.txt',
        bamNoiDung: 'hash-' + randomUUID(),
        soKyTu: 120,
        soTrang: 1,
        cacDoan: [{ thuTu: 1, trang: 1, noiDung: 'Sinh viên nộp học phí trước ngày 15 hàng tháng. Điểm rèn luyện tối đa 100 điểm.' }],
      },
    });
  });

  beforeEach(async () => {
    await seedBaseSample();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    jest.setSystemTime(fixedNow);
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env.CHATBOT_AI_ENABLED = 'false';
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  });

  test('A1: controller strips personal-flagged history when dungDuLieuCaNhan is false', async () => {
    process.env.CHATBOT_AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Tư vấn ngành y.' }] } }] }),
    });
    const res = await askDirect(u, {
      cheDo: 'auto',
      tinNhan: 'Tư vấn nghề nghiệp ngành y khoa',
      dungAI: true,
      dongYGuiAI: true,
      dungDuLieuCaNhan: false,
      lichSu: [
        { vaiTro: 'user', noiDung: 'GPA học kỳ này hệ 10?', coDuLieuCaNhan: true },
        { vaiTro: 'bot', noiDung: 'PRIVACY-MARKER-XYZ GPA 9/10', coDuLieuCaNhan: true },
      ],
    });
    expect(res.statusCode).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(JSON.stringify(payload.contents)).not.toContain('PRIVACY-MARKER-XYZ');
    expect(JSON.stringify(payload.contents)).not.toContain('9/10');
  });

  test.each([
    ['timeout', () => global.fetch.mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))],
    ['quota', () => global.fetch.mockResolvedValueOnce({ ok: false, status: 429 })],
  ])('A2: auto mode with AI %s preserves exact periods and deadline filters', async (kind, setupMock) => {
    process.env.CHATBOT_AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    const aiBody = { cheDo: 'auto', dungAI: true, dongYGuiAI: true, dungDuLieuCaNhan: true };

    setupMock();
    const q1 = await askDirect(u, { ...aiBody, tinNhan: 'Tuần này có deadline nào và chi bao nhiêu?' });
    expect(q1.statusCode).toBe(200);
    expect(q1.body.nguon).toBe('du_lieu');
    expect(q1.body.traLoi).toContain('Nộp bài');
    expect(q1.body.traLoi).toContain('Đọc sách');
    expect(q1.body.traLoi).toContain('20 000 đ');
    expect(q1.body.traLoi).not.toContain('100 000 đ');
    expect(q1.body.traLoi).not.toContain('150 000 đ');
    if (kind === 'quota') {
      expect(q1.body.traLoi).toMatch(/nhà cung cấp AI|hạn mức/i);
      expect(q1.body.traLoi).not.toMatch(/^Bạn nhắn hơi nhanh/);
    }

    setupMock();
    const q2 = await askDirect(u, { ...aiBody, tinNhan: 'Tuần này có deadline đã xong nào?' });
    expect(q2.body.traLoi).toContain('Đọc sách');
    expect(q2.body.traLoi).not.toContain('Nộp bài');

    setupMock();
    const q3 = await askDirect(u, { ...aiBody, tinNhan: 'Bữa qua tôi chi bao nhiêu?' });
    expect(q3.body.traLoi).toContain('Hôm qua chưa có giao dịch nào.');
    expect(q3.body.traLoi).not.toContain('100 000 đ');
    expect(q3.body.traLoi).not.toContain('150 000 đ');

    setupMock();
    const q4 = await askDirect(u, { ...aiBody, tinNhan: 'Tuần này có deadline nào và tháng sau chi bao nhiêu?' });
    expect(q4.body.traLoi).toContain('Nộp bài');
    expect(q4.body.traLoi).toContain('Đọc sách');
    expect(q4.body.traLoi).toContain('1/2027');
    expect(q4.body.traLoi).toContain('50 000 đ');
    expect(q4.body.traLoi).not.toContain('100 000 đ');
  });

  test('A2: when AI responds successfully, summary sent to AI contains exact scoped facts', async () => {
    process.env.CHATBOT_AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'AI mock reply' }] } }] }),
    });
    const res = await askDirect(u, {
      cheDo: 'auto',
      tinNhan: 'Tuần này có deadline nào và chi bao nhiêu?',
      dungAI: true,
      dongYGuiAI: true,
      dungDuLieuCaNhan: true,
    });
    expect(res.statusCode).toBe(200);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const payloadText = global.fetch.mock.calls[0][1].body;
    expect(payloadText).toContain('Đọc sách');
    expect(payloadText).toContain('Nộp bài');
    expect(payloadText).toContain('20 000 đ');
    expect(payloadText).not.toContain('100 000 đ');
    expect(payloadText).not.toContain('150 000 đ');
  });

  test('D1-D3: deadline phrasing, pending status, and missing-period filters', async () => {
    const d1 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này có việc khẩn cấp nào chưa xong?' });
    expect(d1.body.nguon).toBe('du_lieu');
    expect(d1.body.traLoi).toContain('Nộp bài');
    expect(d1.body.traLoi).not.toContain('Đọc sách');

    const d2 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này có deadline nào cần hoàn thành?' });
    expect(d2.body.nguon).toBe('du_lieu');
    expect(d2.body.traLoi).toContain('Nộp bài');
    expect(d2.body.traLoi).not.toContain('Đọc sách');

    await prisma.deadline.create({
      data: {
        idNguoiDung: u.id,
        tieuDe: 'Làm thêm',
        hanChot: new realDate('2026-12-27T12:00:00+07:00'),
        doUuTien: 'thap',
        trangThai: 'dang_dien_hanh',
      },
    });
    const d3 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Deadline khẩn cấp nào chưa xong?' });
    expect(d3.body.nguon).toBe('du_lieu');
    expect(d3.body.traLoi).toContain('Nộp bài');
    expect(d3.body.traLoi).not.toContain('Làm thêm');
    expect(d3.body.traLoi).not.toContain('Đọc sách');
    expect(d3.body.traLoi).toContain('1 việc');
    expect(d3.body.traLoi).toMatch(/quá hạn|7 ngày tới/);
  });

  test('T1-T6: commas, trailing follow-ups, multi-periods, specific dates, and dedup', async () => {
    const t1 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này, tôi có deadline nào và chi bao nhiêu?' });
    expect(t1.body.traLoi).toContain('Nộp bài');
    expect(t1.body.traLoi).toContain('Đọc sách');
    expect(t1.body.traLoi).toContain('20 000 đ');
    expect(t1.body.traLoi).not.toContain('100 000 đ');
    expect(t1.body.traLoi).not.toContain('150 000 đ');

    const t2 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này chi bao nhiêu và tuần sau thì sao?' });
    expect(t2.body.traLoi).toContain('20 000 đ');
    expect(t2.body.traLoi).toContain('50 000 đ');

    const t3 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Hôm nay và hôm qua tôi chi bao nhiêu?' });
    expect(t3.body.traLoi).toContain('20 000 đ');
    expect(t3.body.traLoi).toContain('Hôm qua chưa có giao dịch nào.');

    const t4 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này và tuần sau tôi có deadline nào?' });
    expect(t4.body.traLoi).toContain('Tuần này: 2 công việc');
    expect(t4.body.traLoi).toContain('Nộp bài');
    expect(t4.body.traLoi).toContain('Đọc sách');
    expect(t4.body.traLoi).toContain('Tuần sau: 0 công việc');

    const t5 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi ngày 01/12/2026?' });
    expect(t5.body.nguon).toBe('du_lieu');
    expect(t5.body.traLoi).toContain('01/12/2026');
    expect(t5.body.traLoi).toContain('80 000 đ');
    expect(t5.body.traLoi).toContain('thu 0 đ');
    expect(t5.body.traLoi).not.toContain('100 000 đ');
    expect(t5.body.traLoi).not.toContain('năm 2026');

    const t5Invalid = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi ngày 31/02/2026?' });
    expect(t5Invalid.body.traLoi).toContain('không hợp lệ');
    expect(t5Invalid.body.traLoi).not.toContain('100 000 đ');

    const t6 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Hôm nay thu bao nhiêu và chi bao nhiêu?' });
    expect(t6.body.traLoi.match(/Hôm nay bạn đã chi/g) || []).toHaveLength(1);
    expect(t6.body.traLoi).toContain('chi 20 000 đ');
    expect(t6.body.traLoi).toContain('thu 0 đ');

    // Unaccented checks
    const t1Unaccented = await askDirect(u, { cheDo: 'auto', tinNhan: 'tuan nay, toi co deadline nao va chi bao nhieu?' });
    expect(t1Unaccented.body.traLoi).toContain('Nộp bài');
    expect(t1Unaccented.body.traLoi).toContain('20 000 đ');
    expect(t1Unaccented.body.traLoi).not.toContain('100 000 đ');

    const t3Unaccented = await askDirect(u, { cheDo: 'auto', tinNhan: 'hom nay va hom qua toi chi bao nhieu?' });
    expect(t3Unaccented.body.traLoi).toContain('20 000 đ');
    expect(t3Unaccented.body.traLoi).toContain('Hôm qua chưa có giao dịch nào.');
  });

  test('G1-G6: dual scales, multi-semesters, numeric semester names, all-semester ambiguity, and warning scope', async () => {
    const g1 = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA học kỳ này hệ 10 và hệ 4?' });
    expect(g1.body.traLoi.trim().length).toBeGreaterThan(0);
    expect(g1.body.traLoi).toContain('HK2');
    expect(g1.body.traLoi).toContain('9.00/10');
    expect(g1.body.traLoi).toContain('4.00/4');
    expect(g1.body.traLoi).toContain('Quy đổi theo LifeHub');

    const g2 = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA tích lũy hệ 4 và hệ 10?' });
    expect(g2.body.traLoi.trim().length).toBeGreaterThan(0);
    expect(g2.body.traLoi).toContain('3.00/4');
    expect(g2.body.traLoi).toContain('7.50/10');

    const g3 = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA HK1 và HK2 hệ 10?' });
    expect(g3.body.traLoi).toContain('HK1');
    expect(g3.body.traLoi).toContain('6.00/10');
    expect(g3.body.traLoi).toContain('HK2');
    expect(g3.body.traLoi).toContain('9.00/10');

    // G4: numeric semester names "4" and "10"
    await prisma.monHoc.create({
      data: { idNguoiDung: u.id, ten: 'Đồ họa', tinChi: 3, hocKy: '4', tongKetDiem10: 5, nguonDiem: 'tong_ket' },
    });
    const g4 = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA tích lũy hệ 4?' });
    expect(g4.body.traLoi).toContain('2.50/4');
    expect(g4.body.traLoi).not.toContain('1.50/4');
    const g4Explicit = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA học kỳ 4?' });
    expect(g4Explicit.body.traLoi).toContain('5.00/10');
    expect(g4Explicit.body.traLoi).toContain('1.50/4');

    // Numeric semester "10"
    await prisma.monHoc.create({
      data: { idNguoiDung: u.id, ten: 'Mạng máy tính', tinChi: 3, hocKy: '10', tongKetDiem10: 10, nguonDiem: 'tong_ket' },
    });
    const g4Ten = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA tích lũy hệ 10?' });
    expect(g4Ten.body.traLoi).toContain('7.50/10');
    expect(g4Ten.body.traLoi).not.toContain('học kỳ 10');

    // G5 & G6: all semesters selected
    await prisma.nguoiDung.update({ where: { id: u.id }, data: { hocKyHienTai: '' } });
    const g5Count = await askDirect(u, { cheDo: 'auto', tinNhan: 'Học kỳ này tôi có bao nhiêu môn?' });
    expect(g5Count.body.traLoi).toContain('đang chọn xem tất cả học kỳ');
    expect(g5Count.body.traLoi).not.toMatch(/có \d+ môn học/);

    const g5Course = await askDirect(u, { cheDo: 'auto', tinNhan: 'Điểm môn Tin học kỳ này?' });
    expect(g5Course.body.traLoi).toContain('đang chọn xem tất cả học kỳ');
    expect(g5Course.body.traLoi).not.toContain('9/10');

    await prisma.monHoc.createMany({ data: [
      { idNguoiDung: u.id, ten: 'Tin', tinChi: 3, hocKy: 'HK1', tongKetDiem10: 8.86, tongKetDiemChu: 'B+', nguonDiem: 'tong_ket' },
      { idNguoiDung: u.id, ten: 'Lý', tinChi: 2, hocKy: 'HK1', tongKetDiem4: 0.5, nguonDiem: 'tong_ket' },
    ] });
    const g6TinHk2 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Điểm môn Tin HK2?' });
    expect(g6TinHk2.body.traLoi).toContain('Tin (HK2)');
    expect(g6TinHk2.body.traLoi).toContain('9/10');
    expect(g6TinHk2.body.traLoi).not.toContain('Lý');
    expect(g6TinHk2.body.traLoi).not.toContain('8.86');

    const g6GpaHk1 = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA HK1?' });
    expect(g6GpaHk1.body.traLoi).toContain('Lý (HK1) (0.5/4)');
  });

  test('R1: open document keeps citations for doc queries and routes clear personal data queries to account data', async () => {
    const doc = await prisma.taiLieuRag.findFirst({ where: { idNguoiDung: u.id } });
    const scope = { idTaiLieu: String(doc.id), phamVi: 'tai_lieu' };

    const r1Finance = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi tháng 1/2027?', nguCanhTaiLieu: scope });
    expect(r1Finance.body.nguon).toBe('du_lieu');
    expect(r1Finance.body.traLoi).toContain('50 000 đ');

    const r1Gpa = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA tích lũy hệ 10?', nguCanhTaiLieu: scope });
    expect(r1Gpa.body.nguon).toBe('du_lieu');
    expect(r1Gpa.body.traLoi).toContain('7.50/10');

    const r1Doc = await askDirect(u, { cheDo: 'auto', tinNhan: 'Theo tài liệu, học phí nộp trước ngày mấy?', nguCanhTaiLieu: scope });
    expect(r1Doc.body.nguon).toBe('tai_lieu');
    expect(r1Doc.body.thamKhao?.[0]?.noiDung).toContain('ngày 15 hàng tháng');

    const r1Ambiguous = await askDirect(u, { cheDo: 'auto', tinNhan: 'Điểm rèn luyện?', nguCanhTaiLieu: scope });
    expect(['goi_y', 'tai_lieu']).toContain(r1Ambiguous.body.nguon);
    expect(r1Ambiguous.body.nguon).not.toBe('du_lieu');

    const r1ExplicitDocMode = await askDirect(u, { cheDo: 'tai_lieu', tinNhan: 'Thu chi tháng 1/2027?', nguCanhTaiLieu: scope });
    expect(r1ExplicitDocMode.body.nguon).toBe('tai_lieu');
  });

  test('edge cases: ISO date, comma number, ambiguous multi-period, explicit AI mode errors, and single-month avoids findMany', async () => {
    const isoDate = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi 2026-12-01?' });
    expect(isoDate.body.traLoi).toContain('01/12/2026');
    expect(isoDate.body.traLoi).toContain('80 000 đ');

    const monthEnd = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi ngày 31/12/2026?' });
    expect(monthEnd.body.traLoi).toContain('Ngày 31/12/2026 chưa có giao dịch nào.');

    const ambiguousPeriods = await askDirect(u, { cheDo: 'auto', tinNhan: 'Hôm nay và hôm qua, tôi có deadline nào và chi bao nhiêu?' });
    expect(ambiguousPeriods.body.nguon).toBe('goi_y');

    const financeOnlyAfterDeadline = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này có deadline nào và tháng sau thì sao?' });
    expect(financeOnlyAfterDeadline.body.nguon).toBe('goi_y');

    // Explicit AI mode keeps existing error contract untouched.
    process.env.CHATBOT_AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    global.fetch.mockResolvedValueOnce({ ok: false, status: 429 });
    const explicitQuota = await ask(u, { cheDo: 'ai', tinNhan: 'Tư vấn học tập', dongYGuiAI: true, dungDuLieuCaNhan: false });
    expect(explicitQuota.status).toBe(429);
    expect(explicitQuota.body.code).toBe('CHATBOT_QUOTA');

    // Single-month query skips findMany full-history scan and excludes other periods.
    const findManySpy = jest.spyOn(prisma.giaoDich, 'findMany');
    const monthQuery = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi tháng 1/2027?' });
    expect(monthQuery.body.traLoi).toContain('**Thu/chi tháng 1/2027**');
    expect(monthQuery.body.traLoi).toContain('50 000 đ');
    expect(monthQuery.body.traLoi).not.toContain('100 000 đ');
    expect(monthQuery.body.traLoi).not.toContain('150 000 đ');
    expect(findManySpy).not.toHaveBeenCalled();
    findManySpy.mockRestore();
  });

  test('read-only queries never mutate database records', async () => {
    const snapshot = async () => ({
      courses: await prisma.monHoc.findMany({ where: { idNguoiDung: u.id }, orderBy: { id: 'asc' } }),
      deadlines: await prisma.deadline.findMany({ where: { idNguoiDung: u.id }, orderBy: { id: 'asc' } }),
      txs: await prisma.giaoDich.findMany({ where: { idNguoiDung: u.id }, orderBy: { id: 'asc' } }),
    });
    const before = await snapshot();
    await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA học kỳ này hệ 10 và hệ 4?' });
    await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi ngày 01/12/2026?' });
    await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này có deadline nào cần hoàn thành?' });
    const after = await snapshot();
    expect(after).toEqual(before);
  });

  test('02B recheck: 6 multi-clause/date/status/semester/all-time regressions and equivalent phrasings', async () => {
    // 1. Today + specific date finance
    const r1 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi hôm nay và ngày 01/12/2026?' });
    expect(r1.statusCode).toBe(200);
    expect(r1.body.nguon).toBe('du_lieu');
    expect(r1.body.traLoi).toContain('Hôm nay bạn đã chi 20 000 đ');
    expect(r1.body.traLoi).toContain('Ngày 01/12/2026 bạn đã chi 80 000 đ');
    expect(r1.body.traLoi).not.toContain('100 000 đ');
    expect(r1.body.traLoi).not.toContain('150 000 đ');

    const r1Eq = await askDirect(u, { cheDo: 'auto', tinNhan: 'Hôm nay tôi chi bao nhiêu và ngày 01/12/2026 thì sao?' });
    expect(r1Eq.body.traLoi).toContain('Hôm nay bạn đã chi 20 000 đ');
    expect(r1Eq.body.traLoi).toContain('Ngày 01/12/2026 bạn đã chi 80 000 đ');
    expect(r1Eq.body.traLoi).not.toContain('100 000 đ');

    // 2. Two explicit dates finance
    const r2 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tôi chi bao nhiêu ngày 01/12/2026 và ngày 26/12/2026?' });
    expect(r2.statusCode).toBe(200);
    expect(r2.body.traLoi).toContain('Ngày 01/12/2026 bạn đã chi 80 000 đ');
    expect(r2.body.traLoi).toContain('Ngày 26/12/2026 bạn đã chi 20 000 đ');
    expect(r2.body.traLoi).not.toContain('100 000 đ');
    expect(r2.body.traLoi).not.toContain('50 000 đ');

    const r2Eq = await askDirect(u, { cheDo: 'auto', tinNhan: 'Ngày 01/12/2026 và 26/12/2026 tôi chi bao nhiêu?' });
    expect(r2Eq.body.traLoi).toContain('Ngày 01/12/2026 bạn đã chi 80 000 đ');
    expect(r2Eq.body.traLoi).toContain('Ngày 26/12/2026 bạn đã chi 20 000 đ');

    // Multiple trailing standalone dates preserve order
    const r2Three = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tôi chi bao nhiêu hôm nay, ngày 01/12/2026 và ngày 26/12/2026?' });
    expect(r2Three.body.traLoi.indexOf('Hôm nay')).toBeGreaterThanOrEqual(0);
    expect(r2Three.body.traLoi.indexOf('Ngày 01/12/2026')).toBeGreaterThan(r2Three.body.traLoi.indexOf('Hôm nay'));
    expect(r2Three.body.traLoi.indexOf('Ngày 26/12/2026')).toBeGreaterThan(r2Three.body.traLoi.indexOf('Ngày 01/12/2026'));

    // 3. Specific date shared across finance and deadline
    const r3 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Ngày 01/12/2026, tôi chi bao nhiêu và có deadline nào?' });
    expect(r3.statusCode).toBe(200);
    expect(r3.body.traLoi).toContain('Ngày 01/12/2026 bạn đã chi 80 000 đ');
    expect(r3.body.traLoi).toContain('Ngày 01/12/2026: 0 công việc');
    expect(r3.body.traLoi).not.toContain('Nộp bài');
    expect(r3.body.traLoi).not.toContain('7 ngày tới');

    const r3Eq = await askDirect(u, { cheDo: 'auto', tinNhan: 'Ngày 01/12/2026 có deadline nào và chi bao nhiêu?' });
    expect(r3Eq.body.traLoi).toContain('Ngày 01/12/2026: 0 công việc');
    expect(r3Eq.body.traLoi).toContain('Ngày 01/12/2026 bạn đã chi 80 000 đ');
    expect(r3Eq.body.traLoi).not.toContain('Nộp bài');

    // Specific date deadline standalone & invalid date
    const r3On26 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Ngày 26/12/2026 có deadline nào?' });
    expect(r3On26.body.traLoi).toContain('Ngày 26/12/2026: 1 công việc');
    expect(r3On26.body.traLoi).toContain('Nộp bài');
    expect(r3On26.body.traLoi).not.toContain('Đọc sách');

    const r3Invalid = await askDirect(u, { cheDo: 'auto', tinNhan: 'Ngày 31/02/2026 có deadline nào?' });
    expect(r3Invalid.body.traLoi).toContain('không hợp lệ');
    expect(r3Invalid.body.traLoi).not.toContain('Nộp bài');

    // 4. Both completed and pending deadlines in same period
    const r4 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này có deadline nào đã xong và chưa xong?' });
    expect(r4.statusCode).toBe(200);
    expect(r4.body.traLoi).toContain('Tuần này (đã xong và chưa xong): 2 công việc');
    expect(r4.body.traLoi).toMatch(/Đọc sách.*đã hoàn thành/);
    expect(r4.body.traLoi).toMatch(/Nộp bài.*chưa hoàn thành/);

    const r4Eq = await askDirect(u, { cheDo: 'auto', tinNhan: 'Tuần này có việc nào chưa xong và đã xong?' });
    expect(r4Eq.body.traLoi).toContain('2 công việc');
    expect(r4Eq.body.traLoi).toMatch(/Đọc sách.*đã hoàn thành/);
    expect(r4Eq.body.traLoi).toMatch(/Nộp bài.*chưa hoàn thành/);

    // 5. Shorthand semester list "học kỳ 1 và 2"
    const r5 = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA của tôi học kỳ 1 và 2?' });
    expect(r5.statusCode).toBe(200);
    expect(r5.body.traLoi).toContain('GPA học kỳ HK1 hệ 10: **6.00/10**');
    expect(r5.body.traLoi).toContain('GPA học kỳ HK2 hệ 10: **9.00/10**');
    expect(r5.body.traLoi).not.toContain('7.50/10');

    const r5Eq = await askDirect(u, { cheDo: 'auto', tinNhan: 'GPA HK1 và 2 hệ 10?' });
    expect(r5Eq.body.traLoi).toContain('GPA học kỳ HK1 hệ 10: **6.00/10**');
    expect(r5Eq.body.traLoi).toContain('GPA học kỳ HK2 hệ 10: **9.00/10**');
    expect(r5Eq.body.traLoi).not.toContain('hệ 4');

    // 6. Current month + all time
    const r6 = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi tháng này và tất cả thời gian?' });
    expect(r6.statusCode).toBe(200);
    expect(r6.body.traLoi).toContain('**Thu/chi tháng 12/2026**');
    expect(r6.body.traLoi).toContain('Chi: 100 000 đ');
    expect(r6.body.traLoi).toContain('**Tổng hợp toàn bộ thời gian**');
    expect(r6.body.traLoi).toContain('Chi: 150 000 đ');

    const r6Eq = await askDirect(u, { cheDo: 'auto', tinNhan: 'Thu chi tháng 12/2026 và toàn thời gian?' });
    expect(r6Eq.body.traLoi).toContain('tháng 12/2026');
    expect(r6Eq.body.traLoi).toContain('100 000 đ');
    expect(r6Eq.body.traLoi).toContain('Tổng hợp toàn bộ thời gian');
    expect(r6Eq.body.traLoi).toContain('150 000 đ');
  });

  test('02B recheck: Gemini payload contains only scoped HK2 data for current-semester GPA and only Jan 2027 data for next-month finance', async () => {
    process.env.CHATBOT_AI_ENABLED = 'true';
    process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';
    const aiBody = { cheDo: 'auto', dungAI: true, dongYGuiAI: true, dungDuLieuCaNhan: true };

    // Case 1: GPA học kỳ này hệ 10? (HK2 only — must exclude HK1, Toán, 6.00, 7.50, hệ 4)
    global.fetch.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    const gpaRes = await askDirect(u, { ...aiBody, tinNhan: 'GPA học kỳ này hệ 10?' });
    expect(gpaRes.statusCode).toBe(200);
    expect(gpaRes.body.nguon).toBe('du_lieu');
    expect(gpaRes.body.traLoi).toContain('HK2');
    expect(gpaRes.body.traLoi).toContain('9.00/10');
    expect(gpaRes.body.traLoi).toContain('AI phản hồi quá lâu');
    expect(gpaRes.body.traLoi).not.toContain('HK1');
    expect(gpaRes.body.traLoi).not.toContain('7.50');

    const gpaReqBody = global.fetch.mock.calls[0][1].body;
    const gpaSystemText = JSON.parse(gpaReqBody).systemInstruction.parts[0].text;
    const gpaSummary = JSON.parse(gpaSystemText.split('BẢN TÓM TẮT MỚI NHẤT (JSON):\n')[1]);
    expect(gpaSummary.cacVe).toHaveLength(1);
    const gpaClauseData = gpaSummary.cacVe[0].duLieu.hocTap;
    expect(gpaClauseData.gpaTheoHocKy).toEqual([{ hocKy: 'HK2', soMon: 1, gpa: '9.00' }]);
    expect(gpaClauseData.monHoc.map((m) => m.ten)).toEqual(['Tin']);
    expect(gpaReqBody).toContain('9.00');
    expect(gpaReqBody).toContain('Tin');
    expect(gpaReqBody).not.toContain('HK1');
    expect(gpaReqBody).not.toContain('Toán');
    expect(gpaReqBody).not.toContain('6.00');
    expect(gpaReqBody).not.toContain('7.50');
    expect(gpaReqBody).not.toContain('gpaHe4');

    // Case 2: Thu chi tháng sau? (Jan 2027 only — must exclude month 12 / 100000)
    global.fetch.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
    const finRes = await askDirect(u, { ...aiBody, tinNhan: 'Thu chi tháng sau?' });
    expect(finRes.statusCode).toBe(200);
    expect(finRes.body.nguon).toBe('du_lieu');
    expect(finRes.body.traLoi).toContain('1/2027');
    expect(finRes.body.traLoi).toContain('50 000 đ');
    expect(finRes.body.traLoi).toContain('AI phản hồi quá lâu');
    expect(finRes.body.traLoi).not.toContain('12/2026');
    expect(finRes.body.traLoi).not.toContain('100 000 đ');

    const finReqBody = global.fetch.mock.calls[1][1].body;
    const finSystemText = JSON.parse(finReqBody).systemInstruction.parts[0].text;
    const finSummary = JSON.parse(finSystemText.split('BẢN TÓM TẮT MỚI NHẤT (JSON):\n')[1]);
    expect(finSummary.cacVe).toHaveLength(1);
    const finClauseData = finSummary.cacVe[0].duLieu.taiChinh;
    expect(finClauseData).toMatchObject({
      thang: 1,
      nam: 2027,
      tongThu: 0,
      tongChi: 50000,
      soDu: -50000,
      soGiaoDich: 1,
    });
    expect(finReqBody).toContain('50000');
    expect(JSON.stringify(finSummary)).not.toContain('100000');
    expect(JSON.stringify(finSummary)).not.toContain('100 000');
    expect(JSON.stringify(finSummary)).not.toContain('"thang":12');
    expect(JSON.stringify(finSummary)).not.toContain('"nam":2026');
    expect(JSON.stringify(finSummary)).not.toContain('150000');
    expect(finReqBody).not.toContain('100000');
    expect(finReqBody).not.toContain('100 000');
    expect(finReqBody).not.toContain('\\"thang\\":12');
  });
});
