const { categoryLabelsForUsers } = require('../modules/finance/category.service');
const { vietnamParts, monthRange } = require('../utils/date.util');
const cron = require('node-cron');
const prisma = require('../prismaClient');
const { guiEmail, escapeHtml } = require('../utils/email.util');

// CN32: Email nhắc deadline sắp hết hạn trong 24h tới.
// Chạy mỗi ngày lúc 07:00 sáng (giờ server) — quét toàn hệ thống, không tham số.
// Có thể truyền idNguoiDungLoc để chỉ chạy cho 1 người dùng (dùng khi test thủ công
// qua API, tránh việc 1 tài khoản bất kỳ có thể spam email tới TẤT CẢ người dùng).
async function nhacDeadlineQuaEmail(idNguoiDungLoc = null) {
  try {
    const failures = [];
    const now = new Date();
    const gioiHan = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    const deadlines = await prisma.deadline.findMany({
      where: {
        ...(idNguoiDungLoc ? { idNguoiDung: idNguoiDungLoc } : {}),
        xoaLuc: null,
        trangThai: { not: 'hoan_thanh' },
        hanChot: { gte: now, lte: gioiHan },
      },
      include: { nguoiDung: { select: { id: true, ten: true, email: true } }, monHoc: true },
      orderBy: { hanChot: 'asc' },
    });

    if (deadlines.length === 0) {
      console.log('[Cron] Không có deadline nào sắp hết hạn trong 24h tới.');
      return;
    }

    // Gom deadline theo từng người dùng để gửi 1 email tổng hợp thay vì nhiều email lẻ
    const theoNguoiDung = {};
    deadlines.forEach((d) => {
      if (!theoNguoiDung[d.idNguoiDung]) {
        theoNguoiDung[d.idNguoiDung] = { nguoiDung: d.nguoiDung, deadlines: [] };
      }
      theoNguoiDung[d.idNguoiDung].deadlines.push(d);
    });

    for (const idNguoiDung of Object.keys(theoNguoiDung)) {
      const { nguoiDung, deadlines: ds } = theoNguoiDung[idNguoiDung];

      const danhSachHtml = ds
        .map(
          (d) => `
            <li style="margin-bottom:8px;">
              <strong>${escapeHtml(d.tieuDe)}</strong>${d.monHoc ? ` (${escapeHtml(d.monHoc.ten)})` : ''}<br/>
              Hạn chót: ${new Date(d.hanChot).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
            </li>`
        )
        .join('');

      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
          <h2 style="color:#2563eb;">Student Life Hub</h2>
          <p>Xin chào <strong>${escapeHtml(nguoiDung.ten)}</strong>,</p>
          <p>Bạn có <strong>${ds.length}</strong> deadline sắp hết hạn trong 24 giờ tới:</p>
          <ul>${danhSachHtml}</ul>
          <p>Hãy vào ứng dụng để kiểm tra và hoàn thành đúng hạn nhé!</p>
        </div>
      `;

      try {
        await guiEmail({
          to: nguoiDung.email,
          subject: `⏰ Bạn có ${ds.length} deadline sắp hết hạn - Student Life Hub`,
          html,
        });
        console.log('[Cron] Đã gửi email nhắc deadline.');
      } catch (err) {
        console.error('[Cron] Gửi email thất bại:', err.code || 'EMAIL_FAILURE');
        failures.push(err);
      }
    }
    if (failures.length) throw Object.assign(new Error('Không gửi được một hoặc nhiều email. Vui lòng thử lại sau.'), failures[0]?.code ? { code: failures[0].code } : {});
  } catch (error) {
    if (idNguoiDungLoc) throw error;
    console.error('[Cron] Lỗi khi chạy nhacDeadlineQuaEmail:', error.code || 'JOB_FAILURE');
  }
}

// CN33: Email cảnh báo vượt ngân sách trong tháng hiện tại.
// Chạy mỗi ngày lúc 08:00 sáng (giờ server) — quét toàn hệ thống, không tham số.
// Có thể truyền idNguoiDungLoc để chỉ chạy cho 1 người dùng (dùng khi test thủ công).
async function canhBaoNganSachQuaEmail(idNguoiDungLoc = null) {
  try {
    const failures = [];
    const now = new Date();
    const { month: thang, year: nam } = vietnamParts(now);

    const nganSachs = await prisma.nganSach.findMany({
      where: {
        ...(idNguoiDungLoc ? { idNguoiDung: idNguoiDungLoc } : {}),
        thang,
        nam,
      },
      include: { nguoiDung: { select: { id: true, ten: true, email: true } } },
    });

    if (nganSachs.length === 0) {
      console.log('[Cron] Không có ngân sách nào được đặt cho tháng này.');
      return;
    }

    const { from, to } = monthRange(thang, nam);

    // Gom theo người dùng để tính chi tiêu 1 lần cho mỗi người
    const theoNguoiDung = {};
    nganSachs.forEach((ns) => {
      if (!theoNguoiDung[ns.idNguoiDung]) {
        theoNguoiDung[ns.idNguoiDung] = { nguoiDung: ns.nguoiDung, nganSachs: [] };
      }
      theoNguoiDung[ns.idNguoiDung].nganSachs.push(ns);
    });

    // Lấy tất cả giao dịch chi của TẤT CẢ người dùng trong 1 query
    const userIds = Object.keys(theoNguoiDung).map(Number);
    const tatCaGiaoDichs = await prisma.giaoDich.findMany({
      where: { idNguoiDung: { in: userIds }, loai: 'chi', ngayGiaoDich: { gte: from, lt: to } },
      select: { idNguoiDung: true, danhMuc: true, soTien: true },
    });

    // Tạo map: idNguoiDung -> danhMuc -> tongChi
    const chiMap = {};
    tatCaGiaoDichs.forEach((g) => {
      if (!chiMap[g.idNguoiDung]) chiMap[g.idNguoiDung] = {};
      chiMap[g.idNguoiDung][g.danhMuc] = (chiMap[g.idNguoiDung][g.danhMuc] || 0) + g.soTien;
    });

    const labelsByUser = await categoryLabelsForUsers(userIds);

    for (const idNguoiDung of Object.keys(theoNguoiDung)) {
      const { nguoiDung, nganSachs: dsNganSach } = theoNguoiDung[idNguoiDung];
      const uid = parseInt(idNguoiDung);

      const vuot = dsNganSach
        .map((ns) => {
          const daChi = (chiMap[uid] && chiMap[uid][ns.danhMuc]) ? chiMap[uid][ns.danhMuc] : 0;
          return { danhMuc: ns.danhMuc, soTienToiDa: ns.soTienToiDa, daChi };
        })
        .filter((ns) => ns.daChi > ns.soTienToiDa);

      if (vuot.length === 0) continue;
      const labels = labelsByUser.get(uid) || {};

      const danhSachHtml = vuot
        .map(
          (ns) => `
            <li style="margin-bottom:8px;">
              <strong>${escapeHtml(labels['chi:' + ns.danhMuc] || labels[ns.danhMuc] || ns.danhMuc)}</strong>: đã chi
              ${ns.daChi.toLocaleString('vi-VN')}đ / hạn mức ${ns.soTienToiDa.toLocaleString('vi-VN')}đ
            </li>`
        )
        .join('');

      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto;">
          <h2 style="color:#ea580c;">Student Life Hub</h2>
          <p>Xin chào <strong>${escapeHtml(nguoiDung.ten)}</strong>,</p>
          <p>Bạn đã <strong>vượt hạn mức ngân sách</strong> ở ${vuot.length} danh mục trong tháng ${thang}/${nam}:</p>
          <ul>${danhSachHtml}</ul>
          <p>Hãy vào ứng dụng để xem chi tiết và điều chỉnh chi tiêu nhé!</p>
        </div>
      `;

      try {
        await guiEmail({
          to: nguoiDung.email,
          subject: `💸 Cảnh báo vượt ngân sách - Student Life Hub`,
          html,
        });
        console.log('[Cron] Đã gửi email cảnh báo ngân sách.');
      } catch (err) {
        console.error('[Cron] Gửi email thất bại:', err.code || 'EMAIL_FAILURE');
        failures.push(err);
      }
    }
    if (failures.length) throw Object.assign(new Error('Không gửi được một hoặc nhiều email. Vui lòng thử lại sau.'), failures[0]?.code ? { code: failures[0].code } : {});
  } catch (error) {
    if (idNguoiDungLoc) throw error;
    console.error('[Cron] Lỗi khi chạy canhBaoNganSachQuaEmail:', error.code || 'JOB_FAILURE');
  }
}

