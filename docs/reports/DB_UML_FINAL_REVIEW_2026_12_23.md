# Đối chiếu CSDL và UML trước khi nộp

## Kết quả

Đã đối chiếu cấu trúc PostgreSQL local `student_life_hub`, Prisma schema, các route/module đang hoạt động và mô hình trong `D:/EDU/Do_An_2/StudentLifeHub.mdj`. Bản trong `docs/diagrams/StudentLifeHub.mdj` đã được đồng bộ giống bản chính.

## CSDL đã chỉnh

- Sao lưu đầy đủ CSDL trước khi áp dụng migration, tại `D:/EDU/Do_An_2/DB_BACKUP_TRUOC_DON_DEP_2026-12-23T16-13-06-092Z/student_life_hub_before_final_audit.dump`.
- Áp dụng 3 migration tồn đọng: dọn danh mục tài chính đã ẩn, bổ sung chỉ mục, gỡ chia sẻ thời khóa biểu. Trước khi chạy, số danh mục đã ẩn là 0.
- Xóa các cột chia sẻ không còn dùng: `NguoiDung.shareToken`, `shareEnabled`, `shareHocKy` và chỉ mục token.
- Thêm migration đổi mặc định `MonHoc.nguonDiem` sang `tong_ket`; không sửa nguồn của những bản ghi cũ.
- `prisma validate` đạt. `migrate diff` giữa CSDL thực và schema trả về migration rỗng. Không có migration đang lỗi/chưa kết thúc mà chưa rollback.
- Hiện có 12 bảng nghiệp vụ và bảng `_prisma_migrations`; 13 khóa ngoại đều được xác thực.
- Sau cập nhật: 1 người dùng, 3 môn học, 1 buổi học. Không xóa tài khoản hoặc môn học trong đợt này.

## UML đã chỉnh

- Giữ 20 sơ đồ: 7 use case, 7 tuần tự, deployment, component, ERD, lớp, phân cấp chức năng và trạng thái deadline.
- Bản UML trong repo trước đó vẫn mô tả nhập điểm thành phần, dự đoán điểm và một số luồng cũ; thay bằng bản chính đã cập nhật.
- ERD: đối chiếu đủ tên bảng, toàn bộ cột scalar, kiểu SQL và nullable với Prisma. Bỏ độ dài giả định trên cột TEXT vì CSDL không khai báo VARCHAR giới hạn đó.
- Ghi rõ mặc định nguồn điểm tổng kết; bảng `Diem` phục vụ tương thích dữ liệu cũ.
- Bổ sung thao tác đổi email, xóa dữ liệu, xóa tài khoản trong lớp người dùng và thao tác xóa buổi học trong lớp thời khóa biểu; cập nhật mô tả use case/nhánh chức năng tài khoản.
- Sơ đồ lớp là lớp miền với thuộc tính chọn lọc; ERD mới là danh sách đầy đủ các cột CSDL.
- Đọc đối chiếu các thông điệp tuần tự và quan hệ include/extend hiện có với luồng API. Các sơ đồ tuần tự thể hiện kịch bản chọn lọc, không phải toàn bộ nhánh lỗi của mọi API.
- Kiểm tra JSON hợp lệ, ID không trùng, tất cả `$ref` trỏ đến đối tượng tồn tại. Hai bản `.mdj` có cùng nội dung.

## Những phần giữ lại có chủ đích

- `Diem`: vẫn được include/select tại academic, thông báo, chatbot, học kỳ; còn endpoint xóa điểm cũ. API thêm/sửa điểm thành phần trả 410. Không được chỉ xóa bảng khi chưa refactor toàn bộ phần tương thích.
- `Deadline.checklist` và `moTa`: API deadline vẫn hỗ trợ. Giao diện bỏ hộp thoại chi tiết không đồng nghĩa CSDL có thể bỏ cột ngay.
- `BoTheOnTap`, `MoHinhEdgeAi`: phục vụ đồng bộ ôn tập và mô hình EdgeAI; không phải bảng của chức năng xếp lịch ôn AI đã gỡ.
- Giữ lịch sử migration, không xóa migration cũ nhắc đến tính năng đã bỏ: cần để dựng CSDL mới và theo dõi quá trình nâng cấp.
- Giữ các bản sao lưu ngoài repo. Các ảnh sơ đồ xuất trước đây trong thư mục `uml` không tự cập nhật theo `.mdj`; khi đưa ảnh vào báo cáo cần xuất lại từ file mới.

## Kiểm chứng và giới hạn

- Backend: 28/28 bộ kiểm thử đơn vị, 280/280 test đạt.
- Tìm trong mã nguồn frontend/backend không còn tham chiếu `shareToken`, `shareEnabled`, `shareHocKy`, `StudyPlanner`, `SubjectGpaChart`, `InstallButton` và đường dẫn `planner/` (không tính lịch sử migration).
- Không chạy lại E2E, kiểm thử tích hợp hoặc gửi email thật trong đợt này. Các kiểm thử thủ công bảng điểm, trùng lịch, quên mật khẩu đã được người dùng xác nhận trước đó.
- Chưa kiểm tra trực quan toàn bộ 20 sơ đồ trong StarUML sau sửa; trước khi xuất ảnh nộp cần mở file, kiểm tra chữ/khung/đường nối. Kiểm tra cấu trúc và liên kết JSON không thay thế kiểm tra bố cục trực quan.
- Chưa commit/push. Khi nộp mã nguồn phải kèm các migration mới và file UML trong repo.
