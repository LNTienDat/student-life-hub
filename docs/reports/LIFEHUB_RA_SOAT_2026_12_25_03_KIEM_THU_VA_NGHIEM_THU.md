# Kiểm thử và nghiệm thu sau sửa
Ngày rà soát 25/12/2026.

## Kết quả đã hoàn tất

| Nhóm | Kết quả lượt này |
| --- | --- |
| Frontend npm test | 169 đạt |
| Frontend npm run lint | Đạt, exit 0 |
| Frontend production build | Đạt |
| Kiểm thử service worker và bản dựng | 10 đạt |
| Backend unit riêng | 291 đạt |
| Backend toàn bộ với PostgreSQL riêng | 439 đạt, 7 thất bại, tổng 446 |
| Backend suite | 43 đạt, 5 thất bại, tổng 48 |
| Migration từ CSDL trống | 23 migration chạy thành công |
| Trạng thái migration local chính | Đọc được đủ 23 migration đã hoàn tất |

291 unit là một phần trong 446 backend toàn bộ. Không cộng hai số này để mô tả số kiểm thử độc lập.

Bằng chứng backend nằm trong Do_An_2_SLH/improvement-backups/review-backend-results.json và review-backend.log. Log migration nằm trong review-schema.log.

## Đối chiếu 7 kiểm thử backend thất bại

| Tệp | Số lỗi | Nguyên nhân đã đối chiếu | Giải pháp |
| --- | --- | --- | --- |
| completion.api.test.js | 1 | Fixture tạo môn thiếu điểm tổng kết nên nhận 400 | Thêm ít nhất một điểm tổng kết hợp lệ vào fixture, giữ phần kiểm tra học kỳ |
| semester.preference.api.test.js | 2 | Fixture thiếu điểm làm test đổi kỳ dừng sớm. Test sau phụ thuộc trạng thái HK2 từ test trước nên thất bại dây chuyền | Sửa fixture và tạo trạng thái học kỳ riêng cho từng test |
| workflow.api.test.js | 1 | CSV dùng cấu trúc cũ thiếu cột điểm tổng kết | Cập nhật đủ ten,tinChi,hocKy,diem10,diem4,diemChu và điểm mẫu |
| workflow.db.test.js | 1 | Cùng vấn đề cấu trúc nhập cũ | Cập nhật fixture theo hợp đồng import hiện hành |
| reviewFixes.api.test.js | 2 | Test đòi chặn điểm lệch bảng tham khảo và đòi chặn bổ sung ô điểm còn trống | Sửa kỳ vọng theo yêu cầu giữ điểm trường và cơ chế chỉ điền ô trống |

Với test import-batch, mã hiện tại chỉ điền trường điểm còn null khi replaceSummary=false. Khi replaceSummary=true, mã mới thay cả bộ điểm. Hai đường này cần được kiểm tra riêng. Kết quả 201 trong test cũ chưa chứng minh có lỗi ghi đè điểm.

Với test đổi kỳ, kết quả còn HK1 xuất phát từ việc bước tạo môn bị từ chối trước khi gọi đổi sang HK2. Cần sửa dữ liệu chuẩn bị rồi chạy lại trước khi kết luận có lỗi lưu hồ sơ.

## Nguyên tắc cập nhật kiểm thử

- Dùng dữ liệu môn có điểm tổng kết theo yêu cầu hiện hành.
- Mỗi test chuẩn bị đủ trạng thái riêng, tránh phụ thuộc thứ tự test.
- Kiểm tra đúng hành vi, dữ liệu và khả năng thao tác thay vì buộc chính xác một câu chữ đã thay đổi.
- Các yêu cầu giữ điểm do trường công bố phải được giữ trong kỳ vọng test.
- Các tính năng đã gỡ cần có test xác nhận route/nút cũ đã biến mất.
- Sau sửa fixture phải chạy lại đủ backend và E2E, đồng thời đọc nguyên nhân nếu còn thất bại.

## Kiểm tra ít ảnh hưởng đến chức năng đang dùng

Thực hiện từng nhóm nhỏ, dùng tài khoản thử và cơ sở dữ liệu thử.

