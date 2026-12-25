jest.mock('../../src/prismaClient', () => ({
  nguoiDung: { findUnique: jest.fn().mockResolvedValue({ hocKyHienTai: '' }) },
  dieuChinhLich: { findMany: jest.fn().mockResolvedValue([]) },
  danhMucTaiChinh: { findMany: jest.fn().mockResolvedValue([]) },
  monHoc: { findMany: jest.fn() }, deadline: { findMany: jest.fn(), count: jest.fn() },
  giaoDich: { groupBy: jest.fn() }, nganSach: { findMany: jest.fn() }, thoiKhoaBieu: { findMany: jest.fn() },
}));
const prisma = require('../../src/prismaClient');
const { layDuLieuSinhVien, layDeadlineTheoKy, timChuDe, traLoiDuLieu, layThuTrongTuan, formatTien } = require('../../src/modules/chatbot/chatbot.service');
const now = new Date('2026-10-31T18:00:00Z'); // Sunday Nov 1, 01:00 in Vietnam

test('answers this week’s deadlines with priority and Vietnam week boundaries', async () => {
  const question = 'tuần này tôi có deadline nào không, có quan trọng không';
  expect(timChuDe(question)).toEqual(['deadline']);
  prisma.deadline.findMany.mockResolvedValueOnce([{ tieuDe: 'Nộp bài', hanChot: now, doUuTien: 'cao', trangThai: 'dang_dien_hanh' }]);
  prisma.deadline.count.mockResolvedValueOnce(1);
  const period = await layDeadlineTheoKy(42, question, now);
  expect(prisma.deadline.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { idNguoiDung: 42, xoaLuc: null, hanChot: {
      gte: new Date('2026-10-25T17:00:00Z'), lt: new Date('2026-11-01T17:00:00Z')
    } }
  }));
  expect(traLoiDuLieu({ deadline: { period } }, question)).toContain('Khẩn cấp');
});
beforeEach(() => {
  jest.clearAllMocks();
  for (const model of ['monHoc', 'nganSach', 'thoiKhoaBieu']) prisma[model].findMany.mockResolvedValue([]);
  prisma.deadline.findMany.mockResolvedValue([]); prisma.deadline.count.mockResolvedValue(0);
  prisma.giaoDich.groupBy.mockResolvedValue([]);
});
test('uses the Vietnam date even when the server is still on the previous UTC day', () => {
  expect(layThuTrongTuan(now)).toBe(8);
  expect(layThuTrongTuan(new Date('2026-11-01T18:00:00Z'))).toBe(2);
});
test('money retains exact amounts and supports negative balances', () => {
  expect(formatTien(100001)).toBe('100 001 đ'); expect(formatTien(-20000)).toBe('-20 000 đ');
});
test('recognizes supported facts and avoids answering advice or historical periods with current data', () => {
  expect(timChuDe('GPA hiện tại của mình?')).toEqual(['hocTap']);
  expect(timChuDe('Tháng này chi bao nhiêu?')).toEqual(['taiChinh']);
  expect(timChuDe('Ngày mai học gì?')).toEqual(['lichHoc']);
  expect(timChuDe('Gợi ý kế hoạch học để tăng GPA')).toEqual([]);
  expect(timChuDe('Thu chi tháng trước?')).toEqual([]);
  expect(timChuDe('Nhập thời khóa biểu từ ảnh ra sao?')).toEqual([]);
  expect(timChuDe('LifeHub tính GPA như thế nào?')).toEqual([]);
});
test('queries only the requested topic and uses both Vietnam month bounds', async () => {
  await layDuLieuSinhVien(42, ['taiChinh'], now);
  expect(prisma.giaoDich.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: {
    idNguoiDung: 42, ngayGiaoDich: { gte: new Date('2026-10-31T17:00:00Z'), lt: new Date('2026-11-30T17:00:00Z') },
  } }));
  expect(prisma.nganSach.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { idNguoiDung: 42, thang: 11, nam: 2026 } }));
  expect(prisma.monHoc.findMany).not.toHaveBeenCalled(); expect(prisma.deadline.findMany).not.toHaveBeenCalled();
});
test('no grades is different from a genuine GPA of zero', async () => {
  prisma.monHoc.findMany.mockResolvedValue([{ ten: 'A', tinChi: 2, diems: [] }]);
  const empty = await layDuLieuSinhVien(42, ['hocTap'], now);
  expect(empty.hocTap.gpa).toBeNull(); expect(traLoiDuLieu(empty, 'GPA')).toContain('Chưa có điểm');
  prisma.monHoc.findMany.mockResolvedValue([{ ten: 'A', tinChi: 2, diems: [{ diem: 0, trongSo: 100 }] }]);
  expect((await layDuLieuSinhVien(42, ['hocTap'], now)).hocTap.gpa).toBe('0.00');
});
test('flags legacy invalid grade weights and warns instead of silently treating the result as valid', async () => {
  prisma.monHoc.findMany.mockResolvedValue([{ ten: 'A', tinChi: 2, diems: [{ diem: 8, trongSo: 40 }, { diem: 10, trongSo: 70 }] }]);
  expect(traLoiDuLieu(await layDuLieuSinhVien(42, ['hocTap'], now), 'GPA')).toContain('vượt 100%');
});
test('overdue work is included separately from upcoming work, scoped to this account', async () => {
  prisma.deadline.findMany.mockResolvedValueOnce([{ tieuDe: 'Old task', hanChot: new Date('2026-10-30T17:00:00Z'), doUuTien: 'cao' }]).mockResolvedValueOnce([]);
  prisma.deadline.count.mockResolvedValueOnce(6).mockResolvedValueOnce(0);
  const result = await layDuLieuSinhVien(42, ['deadline'], now);
  expect(result.deadline.tongQuaHan).toBe(6);
  expect(traLoiDuLieu(result, 'Deadline')).toContain('Hiển thị tối đa 5');
  expect(traLoiDuLieu(result, 'Deadline')).toContain('Khẩn cấp');
  for (const [query] of [...prisma.deadline.findMany.mock.calls,...prisma.deadline.count.mock.calls]) {
    expect(query.where.idNguoiDung).toBe(42);
    expect(query.where.xoaLuc).toBeNull();
  }
  expect(prisma.deadline.findMany.mock.calls[0][0].where.hanChot).toEqual({ lt: now });
});
test('summary omits raw transaction descriptions and account secrets', async () => {
  prisma.giaoDich.groupBy.mockResolvedValue([{ loai: 'thu', danhMuc: 'luong', _sum: { soTien: 100001 }, _count: { _all: 1 } }, { loai: 'chi', danhMuc: 'an_uong', _sum: { soTien: 20000 }, _count: { _all: 1 } }]);
  const data = await layDuLieuSinhVien(42, ['taiChinh'], now);
  expect(data.taiChinh.soDu).toBe(80001);
  expect(traLoiDuLieu(data, 'thu chi')).toContain('80 001 đ');
  expect(JSON.stringify(data)).not.toMatch(/matKhau|email|idNguoiDung|moTa/);
});
test('today and tomorrow follow Vietnam weekdays and keep semester scope explicit', async () => {
  prisma.thoiKhoaBieu.findMany.mockResolvedValue([{ tenMon: 'Sunday', thu: 8, gioBatDau: '07:00', gioKetThuc: '09:00', phongHoc: 'A1', hocKy: 'HK1' }, { tenMon: 'Monday', thu: 2, gioBatDau: '07:00', gioKetThuc: '09:00', hocKy: 'HK2' }]);
  const data = await layDuLieuSinhVien(42, ['lichHoc'], now);
  expect(traLoiDuLieu(data, 'Ngày mai học gì?')).toContain('Monday');
  expect(traLoiDuLieu(data, 'Ngày mai học gì?')).not.toContain('Sunday');
  expect(traLoiDuLieu(data, 'mai học môn gì')).toContain('Monday');
  expect(traLoiDuLieu(data, 'mai có lịch không')).not.toContain('Sunday');
  expect(traLoiDuLieu(data, 'Hôm nay học gì?')).toContain('HK1');
});
test('a data failure is propagated rather than returned as an empty account', async () => {
  prisma.monHoc.findMany.mockRejectedValue(new Error('DB unavailable'));
  await expect(layDuLieuSinhVien(42, ['hocTap'], now)).rejects.toThrow('DB unavailable');
});

