const { randomUUID } = require('node:crypto');
const prisma = require('../../src/prismaClient');
const { guiTinNhan } = require('../../src/modules/chatbot/chatbot.controller');
const { seedDemoUser, demoTarget } = require('../../scripts/seed-demo-user.cjs');

const users = [];
async function account() {
  const u = await prisma.nguoiDung.create({ data: { ten: 'QA', email: randomUUID() + '@example.invalid', matKhau: 'unused' } });
  users.push(u.id);
  return u;
}
afterAll(async () => {
  await prisma.nguoiDung.deleteMany({ where: { id: { in: users } } });
  await prisma.$disconnect();
});

describe('demo import', () => {
  test('rejects missing email, ordinary databases, remote hosts and URL overrides before writing', () => {
    expect(() => demoTarget('', process.env.DATABASE_URL)).toThrow();
    for (const url of ['postgres://localhost/student_life_hub', 'postgres://example.invalid/sample_test', 'postgres://localhost/demo_test?database=main']) {
      expect(() => demoTarget('demo@example.invalid', url)).toThrow();
    }
  });
  test('an existing account retains its deadline and transactions', async () => {
    const u = await account();
    const idNguoiDung = u.id;
    const d = await prisma.deadline.create({ data: { idNguoiDung, tieuDe: 'keep', hanChot: new Date() } });
    const t = await prisma.giaoDich.create({ data: { idNguoiDung, loai: 'chi', soTien: 45678, danhMuc: 'khac' } });
    await expect(seedDemoUser(prisma, u.email)).rejects.toThrow('đã có dữ liệu');
    expect(await prisma.deadline.findUnique({ where: { id: d.id } })).toEqual(d);
    expect(await prisma.giaoDich.findUnique({ where: { id: t.id } })).toEqual(t);
  });
  test('fresh import has summary grades and cannot run twice', async () => {
    const u = await account();
    const result = await seedDemoUser(prisma, u.email);
    expect(result._count).toMatchObject({ monHocs: 10, thoiKhoaBieus: 7, taiLieuRags: 1 });
    await expect(seedDemoUser(prisma, u.email)).rejects.toThrow('đã có dữ liệu');
    const rows = await prisma.monHoc.findMany({ where: { idNguoiDung: u.id }, include: { diems: true } });
    expect(rows).toHaveLength(10);
    for (const row of rows) {
      expect(row).toMatchObject({ tongKetDiem10: expect.any(Number), tongKetDiem4: expect.any(Number), tongKetDiemChu: expect.any(String), diems: [] });
    }
  });
  test('a failure after inserting courses rolls back all tables and profile', async () => {
    const u = await account();
    const client = prisma.$extends({ query: { deadline: { create() { throw new Error('Simulated failure'); } } } });
    await expect(seedDemoUser(client, u.email)).rejects.toThrow('Simulated failure');
    const result = await prisma.nguoiDung.findUnique({ where: { id: u.id }, include: { _count: true } });
    expect(result.hocKyHienTai).toBe('');
    expect(Object.values(result._count).every(n => !n)).toBe(true);
  });
});

