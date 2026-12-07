# Báo Cáo Kiểm Toán Mã Nguồn (Code Audit Report) — Student Life Hub (`Do_An_2_SLH`)

Báo cáo này tổng hợp kết quả kiểm toán chỉ-đọc (read-only) trên toàn bộ mã nguồn dự án **Student Life Hub** (`back/`, `front/src/`, `scripts/` và cấu hình triển khai), tập trung vào 3 nhóm vấn đề:
1. **Logic & Async**: Lỗi logic nghiệp vụ, race condition, xử lý bất đồng bộ, ranh giới múi giờ/ngày, tính toán tài chính/GPA/SM-2.
2. **Security & Secrets**: Lộ bí mật/mật khẩu mặc định, xác thực/phân quyền, cấu hình production, HTTP headers, rate-limiting và rò rỉ thông tin lỗi.
3. **UI & Empty Data Edge Cases**: Lỗi giao diện và crash runtime khi dữ liệu rỗng, `null`, `undefined`, sai định dạng, lỗi ngày tháng, responsive và khả năng tiếp cận (accessibility).

---

## 1. Bảng Tóm Tắt Điều Hành (Executive Summary)

| Mức độ (Severity) | Logic & Async | Security & Secrets | UI & Empty Data Edge Cases | Tổng cộng |
| :--- | :---: | :---: | :---: | :---: |
| **Critical** | 0 | 0 | 0 | **0** |
| **High** | 1 | 1 | 6 | **8** |
| **Medium** | 4 | 3 | 6 | **13** |
| **Low** | 2 | 3 | 3 | **8** |
| **Tổng cộng** | **7** | **7** | **15** | **29** |

> **Ghi chú các khu vực đã kiểm tra an toàn:** Không phát hiện API key thật bị hardcode trong các tệp được theo dõi; các truy vấn raw SQL sử dụng Prisma `$queryRaw` tagged template có tham số hóa; worker PDF (`pdf.worker.js`) được cô lập; kiểm tra quyền sở hữu `idNguoiDung` được thực hiện nhất quán ở các module; validation tệp tải lên (magic-byte, chống zip-bomb) được triển khai tốt; không phát hiện sink `innerHTML`/`dangerouslySetInnerHTML`.

---

## 2. Mức độ Critical (Nghiêm trọng)

*Không phát hiện vấn đề nào ở mức độ Critical.*

---

## 3. Mức độ High (Cao)

### [H-01] `[Logic & Async]` Race condition (TOCTOU) và lỗi Prisma `P2002` chưa xử lý trong `thamGiaNhom`
- **Vị trí:** `back/src/modules/nhom/nhom.controller.js` (dòng 89–121)
- **Nguyên nhân gốc rễ:** Hàm `thamGiaNhom` đọc thông tin `nhom` kèm `thanhViens`, kiểm tra `daThamGia` (dòng 100) và giới hạn thành viên `nhom.thanhViens.length >= NHOM.MAX_MEMBERS_PER_GROUP` (dòng 105) bên ngoài transaction hoặc row lock, sau đó mới gọi `prisma.thanhVienNhom.create(...)` (dòng 109–115).
- **Tác động:** Hai yêu cầu tham gia đồng thời khi nhóm đang ở mức `MAX_MEMBERS_PER_GROUP - 1` có thể cùng vượt qua bước kiểm tra và làm vượt giới hạn thành viên; thao tác gửi đúp (double-submit) của cùng một người dùng sẽ gây lỗi ràng buộc duy nhất `P2002` và trả về HTTP 500 thay vì 400/409.
- **Khuyến nghị khắc phục:** Bọc bước kiểm tra sĩ số và `create` vào `serializable(prisma, async tx => { ... })` kèm khóa dòng `SELECT id FROM "NhomHocTap" WHERE id = ... FOR UPDATE`, đồng thời ánh xạ mã lỗi `P2002` sang HTTP 400/409.

---

