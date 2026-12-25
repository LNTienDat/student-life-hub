# Các điểm cần điều chỉnh và giải pháp
Ngày rà soát 25/12/2026. Đối chiếu mã đang có tại Do_An_2_SLH.

Đây là đề xuất sửa sau rà soát. Mỗi mục có cách tái hiện, phạm vi thay đổi và điều kiện nghiệm thu. Ưu tiên cao dành cho kết quả có thể khiến người dùng hiểu sai dữ liệu.

## 1. Chatbot trả tháng hiện tại khi hỏi tháng sau
Ưu tiên cao. Đã tái hiện bằng hàm trả lời với dữ liệu mẫu.

- Hỏi “Thu chi tháng sau?”.
- Controller nhận diện câu này là truy vấn tài chính theo kỳ.
- Hàm answerFinanceData chỉ xử lý tháng trước, tháng có số và năm. Câu tháng sau rơi về thống kê tháng hiện tại.
- Với dữ liệu tháng 12/2026, kết quả thử là “Thu/chi tháng 12/2026”.

Vị trí mã là back/src/modules/chatbot/chatbot.controller.js, isFinancePeriodQuery và back/src/modules/chatbot/chatbot.service.js, answerFinanceData.

Giải pháp là tính tháng sau với chuyển năm 12 → 1, lọc giao dịch đúng kỳ. Phân biệt câu hỏi giao dịch đã ghi cho tháng sau và yêu cầu dự báo. Trường hợp chưa có dữ liệu phải ghi rõ kỳ đang tra cứu.

Nghiệm thu bằng dữ liệu có giao dịch khác nhau trong tháng 12/2026 và tháng 1/2027. Kiểm tra lại tháng này, tháng trước, năm và toàn thời gian. Phạm vi sửa chỉ nằm trong nhánh truy vấn chatbot.

## 2. Một câu hỏi nhiều chủ đề có thể trộn tuần và tháng
Ưu tiên cao. Đã tái hiện bằng dữ liệu mẫu và kiểm tra luồng controller.

- Hỏi “Tuần này có deadline nào và chi bao nhiêu?”.
- answerPeriod lấy deadline theo tuần nhưng lấy tài chính qua layDuLieuSinhVien theo tháng.
- Kết quả thử cùng lúc hiện “Tuần này” cho deadline và “Thu/chi tháng 12/2026” cho tài chính.

Giải pháp là tách chủ đề và khoảng thời gian một lần cho toàn câu. Với câu cùng một kỳ, từng nhánh dùng cùng from/end. Với câu có nhiều kỳ khác nhau, xử lý từng mệnh đề hoặc hỏi rõ khi chưa xác định được.

Nghiệm thu với giao dịch ngoài tuần nhưng cùng tháng, đảm bảo khoản này bị loại khỏi kết quả tuần. Kiểm tra câu chỉ hỏi deadline, chỉ hỏi thu chi và câu kết hợp lịch học.

## 3. GPA theo học kỳ và thang quy đổi chưa đi theo yêu cầu câu hỏi
Ưu tiên cao. Xác nhận từ truy vấn và cách tính trong mã.

timChuDe nhận “GPA học kỳ này?” là học tập, nhưng layDuLieuSinhVien lấy toàn bộ môn theo idNguoiDung và tính GPA tích lũy. Truy vấn chưa lọc học kỳ, cũng chưa lấy thông tin học kỳ của môn để phân nhóm. Chatbot gọi tinhGPAService với thang mặc định, trong khi trang MonHoc dùng gradePrefs.scaleId và customTiers.

Giải pháp là nhận diện kỳ học, dùng cùng normalizeSemester/filterSemester với trang Học tập. Truyền lựa chọn thang quy đổi qua trường được kiểm tra hợp lệ hoặc chỉ rõ chatbot đang dùng thang mặc định. Ưu tiên điểm trường đã lưu trong từng hệ.

Nghiệm thu với hai học kỳ có GPA khác nhau, môn chỉ có điểm chữ và thang tùy chỉnh. Câu “GPA tích lũy” phải vẫn tổng hợp toàn bộ. Dùng lại hàm tính GPA hiện có, giới hạn sửa ở việc chọn dữ liệu đầu vào và nhãn kết quả.

## 4. Lọc trạng thái deadline còn thiếu trong chatbot
Ưu tiên vừa. Xác nhận từ where trong layDeadlineTheoKy.

Câu “Tuần này còn việc nào chưa xong?” và “Tuần này có deadline nào?” hiện có thể dùng cùng truy vấn. Truy vấn theo tuần lấy cả hoàn thành, chỉ thêm nhãn “đã hoàn thành” trong kết quả. Các từ “khẩn cấp”, “đã xong”, “chưa xong” chưa được dùng làm bộ lọc.

Giải pháp là đọc trạng thái và ưu tiên từ câu hỏi rồi bổ sung where. Count và findMany phải dùng cùng điều kiện. Câu hỏi chung có thể tiếp tục trả cả hai trạng thái với nhãn rõ ràng.

Nghiệm thu bằng ba việc cùng tuần có trạng thái và ưu tiên khác nhau. Thử câu không dấu và “còn việc gì cần làm”.