| Luồng | Dữ liệu và thao tác | Kết quả cần đạt |
| --- | --- | --- |
| Tài khoản | Đăng ký, đăng nhập, đăng xuất, mở hai tab | Phiên và dữ liệu theo đúng tài khoản |
| Quên mật khẩu | Gửi email, mở liên kết, đổi mật khẩu, dùng lại liên kết | Mật khẩu mới đăng nhập được, liên kết đã dùng bị từ chối |
| Bảng điểm | 8,8/10, 3,5/4, B+ theo bảng trường | Giữ nguyên ba giá trị sau lưu và F5 |
| Một thang điểm | Thêm môn chỉ có B+ hoặc hệ 4 | Lưu được, GPA thể hiện đúng hệ có dữ liệu |
| Nhập lại bảng điểm | Môn đã có điểm, bổ sung ô trống, rồi thử thay toàn bộ | Chỉ thay theo lựa chọn đã xác nhận |
| Lịch học | Hai buổi giao nhau, hai buổi liền kề, sửa và đổi một ngày | Chặn đúng trùng giờ, cho phép liền kề |
| Deadline | Tạo, hoàn thành, mở lại, tự xóa sau 24 giờ | Trạng thái và danh sách đồng bộ sau F5 |
| Tài chính | Thu, chi, chuyển ngày sang tháng khác, sửa/xóa | Tổng thu chi và số dư cập nhật đúng |
| Danh mục | Xem tác động xóa rồi xác nhận bằng danh mục thử | Giao dịch sang Khác và ngân sách xử lý đúng thông báo |
| Tài liệu | Tải lên, hỏi có nguồn, xóa tài liệu, mở tài khoản khác | Nội dung và trích dẫn đúng phạm vi tài khoản |
| Ôn tập | Tạo thẻ, trả lời, F5, đồng bộ phiên khác | Tiến độ được giữ, thẻ đã xóa không xuất hiện lại |
| Chatbot | Thử các câu ở file 02 cùng dữ liệu ngày/tuần/tháng khác nhau | Câu trả lời dùng đúng kỳ và đúng chủ đề |
| Xuất file | Mở PDF bảng điểm và Excel thu chi | Tên môn, điểm, tiền, kỳ báo cáo và tiếng Việt đọc được |

Email thật, Gemini thật, nhận giọng nói và ảnh OCR mới chưa được nghiệm thu lại trong lượt này. Người dùng đã xác nhận bảng điểm theo trường, trùng lịch và quên mật khẩu hoạt động ở các lượt trước. Cần đối chiếu trên bản sửa cuối cùng trước khi ghi hoàn tất nghiệm thu.

## Các nguyên nhân E2E đã đọc trực tiếp

- auth-deadline.spec.js tìm nút tên chính xác “Giao diện”. Snapshot hiện nút “Giao diện hiện tại…”. Cần cập nhật selector theo tên truy cập mới rồi kiểm tra trạng thái sáng/tối thực tế.
- background-import.spec.js chờ câu “Chưa có điểm để tính GPA.”. Chatbot hiện trả riêng hệ 10 và hệ 4. Nên kiểm tra hai trạng thái thiếu điểm thay vì câu cũ.
- chatbot-drag.spec.js chờ nút “Thu gọn thanh bên”. Cần đối chiếu tên truy cập và việc còn hỗ trợ thu gọn ở viewport đang kiểm thử.
- core.spec.js vẫn kiểm tra nhập điểm thành phần 110%/100% và chờ nhãn tên môn cũ. Cần thay bằng luồng điểm tổng kết theo trường và ít nhất một trong ba hệ.
- core.spec.js báo lệch căn lề /ho-so ở rộng 1440. Profile.jsx dùng khung max-w-[1040px], trong khi assertion yêu cầu mọi khối w-full chạm hai mép main. Cần xác định đây là chủ đích giới hạn chiều rộng biểu mẫu hay yêu cầu căn lề mới. Nếu giữ khung hiện tại, đổi assertion sang kiểm tra căn giữa và không tràn. Nếu thống nhất độ rộng toàn trang, chỉ sửa container sau khi so sánh desktop và mobile.

Các lỗi dừng sớm làm phần sau của từng kịch bản chưa được kiểm chứng. Cần chạy lại toàn kịch bản sau khi sửa selector/fixture.

- mobile-feedback.spec.js yêu cầu ô tháng rộng hơn 220px, thực tế đo 174px. Chưa đủ bằng chứng kết luận ô này khó dùng hoặc tràn màn hình. Nên kiểm tra nội dung đọc đủ, vùng bấm và mở bộ chọn, rồi đối chiếu thiết kế mới trước khi sửa chiều rộng.
- chatbot-drag.spec.js đòi có nút thu gọn thanh bên, trong khi sidebar-scroll.spec.js đòi nút này có số lượng 0 ở desktop. Hai kỳ vọng cần thống nhất với thiết kế hiện hành.

Các yêu cầu mobile được ghi để theo dõi. Ưu tiên sửa những lỗi ảnh hưởng web desktop theo hướng người dùng đã chọn.

## Kết quả E2E cuối lượt

Playwright dừng ở giới hạn 360 giây. Có 24 bài đạt, 12 bài thất bại, 1 bài bỏ qua và 14 bài chưa chạy. Báo cáo JSON còn ghi 15 skipped do gộp 14 bài chưa chạy. Teardown cũng chạm giới hạn thời gian.

Các thất bại bổ sung gồm kỳ vọng ring-4 cũ trong khi deadline dùng ring-1, selector biểu đồ và khối chia chi tiêu, fixture thiếu điểm tổng kết, và bài thi có phòng B205 chưa xuất hiện ở lịch 7 ngày. Với bài thi cần kiểm tra ngày thi có nằm trong 7 ngày tính từ ngày chạy và có được lưu đúng ngày hay không. Bài tạo điểm tổng kết chờ nhãn Tên môn cũ. Log đầy đủ ở improvement-backups/review-e2e.log và front/test-results/results.json, là tệp sinh khi chạy kiểm thử.