test.each(['Hôm qua học gì?', 'Tuần trước có lịch gì?', 'Tuần sau học những môn nào?', 'mai học môn dì', 'Ngày kia học gì?'])('understands schedule periods and a common typo: %s', question => {
  expect(timChuDe(question)).toEqual(['lichHoc']);
});

test('yesterday across a week boundary includes date changes and does not claim attendance', async () => {
  prisma.nguoiDung.findUnique.mockResolvedValueOnce({ hocKyHienTai: 'HK1' });
  prisma.thoiKhoaBieu.findMany.mockResolvedValue([
    { id: 1, tenMon: 'Chủ nhật', thu: 8, gioBatDau: '07:00', gioKetThuc: '09:00', hocKy: 'HK1' },
    { id: 2, tenMon: 'Sai học kỳ', thu: 8, gioBatDau: '10:00', gioKetThuc: '11:00', hocKy: 'HK2' },
  ]);
  prisma.dieuChinhLich.findMany.mockResolvedValue([{ idBuoiHoc: 1, ngayGoc: '2026-11-01', loai: 'doi', ngayMoi: '2026-11-01', gioBatDau: '08:00', gioKetThuc: '10:00' }]);
  const data = await layDuLieuSinhVien(42, ['lichHoc'], new Date('2026-11-01T18:00:00Z'));
  const answer = traLoiDuLieu(data, 'Hôm qua học gì?');
  expect(answer).toContain('Hôm qua: 1 buổi');
  expect(answer).toContain('01/11/2026 · 08:00–10:00');
  expect(answer).not.toContain('Sai học kỳ');
  expect(answer).toContain('không xác nhận');
});