### [H-02] `[Security & Secrets]` Hardcode `JWT_SECRET` và mật khẩu PostgreSQL mặc định yếu trong `docker-compose.yml`
- **Vị trí:** `docker-compose.yml` (dòng 11, 14, 32–33, 35); liên quan `back/src/deployment.js` (dòng 4–7)
- **Bằng chứng:** `docker-compose.yml` đặt cứng `POSTGRES_PASSWORD: postgrespassword`, `DATABASE_URL: postgresql://postgres:postgrespassword@postgres:5432/student_life_hub?schema=public`, `JWT_SECRET: slh_production_super_secret_jwt_key_2026` cùng `NODE_ENV: production`, đồng thời mở cổng `5432:5432` ra host. Do `SERVE_FRONTEND` không phải `'true'`, `deployment.js` bỏ qua bước kiểm tra độ mạnh/danh sách chặn của `JWT_SECRET`.
- **Rủi ro:** Bất kỳ ai đọc được repository đều biết `JWT_SECRET` mặc định của bản Docker (có thể giả mạo token cho bất kỳ user ID nào nếu biết/đoán được `matKhauDoiLuc`) và biết mật khẩu DB trên cổng 5432 đang mở.
- **Khuyến nghị khắc phục:** Yêu cầu truyền `${JWT_SECRET:?}` và `${POSTGRES_PASSWORD:?}` qua biến môi trường/secrets trong `docker-compose.yml`, ràng buộc Postgres vào `127.0.0.1` hoặc bỏ ánh xạ cổng host, và kích hoạt kiểm tra `JWT_SECRET` trong `deployment.js` cho mọi môi trường `NODE_ENV === 'production'`.

---

### [H-03] `[UI & Empty Data Edge Cases]` Crash trang Tài chính khi `period` bị sai định dạng hoặc rỗng
- **Vị trí:** `front/src/pages/TaiChinh.jsx` (dòng 34–35), `front/src/pages/taichinh/financeUtils.js` (dòng 19–22)
- **Điều kiện kích hoạt:** Giá trị `period` lấy từ `useSessionDraft('finance-period', ...)` bị rỗng, `null`, hoặc không khớp định dạng `YYYY-MM`, khiến `readFinancePeriod(period)` trả về `null`.
- **Tác động:** Lệnh `const { thang, nam } = readFinancePeriod(period)` ném lỗi `TypeError` và làm sập toàn bộ trang `TaiChinh`.
- **Khuyến nghị khắc phục:** Dùng giá trị dự phòng an toàn: `readFinancePeriod(period) || readFinancePeriod(localDateInput().slice(0, 7))`.

---

### [H-04] `[UI & Empty Data Edge Cases]` Crash Chatbot khi `res.data.traLoi` là `null` hoặc không phải chuỗi
- **Vị trí:** `front/src/components/Chatbot.jsx` (dòng 48–55, 348)
- **Điều kiện kích hoạt:** API trả về `traLoi` có giá trị `null` hoặc `undefined` và được truyền vào `renderMarkdown(tin.noiDung)`.
- **Tác động:** Hàm `text.split('\n')` ném lỗi `TypeError`, làm sập component `Chatbot` và cả `Layout` bao quanh.
- **Khuyến nghị khắc phục:** Thêm kiểm tra đầu vào trong `renderMarkdown`: `if (typeof text !== 'string' || !text) return null;`.

---

### [H-05] `[UI & Empty Data Edge Cases]` Crash trang Chi tiết nhóm khi thiếu các mảng dữ liệu lồng nhau
- **Vị trí:** `front/src/pages/ChiTietNhom.jsx` (dòng 312, 325–331)
- **Điều kiện kích hoạt:** `nhom.deadlineNhoms`, `dl.tienDos`, hoặc `nhom.thanhViens` có giá trị `undefined`/`null` (biểu thức `nhom.deadlineNhoms?.length === 0` trả về `false` khi `undefined`, khiến code đi tiếp xuống nhánh `.map()`).
- **Tác động:** Ném lỗi `TypeError` khi gọi `.map()`, `.find()`, `.filter()`, hoặc `.length`.
- **Khuyến nghị khắc phục:** Kiểm tra `!(nhom.deadlineNhoms?.length)` cho trạng thái trống và đặt giá trị mặc định `(dl.tienDos || [])`, `(nhom.thanhViens || [])`.

---