## 5. Nhãn cảnh báo điểm hệ 4 gây hiểu nhầm
Ưu tiên vừa. Đã tái hiện.

Với môn chỉ có 0,5/4, chatbot trả “Môn đang dưới 5 điểm” rồi hiện “0.5/4”. Nguồn là traLoiDuLieu dùng nhãn cố định cho monNguyCo, trong khi service có thể trả điểm hệ 4.

Giải pháp là giữ cả giá trị và hệ điểm trong dữ liệu cảnh báo. Dùng nhãn “Môn có điểm thấp cần chú ý” và hiển thị rõ hệ của từng môn, hoặc chia nhãn theo hệ.

Nghiệm thu với 0/10, 4/10, 0,5/4 và 1/4. Giữ nguyên ngưỡng cảnh báo của nghiệp vụ hiện tại.

## 6. Hướng dẫn LifeHub trong chatbot lệch chức năng hiện hành
Ưu tiên cao đối với mục xóa danh mục. Xác nhận bằng đối chiếu mã.

back/src/modules/rag/lifehub-guide.js, mục 10, nói xóa danh mục chỉ ẩn, giữ ngân sách và có thể khôi phục. Trong category.service.js, xoaDanhMuc chuyển giao dịch sang Khác, xóa ngân sách liên quan và xóa danh mục tự tạo hoặc giữ bản ghi đánh dấu cho mã mặc định.

Mục 3 nói OCR lịch chỉ chạy trong trình duyệt và máy chủ chỉ nhận dòng xác nhận. timetableImportJob.js có startWithAI/readWithAI gửi ảnh cho Gemini. Tên phiên bản hướng dẫn vẫn là 28/10/2026.

Giải pháp là cập nhật nội dung hướng dẫn theo hai luồng OCR và cơ chế xóa danh mục hiện hành. Dùng lại nội dung xác nhận đang hiển thị trên giao diện làm nguồn đối chiếu.

Nghiệm thu bằng các câu “Xóa danh mục có mất ngân sách không?”, “Khôi phục danh mục ở đâu?”, “Quét lịch bằng AI có gửi ảnh không?”. Giải pháp này chỉ thay văn bản hướng dẫn và các kiểm thử nội dung liên quan.

## 7. Tra tài chính của chatbot đọc toàn bộ lịch sử mỗi lần
Ưu tiên thấp, là điểm tối ưu khi dữ liệu tăng. Chưa đo tải lớn.

layDuLieuSinhVien luôn đọc giaoDich.findMany của toàn tài khoản trong nhánh tài chính, ngay cả khi chỉ cần thống kê tháng hiện tại. Khi tài khoản có nhiều giao dịch, thời gian và bộ nhớ tăng theo lịch sử.

Giải pháp là truyền kỳ cần hỏi xuống service. Câu tháng này dùng groupBy theo tháng. Chỉ tổng hợp lịch sử khi câu hỏi cần năm hoặc toàn thời gian. Giữ kết quả tiền và cách phân danh mục hiện tại.

Nghiệm thu với dữ liệu thử nhiều năm, so sánh tổng trước/sau và đo số dòng được đọc. Chỉ tối ưu sau khi các lỗi chọn kỳ đã được xử lý.

## 8. Metadata của trình mở local dễ gây chẩn đoán sai
Ưu tiên thấp. Xác nhận bằng đọc scripts/start-local.ps1.

Nếu dùng lại backend/frontend đang chạy, biến PID giữ null và status.json bị ghi lại với PID null. aiEnabled được ghi true dù thông tin này chưa phản ánh việc cấu hình nhà cung cấp thực sự sẵn sàng. Kiểm tra frontend chỉ nhận diện trang Vite, chưa đối chiếu đúng ứng dụng.

Giải pháp là lấy PID listener đã xác minh khi dùng lại tiến trình, ghi trạng thái AI theo endpoint trạng thái và đối chiếu dấu nhận diện LifeHub khi cần. Nên lưu thông tin tiến trình ngay sau lúc tạo để dễ xử lý lỗi khởi động từng phần.

Nghiệm thu bằng mở launcher hai lần, một dịch vụ khởi động lỗi và một ứng dụng khác đang dùng cổng 5173. Giữ nguyên địa chỉ local người dùng đang sử dụng.

## Thứ tự xử lý đề xuất

1. Sửa các câu trả sai kỳ và phạm vi GPA ở mục 1–3.
2. Sửa nội dung hướng dẫn sai ở mục 6.
3. Sửa lọc trạng thái và nhãn điểm ở mục 4–5.
4. Đồng bộ bộ kiểm thử theo file 03.
5. Tối ưu truy vấn và metadata ở mục 7–8 sau khi các luồng chính đạt.

Mỗi thay đổi nên là một nhóm nhỏ có ví dụ trước/sau. Sau từng nhóm, chạy kiểm thử chatbot và các API liên quan, sau đó kiểm tra lại frontend. Không thể cam kết rủi ro bằng không chỉ từ đọc mã, nên kết quả hồi quy là điều kiện để đưa bản sửa vào sử dụng.
