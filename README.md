# Student Life Hub (LifeHub)

Ứng dụng web (hỗ trợ song ngữ Việt/Anh và chế độ ngoại tuyến qua Service Worker) giúp sinh viên quản lý tập trung **học tập & điểm số**, **thời khóa biểu & lịch thi**, **deadline & ngày lễ**, **tài chính cá nhân & ngân sách**, cùng **kho tài liệu ôn tập RAG / SM-2** và **trợ lý AI**.

Dự án được xây dựng phục vụ học phần **Đồ án Cơ sở 2**.

---

## 1. Tính năng chính

### Tổng quan hôm nay (`/dashboard`)
- Hiển thị lịch học trong ngày, deadline quá hạn và sắp đến hạn (theo múi giờ `Asia/Ho_Chi_Minh`), tổng thu/chi và hạn mức ngân sách tháng hiện tại.
- Thẻ hướng dẫn bắt đầu nhanh cho tài khoản mới và khung **Thêm nhanh** (`QuickEntry`) để ghi nhận nhanh khoản chi hoặc công việc kèm gợi ý phân loại.

### Học tập & Điểm số (`/mon-hoc`)
- Quản lý môn học theo từng học kỳ; hỗ trợ nhập điểm tổng kết theo **hệ 10**, **hệ 4** hoặc **điểm chữ** (`A+` đến `F`).
- Tính song song **GPA học kỳ** và **GPA tích lũy**, hỗ trợ chọn thang điểm chuẩn hoặc **bảng quy đổi tùy chỉnh 2 bậc** (`CustomGradeScaleModal`) và cảnh báo môn có nguy cơ.
- Nhập hàng loạt môn học và điểm từ tệp `CSV`/`XLSX`, đồng bộ môn từ Thời khóa biểu, **quét bảng điểm từ ảnh** và xuất bảng điểm ra tệp **PDF**.

### Thời khóa biểu & Lịch thi (`/lich-hoc`)
- Quản lý lịch học lặp hằng tuần (Thứ 2 – Chủ nhật theo học kỳ) với kiểm tra chống trùng giờ.
- Điều chỉnh lịch theo từng ngày cụ thể (`DieuChinhLich`: báo nghỉ, học bù, đổi phòng/giờ) mà không làm thay đổi lịch lặp gốc.
- Quản lý **lịch thi** (`ExamModal`), nhập lịch từ `CSV`/`XLSX` hoặc **nhận diện từ ảnh chụp** (OCR trực tiếp trên trình duyệt bằng Tesseract.js hoặc AI Vision qua Gemini khi bật AI), và xuất lịch chuẩn `.ics`.

### Quản lý Deadline (`/deadline`)
- Xem dưới dạng **danh sách** hoặc **lịch tháng**, gắn công việc với môn học, checklist bước con, 3 mức ưu tiên (`Thấp`, `Bình thường`, `Khẩn cấp`) và đường dẫn đề bài/nộp bài.
- Hỗ trợ trích xuất hạn chót từ ảnh chụp thông báo bài tập, hiển thị thông tin **ngày lễ Việt Nam** (`/api/holidays`), khôi phục hoặc tự động dọn deadline đã hoàn thành.

### Tài chính cá nhân & Ngân sách (`/tai-chinh`)
- Ghi nhận giao dịch thu/chi theo ngày, lọc/tìm kiếm/phân trang, lưu **mẫu giao dịch ghim nhanh** và quản lý **danh mục thu/chi tùy chỉnh** (hỗ trợ ẩn/xóa an toàn mà vẫn giữ dữ liệu lịch sử).
- Quét hóa đơn từ ảnh chụp (Tesseract.js / AI Vision), đặt hạn mức ngân sách theo danh mục từng tháng, xem biểu đồ xu hướng (`Recharts`), dự báo chi tiêu và xuất báo cáo **Excel** (`.xlsx`).

### Kho tài liệu & Ôn tập (`/tai-lieu`, `/tai-lieu/:docId`, `/on-tap`)
- Lưu trữ tài liệu `PDF`, `TXT`, `MD` hoặc văn bản dán trực tiếp (tối đa 20 tài liệu / 600.000 ký tự mỗi tài khoản, kèm tài liệu mặc định *Hướng dẫn LifeHub*).
- Tạo bộ **Flashcard & Quiz** bám sát trích dẫn trang/đoạn từ tài liệu, ôn tập ngắt quãng theo thuật toán **SM-2** và đồng bộ trạng thái ôn tập / mô hình phân loại cục bộ lên máy chủ (`/api/sync`).