### [H-06] `[UI & Empty Data Edge Cases]` Crash trang Tài liệu khi `huongDan` là `null` hoặc thiếu `taiLieus`/`gioiHan`
- **Vị trí:** `front/src/pages/TaiLieu.jsx` (dòng 101, 152, 154–155)
- **Điều kiện kích hoạt:** `data.huongDan` là `null`/`undefined` hoặc phản hồi thiếu `data.taiLieus` / `data.gioiHan`.
- **Tác động:** Mảng `documents` chứa phần tử `null` (gây crash khi truy cập `doc.id`), hoặc `...data.taiLieus` / `data.gioiHan.kyTuDaDung.toLocaleString(...)` ném lỗi `TypeError`.
- **Khuyến nghị khắc phục:** Dùng `[data.huongDan, ...(data.taiLieus || [])].filter(Boolean)` và sử dụng optional chaining kèm `?? 0` cho `data.gioiHan`.

---

### [H-07] `[UI & Empty Data Edge Cases]` Crash Dashboard Today khi giờ học bị `null` hoặc `classes` là `null`
- **Vị trí:** `front/src/pages/dashboard/todayUtils.js` (dòng 8–18), `front/src/pages/dashboard/DashboardToday.jsx` (dòng 60)
- **Điều kiện kích hoạt:** Một mục thời khóa biểu có `gioBatDau` hoặc `gioKetThuc` là `null`/`undefined` (hoặc `classes` là `null`).
- **Tác động:** `a.gioBatDau.localeCompare(...)` hoặc `time.split(':')` ném lỗi `TypeError`, làm sập `DashboardToday` và trang `Dashboard`.
- **Khuyến nghị khắc phục:** Bảo vệ `(classes || [])`, dùng `(a.gioBatDau || '').localeCompare(b.gioBatDau || '')`, và trả về `0` trong `toMinutes` nếu `!time || typeof time !== 'string'`.

---

### [H-08] `[UI & Empty Data Edge Cases]` Crash hàm băm màu Thời khóa biểu khi `tenMon` là `null`
- **Vị trí:** `front/src/pages/thoikhoabieu/timetableUtils.js` (dòng 21–27)
- **Điều kiện kích hoạt:** `bh.tenMon` có giá trị `null` (tham số mặc định `tenMon = ''` chỉ bắt `undefined`, không bắt `null`).
- **Tác động:** Truy cập `tenMon.length` ném lỗi `TypeError`, làm sập `TimetableGrid` / `TimetableMobile`.
- **Khuyến nghị khắc phục:** Ép kiểu an toàn `const str = String(tenMon || '');` trước khi lặp.

---

## 4. Mức độ Medium (Trung bình)

### [M-01] `[Logic & Async]` Hồi sinh thẻ flashcard đã xóa offline khi đồng bộ SM-2 (`mergeStudyDecks`)
- **Vị trí:** `front/src/services/studyDeckService.js` (dòng 170–193, 257–302); liên quan `front/src/services/aiSyncService.js`
- **Nguyên nhân gốc rễ:** `deleteDeckCard` và `clearDocumentDeck` xóa thẻ trực tiếp khỏi `localStorage` mà không lưu dấu vết xóa (deletion tombstone). Nếu người dùng xóa thẻ khi đang offline (lúc `pushStudyDeck` thất bại âm thầm), hàm `mergeStudyDecks` (dòng 297–302) coi mọi thẻ có trong `remoteMap` nhưng thiếu ở `localMap` là thẻ mới từ server và khôi phục lại.
- **Tác động:** Các thẻ flashcard đã xóa bị hiện lại sau khi có mạng hoặc tải lại trang.
- **Khuyến nghị khắc phục:** Lưu danh sách tombstone nhẹ (`id` + `deletedAt`) trong deck và so sánh `deletedAt` với `lastReviewedAt`/`createdAt` khi chạy `mergeStudyDecks`.

---

### [M-02] `[Logic & Async]` Lệch múi giờ và ranh giới ngày/tháng giữa thiết bị/server và `Asia/Ho_Chi_Minh`
- **Vị trí:**
  - `front/src/pages/deadline/deadlineDate.js` (dòng 4–19: `deadlineToISO`, `deadlineHasTime`, `deadlineInputValue`)
  - `front/src/pages/dashboard/todayUtils.js` (dòng 1–3, 21–44: `localDayKey`, `getUrgentDeadlines`, `getDailyBudget`)
  - `back/src/modules/finance/finance.service.js` (dòng 85–107: `tinhXuHuongService`)