describe('queries with dates, school years and budgets', () => {
  let user;
  const ask = async (tinNhan, extra = {}) => {
    const res = { set() {}, status() { return this; }, json(body) { this.body = body; } };
    await guiTinNhan({ user: { id: user.id }, body: { cheDo: 'auto', tinNhan, ...extra } }, res);
    return res.body.traLoi;
  };
  beforeAll(async () => {
    user = await account();
    const idNguoiDung = user.id;
    for (const [thang, nam, soTienToiDa, soTien] of [[11,2026,190000,11000],[12,2026,880000,66000],[1,2027,260000,22000],[2,2027,99000,0]]) {
      const danhMuc = 'an_uong';
      await prisma.nganSach.create({ data: { idNguoiDung, thang, nam, soTienToiDa, danhMuc } });
      if (soTien) await prisma.giaoDich.create({ data: { idNguoiDung, danhMuc, loai: 'chi', soTien, ngayGiaoDich: new Date(Date.UTC(nam, thang - 1, 8)) } });
    }
    for (const [hocKy, tongKetDiem4] of [['HK1 2025-2026',3.5],['HK1 2024-2025',2.0]]) {
      await prisma.monHoc.create({ data: { idNguoiDung, hocKy, ten: 'Toán', tinChi: 3, tongKetDiem4 } });
    }
    const add = (tenMon, thu) => prisma.thoiKhoaBieu.create({ data: { idNguoiDung, tenMon, thu, gioBatDau: '08:00', gioKetThuc: '10:00' } });
    const { id } = await add('Kiểm thử', 2);
    await add('Giải tích', 8);
    await prisma.dieuChinhLich.create({ data: { idNguoiDung, idBuoiHoc: id, loai: 'doi', ngayGoc: '2027-02-01', ngayMoi: '2027-02-02', gioBatDau: '13:00', gioKetThuc: '15:00' } });
  });
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick','setImmediate','setTimeout','clearTimeout','setInterval','clearInterval'] });
    jest.setSystemTime(new Date('2026-12-27T09:00:00+07:00'));
  });
  afterEach(() => { jest.useRealTimers(); });
  test.each(['Lịch học thứ hai?', 'Thứ 2 tuần sau học gì?', 'Lịch học 2026-12-28?', 'Ngày 28/12/2026 tôi học môn gì?'])('%s', async q => {
    const result = await ask(q);
    expect(result).toContain('Kiểm thử');
    expect(result).not.toContain('Giải tích');
  });
  test('follow-up and rescheduled class beyond the current three weeks', async () => {
    expect(await ask('Còn ngày 02/02/2027?', { chuDeTruoc: 'lichHoc' })).toContain('13:00');
    expect(await ask('Lịch học ngày 01/02/2027?')).not.toContain('Kiểm thử');
    expect(await ask('Lịch học ngày 31/02/2027?')).toContain('không hợp lệ');
  });
  test.each(['GPA HK1 2025-2026 hệ 4?', 'GPA học kỳ 1 năm 2025-2026 hệ 4?'])('%s', async q => {
    const result = await ask(q);
    expect(result).toContain('3.50/4');
    expect(result).not.toMatch(/Chưa có điểm|2\.00\/4/);
  });
  test('ambiguous semester asks which year, cumulative stays intact', async () => {
    expect(await ask('GPA HK1?')).toContain('Bạn muốn xem học kỳ nào');
    expect(await ask('GPA tích lũy hệ 4?')).toContain('2.75/4');
    const comparison = await ask('GPA HK1 2024-2025 và HK1 2025-2026 hệ 4?');
    expect(comparison.match(/2\.00\/4/g)).toHaveLength(1);
    expect(comparison.match(/3\.50\/4/g)).toHaveLength(1);
    expect(comparison).not.toContain('Chưa có điểm');
  });
  test.each([['Thu chi và ngân sách tháng trước?', '179 000 đ'], ['Ngân sách tháng 11/2026?', '179 000 đ'], ['Ngân sách tháng sau?', '238 000 đ'], ['Ngân sách tháng 2/2027?', '99 000 đ'], ['Ngân sách tháng 3/2027?', 'chưa đặt ngân sách tháng 3/2027']])('%s', async (q, expected) => {
    const reply = await ask(q);
    expect(reply).toContain(expected);
    expect(reply).not.toContain('880 000');
  });
  test('opt-in AI only receives the selected month', async () => {
    const months = await ask('Ngân sách tháng trước và tháng sau?');
    expect(months).toContain('179 000 đ');
    expect(months).toContain('238 000 đ');
    expect(months).not.toContain('880 000');
    const old = { ...process.env };
    const spy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'OK' }] } }] }) });
    try {
      process.env.CHATBOT_AI_ENABLED = 'true';
      process.env.GEMINI_API_KEY = 'test-only-not-a-real-key-2026';
      await ask('Ngân sách tháng trước?', { dungAI: true, dongYGuiAI: true, dungDuLieuCaNhan: true });
      const payload = spy.mock.calls[0][1].body;
      expect(payload).toContain('190000');
      expect(payload).not.toMatch(/880000|260000/);
    } finally { spy.mockRestore(); process.env = old; }
  });
});