test('next week returns all days rather than silently answering today', async () => {
  prisma.thoiKhoaBieu.findMany.mockResolvedValue([{ id: 1, tenMon: 'Thứ hai', thu: 2, gioBatDau: '07:00', gioKetThuc: '09:00', hocKy: '' }]);
  const data = await layDuLieuSinhVien(42, ['lichHoc'], now);
  const answer = traLoiDuLieu(data, 'Tuần sau học gì?');
  expect(answer).toContain('Tuần sau: 1 buổi');
  expect(answer).toContain('02/11/2026');
  expect(answer).not.toContain('26/10/2026');
  expect(timChuDe('Hôm qua chi bao nhiêu?')).toEqual(['taiChinh']);
});

 test.each(['Mai học môn gì?', 'Mai có lịch không?', 'Ngày mai mình học môn nào?', 'Hôm nay có học không?'])('recognizes natural schedule question: %s', question => {
  expect(timChuDe(question)).toEqual(['lichHoc']);
 });

test('finance summary includes all-time, yearly (2020), and historical monthly (T10) totals without leaking notes', async () => {
  prisma.giaoDich.groupBy.mockResolvedValue([]);
  prisma.giaoDich.findMany = jest.fn().mockResolvedValue([
    { loai: 'chi', danhMuc: 'an_uong', soTien: 150000, ngayGiaoDich: new Date('2026-10-15T05:00:00Z') },
    { loai: 'thu', danhMuc: 'luong', soTien: 500000, ngayGiaoDich: new Date('2020-05-10T05:00:00Z') },
  ]);
  const data = await layDuLieuSinhVien(42, ['taiChinh'], now);
  expect(data.taiChinh.soGiaoDich).toBe(0);
  expect(data.taiChinh.toanThoiGian).toMatchObject({ tongThu: 500000, tongChi: 150000, soDu: 350000, soGiaoDich: 2 });
  expect(data.taiChinh.theoNam).toEqual([
    { nam: 2026, tongThu: 0, tongChi: 150000, soDu: -150000, soGiaoDich: 1 },
    { nam: 2020, tongThu: 500000, tongChi: 0, soDu: 500000, soGiaoDich: 1 },
  ]);
  expect(data.taiChinh.cacThangCoGiaoDich).toHaveLength(2);
  expect(data.taiChinh.cacThangCoGiaoDich[0]).toMatchObject({ thang: 10, nam: 2026, tongChi: 150000, soGiaoDich: 1 });
  expect(JSON.stringify(data)).not.toMatch(/matKhau|email|idNguoiDung|moTa/);
  const offlineReply = traLoiDuLieu(data, 'Tóm tắt thu chi toàn bộ thời gian');
  expect(offlineReply).toContain('Tổng hợp toàn bộ thời gian');
  expect(offlineReply).toContain('2020');
  expect(offlineReply).toContain('T10/2026');

  const octReply = traLoiDuLieu(data, 'T10 chi bao nhiêu?');
  expect(octReply).toContain('tháng 10/2026');
  expect(octReply).toContain('150 000 đ');

  const y2020Reply = traLoiDuLieu(data, 'Thu chi năm 2020 thế nào?');
  expect(y2020Reply).toContain('năm 2020');
  expect(y2020Reply).toContain('500 000 đ');

  const emptyMonthReply = traLoiDuLieu(data, 'Thu chi t9 thế nào?');
  expect(emptyMonthReply).toContain('Chưa có giao dịch nào trong tháng 9');
});