- **Nguyên nhân gốc rễ:** Các hàm trên dùng phương thức `Date` theo giờ local của trình duyệt/server thay vì chuẩn hóa về `Asia/Ho_Chi_Minh` (`+07:00`), trong khi `back/src/utils/date.util.js` (`parseVietnamDate`, dòng 25–26) và `getDeadlineAlert` (`todayUtils.js`, dòng 46–61) dùng `Asia/Ho_Chi_Minh`. Tương tự, `tinhXuHuongService` dùng `getMonth()`/`getFullYear()` theo giờ server (ví dụ UTC trên Render).
- **Tác động:** Khi trình duyệt hoặc server không chạy ở múi giờ `+07:00`, deadline chỉ có ngày (`00:00:00+07:00`) có thể bị phân loại sai ở `deadlineHasTime`, và giao dịch/deadline quanh nửa đêm bị lệch sang ngày/tháng khác.
- **Khuyến nghị khắc phục:** Chuẩn hóa toàn bộ phép tính ranh giới ngày/tháng trong các helper này sang `Asia/Ho_Chi_Minh` (`+07:00` / `vietnamParts`).

---

### [M-03] `[Logic & Async]` `solveTargetGpaPath` bỏ qua điểm thành phần đã có và lỗi fallback `targetGpa4 = 0`
- **Vị trí:** `front/src/utils/gpaSimulator.js` (dòng 127, 135–141)
- **Nguyên nhân gốc rễ:** Dòng 127 dùng `Number(targetGpa4) || 3.2`, vô tình thay thế giá trị `0` bằng `3.2`. Dòng 135–141 chỉ tính các môn có `real.totalWeight >= 100` vào điểm cố định, đẩy toàn bộ số tín chỉ của các môn đã có điểm thành phần (`0 < totalWeight < 100`) vào `remainingCredits` và bỏ qua điểm đã ghi nhận (khác với `simulateWhatIfGpa` ở dòng 36–54).
- **Tác động:** Kết quả gợi ý lộ trình đạt GPA mục tiêu không phản ánh các điểm giữa kỳ/thành phần đã có.
- **Khuyến nghị khắc phục:** Dùng `Number.isFinite(Number(targetGpa4))` thay cho `|| 3.2`, và tính phần trọng số đã khóa (`real.totalWeight / 100`) vào `fixedPoints4` / `remainingCredits`.

---

### [M-04] `[Logic & Async]` Cửa sổ race condition khi gửi đúp (double-submit) trong `AgentActionCard.jsx`
- **Vị trí:** `front/src/components/AgentActionCard.jsx` (dòng 94–110)
- **Nguyên nhân gốc rễ:** `handleExecute` kiểm tra state React `if (status !== 'pending') return;` trước khi gọi `setStatus('executing')`. Khi bấm đúp nhanh hoặc nhấn Enter liên tiếp trước khi React re-render, cả hai lần gọi đều thấy `status === 'pending'` và gửi API trùng lặp.
- **Tác động:** Có thể tạo trùng giao dịch, deadline hoặc lịch học.
- **Khuyến nghị khắc phục:** Bảo vệ `handleExecute` bằng khóa đồng bộ `useRef` (`executingRef.current`).

---

### [M-05] `[Security & Secrets]` Swagger UI (`/api-docs`) mở công khai khi chưa cấu hình `SWAGGER_USER`/`SWAGGER_PASSWORD`
- **Vị trí:** `back/app.js` (dòng 86–89, 114)
- **Bằng chứng:** `swaggerAuthMiddleware` gọi `next()` nếu thiếu `SWAGGER_USER` hoặc `SWAGGER_PASSWORD`; cả `render.yaml` và `docker-compose.yml` đều không thiết lập hai biến này.
- **Rủi ro:** Lộ toàn bộ schema API và danh sách endpoint trên môi trường production cho người dùng chưa xác thực.
- **Khuyến nghị khắc phục:** Tắt `/api-docs` (hoặc trả về 404/403) khi `NODE_ENV === 'production'` nếu chưa cấu hình đủ cả `SWAGGER_USER` và `SWAGGER_PASSWORD`.

---

