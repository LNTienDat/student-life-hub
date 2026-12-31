const { extractInput } = require('../src/modules/rag/document.service');

const CURRENT_SEMESTER = 'HK2-2024';
const PREV_SEMESTER = 'HK1-2024';

function demoTarget(email, connection) {
  const target = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) throw new Error('Cần chỉ định email tài khoản demo trống.');
  const db = new URL(connection);
  if (!['postgres:', 'postgresql:'].includes(db.protocol)
    || !['localhost', '127.0.0.1'].includes(db.hostname)
    || !/^\/[a-z0-9_]+_test$/.test(db.pathname)
    || [...db.searchParams].some(([key, value]) => key !== 'schema' || value !== 'public')) {
    throw new Error('Chỉ được tạo mẫu trên CSDL local có tên kết thúc bằng _test.');
  }
  return { target, database: db.pathname.slice(1) };
}

async function seedDemoUser(client, email) {
  const { target, database } = demoTarget(email, process.env.DATABASE_URL);
  return client.$transaction(async tx => {
    const [row] = await tx.$queryRaw`SELECT current_database() AS name`;
    if (row.name !== database) throw new Error('CSDL đang kết nối khác cấu hình thử.');
    const user = await tx.nguoiDung.findUnique({
      where: { email: target },
      include: { _count: true, boTheOnTap: { select: { id: true } }, moHinhEdgeAi: { select: { id: true } } },
    });
    if (!user) throw new Error('Chưa đăng ký tài khoản demo trên CSDL thử.');
    if (user.hocKyHienTai || user.hocKyDaLuu.length || user.truong || user.nganh || user.khoaHoc ||
        user.boTheOnTap || user.moHinhEdgeAi || Object.values(user._count).some(count => count > 0)) {
      throw new Error('Tài khoản đã có dữ liệu. Hãy chọn tài khoản demo trống.');
    }
    return populateDemo(tx, user.id);
  }, { isolationLevel: 'Serializable', timeout: 20000 });
}

