# Rà soát dự án LifeHub trước khi tổng kết

Ngày rà soát 25/12/2026. Phạm vi là working tree hiện tại tại D:/EDU/Do_An_2/Do_An_2_SLH.

## Kết luận hiện tại

Dự án build được và các kiểm thử logic đều đạt. Còn một số lỗi về câu trả lời chatbot, hướng dẫn sản phẩm và độ đồng bộ của bộ kiểm thử. Các phát hiện này cần xử lý theo từng phần trước khi tuyên bố toàn bộ dự án đã được nghiệm thu.

Lượt này tạo báo cáo và chạy kiểm thử. Mã nghiệp vụ được giữ nguyên trong lượt rà soát. Kiểm thử ghi dữ liệu vào PostgreSQL riêng. CSDL local chính được đọc danh sách bảng và migration để đối chiếu.

## Các phần của báo cáo

1. [File 02 – Lỗi và giải pháp chi tiết](LIFEHUB_RA_SOAT_2026_12_25_02_LOI_VA_GIAI_PHAP.md)
2. [File 03 – Kiểm thử và kịch bản nghiệm thu](LIFEHUB_RA_SOAT_2026_12_25_03_KIEM_THU_VA_NGHIEM_THU.md)

## Các việc nên ưu tiên

| Mục | Nội dung | Mức ưu tiên |
| --- | --- | --- |
| 1 | Chatbot hỏi tháng sau nhưng trả tháng hiện tại | Cao |
| 2 | Câu hỏi deadline và thu chi trong tuần có thể trộn dữ liệu tuần với tháng | Cao |
| 3 | Chatbot hỏi GPA học kỳ nhưng tính tích lũy, chưa đồng bộ lựa chọn thang điểm với trang Học tập | Cao |
| 4 | Câu hỏi deadline chưa áp dụng lọc đã xong/chưa xong hoặc ưu tiên | Vừa |
| 5 | Cảnh báo môn chỉ có điểm hệ 4 vẫn dùng nhãn “dưới 5 điểm” | Vừa |
| 6 | Hướng dẫn chatbot sai về xóa danh mục và thiếu luồng OCR AI | Cao cho nội dung xóa danh mục |
| 7 | Tra cứu tài chính chatbot đọc toàn bộ lịch sử dù chỉ hỏi tháng này | Thấp, tối ưu sau khi sửa tính đúng |
| 8 | Trình mở local ghi metadata PID/AI chưa sát tiến trình đang dùng lại | Thấp |
| 9 | Bộ kiểm thử còn fixture và selector theo giao diện, hợp đồng nhập điểm cũ | Cần hoàn tất trước nghiệm thu |

File 02 ghi rõ cách tái hiện, vị trí mã, phạm vi sửa và kiểm thử cần giữ cho từng mục 1–8. File 03 giải thích các kiểm thử thất bại để tránh sửa ngược yêu cầu hiện hành chỉ nhằm làm test đạt.

## Phần đã đối chiếu

- Frontend có các route đăng nhập, đăng ký, khôi phục mật khẩu, Hôm nay, Học tập, Lịch học, Deadline, Tài chính, Hồ sơ, Tài liệu và Ôn tập.
- Các bộ kiểm thử hiện có bao phủ tài khoản, học kỳ, điểm tổng kết, nhập dữ liệu, lịch học, deadline, tài chính, tài liệu/RAG, đồng bộ và chatbot.
- Frontend có 169 kiểm thử logic đạt, lint đạt, production build đạt, 10 kiểm thử service worker/bản dựng đạt.
- Backend có 291 unit đạt. Toàn bộ backend với PostgreSQL thử có 439/446 kiểm thử đạt.
- CSDL local chính có 12 bảng nghiệp vụ và bảng _prisma_migrations. Đọc được 23 migration đã hoàn tất, gồm migration gỡ chia sẻ TKB và mặc định điểm tổng kết.
- Chạy lại toàn bộ 23 migration trên CSDL thử mới thành công.
- Tìm kiếm trong mã chạy frontend/backend và Prisma schema chưa thấy các thành phần cũ StudyPlanner, plannerService, trang chia sẻ TKB, SubjectGpaChart hoặc InstallButton.
- Service worker vẫn tồn tại phục vụ cập nhật/offline. Các kiểm thử xác nhận trang không còn manifest cài ứng dụng và bỏ qua lời mời cài.
- Bảng Diem và trường dữ liệu cũ vẫn phục vụ tương thích dữ liệu đã tạo trước đây. Việc xóa bảng cần một yêu cầu chuyển đổi dữ liệu riêng và kiểm chứng các caller.

## Điểm tài liệu cần cập nhật khi chốt

PROJECT_STATUS.md vẫn ghi hai migration mới chưa áp dụng trên local chính. Kết quả đọc CSDL lượt này xác nhận chúng đã hoàn tất. Nên cập nhật đoạn trạng thái hiện hành, giữ các ghi chú lịch sử có ngày để truy vết.

Bản UML và báo cáo Word không được đối chiếu lại từng sơ đồ/trang trong lượt này. Báo cáo này tập trung mã, schema, migration và kiểm thử dự án.

## Cách sửa giảm ảnh hưởng chức năng hiện tại

- Với chatbot, sửa phân tích câu hỏi, chọn kỳ và định dạng câu trả lời. Tái sử dụng các hàm nghiệp vụ tính GPA, thu chi, điều chỉnh lịch đang dùng.
- Với hướng dẫn, sửa văn bản theo hành vi đã có và bổ sung kiểm thử nội dung.
- Với kiểm thử, sửa dữ liệu chuẩn bị và selector theo yêu cầu đã được chấp nhận. Kiểm tra riêng các điểm gây thất bại dây chuyền.
- Với hiệu năng, đo trước/sau bằng dữ liệu thử rồi mới thay truy vấn.
- Đưa từng nhóm sửa qua hồi quy trước khi dùng. Các thay đổi ảnh hưởng schema hoặc dữ liệu phải có phương án sao lưu và khôi phục cụ thể.

Mức độ an toàn của giải pháp cần được xác nhận qua kiểm thử hồi quy. Các kết quả hiện có chưa bao phủ mọi dữ liệu người dùng, dịch vụ bên ngoài và thiết bị.