### [M-06] `[Security & Secrets]` Các kiểm tra an toàn Production trong `deployment.js` bị bỏ qua khi `SERVE_FRONTEND !== 'true'`
- **Vị trí:** `back/src/deployment.js` (dòng 4–14)
- **Bằng chứng:** Các kiểm tra độ mạnh `JWT_SECRET`, `DATABASE_URL` không trỏ localhost, và `FRONTEND_URL` dùng HTTPS chỉ chạy bên trong điều kiện `if (env.NODE_ENV === 'production' && serveFrontend)`.
- **Rủi ro:** Các bản triển khai API độc lập (như đi kèm `render-static.yaml` hoặc Docker Nginx) khởi động ở chế độ production mà không kiểm tra `JWT_SECRET` hay `DATABASE_URL`.
- **Khuyến nghị khắc phục:** Bắt buộc chạy kiểm tra `JWT_SECRET` và `DATABASE_URL` cho mọi trường hợp `env.NODE_ENV === 'production'`.

---

### [M-07] `[Security & Secrets]` Thiếu các HTTP Security Headers trong cấu hình Docker Nginx
- **Vị trí:** `front/nginx.conf` (dòng 1–69)
- **Bằng chứng:** Khác với `render-static.yaml` (dòng 21–33) và `vercel.json` (dòng 35–40), `front/nginx.conf` thiếu `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` và `Content-Security-Policy`.
- **Rủi ro:** Giảm lớp phòng vệ chiều sâu chống clickjacking, MIME sniffing và XSS khi triển khai bằng Docker.
- **Khuyến nghị khắc phục:** Bổ sung các security headers tương ứng vào `front/nginx.conf` đồng bộ với `render-static.yaml`.

---

### [M-08] `[UI & Empty Data Edge Cases]` Lỗi `RangeError: Invalid time value` trong `localDateInput` của Tài chính
- **Vị trí:** `front/src/pages/taichinh/financeUtils.js` (dòng 14–18, 37), `front/src/pages/TaiChinh.jsx` (dòng 162)
- **Điều kiện kích hoạt:** `localDateInput(new Date(gd.ngayGiaoDich))` được gọi khi `ngayGiaoDich` là `null`, `undefined` hoặc chuỗi ngày lỗi. `Intl.DateTimeFormat.prototype.formatToParts(invalidDate)` ném `RangeError`.
- **Tác động:** Làm hỏng bộ lọc giao dịch theo ngày/tuần trong `TaiChinh` và gây lỗi khi mở sửa giao dịch có ngày không hợp lệ.
- **Khuyến nghị khắc phục:** Trả về `''` trong `localDateInput` nếu `!(date instanceof Date) || Number.isNaN(date.getTime())`.

---

### [M-09] `[UI & Empty Data Edge Cases]` Lỗi `RangeError: Invalid time value` khi sửa deadline có `hanChot` không hợp lệ
- **Vị trí:** `front/src/pages/deadline/deadlineDate.js` (dòng 16–20), `front/src/pages/Deadline.jsx` (dòng 137)
- **Điều kiện kích hoạt:** `deadlineInputValue(value)` gọi `.toISOString()` trên `new Date(value)` mà không kiểm tra `Number.isFinite(date.getTime())`.
- **Tác động:** Ném `RangeError` khi mở form sửa một deadline có `hanChot` bị `null`/lỗi.
- **Khuyến nghị khắc phục:** Trả về `''` khi `!value || !Number.isFinite(date.getTime())`.

---

### [M-10] `[UI & Empty Data Edge Cases]` Hiển thị `"Invalid Date"` hoặc mốc `01/01/1970` trong `TransactionTable`
- **Vị trí:** `front/src/pages/taichinh/TransactionTable.jsx` (dòng 41, 66, 204)
- **Điều kiện kích hoạt:** `new Date(gd.ngayGiaoDich).toLocaleDateString(...)` được gọi trực tiếp mà không kiểm tra tính hợp lệ của ngày.
- **Tác động:** Hiển thị `"Invalid Date"` (với `undefined`/chuỗi lỗi) hoặc `01/01/1970` (với `null`).
- **Khuyến nghị khắc phục:** Dùng `dinhDangNgay` từ `utils/formatters.js` hoặc kiểm tra `isNaN(d.getTime())` để hiển thị `'—'`.

---

