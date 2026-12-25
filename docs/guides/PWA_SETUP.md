# LifeHub — service worker, offline và cập nhật web

## Phạm vi hiện tại

LifeHub được dùng như một website trong trình duyệt. Dự án không cung cấp manifest, nút cài hoặc hướng dẫn cài PWA. Service worker chỉ phục vụ màn hình mất mạng, kiểm tra phiên bản mới và tải lại sau khi người dùng yêu cầu.

- Worker cache các tệp công khai tối thiểu: trang offline, script offline và favicon PNG được trang offline dùng.
- Không lưu API, điểm, chi tiêu, token hoặc nội dung trang đã đăng nhập vào Cache Storage. Thao tác ghi không được xếp hàng gửi lại.
- Chỉ đăng ký worker trong build chạy ở môi trường an toàn (HTTPS hoặc localhost); `npm run dev` không đăng ký worker.
- API mặc định là `/api`; Vite và Nginx trong Docker chuyển tiếp yêu cầu tới backend.

## Chạy bản thử trên máy tính

Chạy backend trong thư mục `back`:

```powershell
npm run dev
```

Trong thư mục `front`, tạo và mở bản build:

```powershell
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Mở `http://127.0.0.1:4173` bằng Chrome hoặc Edge. Nếu `front/.env` đặt `VITE_API_URL=http://localhost:5000/api`, đổi thành `/api` trước khi build để dùng proxy mặc định. Khi frontend và backend ở hai hosting khác nhau, cấu hình URL HTTPS của backend và `FRONTEND_URL` tương ứng.

## Kiểm tra thủ công

1. DevTools → Application → Service Workers: xác nhận `sw.js` active trên bản build.
2. Trong Network chọn Offline rồi tải lại `/dashboard` hoặc `/deadline`: trang hiện màn hình mất kết nối. Bật mạng lại và tải lại để trở về ứng dụng.
3. Ngắt mạng khi trang đang mở: banner mất mạng xuất hiện; thao tác lưu báo lỗi và không tự gửi lại khi có mạng.
4. Phục vụ build mới: banner cập nhật xuất hiện; chỉ tải lại sau khi người dùng chọn nút cập nhật.
5. Mở `/chia-se-tkb/token-cu`: trang không hiển thị lịch công khai.

## Kiểm tra tự động

Trong `front`:

```powershell
npm test
npm run test:pwa
node scripts/check-pwa-preview.mjs
```

Các kiểm tra bao phủ offline fallback, không cache dữ liệu riêng tư, cập nhật theo lựa chọn, trạng thái mạng, HTML web không có manifest và proxy API. Kiểm thử local không thay thế xác minh cấu hình hosting/Nginx đang triển khai.
