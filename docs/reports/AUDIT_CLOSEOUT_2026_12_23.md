# Báo cáo rà soát tổng thể LifeHub

**Ngày rà soát:** 23/12/2026  
**Phạm vi:** mã hiện có trong working tree của nhánh `codex/student-life-hub-render`, tài liệu, migration, test frontend/backend và các luồng đã gỡ gần đây.

## 1. Kết luận để chốt dự án

- Ba luồng đã yêu cầu bỏ — **xếp lịch ôn AI**, **chia sẻ thời khóa biểu công khai**, và **cài LifeHub như ứng dụng/PWA** — không còn đường chạy trong frontend hoặc backend hiện tại. Những dấu vết còn lại là migration lịch sử, kiểm tra hồi quy âm và ghi chú lịch sử; chúng được giữ có chủ đích.
- Các chức năng chính khác vẫn có trong mã: đăng ký/đăng nhập và khôi phục mật khẩu; học kỳ, môn học, điểm tổng kết/GPA; nhập bảng điểm; tài liệu và ôn tập; thời khóa biểu; deadline; tài chính; chatbot/RAG; OCR; thông báo; hồ sơ; đồng bộ và chọn ngẫu nhiên.
- **Chưa thể kết luận toàn dự án đã kiểm thử đạt.** Frontend lint, unit và build đạt, nhưng bộ backend có 10 test thất bại; E2E toàn luồng dừng do quá thời gian và còn test thất bại. Cần xử lý/đánh giá các mục ở phần 3 trước khi tuyên bố “đã kiểm thử toàn bộ”.
- Không chạy `Mo_LifeHub.cmd` vì script nối vào CSDL local chính. Trong lượt rà soát này chỉ dùng hai CSDL kiểm thử riêng; CSDL local chính và production không bị migration hoặc dữ liệu kiểm thử tác động.

## 2. Kiểm tra chức năng đã gỡ

| Chức năng | Kết quả kiểm tra | Dấu vết còn lại có chủ đích |
| --- | --- | --- |
| Xếp lịch ôn AI | Đã xóa component, service, module/controller/solver và test cũ liên quan; không còn route hoặc import đang dùng. | Không thấy dấu vết chạy được trong mã ứng dụng. |
| Chia sẻ TKB công khai | Đã xóa trang/modal/service, route/API chia sẻ và ba cột chia sẻ khỏi Prisma schema; trang cũ đi vào NotFound. | Hai migration cũ được giữ để tái tạo lịch sử schema; migration `20261223000000_remove_timetable_sharing` xóa index/cột chia sẻ. Các hàng lịch học và điều chỉnh được giữ nguyên. Hướng dẫn và test còn một kiểm tra URL cũ không được lộ lịch. |
| Cài LifeHub/PWA install | Đã xóa nút cài, manifest, biểu tượng cài đặt và luồng cài trong UI. | Service worker vẫn phục vụ offline/cập nhật web. Test cố ý phát sự kiện cài đặt cũ để bảo đảm không hiện prompt; script preview kiểm tra manifest không được phục vụ. |

Đã rà lại source cùng cấu hình và sửa một chuỗi hướng dẫn cài đặt còn sót trong bản dịch tiếng Anh. UML, README, system design và trạng thái dự án đã được cập nhật; các báo cáo cũ được đánh dấu là tài liệu lưu trữ thay vì mô tả trạng thái hiện hành.

## 3. Kết quả tự động

| Kiểm tra | Kết quả |
| --- | --- |
| Frontend lint | Đạt |
| Frontend unit | Đạt: 169/169 |
| PWA/build regression | Đạt: 10/10; xác nhận manifest và prompt cài đặt không còn |
| Frontend production build | Đạt |
| Backend Jest trên CSDL test riêng | 41/48 suite đạt; 425/435 test đạt; **7 suite, 10 test thất bại** |
| E2E toàn bộ | 23 đạt, 10 thất bại, 1 bỏ qua, 17 chưa chạy khi chạm giới hạn toàn cục 6 phút; có lỗi teardown/web server |
| E2E `ui-simplification` | 7/8 đạt; một test fixture tạo môn không có điểm tổng kết, bị API từ chối đúng theo hợp đồng nhập điểm hiện tại |
| Migration bỏ chia sẻ TKB | Đã triển khai trên CSDL test riêng và kiểm tra cột/index bị bỏ, lịch học/điều chỉnh còn nguyên |
| `git diff --check` và parse JSON | Đạt; chỉ có cảnh báo Git chuẩn hóa LF/CRLF |

### Backend: các lỗi cần xử lý hoặc cập nhật hợp đồng test

