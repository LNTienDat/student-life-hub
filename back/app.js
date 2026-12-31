const { logError } = require('./src/utils/logError');
const express = require('express');
const crypto = require('node:crypto');
const cors = require('cors');
const { corsOrigins } = require('./src/corsOrigins');
const helmet = require('helmet');
const { createApiLimiter, createHealthLimiter } = require('./src/middlewares/apiRateLimit');
const compression = require('compression');
require('dotenv').config();
const { deploymentConfig } = require('./src/deployment');
const deployment = deploymentConfig(process.env);
if (!process.env.FRONTEND_URL) process.env.FRONTEND_URL = deployment.frontendUrl;
const path = require('path');
const { mountFrontend } = require('./src/serveFrontend');

const authRoutes = require('./src/modules/auth/auth.routes');
const academicRoutes = require('./src/modules/academic/academic.routes');
const deadlineRoutes = require('./src/modules/deadline/deadline.routes');
const financeRoutes = require('./src/modules/finance/finance.routes');
const thoiKhoaBieuRoutes = require('./src/modules/thoikhoabieu/thoikhoabieu.routes');
const thongBaoRoutes = require('./src/modules/thongbao/thongbao.routes');
const chatbotRoutes = require('./src/modules/chatbot/chatbot.routes');
const { cauHinhAI } = require('./src/modules/chatbot/gemini.service');
const { khoiDongCronJobs } = require('./src/cron/thongBao.cron');
const prisma = require('./src/prismaClient');

const swaggerUi = require('swagger-ui-express');
const swaggerDoc = require('./src/docs/swagger.json');


const app = express();
// Never retain private API responses in browser/shared HTTP caches.
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Chỉ tin header X-Forwarded-For khi THẬT SỰ chạy sau 1 lớp reverse proxy
if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// Đặt các HTTP header bảo mật cơ bản
app.use(helmet({ contentSecurityPolicy: { directives: {
  scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
  workerSrc: ["'self'"],
  imgSrc: ["'self'", "data:", "blob:"],
} } }));

// Chỉ cho phép đúng domain frontend gọi API
app.use(
  cors({
    origin: corsOrigins(process.env),
    credentials: true,
  })
);

app.use(compression());
app.use('/api/tai-lieu', express.json({ limit: '6mb' }));
app.use('/api/imports', express.json({ limit: '4mb' }));
app.use(express.json({ limit: '500kb' }));

// Screen data and health probes have independent quotas. Auth/AI keep stricter route limits.
app.use('/api', createApiLimiter());

app.get('/api/version', (req, res) => res.json(require('../scripts/release-info.cjs').releaseInfo()));

// Health check endpoint phục vụ Docker / Render / UptimeRobot
app.get('/api/health', createHealthLimiter(), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await prisma.$queryRaw`SELECT 1`;
    const health = { status: 'ok', chatbotRevision: 'project-chat-v2', uptime: Math.round(process.uptime()), timestamp: new Date().toISOString() };
    if (process.env.NODE_ENV === 'development' && process.env.RENDER !== 'true') {
      health.aiEnabled = cauHinhAI().sanSang;
      health.cronEnabled = deployment.enableCron;
    }
    res.json(health);
  } catch (error) {
    res.status(503).json({ message: 'Database connection failed' });
  }
});

if (!deployment.serveFrontend) {
  app.get('/', (req, res) => res.send('Backend đang chạy ngon lành!'));
}

function safeEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Middleware xác thực bảo vệ Swagger UI khi có cấu hình biến môi trường
function swaggerAuthMiddleware(req, res, next) {
  const user = process.env.SWAGGER_USER;
  const pass = process.env.SWAGGER_PASSWORD;
  if (!user || !pass) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(404).json({ message: 'Not found' });
    }
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Basic ')) {
    res.set('WWW-Authenticate', 'Basic realm="LifeHub API Documentation"');
    return res.status(401).send('Yêu cầu xác thực tài khoản để xem API Documentation.');
  }

  const credentials = Buffer.from(authHeader.slice(6), 'base64').toString('utf8');
  const sep = credentials.indexOf(':');
  if (sep !== -1) {
    const inputUser = credentials.slice(0, sep);
    const inputPass = credentials.slice(sep + 1);
    const userOk = safeEqual(inputUser, user);
    const passOk = safeEqual(inputPass, pass);
    if (userOk && passOk) {
      return next();
    }
  }

  res.set('WWW-Authenticate', 'Basic realm="LifeHub API Documentation"');
  return res.status(401).send('Sai thông tin đăng nhập.');
}

