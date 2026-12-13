# Rà soát LifeHub ngày 13/12/2026

Đối chiếu mã nguồn trên nhánh `codex/student-life-hub-render` tại commit nền `9b8efd7`. Thư mục Git sạch lúc bắt đầu. Ảnh của Anti cho thấy lượt rà soát dừng vì hết hạn mức. Kết quả dưới đây lấy từ bản local hiện tại.

| Mức | Phát hiện và vị trí | Thay đổi và bằng chứng |
|---|---|---|
| Cao | Chatbot chọn sẵn chia sẻ dữ liệu khi thiếu quyền đã lưu. ReceiptImport và TimetableImageImport gọi Gemini ngay khi người dùng chọn ảnh nếu dịch vụ sẵn sàng. | Tài khoản mới tự tra cứu tại chỗ. Chat nhớ lựa chọn đã bật. Quét hóa đơn và lịch học mặc định trên thiết bị, có lựa chọn gửi từng ảnh. Quét bảng điểm ghi rõ nhà cung cấp trước khi chọn ảnh. Planner ghi rõ sẽ gửi yêu cầu và tên môn. E2E kiểm tra trạng thái sau tải lại, hóa đơn đọc tại chỗ với số lần gọi Vision bằng 0, và lịch học OCR thật. |
| Cao | Một số bộ Jest tích hợp có thể nhập Prisma trước khi kiểm tra DATABASE_URL. | Thêm chốt chung trước khi nạp ứng dụng. Đã thử địa chỉ giả với tên CSDL sai, Jest dừng trước khi chạy test. Migration và kiểm thử dùng PostgreSQL tạm trên loopback. |
| Trung bình | Khi gửi thư khôi phục lỗi, API trước đây trả 503 riêng cho email đã đăng ký. | Hai trường hợp nhận cùng phản hồi; token gửi thất bại được thu hồi theo đúng giá trị. Kiểm tra trong `auth.recovery.api.test.js`. Chưa đo khác biệt thời gian phản hồi. |
| Trung bình | Email mô phỏng có thể báo gửi thành công trong production. Cron ghi địa chỉ người nhận. Một số controller ghi cả đối tượng lỗi vào log. | Từ chối gửi giả trong production, bỏ địa chỉ và chủ đề khỏi log gửi thư, rút gọn lỗi production trong controller và bộ xử lý lỗi chung. Có test cho ba cấu hình mô phỏng. |
| Trung bình | `feedback.routes.js` trả 201 kể cả khi mất cả hai kênh tiếp nhận. | 201 khi ít nhất một kênh thành công, còn lại trả 503. Production dùng email hoặc thư mục bền vững cấu hình riêng. Bỏ email và tham số URL khỏi bản ghi trên đĩa. Test lỗi cả hai kênh và từng kênh thành công. Form giữ bản nháp khi lỗi. |
| Trung bình | Docker thiếu script phiên bản dùng chung; CORS từ chối URL HTTP loopback mặc định của Compose. | Hai image nhận script qua build context bổ sung. CORS cho phép ngoại lệ local có cấu hình, cổng backend của Compose bind loopback. Kiểm tra Compose hợp lệ và test CORS đạt. Docker Engine chưa chạy để thử build container. |
| Thấp | Ba router dùng kiểu import rate limiter đã bị cảnh báo. | Đổi sang named export, bộ Jest chạy lại thành công. |

## Kết quả kiểm tra

- Frontend đạt lint, 140 test, build production và 9 test build/PWA. Chrome đạt 21/21 E2E trên desktop và kích thước mobile. Ảnh lịch tổng hợp có ba môn đã đi qua bộ OCR thật. Đây là một mẫu chức năng, chưa phải phép đo độ chính xác trên ảnh người dùng.
- Backend có 45 bộ Jest. Đã áp dụng 17 migration trên CSDL thử mới. Công cụ database-tools tạo bản dump, xác minh checksum và khôi phục thành công sang một CSDL thử khác.
- Rà mẫu khóa GitHub, Google, AWS, Resend, private key và giá trị cấu hình nhạy cảm đủ dài của máy trong 1.727 Git blob thuộc lịch sử local, gồm XML trong 3 tài liệu Office, và trong frontend build. Không phát hiện trùng theo các mẫu đó. Lịch sử Compose có giá trị JWT mẫu cố định mà cấu hình production hiện tại đã chặn. Việc từng dùng giá trị mẫu trên hosting cần chủ dự án xác minh.
- Các tuyến riêng dùng xác thực JWT. Các test tích hợp bao gồm cách ly nhập liệu, lịch chia sẻ, học kỳ và tài liệu. API đặt no-store, Helmet, danh sách origin cụ thể, hạn mức yêu cầu và giới hạn kích thước body. Health check truy vấn CSDL và trả 503 khi lỗi. Swagger production yêu cầu cấu hình xác thực. Render khởi động bằng migrate deploy rồi chạy ứng dụng.
- E2E bao phủ đăng ký, đăng nhập, đăng xuất, điểm, lịch học, deadline, tìm giao dịch nhầm năm, phục hồi deadline và chatbot. ModalDialog có xử lý Tab, Escape và trả focus. Chưa nghiệm thu bằng trình đọc màn hình, iOS thật hoặc đo tương phản toàn trang. Gói OCR khoảng 35 MB gồm nhiều biến thể máy chạy và dữ liệu ngôn ngữ, con số này là tổng dung lượng bản build.
- Google nhận dữ liệu theo chức năng được chọn. Email thực đi qua SMTP hoặc Resend. CSS có tải phông từ Google Fonts. Chỉ thử quy trình nghiệp vụ với dữ liệu tổng hợp và mô phỏng nhà cung cấp.

## Trước phát hành

- [ ] Kiểm tra cấu hình trên hosting: JWT ngẫu nhiên, URL PostgreSQL, origin HTTPS, URL reset và API frontend đúng môi trường.
- [ ] Sao lưu production và khôi phục thử trên bản sao. Migration `20261207000000_remove_study_groups` xóa bốn bảng nhóm học tập. Nếu chưa áp dụng, xác nhận nhu cầu giữ hoặc xuất dữ liệu cũ trước khi triển khai.
- [ ] Cấu hình email thật và FEEDBACK_EMAIL hoặc FEEDBACK_DIR trên ổ bền vững có quyền riêng. Thử nhận thư khôi phục và góp ý bằng tài khoản staging.
- [ ] Kiểm tra domain, TLS, phiên bản backend/frontend, hạn mức Gemini và quyền chia sẻ trên staging. Nếu dùng Docker, build và chạy thử cả hai image. Nếu dùng Vercel tách frontend, kiểm tra URL backend, CORS và điều hướng trực tiếp.
- [ ] Đánh giá thêm trên điện thoại thật và ảnh OCR đại diện. Bản rà soát local chưa xác minh cấu hình hay dữ liệu đang chạy trên Render.
