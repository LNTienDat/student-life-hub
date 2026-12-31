const { logError } = require('../../utils/logError');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { normalizeSemester } = require('../../utils/semester.util');
const prisma = require('../../prismaClient');
const { serializable } = require('../../utils/transaction.util');
const { guiEmailDatLaiMatKhau, checkRecoveryMailer } = require('../../utils/email.util');
const { AUTH } = require('../../constants');
const { validAvatar } = require('../../utils/avatar.util');

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validPassword = value => typeof value === 'string' && value.length >= AUTH.MIN_PASSWORD_LENGTH && Buffer.byteLength(value, 'utf8') <= 72;
const passwordMessage = `Mật khẩu cần ít nhất ${AUTH.MIN_PASSWORD_LENGTH} ký tự và tối đa 72 byte UTF-8`;

async function dangKy(req, res) {
  try {
    const { matKhau } = req.body;
    const ten = typeof req.body.ten === 'string' ? req.body.ten.trim() : '';
    // Chuẩn hóa email: bỏ khoảng trắng thừa + về chữ thường, tránh
    // "Test@Gmail.com" và "test@gmail.com" bị coi là 2 tài khoản khác nhau
    // trong khi thực tế cùng 1 hộp thư.
    const email = normalizeEmail(req.body.email);

    if (!email || !matKhau || !ten) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ email, mật khẩu và họ tên' });
    }
    if (!REGEX_EMAIL.test(email)) {
      return res.status(400).json({ message: 'Email không đúng định dạng' });
    }
    if (!validPassword(matKhau)) {
      return res.status(400).json({ message: passwordMessage });
    }
    if (ten.length > AUTH.MAX_TEN_LENGTH) {
      return res.status(400).json({ message: `Họ tên không được vượt quá ${AUTH.MAX_TEN_LENGTH} ký tự` });
    }

    const tonTai = await prisma.nguoiDung.findUnique({ where: { email } });
    if (tonTai) return res.status(400).json({ message: 'Email đã tồn tại' });

    const matKhauMaHoa = await bcrypt.hash(matKhau, AUTH.SALT_ROUNDS);
    await prisma.nguoiDung.create({
      data: { email, matKhau: matKhauMaHoa, ten }
    });

    res.status(201).json({ message: 'Đăng ký thành công' });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ message: 'Email này đã được sử dụng' });
    }
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Hash "rác" dùng để so sánh khi email không tồn tại — bcrypt.compare() vẫn
// Bước so sánh mật khẩu giả lập chạy đủ thời gian bằng hash rác trong constants.
async function dangNhap(req, res) {
  try {
    const { matKhau } = req.body;
    const email = normalizeEmail(req.body.email);

    if (!email || typeof matKhau !== 'string' || !matKhau || Buffer.byteLength(matKhau, 'utf8') > 72) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ email và mật khẩu' });
    }

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { email } });
    const dungMatKhau = await bcrypt.compare(matKhau, nguoiDung ? nguoiDung.matKhau : AUTH.DUMMY_HASH);

    if (!nguoiDung || !dungMatKhau) {
      return res.status(400).json({ message: 'Email hoặc mật khẩu không đúng' });
    }

    // Nhúng mốc thời gian đổi mật khẩu gần nhất vào token — nếu sau này mật
    // khẩu bị đổi (do người dùng chủ động hoặc do lộ tài khoản), mọi token
    // cấp trước đó sẽ tự động bị coi là hết hạn dù chữ ký JWT vẫn hợp lệ.
    const token = jwt.sign(
      { id: nguoiDung.id, matKhauDoiLuc: nguoiDung.matKhauDoiLuc.getTime() },
      process.env.JWT_SECRET,
      { expiresIn: AUTH.JWT_EXPIRY }
    );
    const { matKhau: _, resetPasswordToken: __, resetPasswordExpiry: ___, ...thongTin } = nguoiDung;

    res.json({ token, user: thongTin });
  } catch (error) {
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}
// Lấy thông tin hồ sơ hiện tại
async function xemHoSo(req, res) {
  try {
    const nguoiDung = await prisma.nguoiDung.findUnique({
      where: { id: req.user.id },
    });
    const { matKhau: _, resetPasswordToken: __, resetPasswordExpiry: ___, ...thongTin } = nguoiDung;
    res.json({ user: thongTin });
  } catch (error) {
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Cập nhật hồ sơ
async function suaHoSo(req, res) {
  try {
    const { ten, truong, nganh, khoaHoc, avatar, hocKyHienTai } = req.body;

    const limits = { ten: AUTH.MAX_TEN_LENGTH, truong: AUTH.MAX_TRUONG_LENGTH, nganh: AUTH.MAX_NGANH_LENGTH, khoaHoc: AUTH.MAX_KHOA_HOC_LENGTH, avatar: AUTH.MAX_AVATAR_LENGTH, hocKyHienTai: 100 };
    for (const [field, max] of Object.entries(limits)) {
      const value = req.body[field];
      if (value !== undefined && (typeof value !== 'string' || value.length > max || (['ten', 'hocKyHienTai'].includes(field) && !value.trim()))) {
        return res.status(400).json({ message: `Thông tin hồ sơ không hợp lệ (tối đa ${max} ký tự)` });
      }
    }

    if (avatar !== undefined && !validAvatar(avatar)) {
      return res.status(400).json({ message: 'Ảnh đại diện không hợp lệ. Chọn ảnh có sẵn hoặc tải lại ảnh JPG, PNG, WebP.' });
    }

    const nguoiDung = await serializable(prisma, async tx => {
      await tx.$queryRaw`SELECT id FROM "NguoiDung" WHERE id = ${req.user.id} FOR UPDATE`;
      const previous = await tx.nguoiDung.findUnique({where:{id:req.user.id}});
      const history = [...new Set([...(previous.hocKyDaLuu || []), previous.hocKyHienTai, hocKyHienTai].map(normalizeSemester).filter(Boolean))];
      return tx.nguoiDung.update({
        where: { id: req.user.id },
        data: { ten: ten?.trim(), truong: truong?.trim(), nganh: nganh?.trim(), khoaHoc: khoaHoc?.trim(), avatar: avatar?.trim(),
          hocKyHienTai: hocKyHienTai === undefined ? undefined : normalizeSemester(hocKyHienTai), hocKyDaLuu: history },
      });
    });
    const { matKhau: _, resetPasswordToken: __, resetPasswordExpiry: ___, ...thongTin } = nguoiDung;
    res.json({ message: 'Cập nhật hồ sơ thành công', user: thongTin });
  } catch (error) {
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Đổi mật khẩu
async function doiMatKhau(req, res) {
  try {
    const { matKhauCu, matKhauMoi } = req.body;
    if (typeof matKhauCu !== 'string' || !matKhauCu || typeof matKhauMoi !== 'string') {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ mật khẩu cũ và mới' });
    }
    if (!validPassword(matKhauMoi)) {
      return res.status(400).json({ message: passwordMessage });
    }

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { id: req.user.id } });
    const dung = await bcrypt.compare(matKhauCu, nguoiDung.matKhau);
    if (!dung) {
      return res.status(400).json({ message: 'Mật khẩu cũ không đúng' });
    }

    const matKhauMaHoa = await bcrypt.hash(matKhauMoi, AUTH.SALT_ROUNDS);
    const thoiDiemDoi = new Date(Math.max(Date.now(), nguoiDung.matKhauDoiLuc.getTime() + 1));
    const changed = await prisma.nguoiDung.updateMany({
      where: { id: req.user.id, matKhau: nguoiDung.matKhau },
      data: { matKhau: matKhauMaHoa, matKhauDoiLuc: thoiDiemDoi, resetPasswordToken: null, resetPasswordExpiry: null },
    });
    if (!changed.count) return res.status(409).json({ message: 'Tài khoản vừa thay đổi. Vui lòng đăng nhập lại.' });

    // Cấp lại token mới cho chính phiên đổi mật khẩu này, để người dùng tiếp tục
    // sử dụng bình thường mà không bị middleware coi là phiên hết hạn.
    // Trong khi đó, toàn bộ token cũ ở các thiết bị khác vẫn bị vô hiệu hóa.
    const tokenMoi = jwt.sign(
      { id: nguoiDung.id, matKhauDoiLuc: thoiDiemDoi.getTime() },
      process.env.JWT_SECRET,
      { expiresIn: AUTH.JWT_EXPIRY }
    );

    res.json({ message: 'Đổi mật khẩu thành công', token: tokenMoi });
  } catch (error) {
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Đổi email (yêu cầu mật khẩu xác thực)
async function doiEmail(req, res) {
  try {
    const matKhau = req.body.matKhau;
    const emailMoi = normalizeEmail(req.body.emailMoi);
    if (!emailMoi || typeof matKhau !== 'string' || !matKhau) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ email mới và mật khẩu xác nhận' });
    }

    if (!REGEX_EMAIL.test(emailMoi)) {
      return res.status(400).json({ message: 'Định dạng email mới không hợp lệ' });
    }

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { id: req.user.id } });
    if (!nguoiDung) {
      return res.status(404).json({ message: 'Người dùng không tồn tại' });
    }

    const dung = await bcrypt.compare(matKhau, nguoiDung.matKhau);
    if (!dung) {
      return res.status(400).json({ message: 'Mật khẩu xác nhận không chính xác' });
    }

    if (emailMoi.toLowerCase() === nguoiDung.email.toLowerCase()) {
      return res.status(400).json({ message: 'Email mới phải khác email hiện tại' });
    }

    const daTonTai = await prisma.nguoiDung.findUnique({
      where: { email: emailMoi.toLowerCase() },
    });
    if (daTonTai) {
      return res.status(400).json({ message: 'Email này đã được sử dụng bởi tài khoản khác' });
    }

    const thoiDiemDoi = new Date(Math.max(Date.now(), nguoiDung.matKhauDoiLuc.getTime() + 1));
    const capNhat = await prisma.nguoiDung.update({
      where: { id: req.user.id },
      data: { email: emailMoi.toLowerCase(), matKhauDoiLuc: thoiDiemDoi, resetPasswordToken: null, resetPasswordExpiry: null },
    });

    const tokenMoi = jwt.sign(
      { id: capNhat.id, matKhauDoiLuc: thoiDiemDoi.getTime() },
      process.env.JWT_SECRET,
      { expiresIn: AUTH.JWT_EXPIRY }
    );

    const { matKhau: _, resetPasswordToken: __, resetPasswordExpiry: ___, ...thongTin } = capNhat;
    res.json({ message: 'Đổi email thành công', user: thongTin, token: tokenMoi });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(400).json({ message: 'Email này đã được sử dụng' });
    }
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// CN3 - Bước 1: Yêu cầu đặt lại mật khẩu
async function quenMatKhau(req, res) {
  try {
    if (!REGEX_EMAIL.test(normalizeEmail(req.body.email))) {
      return res.status(400).json({ message: 'Vui lòng nhập email' });
    }
    const email = normalizeEmail(req.body.email);

    // Kiểm tra dịch vụ trước khi tìm tài khoản để lỗi cấu hình không tiết lộ email đã đăng ký.
    try {
      await checkRecoveryMailer();
    } catch (error) {
      console.warn('[Auth] Dịch vụ gửi thư chưa sẵn sàng.', error.code || 'EMAIL_UNKNOWN');
      return res.status(503).json({
        code: 'RECOVERY_MAIL_UNAVAILABLE',
        message: 'Hệ thống tạm thời không thể gửi liên kết đặt lại mật khẩu. Vui lòng thử lại sau.',
      });
    }
    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { email } });

    // Luôn trả về cùng 1 thông báo dù email có tồn tại hay không (tránh lộ thông tin)
    const thongBaoChung = {
      message: 'Đã nhận yêu cầu. Nếu tài khoản dùng email này, hãy kiểm tra hộp thư và thư rác. Nếu chưa nhận được liên kết, vui lòng thử lại sau.',
    };

    if (!nguoiDung) {
      return res.status(200).json(thongBaoChung);
    }

    const tokenGoc = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(tokenGoc).digest('hex');
    const hetHan = new Date(Date.now() + AUTH.RESET_TOKEN_EXPIRY_MS);

    const issued = await prisma.nguoiDung.updateMany({
      where: { id: nguoiDung.id, email, matKhau: nguoiDung.matKhau },
      data: {
        resetPasswordToken: tokenHash,
        resetPasswordExpiry: hetHan,
      },
    });
    if (!issued.count) return res.status(200).json(thongBaoChung);

    let frontendUrl = '';
    try {
      const configuredUrl = new URL(process.env.FRONTEND_URL);
      const isLocalDevelopment = process.env.NODE_ENV !== 'production' &&
        ['localhost', '127.0.0.1'].includes(configuredUrl.hostname) && configuredUrl.protocol === 'http:';
      if ((configuredUrl.protocol === 'https:' || isLocalDevelopment) && configuredUrl.pathname === '/' && !configuredUrl.search && !configuredUrl.hash) {
        frontendUrl = configuredUrl.origin;
      }
    } catch {
      // Clear any pending token below when the public web URL is invalid.
    }
    if (!frontendUrl) {
      await prisma.nguoiDung.updateMany({ where: { id: nguoiDung.id, resetPasswordToken: tokenHash }, data: { resetPasswordToken: null, resetPasswordExpiry: null } });
      console.warn('[Auth] Không thể tạo liên kết khôi phục vì FRONTEND_URL chưa được cấu hình HTTPS.');
      return res.status(200).json(thongBaoChung);
    }
    const resetLink = `${frontendUrl}/dat-lai-mat-khau?token=${tokenGoc}&email=${encodeURIComponent(email)}`;
    try {
      await guiEmailDatLaiMatKhau(email, nguoiDung.ten, resetLink);
    } catch (error) {
      await prisma.nguoiDung.updateMany({ where: { id: nguoiDung.id, resetPasswordToken: tokenHash }, data: { resetPasswordToken: null, resetPasswordExpiry: null } });
      console.warn('[Auth] Chưa chuyển được thư khôi phục.', error?.code || 'EMAIL_UNKNOWN');
      return res.status(200).json(thongBaoChung);
    }

    res.status(200).json(thongBaoChung);
  } catch (error) {
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// CN3 - Bước 2: Đặt lại mật khẩu bằng token
async function datLaiMatKhau(req, res) {
  try {
    const email = normalizeEmail(req.body.email);
    const { token, matKhauMoi } = req.body;

    if (!email || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof matKhauMoi !== 'string') {
      return res.status(400).json({ message: 'Thiếu thông tin bắt buộc' });
    }
    if (!validPassword(matKhauMoi)) {
      return res.status(400).json({ message: passwordMessage });
    }

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { email } });
    if (!nguoiDung || !nguoiDung.resetPasswordToken || !nguoiDung.resetPasswordExpiry) {
      return res.status(400).json({ message: 'Liên kết không hợp lệ hoặc đã hết hạn' });
    }
    if (nguoiDung.resetPasswordExpiry < new Date()) {
      return res.status(400).json({ message: 'Liên kết đã hết hạn, vui lòng yêu cầu lại' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const storedHash = nguoiDung.resetPasswordToken;
    const hashValid =
      tokenHash.length === storedHash.length &&
      crypto.timingSafeEqual(Buffer.from(tokenHash, 'utf8'), Buffer.from(storedHash, 'utf8'));
    if (!hashValid) {
      return res.status(400).json({ message: 'Liên kết không hợp lệ' });
    }

    const matKhauMaHoa = await bcrypt.hash(matKhauMoi, AUTH.SALT_ROUNDS);
    const consumed = await prisma.nguoiDung.updateMany({
      where: { id: nguoiDung.id, email, resetPasswordToken: tokenHash, resetPasswordExpiry: { gt: new Date() }, matKhau: nguoiDung.matKhau },
      data: {
        matKhau: matKhauMaHoa,
        matKhauDoiLuc: new Date(Math.max(Date.now(), nguoiDung.matKhauDoiLuc.getTime() + 1)),
        resetPasswordToken: null,
        resetPasswordExpiry: null,
      },
    });

    if (!consumed.count) return res.status(400).json({ message: 'Liên kết không hợp lệ hoặc đã được sử dụng' });
    res.status(200).json({ message: 'Đặt lại mật khẩu thành công, bạn có thể đăng nhập lại' });
  } catch (error) {
    logError('[auth]', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
}

// Xóa toàn bộ dữ liệu cá nhân nhưng giữ tài khoản đăng nhập
async function xoaDuLieu(req, res) {
  try {
    const matKhau = req.body?.matKhau;
    if (typeof matKhau !== 'string' || !matKhau) {
      return res.status(400).json({ message: 'Vui lòng nhập mật khẩu hiện tại để xác nhận' });
    }

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { id: req.user.id } });
    if (!nguoiDung) {
      return res.status(404).json({ message: 'Người dùng không tồn tại' });
    }

    const dung = await bcrypt.compare(matKhau, nguoiDung.matKhau);
    if (!dung) {
      return res.status(400).json({ message: 'Mật khẩu xác nhận không chính xác' });
    }

    let resetAt;
    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "NguoiDung" WHERE id = ${req.user.id} FOR UPDATE`;
      resetAt = Date.now();
      await tx.dieuChinhLich.deleteMany({ where: { idNguoiDung: req.user.id } });
      await tx.thoiKhoaBieu.deleteMany({ where: { idNguoiDung: req.user.id } });
      await tx.deadline.deleteMany({ where: { idNguoiDung: req.user.id } });
      await tx.diem.deleteMany({ where: { monHoc: { idNguoiDung: req.user.id } } });
      await tx.monHoc.deleteMany({ where: { idNguoiDung: req.user.id } });
      await tx.giaoDich.deleteMany({ where: { idNguoiDung: req.user.id } });
      await tx.nganSach.deleteMany({ where: { idNguoiDung: req.user.id } });
      await tx.danhMucTaiChinh.deleteMany({ where: { idNguoiDung: req.user.id } });
      await tx.taiLieuRag.deleteMany({ where: { idNguoiDung: req.user.id } });

      await tx.boTheOnTap.upsert({
        where: { idNguoiDung: req.user.id },
        create: { idNguoiDung: req.user.id, phienBan: 1, tongLuotOn: 0, cacThe: { resetAt, cards: [] } },
        update: { phienBan: 1, tongLuotOn: 0, cacThe: { resetAt, cards: [] } },
      });
      await tx.moHinhEdgeAi.upsert({
        where: { idNguoiDung: req.user.id },
        create: { idNguoiDung: req.user.id, phienBan: 1, duLieu: { __resetAt: resetAt } },
        update: { phienBan: 1, duLieu: { __resetAt: resetAt } },
      });

      return tx.nguoiDung.update({
        where: { id: req.user.id },
        data: {
          hocKyHienTai: '',
          hocKyDaLuu: [],
          tuDongXoaDeadline: false,
        },
        select: {
          id: true,
          email: true,
          ten: true,
          avatar: true,
          truong: true,
          nganh: true,
          khoaHoc: true,
          hocKyHienTai: true,
          hocKyDaLuu: true,
          tuDongXoaDeadline: true,
          ngayTao: true,
        },
      });
    });

    return res.json({ message: 'Đã xóa dữ liệu LifeHub của bạn.', user: updatedUser, resetAt });
  } catch (error) {
    logError('[auth]', error);
    return res.status(500).json({ message: 'Chưa xóa được dữ liệu. Vui lòng thử lại.' });
  }
}

// Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu
async function xoaTaiKhoan(req, res) {
  try {
    const matKhau = req.body?.matKhau;
    if (typeof matKhau !== 'string' || !matKhau) {
      return res.status(400).json({ message: 'Vui lòng nhập mật khẩu hiện tại để xác nhận' });
    }

    const nguoiDung = await prisma.nguoiDung.findUnique({ where: { id: req.user.id } });
    if (!nguoiDung) {
      return res.status(404).json({ message: 'Người dùng không tồn tại' });
    }

    const dung = await bcrypt.compare(matKhau, nguoiDung.matKhau);
    if (!dung) {
      return res.status(400).json({ message: 'Mật khẩu xác nhận không chính xác' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.nguoiDung.delete({ where: { id: req.user.id } });
    });

    return res.json({ message: 'Đã xóa vĩnh viễn tài khoản và dữ liệu của bạn.' });
  } catch (error) {
    logError('[auth]', error);
    return res.status(500).json({ message: 'Chưa xóa được tài khoản. Vui lòng thử lại.' });
  }
}

module.exports = { dangKy, dangNhap, xemHoSo, suaHoSo, doiMatKhau, doiEmail, quenMatKhau, datLaiMatKhau, xoaDuLieu, xoaTaiKhoan };