// Swagger UI - Tài liệu API tương tác (hỗ trợ bảo mật qua SWAGGER_USER & SWAGGER_PASSWORD)
app.use('/api-docs', swaggerAuthMiddleware, swaggerUi.serve, swaggerUi.setup(swaggerDoc));

app.use('/api/auth', authRoutes);
app.use('/api/hoc-ky', require('./src/modules/semester/semester.routes'));
app.use('/api/academic', academicRoutes);
app.use('/api/deadline', deadlineRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/thoi-khoa-bieu', thoiKhoaBieuRoutes);
app.use('/api/thong-bao', thongBaoRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/tai-lieu', require('./src/modules/rag/rag.routes'));
app.use('/api/imports', require('./src/modules/imports/import.routes'));
app.use('/api/feedback', require('./src/modules/feedback/feedback.routes'));
app.use('/api/sync', require('./src/modules/sync/sync.routes'));
app.use('/api/holidays', require('./src/modules/holidays/holidays.routes'));

// 404 handler cho các route API không tồn tại
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: 'Đường dẫn không tồn tại' });
  }
  next();
});

// Middleware xử lý lỗi tập trung
if (deployment.serveFrontend) mountFrontend(app, path.resolve(__dirname, '../front/dist'));

// Missing static files must be a real 404, never an HTML response for a service worker.
app.use((req, res) => res.status(404).json({ message: 'Đường dẫn không tồn tại' }));

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Tệp hoặc nội dung gửi lên quá lớn.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Dữ liệu gửi lên không hợp lệ.' });
  logError('Lỗi chưa xử lý:', err);
  res.status(500).json({ message: 'Đã có lỗi xảy ra ở server' });
});

let server;
if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.PORT || 5000;
  server = app.listen(PORT, () => {
    console.log(`Server đang chạy tại http://localhost:${PORT}`);
    if (deployment.enableCron) khoiDongCronJobs();
  });
}

// Đóng tắt êm (graceful shutdown) — khi hosting/Docker gửi tín hiệu dừng
// (VD: trước khi deploy bản mới), dừng nhận request mới, để request đang
// dở hoàn tất, rồi mới đóng kết nối database sạch sẽ. Không có bước này,
// process có thể bị ngắt đột ngột giữa chừng 1 request hoặc để lại kết nối
// DB không đóng đúng cách.
function tatEm(tinHieu) {
  console.log(`[Shutdown] Nhận tín hiệu ${tinHieu}, đang đóng server êm...`);
  if (server) {
    server.close(async () => {
      try {
        await prisma.$disconnect();
        console.log('[Shutdown] Đã đóng server và ngắt kết nối database.');
      } catch (err) {
        logError('[Shutdown] Lỗi khi ngắt kết nối database:', err);
      } finally {
        process.exit(0);
      }
    });
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => tatEm('SIGTERM'));
process.on('SIGINT', () => tatEm('SIGINT'));

// Lớp bảo vệ cuối cùng ở cấp process — khác với middleware lỗi Express ở
// trên (chỉ bắt lỗi xảy ra trong vòng đời request/response), 2 handler này
// bắt lỗi xảy ra NGOÀI luồng HTTP (VD: lỗi sâu bên trong thư viện bên thứ 3
// như Prisma/nodemailer/node-cron). Node hiện đại (v15+) mặc định CRASH
// toàn bộ process với bất kỳ unhandledRejection nào — nếu không bắt, cả
// server sập hoàn toàn dù lỗi chỉ liên quan 1 tác vụ nhỏ.
process.on('unhandledRejection', (reason) => {
  logError('[Process] Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  logError('[Process] Uncaught Exception:', err);
  // uncaughtException để lại process ở trạng thái không rõ ràng — thoát có
  // kiểm soát để trình quản lý tiến trình (PM2, Docker, hosting...) tự khởi
  // động lại sạch, thay vì tiếp tục chạy ngầm ở trạng thái có thể đã hỏng.
  process.exit(1);
});

module.exports = app;