1. Hai test nhập CSV cũ chỉ gửi `ten,tinChi,hocKy`, trong khi hợp đồng hiện hành yêu cầu thêm `diem10,diem4,diemChu`. Cần cập nhật fixture/test theo luồng điểm tổng kết mới hoặc xác nhận có chủ ý hỗ trợ file cũ.
2. Một test tạo môn không có điểm tổng kết bị API từ chối. Điều này khớp yêu cầu hiện tại rằng môn phải nhập ít nhất một trong ba thang; test E2E cần sửa fixture.
3. API hiện chấp nhận dữ liệu có nhiều trường điểm tổng kết mâu thuẫn và cho phép ghi đè trong một trường hợp mà test mong bị chặn (hai assertion mong 400 nhưng nhận 201). Cần đối chiếu yêu cầu “mỗi môn nhập một thang điểm” và quyết định sửa API hay cập nhật test; chưa đánh dấu đạt.
4. Kiểm thử tạo lớp đồng thời nhận 500 thay vì 409 khi phát hiện trùng lịch/lớp. Đây là lỗi phản hồi API cần điều tra. Test ghi điểm đồng thời nhận 410/410 thay vì kỳ vọng 201/400; cần làm rõ điều kiện xung đột.
5. Test alias học kỳ nhận 400; test cập nhật hồ sơ phụ thuộc luồng đổi học kỳ cũng lệch kỳ vọng. Cần xác minh quy tắc chuẩn hóa học kỳ và cập nhật test hoặc sửa xử lý.
6. Một unit test cron deadline mong controller trả 503 nhưng không thấy response được gọi; cần kiểm tra mock/cách xử lý lỗi email.

### E2E: các điểm thất bại chính

- Một số selector đã lệch tên/markup giao diện: nút giao diện sáng/tối, nhãn tên môn có dấu bắt buộc, class CSS trong test dashboard, heading kỳ tài chính và điều khiển học kỳ trong test kéo chatbot.
- Luồng môn học và điểm có fixture cũ không gửi điểm tổng kết; ảnh/test nhập bảng điểm có selector chưa khớp.
- Có lỗi căn chỉnh trang hồ sơ ở viewport 1440 và kỳ vọng chiều rộng phần phản hồi trên mobile.
- Vì toàn bộ E2E chạm timeout, 17 test chưa được chạy; đây không phải bằng chứng các luồng đó đạt.

## 4. Những mục cần bạn test trực tiếp trước khi chốt

1. Chạy `Mo_LifeHub.cmd`, đăng nhập và mở Dashboard, Học tập, Lịch học, Deadline, Tài chính, Hồ sơ. Xác nhận launcher chạy bình thường trên máy bạn; lượt audit không khởi chạy trên CSDL local chính.
2. Hoàn tất khôi phục mật khẩu bằng email thật: gửi yêu cầu, mở link, đặt mật khẩu mới, đăng nhập lại, rồi thử link hết hạn/đã dùng. Lượt này không xác minh toàn bộ vòng đời link bằng email thật.
3. Trong Học tập, thêm/sửa môn lần lượt bằng hệ 10, hệ 4 và điểm chữ; kiểm tra GPA theo tín chỉ, môn chưa có điểm/không tính GPA, thang điểm tùy chỉnh, OCR có dấu `+`, và nhập lại môn đã tồn tại. Đặc biệt kiểm tra UI không lưu đồng thời các thang mâu thuẫn.
4. Trong Lịch học, thêm/sửa/xóa buổi và điều chỉnh, thử hai buổi trùng thời gian, nhập ảnh TKB thật; xác nhận liên kết chia sẻ cũ không hiển thị dữ liệu.
5. Thử giao dịch, danh mục, ngân sách, dự báo, lọc kỳ/tháng và xuất báo cáo tài chính; mở file PDF/XLSX thật để xem nội dung/bố cục.
6. Thử tải tài liệu, tạo nội dung ôn tập và chatbot/OCR với cấu hình dịch vụ thật; kiểm tra consent trước khi gửi ảnh ra Gemini. Mục này chưa được xác thực với dịch vụ production trong lượt audit.
7. Thử giao diện ở điện thoại/viewport hẹp và các thao tác bàn phím/cửa sổ modal. E2E hiện còn hai lỗi liên quan responsive/căn chỉnh.
8. Chỉ chạy migration xóa cột chia sẻ lên CSDL local chính/production sau khi backup và chọn đúng môi trường. Migration mới chỉ được chạy trên CSDL test riêng.

## 5. Trạng thái Git và phạm vi kết luận

Working tree hiện có nhiều thay đổi chưa commit (hơn 100 file thay đổi, gồm các yêu cầu trước đó và tài liệu rà soát này). Báo cáo không khẳng định toàn bộ thay đổi đã được commit/push. Không có thay đổi dữ liệu nào được áp dụng vào CSDL local chính hoặc production.

**Có thể dừng để tổng kết với trạng thái:** phần gỡ ba chức năng đã được rà soát sạch trong mã chạy; frontend build/unit/lint đạt; backend và E2E chưa xanh hoàn toàn. Trước khi ghi “đã kiểm thử toàn bộ”, cần xử lý các assertion backend ở phần 3 và chạy lại E2E sau khi cập nhật test/markup hoặc sửa các lỗi sản phẩm tương ứng.