test('generic finance query includes all-time and historical periods even when current month also has transactions', async () => {
  prisma.giaoDich.groupBy.mockResolvedValue([{ loai: 'chi', danhMuc: 'an_uong', _sum: { soTien: 20000 }, _count: { _all: 1 } }]);
  prisma.giaoDich.findMany = jest.fn().mockResolvedValue([
    { loai: 'chi', danhMuc: 'an_uong', soTien: 20000, ngayGiaoDich: new Date('2026-11-21T05:00:00Z') },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 317900, ngayGiaoDich: new Date('2026-10-28T05:00:00Z') },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 85000, ngayGiaoDich: new Date('2018-11-17T05:00:00Z') },
  ]);
  const data = await layDuLieuSinhVien(42, ['taiChinh'], now);
  const reply = traLoiDuLieu(data, 'mục thu chi thôi');
  expect(reply).toContain('tháng 11/2026');
  expect(reply).toContain('Tổng hợp toàn bộ thời gian');
  expect(reply).toContain('422 900 đ');
  expect(reply).toContain('2018');
  expect(reply).toContain('T10/2026');
});

describe('Câu hỏi trên giao diện chat tự động', () => {
  const { guiTinNhan } = require('../../src/modules/chatbot/chatbot.controller');
  async function chat(tinNhan, extra = {}) {
    const res = { set: jest.fn(), json: jest.fn(), status: jest.fn().mockReturnThis() };
    await guiTinNhan({ user: { id: 42 }, body: { cheDo: 'auto', tinNhan, ...extra } }, res);
    expect(res.status).not.toHaveBeenCalled();
    return res.json.mock.calls[0][0];
  }
  test.each([
    ['tuần này tôi có deadline nào không, có quan trọng không', 'deadline', 'Khẩn cấp'],
    ['mai có hạn nộp nào ko', 'deadline', 'Ngày mai'],
    ['TKB hôm nay?', 'lichHoc', 'Hôm nay'],
    ['GPA hệ 4 của mình?', 'hocTap', 'hệ 4'],
    ['Tháng này mình tiêu hết bao nhiêu?', 'taiChinh', 'Số dư'],
  ])('%s', async (q, topic, expected) => {
    prisma.deadline.findMany.mockResolvedValue([{ tieuDe: 'Nộp bài kiểm thử', doUuTien: 'cao', hanChot: now }]);
    prisma.deadline.count.mockResolvedValue(1);
    const answer = await chat(q, { nguCanhTaiLieu: { idTaiLieu: 'huong-dan-lifehub' } });
    expect(answer).toMatchObject({ nguon: 'du_lieu', chuDe: topic, traLoi: expect.stringContaining(expected) });
  });
  test('chi tiêu hôm qua dùng giao dịch đúng ngày và đúng tài khoản', async () => {
    prisma.giaoDich.groupBy.mockResolvedValue([{ loai: 'chi', _sum: { soTien: 35000 } }]);
    const answer = await chat('Hôm qua tôi chi bao nhiêu?');
    expect(answer.traLoi).toContain('Hôm qua bạn đã chi 35 000 đ');
    const filter = prisma.giaoDich.groupBy.mock.calls[0][0].where;
    expect(filter.idNguoiDung).toBe(42);
    expect(filter.ngayGiaoDich.lt - filter.ngayGiaoDich.gte).toBe(86400000);
  });
  test('đổi tuần ngay sau câu hỏi lịch học', async () => {
    const first = await chat('TKB hôm nay?');
    const next = await chat('Còn tuần sau?', { chuDeTruoc: first.chuDe });
    expect(next.traLoi).toContain('Tuần sau');
  });
  test.each([['Quên mk làm sao?', 'email đã đăng ký'], ['Thêm môn ở đâu?', 'Điểm & môn học']])('%s', async (q, expected) => {
    expect(await chat(q)).toMatchObject({ nguon: 'tai_lieu', traLoi: expect.stringContaining(expected) });
  });
  test('hiển thị đúng ba điểm môn trường cung cấp', async () => {
    prisma.monHoc.findMany.mockResolvedValue([{ ten: 'Toán cao cấp', tinChi: 3, diems: [], nguonDiem: 'tong_ket', tongKetDiem10: 8.8, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' }]);
    const answer = await chat('Điểm môn Toán cao cấp?');
    expect(answer.traLoi).toContain('8.8/10 · 3.5/4 · B+');
  });
});
