jest.mock('../../src/prismaClient', () => ({
  nguoiDung: { findUnique: jest.fn().mockResolvedValue({ hocKyHienTai: '' }) },
  dieuChinhLich: { findMany: jest.fn().mockResolvedValue([]) },
  danhMucTaiChinh: { findMany: jest.fn().mockResolvedValue([]) },
  monHoc: { findMany: jest.fn() }, deadline: { findMany: jest.fn(), count: jest.fn() },
  giaoDich: { groupBy: jest.fn() }, nganSach: { findMany: jest.fn() }, thoiKhoaBieu: { findMany: jest.fn() },
}));
const prisma = require('../../src/prismaClient');
const { layDuLieuSinhVien, layDeadlineTheoKy, layThuChiTheoKy, timChuDe, traLoiDuLieu, layThuTrongTuan, formatTien } = require('../../src/modules/chatbot/chatbot.service');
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
    expect(answer.traLoi).not.toContain('Quy đổi theo LifeHub');
  });

  test('nhận diện "thu nhập" là câu hỏi tài chính và giữ "nhập khoản chi" cho luồng đề xuất thao tác', async () => {
    expect(timChuDe('Hôm nay tôi thu nhập bao nhiêu?')).toEqual(['taiChinh']);
    expect(timChuDe('hom nay toi thu nhap bao nhieu?')).toEqual(['taiChinh']);
    expect(timChuDe('Nhập khoản chi')).toEqual([]);
    const proposal = await chat('Nhập khoản chi');
    expect(proposal).toMatchObject({
      nguon: 'agent',
      hanhDong: { tool: 'create_transaction', params: { loai: 'chi' } },
    });
  });

  test('lọc deadline theo mức ưu tiên, trạng thái và kiểm tra giới hạn 30/tổng số', async () => {
    prisma.deadline.findMany.mockResolvedValueOnce([{ tieuDe: 'Nộp bài', hanChot: now, doUuTien: 'cao', trangThai: 'dang_dien_hanh' }]);
    prisma.deadline.count.mockResolvedValueOnce(1);
    const period = await layDeadlineTheoKy(42, 'Tuần này có deadline khẩn cấp nào chưa xong?', now);
    const expectedWhere = {
      idNguoiDung: 42,
      xoaLuc: null,
      hanChot: { gte: new Date('2026-10-25T17:00:00Z'), lt: new Date('2026-11-01T17:00:00Z') },
      doUuTien: 'cao',
      trangThai: { not: 'hoan_thanh' },
    };
    expect(prisma.deadline.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expectedWhere, take: 30 }));
    expect(prisma.deadline.count).toHaveBeenCalledWith({ where: expectedWhere });
    expect(period.total).toBe(1);
    expect(traLoiDuLieu({ deadline: { period } }, 'Tuần này có deadline khẩn cấp nào chưa xong?')).toContain('Nộp bài');

    const thirtyItems = Array.from({ length: 30 }, (_, idx) => ({ tieuDe: `Việc ${idx + 1}`, hanChot: now, doUuTien: 'cao', trangThai: 'dang_dien_hanh' }));
    prisma.deadline.findMany.mockResolvedValueOnce(thirtyItems);
    prisma.deadline.count.mockResolvedValueOnce(35);
    const overLimit = await layDeadlineTheoKy(42, 'Tuần này có deadline nào?', now);
    const overReply = traLoiDuLieu({ deadline: { period: overLimit } }, 'Tuần này có deadline nào?');
    expect(overLimit.total).toBe(35);
    expect(overLimit.items).toHaveLength(30);
    expect(overReply).toContain('35 công việc');
    expect(overReply).toContain('Mở Deadline để xem các việc còn lại.');
  });

  test('xử lý thứ hai đầu tuần, tuần vắt qua hai tháng, kỳ trống và ưu tiên kỳ cụ thể hơn từ tổng hợp', async () => {
    const mondayDec28 = new Date('2026-12-28T09:00:00+07:00');
    prisma.giaoDich.groupBy.mockResolvedValueOnce([{ loai: 'chi', _sum: { soTien: 75000 } }]);
    await layThuChiTheoKy(42, 'Tuần này chi bao nhiêu?', mondayDec28);
    expect(prisma.giaoDich.groupBy).toHaveBeenLastCalledWith(expect.objectContaining({
      where: {
        idNguoiDung: 42,
        ngayGiaoDich: { gte: new Date('2026-12-27T17:00:00Z'), lt: new Date('2027-01-03T17:00:00Z') },
      },
    }));

    prisma.giaoDich.groupBy.mockResolvedValue([]);
    prisma.giaoDich.findMany = jest.fn().mockResolvedValue([
      { loai: 'chi', danhMuc: 'an_uong', soTien: 40000, ngayGiaoDich: new Date('2026-05-10T10:00:00+07:00') },
      { loai: 'chi', danhMuc: 'an_uong', soTien: 80000, ngayGiaoDich: new Date('2026-12-01T10:00:00+07:00') },
      { loai: 'chi', danhMuc: 'an_uong', soTien: 20000, ngayGiaoDich: new Date('2026-12-26T10:00:00+07:00') },
      { loai: 'chi', danhMuc: 'an_uong', soTien: 50000, ngayGiaoDich: new Date('2027-01-02T10:00:00+07:00') },
    ]);
    const decNow = new Date('2026-12-26T10:00:00+07:00');
    prisma.giaoDich.groupBy.mockResolvedValue([{ loai: 'chi', danhMuc: 'an_uong', _sum: { soTien: 100000 }, _count: { _all: 2 } }]);
    const decData = await layDuLieuSinhVien(42, ['taiChinh'], decNow);

    const sumThisMonth = traLoiDuLieu(decData, 'Tổng hợp thu chi tháng này');
    expect(sumThisMonth).toContain('tháng 12/2026');
    expect(sumThisMonth).toContain('100 000 đ');
    expect(sumThisMonth).not.toContain('Tổng hợp toàn bộ thời gian');

    const nextMonthReply = traLoiDuLieu(decData, 'Thu chi tháng sau?');
    expect(nextMonthReply).toContain('tháng 1/2027');
    expect(nextMonthReply).toContain('50 000 đ');

    const thisYearReply = traLoiDuLieu(decData, 'Năm nay tôi chi bao nhiêu?');
    expect(thisYearReply).toContain('**Thu/chi năm 2026**');
    expect(thisYearReply).toContain('140 000 đ');

    const allTimeReply = traLoiDuLieu(decData, 'Tất cả thời gian chi bao nhiêu?');
    expect(allTimeReply).toContain('190 000 đ');

    prisma.giaoDich.groupBy.mockResolvedValue([]);
    prisma.giaoDich.findMany = jest.fn().mockResolvedValue([
      { loai: 'chi', danhMuc: 'an_uong', soTien: 50000, ngayGiaoDich: new Date('2027-01-02T10:00:00+07:00') },
    ]);
    const emptyCurMonthData = await layDuLieuSinhVien(42, ['taiChinh'], decNow);
    const emptyCurReply = traLoiDuLieu(emptyCurMonthData, 'Tháng này chi bao nhiêu?');
    expect(emptyCurReply).toContain('tháng 12/2026');
    expect(emptyCurReply).toContain('Chưa có giao dịch trong tháng này.');
    expect(emptyCurReply).not.toContain('50 000 đ');
  });

  test('phân biệt GPA học kỳ, môn trùng tên khác kỳ, chỉ điểm chữ, 8.86+B+, thang tùy chỉnh và nhãn môn điểm thấp', async () => {
    prisma.nguoiDung.findUnique.mockResolvedValueOnce({ hocKyHienTai: 'HK2' });
    prisma.monHoc.findMany.mockResolvedValueOnce([
      { ten: 'Toán', hocKy: 'HK1', tinChi: 3, tongKetDiem10: 6, nguonDiem: 'tong_ket', diems: [] },
      { ten: 'Toán', hocKy: 'HK2', tinChi: 3, tongKetDiem10: 8.86, tongKetDiemChu: 'B+', nguonDiem: 'tong_ket', diems: [] },
      { ten: 'Triết', hocKy: 'HK2', tinChi: 2, tongKetDiemChu: 'B+', nguonDiem: 'tong_ket', diems: [] },
      { ten: 'Vật lý', hocKy: 'HK2', tinChi: 2, tongKetDiem4: 0.5, nguonDiem: 'tong_ket', diems: [] },
    ]);
    const customScale = {
      scaleId: 'custom',
      explicit: true,
      customTiers: [
        { min10: 8.5, gpa4: 4.0, letter: 'A' },
        { min10: 7.0, gpa4: 3.0, letter: 'B+' },
        { min10: 0, gpa4: 0, letter: 'F' },
      ],
    };
    const data = await layDuLieuSinhVien(42, ['hocTap'], now, { gradeScale: customScale });

    const semGpa = traLoiDuLieu(data, 'GPA học kỳ này hệ 10?');
    expect(semGpa).toContain('GPA học kỳ HK2 hệ 10: **8.86/10**');
    expect(semGpa).toContain('Môn có điểm thấp cần chú ý: Vật lý (HK2) (0.5/4)');
    expect(semGpa).not.toContain('dưới 5 điểm');

    const dupCourse = traLoiDuLieu(data, 'Điểm môn Toán của tôi?');
    expect(dupCourse).toContain('Toán (HK1): 6/10 (trường công bố)');
    expect(dupCourse).toContain('Toán (HK2): 8.86/10 (trường công bố)');
    expect(dupCourse).toContain('B+ (trường công bố)');
    expect(dupCourse).toContain('4/4 (Quy đổi theo LifeHub)');
    expect(dupCourse).toContain('Bảng quy đổi tùy chỉnh');

    const letterOnly = traLoiDuLieu(data, 'Điểm môn Triết của tôi?');
    expect(letterOnly).toContain('chưa có điểm hệ 10 (không suy ngược từ điểm chữ)');
    expect(letterOnly).toContain('B+ (trường công bố)');
    expect(letterOnly).toContain('3/4 (Quy đổi theo LifeHub)');

    prisma.nguoiDung.findUnique.mockResolvedValueOnce({ hocKyHienTai: '' });
    prisma.monHoc.findMany.mockResolvedValueOnce([
      { ten: 'Toán', hocKy: 'HK1', tinChi: 3, tongKetDiem10: 6, nguonDiem: 'tong_ket', diems: [] },
    ]);
    const allSemData = await layDuLieuSinhVien(42, ['hocTap'], now);
    const askWhichSem = traLoiDuLieu(allSemData, 'GPA học kỳ này hệ 10?');
    expect(askWhichSem).toContain('đang chọn xem tất cả học kỳ');
    expect(askWhichSem).toContain('HK1');
  });

  test('tối ưu chỉ đọc tháng hiện tại khi hỏi một tháng thay vì quét toàn lịch sử', async () => {
    prisma.giaoDich.groupBy.mockResolvedValueOnce([{ loai: 'chi', danhMuc: 'an_uong', _sum: { soTien: 99000 }, _count: { _all: 1 } }]);
    prisma.giaoDich.findMany = jest.fn();
    const scoped = await layDuLieuSinhVien(42, ['taiChinh'], now, {
      financeScope: { kind: 'month', month: 11, year: 2026, isCurrent: true },
    });
    expect(prisma.giaoDich.findMany).not.toHaveBeenCalled();
    expect(traLoiDuLieu(scoped, 'Tổng hợp thu chi tháng này')).toContain('99 000 đ');
  });

  test('02B unit: D1-D2 phrasing, T5 calendar validation & month-end bounds, and single-date query avoids findMany', async () => {
    const { extractDeadlineFilters, khoangTaiChinh, parseSpecificDates } = require('../../src/modules/chatbot/chatbot.service');
    expect(timChuDe('Tuần này có việc khẩn cấp nào chưa xong?')).toEqual(['deadline']);
    expect(timChuDe('Tuần này có việc ưu tiên thấp nào?')).toEqual(['deadline']);
    expect(extractDeadlineFilters('Tuần này có deadline nào cần hoàn thành?')).toMatchObject({
      trangThai: { not: 'hoan_thanh' },
      filterLabel: 'chưa xong',
    });
    expect(extractDeadlineFilters('Tuần này có deadline nào phải hoàn thành?').trangThai).toEqual({ not: 'hoan_thanh' });
    expect(extractDeadlineFilters('Tuần này có deadline đã xong nào?').trangThai).toBe('hoan_thanh');
    expect(extractDeadlineFilters('Tuần này tôi có deadline nào không, có quan trọng không').doUuTien).toBeUndefined();

    // T5: "tháng 1/2027" is never treated as a specific calendar date
    expect(parseSpecificDates('Thu chi tháng 1/2027?', now)).toEqual([]);
    expect(khoangTaiChinh('Thu chi ngày 31/12/2026?', now)).toMatchObject({
      label: 'Ngày 31/12/2026',
      from: new Date('2026-12-30T17:00:00.000Z'),
      end: new Date('2026-12-31T17:00:00.000Z'),
    });
    expect(khoangTaiChinh('Thu chi ngày 29/02/2024?', now)).toMatchObject({ label: 'Ngày 29/02/2024' });
    expect(khoangTaiChinh('Thu chi ngày 29/02/2026?', now)).toMatchObject({ invalidDate: '29/02/2026' });
    expect(khoangTaiChinh('Thu chi ngày 31/11/2026?', now)).toMatchObject({ invalidDate: '31/11/2026' });

    prisma.giaoDich.findMany = jest.fn();
    prisma.giaoDich.groupBy.mockResolvedValueOnce([{ loai: 'chi', _sum: { soTien: 80000 } }]);
    const reply = await layThuChiTheoKy(42, 'Thu chi ngày 01/12/2026?', now);
    expect(reply).toContain('Ngày 01/12/2026 bạn đã chi 80 000 đ, thu 0 đ.');
    expect(prisma.giaoDich.findMany).not.toHaveBeenCalled();
  });

  test('02B recheck unit: shared specific-date deadline range, paired statuses, and shorthand semester lists', async () => {
    const {
      khoangDeadline,
      extractDeadlineFilters,
      findRequestedSemesters,
      detectFinanceScope,
    } = require('../../src/modules/chatbot/chatbot.service');

    // Same Vietnam calendar bounds for deadline and finance
    expect(timChuDe('Ngày 01/12/2026 có deadline nào?')).toEqual(['deadline']);
    expect(timChuDe('Ngày 01/12/2026 tôi học môn gì?')).toEqual(['lichHoc']);
    expect(khoangDeadline('Ngày 01/12/2026 có deadline nào?', now)).toMatchObject({
      label: 'Ngày 01/12/2026',
      from: new Date('2026-11-30T17:00:00.000Z'),
      end: new Date('2026-12-01T17:00:00.000Z'),
      isSpecificDate: true,
    });
    expect(khoangDeadline('Ngày 31/02/2026 có deadline nào?', now)).toMatchObject({ invalidDate: '31/02/2026' });

    // Paired statuses ("đã xong và chưa xong")
    expect(extractDeadlineFilters('Tuần này có deadline nào đã xong và chưa xong?')).toMatchObject({
      trangThai: undefined,
      bothStatuses: true,
      filterLabel: 'đã xong và chưa xong',
    });
    expect(extractDeadlineFilters('Tuần này có việc nào chưa hoàn thành và đã hoàn thành?')).toMatchObject({
      trangThai: undefined,
      bothStatuses: true,
    });

    // Shorthand semester lists without misreading 4-digit years or grade scales
    const h = { hocKyHienTai: 'HK2', gpaTheoHocKy: [{ hocKy: 'HK1' }, { hocKy: 'HK2' }, { hocKy: 'HK3' }, { hocKy: '4' }] };
    expect(findRequestedSemesters('gpa cua toi hoc ky 1 va 2?', h)).toEqual(['HK1', 'HK2']);
    expect(findRequestedSemesters('gpa hoc ky 1, 2 va 3 he 10?', h)).toEqual(['HK1', 'HK2', 'HK3']);
    expect(findRequestedSemesters('gpa hoc ky 1 va 2026?', h)).toEqual(['HK1']);
    expect(findRequestedSemesters('gpa hoc ky 4?', h)).toEqual(['4']);
    expect(findRequestedSemesters('gpa he 4?', h)).toEqual([]);

    // Mixed current month + explicit all-time triggers multi scope while "tổng hợp tháng này" stays single-month
    const decNow = new Date('2026-12-26T10:00:00+07:00');
    expect(detectFinanceScope('Thu chi tháng này và tất cả thời gian?', decNow)).toEqual({ kind: 'multi' });
    expect(detectFinanceScope('Tổng hợp thu chi tháng này', decNow)).toEqual({ kind: 'month', month: 12, year: 2026, isCurrent: true });
  });
});