### Trợ lý AI & Tiện ích khác
- **Chatbot LifeHub** (`/api/chatbot`): hỗ trợ hỏi đáp dữ liệu cá nhân theo từng học kỳ/tháng, hỏi đáp trên kho tài liệu RAG bằng Google Gemini (hoặc tra cứu dữ liệu trực tiếp khi chưa bật AI).
- **Trò chơi gọi tên ngẫu nhiên** (`/chon-ngau-nhien`), **Hồ sơ cá nhân** (`/ho-so`), **Chính sách** (`/chinh-sach`), **Quên/Đặt lại mật khẩu** qua email (SMTP hoặc Resend), **Góp ý** (`/api/feedback`), và **Cron Job** nhắc deadline (07:00) & cảnh báo vượt ngân sách (08:00 giờ VN).

---

## 2. Công nghệ sử dụng (Tech Stack)

| Thành phần | Công nghệ |
|---|---|
| **Frontend** | React 19, Vite 8, Tailwind CSS 3, React Router 7, Recharts 3, Framer Motion, Lucide React, Tesseract.js 7 (`eng`/`vie`), Service Worker |
| **Backend** | Node.js 24, Express 5, Prisma 7 (`@prisma/adapter-pg`), Zod, JWT, Helmet, `express-rate-limit`, `node-cron`, Nodemailer, PDFKit, `pdf-parse`, ExcelJS, Swagger UI |
| **Database** | PostgreSQL 16 |
| **AI & OCR** | Google Gemini API (tùy chọn), Tesseract.js OCR trên trình duyệt |
| **Testing & CI/CD** | Jest + Supertest, Node `node:test`, Playwright E2E, ESLint, Docker Compose, GitHub Actions, Render |

---

## 3. Cấu trúc thư mục

```text
Do_An_2_SLH/
├── back/                   # Express API, Prisma schema/migrations, cron jobs, tests
│   ├── prisma/             # schema.prisma và lịch sử migrations PostgreSQL
│   ├── scripts/            # seed-demo-user.cjs, setup-gmail.cjs, functional-audit.cjs
│   ├── src/
│   │   ├── cron/           # Nhắc deadline & cảnh báo ngân sách qua email
│   │   ├── docs/           # swagger.json (/api-docs)
│   │   ├── middlewares/    # Xác thực JWT, rate limit, validate Zod
│   │   ├── modules/        # auth, semester, academic, deadline, finance, thoikhoabieu,
│   │   │                   # thongbao, chatbot, rag, imports, feedback, sync, holidays
│   │   └── utils/          # Xử lý ngày VN, tiền tệ, thang điểm, email, validation
│   └── tests/              # unit/ và integration/
├── front/                  # Ứng dụng React + Vite
│   ├── e2e/                # Bộ kiểm thử Playwright E2E
│   ├── ocr/                # Vite plugin phục vụ tài nguyên Tesseract OCR
│   ├── pwa/                # Service Worker và plugin build PWA
│   ├── public/             # Tài nguyên tĩnh (offline fallback, favicon, theme-init)
│   ├── src/                # components, context, hooks, i18n, pages, services, utils
│   └── tests/              # Unit tests (node --test) & kiểm thử PWA/build
├── scripts/                # start-local.ps1, database-tools.cjs, render-build/start, check-online
├── .github/workflows/      # CI Pipeline (frontend-check & backend-check)
├── docker-compose.yml      # Chạy Postgres + Backend + Frontend Nginx
├── Mo_LifeHub.cmd          # Khởi động nhanh local trên Windows
├── Sao_Luu_CSDL.cmd        # Sao lưu nhanh PostgreSQL local
├── render.yaml             # Cấu hình triển khai Render Web Service
└── render-static.yaml      # Cấu hình triển khai Render Static Site
```

---

## 4. Cài đặt & Chạy dự án

### Yêu cầu môi trường
- **Node.js 24** (hoặc Node LTS mới) và **npm**
- **PostgreSQL 16** (cục bộ hoặc qua Docker)

### Cách 1: Chạy phát triển Local (Frontend + Backend riêng)

#### Bước 1: Thiết lập Backend & Cơ sở dữ liệu
```bash
cd back
npm install
```
Tạo tệp `back/.env` dựa trên `back/.env.example` (cấu hình `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL=http://localhost:5173`, và khóa Gemini/Email nếu dùng). Sau đó khởi tạo Prisma Client, chạy migration và bật server:
```bash
npx prisma generate
npx prisma migrate deploy
npm run dev
```
Backend mặc định chạy tại `http://localhost:5000` (health check: `/api/health`, tài liệu Swagger khi dev hoặc cấu hình `SWAGGER_USER`/`SWAGGER_PASSWORD`: `/api-docs`).