### [M-11] `[UI & Empty Data Edge Cases]` Crash panel Thông báo khi `item.tieuDe` bị thiếu (`null`/`undefined`)
- **Vị trí:** `front/src/components/Layout.jsx` (dòng 131)
- **Điều kiện kích hoạt:** Một mục thông báo có `tieuDe` là `null` hoặc `undefined`.
- **Tác động:** `item.tieuDe.replace(...)` hoặc `title.length` ném `TypeError` khi mở chuông thông báo.
- **Khuyến nghị khắc phục:** Ép kiểu an toàn `const rawTitle = String(item.tieuDe || '');`.

---

### [M-12] `[UI & Empty Data Edge Cases]` Thiếu trạng thái lỗi bền vững (kèm nút thử lại) trên trang `NhomHocTap`
- **Vị trí:** `front/src/pages/NhomHocTap.jsx` (dòng 40–47, 141)
- **Điều kiện kích hoạt:** `nhomService.layDanhSachNhom()` thất bại ở lần tải đầu tiên.
- **Tác động:** Chỉ hiện toast thoáng qua, sau đó trang hiển thị nhầm trạng thái rỗng `"Chưa tham gia nhóm nào"` mà không có nút tải lại.
- **Khuyến nghị khắc phục:** Thêm state `loadError` và render `<DataLoadError message={loadError} onRetry={taiDanhSachNhom} />`.

---

### [M-13] `[UI & Empty Data Edge Cases]` Tràn lưới ngang trên màn hình mobile hẹp tại `DeadlineCalendarView`
- **Vị trí:** `front/src/pages/deadline/DeadlineCalendarView.jsx` (dòng 70–86)
- **Điều kiện kích hoạt:** Các ô ngày (`<button>`) trong lưới 7 cột thiếu `min-w-0 overflow-hidden`.
- **Tác động:** Tiêu đề hoặc nhãn dài không xuống dòng trên màn hình hẹp (`< 375px`) có thể đẩy cột rộng hơn `1/7` và gây tràn ngang.
- **Khuyến nghị khắc phục:** Thêm `min-w-0 overflow-hidden` cho thẻ `<button>` của từng ô ngày.

---

## 5. Mức độ Low (Thấp)

### [L-01] `[Logic & Async]` Thang điểm mặc định không nhất quán giữa `'5_level'` và `'8_level'`
- **Vị trí:** `back/src/utils/grade.util.js` (dòng 69, 77), `back/src/modules/academic/academic.controller.js` (dòng 183, 258 vs 279), `back/src/modules/chatbot/chatbot.service.js` (dòng 120), `front/src/utils/gradeScale.js` (dòng 54, 72, 94, 149)
- **Nguyên nhân & Tác động:** `quyDoiHe4`, `tinhGPA`, `gpaTheoKy` và `chatbot.service.js` mặc định dùng `'5_level'`, trong khi `quyDoiDiemChu`, `xuatBangDiemPDF`, `gradeScale.js` và `gpaSimulator.js` mặc định dùng `'8_level'`. Điểm GPA mặc định từ API/chatbot có thể lệch so với bản xuất PDF và giao diện frontend ở các mức `B+`/`C+`/`D+`.
- **Khuyến nghị khắc phục:** Thống nhất giá trị mặc định `scaleId` thành `'8_level'`.

---

### [L-02] `[Logic & Async]` Tham số `:id` trên route chưa kiểm tra số nguyên dương an toàn trước khi gọi Prisma
- **Vị trí:** `back/src/modules/finance/finance.controller.js` (dòng 155, 194, 444), `back/src/modules/academic/academic.controller.js` (dòng 80, 102, 135, 153, 208), `back/src/modules/deadline/deadline.controller.js` (dòng 103, 125, 139), `back/src/modules/thoikhoabieu/thoikhoabieu.controller.js` (dòng 74, 105), `back/src/modules/rag/document.service.js` (dòng 98, 103)
- **Nguyên nhân & Tác động:** `parseInt(id)` / `Number(req.params.id)` khi nhận tham số không phải số sẽ thành `NaN`, khiến Prisma ném lỗi validation chưa được bắt (trả HTTP 500 thay vì 400).
- **Khuyến nghị khắc phục:** Kiểm tra `Number.isSafeInteger(id) && id > 0` cho `:id` trước khi truy vấn Prisma.