// Khởi động các cron job. Gọi hàm này 1 lần khi server start (trong app.js).
// Luôn chỉ định rõ timezone 'Asia/Ho_Chi_Minh' — nếu không, node-cron sẽ
// chạy theo giờ hệ thống của SERVER (thường là UTC khi deploy lên
// Render/Railway...), khiến "07:00" thực tế chạy lúc 14:00 giờ Việt Nam.
function khoiDongCronJobs() {
  // Mỗi ngày lúc 07:00 (giờ Việt Nam) - nhắc deadline sắp hết hạn (CN32)
  cron.schedule('0 7 * * *', () => nhacDeadlineQuaEmail(), { timezone: 'Asia/Ho_Chi_Minh' });

  // Mỗi ngày lúc 08:00 (giờ Việt Nam) - cảnh báo vượt ngân sách (CN33)
  cron.schedule('0 8 * * *', () => canhBaoNganSachQuaEmail(), { timezone: 'Asia/Ho_Chi_Minh' });

  console.log('[Cron] Đã khởi động lịch nhắc deadline (07:00) và cảnh báo ngân sách (08:00) mỗi ngày (giờ VN).');
}

module.exports = { khoiDongCronJobs, nhacDeadlineQuaEmail, canhBaoNganSachQuaEmail };
