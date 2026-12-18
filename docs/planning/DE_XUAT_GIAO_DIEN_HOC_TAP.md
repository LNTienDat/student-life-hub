# Đề xuất cải tiến giao diện Học tập và Tài liệu

**Trạng thái:** Đề xuất thiết kế, chưa triển khai.

Mục tiêu là để sinh viên mở một bài đọc từ trang Học tập trong hai lần bấm, đọc được tài liệu dài trên điện thoại và so sánh điểm các môn khi xem trên máy tính.

## Điều hướng trong Học tập

Giữ **Học tập** trên thanh điều hướng chính. Bên trong có ba tab: **Điểm & môn học**, **Tài liệu** và **Ôn tập**. Luồng đọc là **Học tập → Tài liệu → tên bài**. Trong trang đọc, nút **Hỏi về tài liệu này** mở chatbot với tài liệu đang xem.

## Điểm & môn học

| Thành phần | Đề xuất |
| --- | --- |
| Học kỳ | Đặt nút **HK1-2024 ▾** cạnh tiêu đề. Bấm tên kỳ để đổi. Khi đang xem một kỳ, bỏ nhãn học kỳ lặp lại trên từng thẻ môn. |
| Quy đổi điểm | Gom lựa chọn 5, 8, 9 bậc và tùy chỉnh theo trường vào nút **Quy đổi điểm ⚙**. Chỉ hiện bảng chỉnh ngưỡng khi chọn tùy chỉnh. Giữ công tắc **Thang 10 / Thang 4** bên ngoài để đổi nhanh cách xem. |
| Thẻ môn | Dành cùng một vùng cao hai dòng cho tên môn. Ở hàng kế tiếp, đặt tín chỉ bên trái và điểm tổng kèm trạng thái, chẳng hạn **7.37/10 · Đạt**, bên phải. |
| Điểm thành phần | Thống nhất ba cột **Loại điểm**, **Trọng số**, **Điểm**. Căn phải số điểm và dùng đường kẻ mảnh giữa các hàng để dễ đối chiếu. |

Giữ màu xanh đặc trưng của LifeHub cho tab đang chọn và nút chính. Dùng màu xanh lá kèm chữ **Đạt** để người dùng nhận biết kết quả cả khi khó phân biệt màu.

## Thư viện tài liệu

Đặt tiêu đề **Tài liệu của tôi** và nút **+ Thêm tài liệu** ở đầu trang, ngay bên dưới là danh sách bài đọc. Mỗi dòng có tên tài liệu bấm được, số trang nếu có và nút **⋯** cho các thao tác phụ. Khi có thẻ đến hạn, hiển thị liên kết gọn như **Ôn 3 thẻ hôm nay** dẫn đến tab Ôn tập.

Bấm **+ Thêm tài liệu** để mở khung nhập ngay dưới tiêu đề. Khung có hai lựa chọn:

- **Tải tệp:** trên máy tính, xếp **Chọn tệp → Tên tài liệu → Lưu** trên một hàng. Sau khi chọn tệp, tự điền tên để người dùng sửa nếu cần. Đặt hướng dẫn định dạng và dung lượng cạnh trường chọn tệp.
- **Dán văn bản:** hiện ô tên và vùng nhập nội dung lớn khi người dùng chọn cách này.

Trên điện thoại, cho các trường xuống dòng để tên tệp và nút **Lưu** vẫn dễ thấy và dễ bấm.

## Trang đọc

Bấm tên bài để mở trang đọc có đường dẫn riêng. Thanh trên cùng có **← Tài liệu**, tên bài và nút **Aa** chỉnh cỡ chữ. Khi quay lại thư viện, giữ vị trí cuộn trong danh sách.

- **Bố cục:** dùng một vùng cuộn. Căn giữa cột nội dung rộng khoảng 65–75 ký tự mỗi dòng trên máy tính. Trên điện thoại, dùng gần hết chiều rộng và chừa lề hai bên.
- **Chữ:** bắt đầu với cỡ 17–18 px và giãn dòng khoảng 1,6. Kiểm tra cả giao diện sáng và tối.
- **Cấu trúc bài:** với tài liệu bài tập Python, trình bày tên chương thành tiêu đề, câu hỏi thành đoạn đậm và đáp án thành đoạn riêng. Giữ xuống dòng và thụt lề của mã nguồn khi dữ liệu gốc còn lưu được. Với PDF đã mất định dạng, ưu tiên đoạn văn dễ đọc và số trang để đối chiếu.
- **Trích dẫn:** hiển thị số trang khi đọc. Nhãn như “Đoạn 1” dành cho ngữ cảnh tra nguồn. Khi mở trích dẫn từ chatbot, đưa người dùng đến đúng đoạn và làm nổi phần được trích.

## Thứ tự ưu tiên và cách nghiệm thu

1. **Lối vào, thư viện và trang đọc.** Từ Học tập, bấm **Tài liệu** rồi bấm tên bài để đọc ngay. Khi mở thư viện, danh sách xuất hiện trước biểu mẫu. Thử đọc một chương dài trên điện thoại, mở trích dẫn và quay lại đúng vị trí trong danh sách.
2. **Học kỳ, quy đổi và thẻ điểm.** Thử đổi kỳ ngay cạnh tiêu đề, chuyển giữa hai thang điểm và chỉnh ngưỡng tùy chọn. Đặt môn có tên ngắn cạnh môn có tên dài hai dòng để kiểm tra điểm tổng của hai môn nằm cùng hàng.