#### Bước 2: Thiết lập Frontend
Mở terminal mới:
```bash
cd front
npm install
npm run dev
```
Frontend chạy tại `http://localhost:5173`. Vite đã cấu hình proxy `/api` sang `http://127.0.0.1:5000`, nên không cần tạo `front/.env` khi chạy local (chỉ dùng `front/.env` khi deploy frontend/backend tách domain).

### Cách 2: Mở nhanh trên Windows (`Mo_LifeHub.cmd`)
Sau khi đã cài `node_modules`, cấu hình `back/.env` trỏ tới CSDL `student_life_hub` trên `localhost:5432` và chạy `npx prisma migrate deploy`:
- Nhấp đúp **`Mo_LifeHub.cmd`** để kiểm tra PostgreSQL, khởi chạy ngầm Backend (`127.0.0.1:5000`) + Frontend (`127.0.0.1:5173`) và mở trình duyệt.
- Nhấp đúp **`Sao_Luu_CSDL.cmd`** để tạo bản sao lưu PostgreSQL local vào `improvement-backups/database-backups/`.

### Cách 3: Chạy bằng Docker Compose
Cung cấp các biến môi trường bắt buộc (`POSTGRES_PASSWORD`, `JWT_SECRET`) rồi chạy:
```bash
docker compose up --build -d
```
- **Frontend (Nginx):** `http://localhost:3000`
- **Backend API:** `http://localhost:5000`
- **PostgreSQL:** `127.0.0.1:5432`

### Các biến môi trường quan trọng (`back/.env`)

| Biến | Mô tả |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL (`postgresql://user:pass@localhost:5432/student_life_hub`). |
| `JWT_SECRET` | Khóa ký JWT (bắt buộc ≥ 32 ký tự ngẫu nhiên khi `NODE_ENV=production`). |
| `FRONTEND_URL` | URL frontend cho CORS và liên kết email (mặc định local: `http://localhost:5173`). |
| `GEMINI_API_KEY` | Khóa Google Gemini API cho Chatbot AI, AI Vision OCR và tạo Quiz/Flashcard. |
| `GEMINI_MODEL` | Model Gemini sử dụng (mặc định trong `.env.example`: `gemini-3.5-flash-lite`). |
| `CHATBOT_AI_ENABLED` | Đặt `true` để bật gọi Gemini API; đặt `false` nếu chỉ chạy chế độ tra cứu cục bộ. |
| `EMAIL_PROVIDER` | `smtp` (dùng `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`), `resend` (`RESEND_API_KEY`), hoặc `disabled`/`mock`. |
| `ENABLE_CRON_JOBS` | Đặt `true` để bật cron nhắc deadline (07:00) và cảnh báo ngân sách (08:00 giờ VN). |
| `SWAGGER_USER`, `SWAGGER_PASSWORD` | Bảo vệ `/api-docs` bằng HTTP Basic Auth. |

---

## 5. Kiểm thử & Dữ liệu mẫu

### Kiểm thử Frontend (Lint, Unit Tests, PWA & Build)
```bash
cd front
npm run lint
npm test
npm run test:pwa
```

### Kiểm thử đơn vị Backend (không cần DB test)
```bash
cd back
npx jest tests/unit --runInBand
```

### Kiểm thử tích hợp Backend & E2E Playwright
Để bảo vệ dữ liệu thật, `back/tests/isolated-environment.js` và `front/playwright.config.js` **bắt buộc** `DATABASE_URL` trỏ tới PostgreSQL local có tên CSDL kết thúc bằng `_test` (ví dụ `student_life_hub_test`):
```powershell
$env:DATABASE_URL="postgresql://postgres:mat_khau@127.0.0.1:5432/student_life_hub_test?schema=public"

cd back
npx prisma migrate deploy
npm test

cd ..\front
npm run test:e2e
```

### Nạp dữ liệu mẫu trên CSDL thử nghiệm (`_test`)
Sau khi đăng ký một tài khoản trống trên CSDL `_test`, có thể nạp sẵn dữ liệu mẫu (học kỳ, môn học, thời khóa biểu, deadline, thu/chi, ngân sách, tài liệu RAG và thẻ SM-2):
```powershell
$env:DATABASE_URL="postgresql://postgres:mat_khau@127.0.0.1:5432/student_life_hub_test?schema=public"
cd back
node scripts/seed-demo-user.cjs email_tai_khoan_demo@example.com
```