---

### [L-03] `[Security & Secrets]` Endpoint tham gia nhóm (`POST /api/nhom/tham-gia`) thiếu rate limiter riêng
- **Vị trí:** `back/src/modules/nhom/nhom.routes.js` (dòng 13), `back/src/modules/nhom/nhom.controller.js` (dòng 80–122)
- **Bằng chứng & Rủi ro:** Route này chỉ dùng global limiter `/api` (1200 req/15 phút ở prod, 3000 ở dev), cho phép thử tự động tần suất cao đối với mã mời nhóm 6 ký tự.
- **Khuyến nghị khắc phục:** Gắn rate limiter riêng (ví dụ 10–15 req/15 phút) cho `/tham-gia`.

---

### [L-04] `[Security & Secrets]` Trả về `error.message` thô trong HTTP 500 tại các endpoint test-cron thông báo
- **Vị trí:** `back/src/modules/thongbao/thongbao.controller.js` (dòng 93, 110)
- **Bằng chứng & Rủi ro:** `res.status(500).json({ message: 'Lỗi khi chạy gửi email: ' + (error.message || 'Lỗi server') })` làm lộ chi tiết lỗi nội bộ cho người gọi API đã đăng nhập.
- **Khuyến nghị khắc phục:** Trả về thông báo lỗi chung và chỉ ghi log chi tiết ở server.

---

### [L-05] `[Security & Secrets]` JWT lưu trong `localStorage` và không bị vô hiệu hóa khi đổi email
- **Vị trí:** `front/src/services/apiClient.js` (dòng 19), `front/src/services/session.js` (dòng 3), `back/src/modules/auth/auth.controller.js` (dòng 181–228)
- **Bằng chứng & Rủi ro:** `doiEmail` không cập nhật `matKhauDoiLuc` để thu hồi các JWT cũ (khác với `doiMatKhau`); đồng thời việc lưu JWT trong `localStorage` khiến token có thể bị đọc nếu xuất hiện lỗ hổng XSS trong tương lai.
- **Khuyến nghị khắc phục:** Cân nhắc vô hiệu hóa token cũ khi đổi email và hướng tới `HttpOnly` cookie ở các bản nâng cấp bảo mật sau.

---

### [L-06] `[UI & Empty Data Edge Cases]` Ràng buộc HTML5 validation bất khả thi trên `SubjectCard` khi tổng trọng số đạt 100%
- **Vị trí:** `front/src/pages/monhoc/SubjectCard.jsx` (dòng 272–275, 330–335)
- **Điều kiện & Tác động:** Khi `totalWeight >= 100` (`maxWeight === 0`), người dùng vẫn mở được form thêm điểm với input `min="0.01" max={0}`, khiến form không thể submit (`min > max`).
- **Khuyến nghị khắc phục:** Ẩn hoặc vô hiệu hóa nút `"+ Thêm điểm"` khi `maxWeight <= 0`, hoặc giới hạn `max` hợp lệ.

---

### [L-07] `[UI & Empty Data Edge Cases]` Nguy cơ hiển thị `"Invalid Date"` ở timestamp tin nhắn Chatbot
- **Vị trí:** `front/src/components/Chatbot.jsx` (dòng 347)
- **Điều kiện & Tác động:** Nếu `tin.capNhatLuc` là chuỗi ngày không hợp lệ, giao diện sẽ hiển thị `"Invalid Date"` ở phần header tin nhắn.
- **Khuyến nghị khắc phục:** Kiểm tra `Number.isFinite(new Date(tin.capNhatLuc).getTime())` trước khi định dạng.

---

### [L-08] `[UI & Empty Data Edge Cases]` Thiếu `aria-label` và vùng chạm nhỏ trên nút icon ở `ChiTietNhom`
- **Vị trí:** `front/src/pages/ChiTietNhom.jsx` (dòng 267–273, 365–371)
- **Điều kiện & Tác động:** Nút sao chép mã mời và nút xóa deadline chỉ có `title` mà thiếu `aria-label`, kích thước `p-1`/`p-1.5` nhỏ hơn chuẩn vùng chạm trên mobile.
- **Khuyến nghị khắc phục:** Bổ sung `aria-label` và `min-h-11 min-w-11`.
