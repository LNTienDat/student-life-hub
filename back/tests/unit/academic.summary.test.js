jest.mock('../../src/prismaClient', () => ({
  $transaction: jest.fn(),
  monHoc: { create: jest.fn(), findMany: jest.fn(), update: jest.fn() },
}));

const prisma = require('../../src/prismaClient');
const { themMonHoc, nhapHangLoatMonVaDiem } = require('../../src/modules/academic/academic.controller');

function makeResponse() {
  return {
    statusCode: 200,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

describe('academic summary grades', () => {
  beforeEach(() => jest.clearAllMocks());

  test('accepts independent school-published H10, H4, and letter values through the API', async () => {
    prisma.monHoc.create.mockImplementation(async ({ data }) => ({ id: 1, ...data, diems: [] }));
    const req = {
      user: { id: 42 },
      body: {
        ten: 'Lịch sử Đảng cộng sản Việt Nam',
        tinChi: 2,
        hocKy: 'Học kỳ 3 - Năm 2025–2026',
        tongKetDiem10: 8.8,
        tongKetDiem4: 3.5,
        tongKetDiemChu: 'B+',
      },
    };
    const res = makeResponse();

    await themMonHoc(req, res);

    expect(res.statusCode).toBe(201);
    expect(prisma.monHoc.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' }),
    }));
  });

  test('rejects an out-of-range field with its own scale range', async () => {
    const res = makeResponse();
    await themMonHoc({
      user: { id: 42 },
      body: {
        ten: 'Môn hợp lệ', tinChi: 2, hocKy: 'HK1',
        tongKetDiem4: 4.5, tongKetDiemChu: 'C+',
      },
    }, res);

    expect(res.statusCode).toBe(400);
    expect(res.payload.message).toMatch(/Điểm hệ 4.*0 đến 4/);
    expect(prisma.monHoc.create).not.toHaveBeenCalled();
  });

  test('batch import fills missing score columns and preserves already saved school scores', async () => {
    const existing = {
      id: 7,
      ten: 'Lịch sử Đảng cộng sản Việt Nam',
      tinChi: 2,
      hocKy: 'Học kỳ 3 - Năm 2025–2026',
      tongKetDiem10: 8.1,
      tongKetDiem4: null,
      tongKetDiemChu: null,
      diems: [],
    };
    const tx = {
      monHoc: {
        findMany: jest.fn().mockResolvedValue([existing]),
        update: jest.fn().mockImplementation(async ({ data }) => ({ ...existing, ...data, diems: [] })),
        create: jest.fn(),
      },
    };
    prisma.$transaction.mockImplementation(async (action) => action(tx));
    const res = makeResponse();

    await nhapHangLoatMonVaDiem({
      user: { id: 42 },
      body: { items: [{
        ten: existing.ten, tinChi: 2, hocKy: existing.hocKy,
        tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+',
        nguonDiem: 'tong_ket', diems: [], replaceSummary: false,
      }] },
    }, res);

    expect(res.statusCode).toBe(201);
    expect(tx.monHoc.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { tongKetDiem4: 3.5, tongKetDiemChu: 'B+' },
    }));
    expect(tx.monHoc.update.mock.calls[0][0].data).not.toHaveProperty('tongKetDiem10');
  });

  test('batch import replaces saved school scores only when explicit confirmation is present', async () => {
    const existing = {
      id: 7,
      ten: 'Lịch sử Đảng cộng sản Việt Nam',
      tinChi: 2,
      hocKy: 'HK3 2025-2026',
      tongKetDiem10: 8.1,
      tongKetDiem4: 3.0,
      tongKetDiemChu: 'B',
      diems: [],
    };
    const tx = {
      monHoc: {
        findMany: jest.fn().mockResolvedValue([existing]),
        update: jest.fn().mockImplementation(async ({ data }) => ({ ...existing, ...data, diems: [] })),
        create: jest.fn(),
      },
    };
    prisma.$transaction.mockImplementation(async (action) => action(tx));
    const res = makeResponse();

    await nhapHangLoatMonVaDiem({
      user: { id: 42 },
      body: { items: [{
        ten: existing.ten, tinChi: 2, hocKy: existing.hocKy,
        tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+',
        nguonDiem: 'tong_ket', diems: [], replaceSummary: true,
      }] },
    }, res);

    expect(res.statusCode).toBe(201);
    expect(tx.monHoc.update).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+', nguonDiem: 'tong_ket',
      },
    }));
  });
});