async function populateDemo(prisma, userId) {
  await prisma.nguoiDung.update({
    where: { id: userId },
    data: { hocKyHienTai: CURRENT_SEMESTER, hocKyDaLuu: [PREV_SEMESTER, CURRENT_SEMESTER] },
  });

  const timetableEntries = [
    {
      tenMon: 'Lập trình Python',
      thu: 2,
      gioBatDau: '13:00',
      gioKetThuc: '17:15',
      phongHoc: 'I3-01 (Phòng máy 1)',
      giangVien: 'ThS. Đặng Mạnh Huy',
      hocKy: CURRENT_SEMESTER,
    },
    {
      tenMon: 'Chuyển đổi số',
      thu: 3,
      gioBatDau: '13:00',
      gioKetThuc: '17:15',
      phongHoc: 'I2-03',
      giangVien: 'ThS. Trương Thành Thảo',
      hocKy: CURRENT_SEMESTER,
    },
    {
      tenMon: 'Phương pháp nghiên cứu và viết báo cáo khoa học',
      thu: 5,
      gioBatDau: '07:00',
      gioKetThuc: '11:15',
      phongHoc: 'I5-06 (Phòng máy 18)',
      giangVien: 'TS. Ngô Hồ Anh Khôi',
      hocKy: CURRENT_SEMESTER,
    },
    {
      tenMon: 'Kỹ năng nghề nghiệp',
      thu: 5,
      gioBatDau: '13:00',
      gioKetThuc: '17:15',
      phongHoc: 'I4-02',
      giangVien: 'GV. Bùi Thị Diễm Trinh',
      hocKy: CURRENT_SEMESTER,
    },
    {
      tenMon: 'Xử lý ảnh',
      thu: 6,
      gioBatDau: '07:00',
      gioKetThuc: '11:15',
      phongHoc: 'I2-04 (Phòng máy tính)',
      giangVien: 'ThS. Phạm Yến Nhi',
      hocKy: CURRENT_SEMESTER,
    },
    {
      tenMon: 'Ngôn ngữ mô hình hóa UML',
      thu: 6,
      gioBatDau: '18:05',
      gioKetThuc: '21:15',
      phongHoc: 'I5-01 (Phòng máy 13)',
      giangVien: 'ThS. Lê Thanh Trúc',
      hocKy: CURRENT_SEMESTER,
    },
    {
      tenMon: 'Điện toán đám mây - Thực hành',
      thu: 7,
      gioBatDau: '13:00',
      gioKetThuc: '17:15',
      phongHoc: 'I5-01 (Phòng máy 13)',
      giangVien: 'ThS. Võ Thanh Vinh',
      hocKy: CURRENT_SEMESTER,
    },
  ];

  for (const item of timetableEntries) {
    await prisma.thoiKhoaBieu.create({
      data: { ...item, idNguoiDung: userId },
    });
  }

  const subjectsData = [
    { ten: 'Cấu trúc dữ liệu và Giải thuật', tinChi: 3, hocKy: PREV_SEMESTER, tongKetDiem10: 8.4, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' },
    { ten: 'Hệ quản trị Cơ sở dữ liệu', tinChi: 3, hocKy: PREV_SEMESTER, tongKetDiem10: 8.5, tongKetDiem4: 4, tongKetDiemChu: 'A' },
    { ten: 'Mạng máy tính', tinChi: 3, hocKy: PREV_SEMESTER, tongKetDiem10: 7.8, tongKetDiem4: 3, tongKetDiemChu: 'B' },
    { ten: 'Lập trình Python', tinChi: 3, hocKy: CURRENT_SEMESTER, tongKetDiem10: 9.1, tongKetDiem4: 4, tongKetDiemChu: 'A' },
    { ten: 'Xử lý ảnh', tinChi: 3, hocKy: CURRENT_SEMESTER, tongKetDiem10: 8.86, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' },
    { ten: 'Ngôn ngữ mô hình hóa UML', tinChi: 3, hocKy: CURRENT_SEMESTER, tongKetDiem10: 7.4, tongKetDiem4: 3, tongKetDiemChu: 'B' },
    { ten: 'Điện toán đám mây - Thực hành', tinChi: 2, hocKy: CURRENT_SEMESTER, tongKetDiem10: 6.7, tongKetDiem4: 2.5, tongKetDiemChu: 'C+' },
    { ten: 'Phương pháp nghiên cứu và viết báo cáo khoa học', tinChi: 2, hocKy: CURRENT_SEMESTER, tongKetDiem10: 7.8, tongKetDiem4: 3, tongKetDiemChu: 'B' },
    { ten: 'Kỹ năng nghề nghiệp', tinChi: 2, hocKy: CURRENT_SEMESTER, tongKetDiem10: 8.2, tongKetDiem4: 3.5, tongKetDiemChu: 'B+' },
    { ten: 'Chuyển đổi số', tinChi: 2, hocKy: CURRENT_SEMESTER, tongKetDiem10: 6.1, tongKetDiem4: 2, tongKetDiemChu: 'C' },
  ];
  const createdSubjectsByName = {};
  for (const subj of subjectsData) {
    createdSubjectsByName[subj.ten] = await prisma.monHoc.create({
      data: { ...subj, idNguoiDung: userId, nguonDiem: 'tong_ket' },
    });
  }

  const now = new Date();
  const addDays = (days, hour = 16) => {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() + days);
    d.setUTCHours(hour, 0, 0, 0);
    return d;
  };

  const deadlinesData = [
    {
      tieuDe: 'Nộp đồ án Xử lý ảnh: Nhận diện biển số xe bằng OpenCV & CNN',
      moTa: 'Hoàn thiện pipeline tiền xử lý ảnh, tách ký tự và báo cáo kết quả độ chính xác trên tập test.',
      hanChot: addDays(2, 16),
      doUuTien: 'cao',
      trangThai: 'dang_dien_hanh',
      idMonHoc: createdSubjectsByName['Xử lý ảnh']?.id || null,
      checklist: [
        { id: 'c1', text: 'Tiền xử lý ảnh & lọc nhiễu Gaussian', done: true },
        { id: 'c2', text: 'Huấn luyện & đánh giá mô hình nhận diện ký tự', done: false },
        { id: 'c3', text: 'Quay video demo & xuất slide báo cáo', done: false },
      ],
    },
    {
      tieuDe: 'Giải 20 câu hỏi ôn tập Chương 1 - 6 môn Lập trình Python',
      moTa: 'Ôn tập cú pháp mô-đun math, random, os, datetime và lập trình hướng đối tượng chuẩn bị kiểm tra.',
      hanChot: addDays(3, 15),
      doUuTien: 'cao',
      trangThai: 'dang_dien_hanh',
      idMonHoc: createdSubjectsByName['Lập trình Python']?.id || null,
      checklist: [
        { id: 'p1', text: 'Hoàn thành bộ câu hỏi Chương 1 - 3', done: true },
        { id: 'p2', text: 'Code bài tập thực hành Chương 4 - 6', done: false },
      ],
    },
    {
      tieuDe: 'Đặc tả Use Case & vẽ Sequence Diagram hệ thống Student Life Hub',
      moTa: 'Hoàn thiện sơ đồ Class Diagram và Activity Diagram cho báo cáo môn UML.',
      hanChot: addDays(5, 14),
      doUuTien: 'binh_thuong',
      trangThai: 'dang_dien_hanh',
      idMonHoc: createdSubjectsByName['Ngôn ngữ mô hình hóa UML']?.id || null,
      checklist: [
        { id: 'u1', text: 'Vẽ Use Case tổng quát và phân rã', done: true },
        { id: 'u2', text: 'Vẽ 5 Sequence Diagram cho các luồng AI chính', done: true },
        { id: 'u3', text: 'Kiểm tra tính nhất quán với Class Diagram', done: false },
      ],
    },
    {
      tieuDe: 'Deploy kiến trúc Docker & CI/CD lên đám mây Render',
      moTa: 'Cấu hình Dockerfile, biến môi trường bảo mật và kiểm tra health check tự động.',
      hanChot: addDays(7, 16),
      doUuTien: 'cao',
      trangThai: 'dang_dien_hanh',
      idMonHoc: createdSubjectsByName['Điện toán đám mây - Thực hành']?.id || null,
      checklist: [
        { id: 'd1', text: 'Viết Dockerfile cho Backend & Frontend', done: true },
        { id: 'd2', text: 'Cấu hình PostgreSQL & kiểm thử API health', done: false },
      ],
    },
    {
      tieuDe: 'Viết phần Tổng quan tài liệu (Literature Review) bài báo khoa học',
      moTa: 'Tổng hợp 10 tài liệu tham khảo IEEE/ACM về ứng dụng Neuro-Symbolic AI và RAG trong giáo dục.',
      hanChot: addDays(10, 10),
      doUuTien: 'binh_thuong',
      trangThai: 'dang_dien_hanh',
      idMonHoc: createdSubjectsByName['Phương pháp nghiên cứu và viết báo cáo khoa học']?.id || null,
      checklist: [],
    },
    {
      tieuDe: 'Chuẩn bị slide thuyết trình Chuyển đổi số trong giáo dục đại học',
      moTa: 'Phân tích case study ứng dụng AI Agent và EdgeAI hỗ trợ sinh viên.',
      hanChot: addDays(13, 12),
      doUuTien: 'thap',
      trangThai: 'dang_dien_hanh',
      idMonHoc: createdSubjectsByName['Chuyển đổi số']?.id || null,
      checklist: [],
    },
    {
      tieuDe: 'Nộp CV cá nhân & Portfolio GitHub môn Kỹ năng nghề nghiệp',
      moTa: 'Đã nộp đúng hạn và được giảng viên duyệt.',
      hanChot: addDays(-4, 10),
      doUuTien: 'binh_thuong',
      trangThai: 'hoan_thanh',
      hoanThanhLuc: addDays(-5, 14),
      idMonHoc: createdSubjectsByName['Kỹ năng nghề nghiệp']?.id || null,
      checklist: [
        { id: 'k1', text: 'Cập nhật dự án Student Life Hub vào CV', done: true },
        { id: 'k2', text: 'Đính kèm link repo GitHub', done: true },
      ],
    },
  ];

  for (const dl of deadlinesData) {
    await prisma.deadline.create({
      data: { ...dl, idNguoiDung: userId },
    });
  }

  // Tạo Ngân sách & Giao dịch Tài chính (Tạo theo tháng hiện tại và 2 tháng trước để test Dự báo & Bất thường)
  const vnNow = new Date(now.getTime() + 7 * 3600 * 1000);
  const curYear = vnNow.getUTCFullYear();
  const curMonth = vnNow.getUTCMonth() + 1;
  const curDay = vnNow.getUTCDate();

  const shiftMonth = (year, month, delta) => {
    const idx = year * 12 + (month - 1) + delta;
    return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
  };
  // Quy đổi giờ Việt Nam (UTC+7) về UTC; dùng giờ >= 8 để ngày dương lịch UTC và VN luôn trùng nhau
  const vnDate = (year, month, day, hour = 9, minute = 0) =>
    new Date(Date.UTC(year, month - 1, day, hour - 7, minute, 0));

  const m2 = shiftMonth(curYear, curMonth, -2);
  const m1 = shiftMonth(curYear, curMonth, -1);
  const m0 = { year: curYear, month: curMonth };
  const day1 = 1;
  const day2 = Math.min(2, curDay);
  const day3 = curDay;
  const currentBudgets = [
    { danhMuc: 'an_uong', soTienToiDa: 1800000, thang: m0.month, nam: m0.year },
    { danhMuc: 'di_lai', soTienToiDa: 500000, thang: m0.month, nam: m0.year },
    { danhMuc: 'hoc_phi', soTienToiDa: 2200000, thang: m0.month, nam: m0.year },
    { danhMuc: 'giai_tri', soTienToiDa: 600000, thang: m0.month, nam: m0.year },
    { danhMuc: 'tro', soTienToiDa: 1200000, thang: m0.month, nam: m0.year },
  ];

  for (const b of currentBudgets) {
    await prisma.nganSach.create({
      data: { ...b, idNguoiDung: userId },
    });
  }

  const transactionsData = [
    // 2 tháng trước (m2) - tạo nền lịch sử để biểu đồ xu hướng & so sánh tăng vọt theo danh mục hoạt động
    { loai: 'thu', danhMuc: 'tro_cap', soTien: 4000000, moTa: `Gia đình gửi tiền sinh hoạt tháng ${m2.month}`, ngayGiaoDich: vnDate(m2.year, m2.month, 2, 9, 0) },
    { loai: 'thu', danhMuc: 'hoc_bong', soTien: 2000000, moTa: 'Học bổng khuyến khích học tập', ngayGiaoDich: vnDate(m2.year, m2.month, 5, 8, 30) },
    { loai: 'chi', danhMuc: 'tro', soTien: 1200000, moTa: `Tiền phòng KTX & điện nước tháng ${m2.month}`, ngayGiaoDich: vnDate(m2.year, m2.month, 6, 10, 0) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 120000, moTa: 'Đi siêu thị Co.opmart mua đồ ăn tuần', ngayGiaoDich: vnDate(m2.year, m2.month, 10, 11, 30) },
    { loai: 'chi', danhMuc: 'hoc_phi', soTien: 220000, moTa: 'Mua sách giáo trình Xử lý ảnh & Python', ngayGiaoDich: vnDate(m2.year, m2.month, 15, 14, 20) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 110000, moTa: 'Ăn lẩu sinh viên cùng nhóm học', ngayGiaoDich: vnDate(m2.year, m2.month, 18, 18, 0) },
    { loai: 'chi', danhMuc: 'di_lai', soTien: 150000, moTa: `Đổ xăng & vé xe buýt tháng ${m2.month}`, ngayGiaoDich: vnDate(m2.year, m2.month, 22, 16, 0) },
    { loai: 'chi', danhMuc: 'giai_tri', soTien: 90000, moTa: 'Vé xem phim cuối tuần', ngayGiaoDich: vnDate(m2.year, m2.month, 25, 19, 30) },

    // Tháng trước (m1) - chuỗi chi tiêu đều đặn làm baseline cho phân tích bất thường
    { loai: 'thu', danhMuc: 'tro_cap', soTien: 4500000, moTa: `Trợ cấp sinh hoạt gia đình tháng ${m1.month}`, ngayGiaoDich: vnDate(m1.year, m1.month, 1, 8, 30) },
    { loai: 'thu', danhMuc: 'luong', soTien: 1800000, moTa: 'Thù lao trợ giảng phòng Lab Python', ngayGiaoDich: vnDate(m1.year, m1.month, 10, 9, 15) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 45000, moTa: 'Cơm tấm sườn bì chả buổi trưa', ngayGiaoDich: vnDate(m1.year, m1.month, 2, 12, 15) },
    { loai: 'chi', danhMuc: 'di_lai', soTien: 70000, moTa: 'Đổ xăng RON 95 Petrolimex', ngayGiaoDich: vnDate(m1.year, m1.month, 3, 17, 20) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 55000, moTa: 'Bún bò Huế & trà đá căn tin', ngayGiaoDich: vnDate(m1.year, m1.month, 5, 12, 30) },
    { loai: 'chi', danhMuc: 'hoc_phi', soTien: 65000, moTa: 'In ấn đề cương ôn tập & đóng bìa báo cáo', ngayGiaoDich: vnDate(m1.year, m1.month, 7, 15, 0) },
    { loai: 'chi', danhMuc: 'giai_tri', soTien: 95000, moTa: 'Vé xem phim CGV cuối tuần', ngayGiaoDich: vnDate(m1.year, m1.month, 8, 20, 0) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 48000, moTa: 'Trà sữa Phúc Long học nhóm', ngayGiaoDich: vnDate(m1.year, m1.month, 10, 14, 45) },
    { loai: 'chi', danhMuc: 'tro', soTien: 1200000, moTa: `Tiền phòng KTX & điện nước tháng ${m1.month}`, ngayGiaoDich: vnDate(m1.year, m1.month, 11, 10, 0) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 60000, moTa: 'Cơm gà xối mỡ & nước cam', ngayGiaoDich: vnDate(m1.year, m1.month, 14, 12, 20) },
    { loai: 'chi', danhMuc: 'di_lai', soTien: 80000, moTa: 'Đổ xăng đi học tuần mới', ngayGiaoDich: vnDate(m1.year, m1.month, 16, 8, 30) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 50000, moTa: 'Phở bò tái nạm buổi sáng', ngayGiaoDich: vnDate(m1.year, m1.month, 18, 8, 15) },
    { loai: 'chi', danhMuc: 'giai_tri', soTien: 59000, moTa: 'Gia hạn gói Spotify Student', ngayGiaoDich: vnDate(m1.year, m1.month, 19, 16, 0) },
    { loai: 'chi', danhMuc: 'hoc_phi', soTien: 195000, moTa: 'Mua tài liệu tham khảo & linh kiện thực hành', ngayGiaoDich: vnDate(m1.year, m1.month, 21, 14, 0) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 45000, moTa: 'Mua bánh mì & cà phê sữa buổi sáng', ngayGiaoDich: vnDate(m1.year, m1.month, 24, 8, 30) },
    { loai: 'chi', danhMuc: 'di_lai', soTien: 30000, moTa: 'Vé gửi xe tháng tại trường', ngayGiaoDich: vnDate(m1.year, m1.month, 26, 11, 0) },

    // Tháng hiện tại (m0) - ngày bám theo 1..curDay kèm 1 khoản chi đột biến để kích hoạt cảnh báo bất thường
    { loai: 'thu', danhMuc: 'tro_cap', soTien: 4500000, moTa: `Trợ cấp sinh hoạt gia đình tháng ${m0.month}`, ngayGiaoDich: vnDate(m0.year, m0.month, day1, 8, 30) },
    { loai: 'thu', danhMuc: 'luong', soTien: 1800000, moTa: 'Thù lao trợ giảng phòng Lab Python', ngayGiaoDich: vnDate(m0.year, m0.month, day2, 9, 15) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 45000, moTa: 'Cơm tấm sườn bì chả buổi trưa', ngayGiaoDich: vnDate(m0.year, m0.month, day1, 12, 15) },
    { loai: 'chi', danhMuc: 'di_lai', soTien: 70000, moTa: 'Đổ xăng RON 95 Petrolimex', ngayGiaoDich: vnDate(m0.year, m0.month, day1, 17, 20) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 55000, moTa: 'Bún bò Huế & trà đá căn tin', ngayGiaoDich: vnDate(m0.year, m0.month, day2, 12, 30) },
    { loai: 'chi', danhMuc: 'hoc_phi', soTien: 65000, moTa: 'In ấn đề cương ôn tập & đóng bìa báo cáo', ngayGiaoDich: vnDate(m0.year, m0.month, day2, 15, 0) },
    { loai: 'chi', danhMuc: 'giai_tri', soTien: 95000, moTa: 'Vé xem phim CGV cuối tuần', ngayGiaoDich: vnDate(m0.year, m0.month, day2, 19, 30) },
    { loai: 'chi', danhMuc: 'di_lai', soTien: 30000, moTa: 'Vé gửi xe tháng tại trường', ngayGiaoDich: vnDate(m0.year, m0.month, day3, 8, 0) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 48000, moTa: 'Trà sữa Phúc Long học nhóm', ngayGiaoDich: vnDate(m0.year, m0.month, day3, 9, 45) },
    { loai: 'chi', danhMuc: 'an_uong', soTien: 52000, moTa: 'Cơm gà xối mỡ & nước cam', ngayGiaoDich: vnDate(m0.year, m0.month, day3, 11, 30) },
    // Khoản chi đột biến (Outlier) để test phát hiện bất thường & tăng vọt chi tiêu theo danh mục
    { loai: 'chi', danhMuc: 'hoc_phi', soTien: 1850000, moTa: 'Nâng cấp RAM 16GB & ổ cứng SSD NVMe phục vụ chạy mô hình AI', ngayGiaoDich: vnDate(m0.year, m0.month, day3, 10, 30) },
  ];

  for (const tx of transactionsData) {
    await prisma.giaoDich.create({
      data: { ...tx, idNguoiDung: userId },
    });
  }

  // Thêm Tài liệu học tập RAG chuẩn để test RAG Auto-Quiz & SM-2 Spaced Repetition
  const sampleDocTitle = 'Đề cương ôn tập Lập trình Python & Xử lý ảnh (Chương 1 - 3)';
  const sampleDocContent = [
    'CHƯƠNG 1: TỔNG QUAN VỀ NGÔN NGỮ LẬP TRÌNH PYTHON',
    'Câu 1: Trình bày khái niệm chương trình dịch và vai trò của nó trong lập trình.',
    'Đáp án: Chương trình dịch là phần mềm chuyển đổi mã nguồn viết bằng ngôn ngữ lập trình bậc cao sang ngôn ngữ máy. Vai trò chính là giúp máy tính hiểu và thực thi lệnh, đồng thời phát hiện lỗi cú pháp.',
    'Câu 2: Phân biệt giữa trình biên dịch (Compiler) và trình thông dịch (Interpreter).',
    'Đáp án: Trình biên dịch dịch toàn bộ chương trình sang mã máy trước khi chạy (ví dụ C/C++), trong khi trình thông dịch dịch và thực thi từng dòng lệnh trực tiếp (ví dụ Python, JavaScript).',
    'Câu 3: Để làm việc với các hàm toán học như sqrt(), pow(), exp() trong Python cần nạp mô-đun nào?',
    'Đáp án: Cần sử dụng lệnh import math để nạp mô-đun toán học tiêu chuẩn của Python.',
    'Câu 4: Mô-đun nào trong Python dùng để sinh số ngẫu nhiên như random(), gauss(), randrange()?',
    'Đáp án: Mô-đun random được sử dụng để sinh các số giả ngẫu nhiên và lấy mẫu ngẫu nhiên.',
    'Câu 5: Cách sử dụng mô-đun os để tương tác với hệ điều hành trong Python là gì?',
    'Đáp án: Dùng lệnh import os, sau đó gọi các hàm như os.getcwd() để lấy thư mục hiện hành hoặc os.mkdir() để tạo thư mục mới.',
    'Câu 6: Giấy phép phát triển của Python là gì?',
    'Đáp án: Python được phát triển theo giấy phép PSFL (Python Software Foundation License) do tổ chức OSI phê duyệt, cho phép sử dụng miễn phí cho cả mục đích học tập và thương mại.',
    '',
    'CHƯƠNG 2: CƠ SỞ XỬ LÝ ẢNH SỐ VÀ THỊ GIÁC MÁY TÍNH',
    'Khái niệm Bộ lọc Gaussian (Gaussian Blur): Là phép tích chập sử dụng mặt nạ phân phối chuẩn Gaussian nhằm làm mờ ảnh và giảm nhiễu tần số cao trước khi tách biên.',
    'Khái niệm Thuật toán Canny Edge Detection: Là thuật toán phát hiện biên đa giai đoạn gồm làm trơn bằng Gaussian, tính gradient cường độ sáng, triệt tiêu phi cực đại (Non-maximum suppression) và ngưỡng trễ kép (Double thresholding).',
    'Khái niệm Biểu đồ mức xám (Histogram Equalization): Là kỹ thuật cân bằng lược đồ xám giúp tăng cường độ tương phản toàn cục của ảnh bằng cách trải đều phân bố cường độ điểm ảnh.',
  ].join('\n');

  const content = await extractInput({ tieuDe: sampleDocTitle, noiDung: sampleDocContent });
  const doc = await prisma.taiLieuRag.create({ data: { ...content, idNguoiDung: userId } });
  const docId = String(doc.id);
  const docTitle = doc.tieuDe;
  const todayKey = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

  await prisma.boTheOnTap.create({
    data: {
      idNguoiDung: userId,
      phienBan: 1,
      tongLuotOn: 4,
      cacThe: [
        {
          id: 'seed_sm2_1',
          docId,
          docTitle,
          matTruoc: 'Trình biên dịch và trình thông dịch khác nhau như thế nào?',
          matSau: 'Trình biên dịch dịch toàn bộ mã nguồn sang mã máy trước khi chạy; trình thông dịch dịch và thực thi từng lệnh.',
          trang: 1,
          trichDan: 'Chương 1: Tổng quan về ngôn ngữ lập trình Python',
          repetitions: 1,
          interval: 1,
          easeFactor: 2.5,
          nextReviewAt: todayKey,
          lastReviewedAt: null,
          lapses: 0,
        },
        {
          id: 'seed_sm2_2',
          docId,
          docTitle,
          matTruoc: 'Mô-đun nào trong Python cung cấp các hàm toán học sqrt(), pow(), exp()?',
          matSau: 'Mô-đun chuẩn math (import math).',
          trang: 1,
          trichDan: 'Sử dụng import math để gọi math.sqrt(), math.pow(), math.exp().',
          repetitions: 2,
          interval: 6,
          easeFactor: 2.6,
          nextReviewAt: todayKey,
          lastReviewedAt: null,
          lapses: 0,
        },
        {
          id: 'seed_sm2_3',
          docId,
          docTitle,
          matTruoc: 'Cách kiểm tra nhanh phiên bản Python đang cài đặt trên máy?',
          matSau: 'Chạy lệnh python --version hoặc python -V trong cửa sổ dòng lệnh.',
          trang: 1,
          trichDan: 'Gõ lệnh python --version hoặc python -V trên Terminal.',
          repetitions: 0,
          interval: 0,
          easeFactor: 2.5,
          nextReviewAt: todayKey,
          lastReviewedAt: null,
          lapses: 0,
        },
        {
          id: 'seed_sm2_4',
          docId: 'huong-dan-lifehub',
          docTitle: 'Hướng dẫn sử dụng LifeHub',
          matTruoc: 'LifeHub tính GPA tích lũy theo nguyên tắc nào?',
          matSau: 'Nhân điểm tổng kết của từng môn đã đủ trọng số với số tín chỉ, sau đó chia cho tổng số tín chỉ tích lũy trên cả thang 10 và thang 4.',
          trang: 1,
          trichDan: 'Quy đổi song song GPA thang 10 và thang 4 theo số tín chỉ.',
          repetitions: 1,
          interval: 1,
          easeFactor: 2.5,
          nextReviewAt: todayKey,
          lastReviewedAt: null,
          lapses: 0,
        },
      ],
    },
  });

  return prisma.nguoiDung.findUniqueOrThrow({ where: { id: userId }, select: { _count: true } });
}

if (require.main === module) {
  const client = require('../src/prismaClient');
  seedDemoUser(client, process.argv[2])
    .then(result => console.log('Đã nạp dữ liệu mẫu.', result._count))
    .catch(error => {
      console.error(/^(Cần chỉ định|Chỉ được|CSDL đang|Chưa đăng ký|Tài khoản đã)/.test(error.message)
        ? error.message : 'Không thể tạo dữ liệu mẫu. Chưa ghi thay đổi.');
      process.exitCode = 1;
    })
    .finally(() => client.$disconnect());
}

module.exports = { demoTarget, seedDemoUser };
