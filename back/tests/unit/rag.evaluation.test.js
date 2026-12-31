const { retrieve, chunkPages, verifiedAnswer } = require('../../src/modules/rag/rag.text');
const guide = require('../../src/modules/rag/lifehub-guide');

const doc = {
  id: 99,
  tieuDe: 'Library test fixture',
  tenTep: 'fixture.txt',
  cacDoan: chunkPages([
    {
      page: 1,
      text: 'Sinh viên được mượn tối đa 3 cuốn sách trong 14 ngày. Gia hạn sách phải thực hiện trước ngày trả. Đây là dữ liệu giả để kiểm thử.',
    },
  ]),
};

const pythonDoc1 = {
  id: 101,
  tieuDe: 'Giáo trình Python Chương 1',
  tenTep: 'python_ch1.txt',
  cacDoan: chunkPages([
    {
      page: 1,
      text: 'Chương 1: Tổng quan ngôn ngữ lập trình Python.\nTrình biên dịch dịch toàn bộ mã nguồn thành mã máy trước khi chạy. Ngược lại, trình thông dịch đọc và thực thi từng câu lệnh trực tiếp, ví dụ như Python.',
    },
  ]),
};

const cases = [
  { question: 'LifeHub tính GPA như thế nào?', expected: 1, guideOnly: false },
  { question: 'gpa tinh theo tin chi?', expected: 1, guideOnly: false },
  { question: 'Công thức tính điểm trung bình thế nào?', expected: 1, guideOnly: false },
  { question: 'Trọng số điểm vượt 100% được không?', expected: 1, guideOnly: false },
  { question: 'Thêm giờ hạn chót deadline', expected: 2, guideOnly: false },
  { question: 'Nộp bài trễ hạn xử lý ra sao?', expected: 2, guideOnly: false },
  { question: 'Nhập thời khóa biểu từ ảnh ra sao?', expected: 3, guideOnly: false },
  { question: 'nhap thoi khoa bieu tu anh', expected: 3, guideOnly: false },
  { question: 'Lịch học trùng giờ học kỳ', expected: 4, guideOnly: false },
  { question: 'Xin nghỉ học bù xem ở đâu?', expected: 3, guideOnly: false },
  { question: 'Số dư tháng là gì?', expected: 5, guideOnly: false },
  { question: 'Ngân sách cảnh báo chi tiêu', expected: 6, guideOnly: false },
  { question: 'Xuất Excel tháng đang chọn', expected: 7, guideOnly: false },
  { question: 'Đăng nhập nhiều tab tài khoản', expected: 8, guideOnly: false },
  { question: 'Dùng LifeHub trên web khi mất mạng', expected: 9, guideOnly: false },
  { question: 'Xóa danh mục có mất ngân sách không?', expected: 10, guideOnly: false },
  { question: 'Quét ảnh lịch học bằng Google Gemini', expected: 3, guideOnly: false },
  { question: 'Thư viện mượn sách tối đa bao nhiêu cuốn?', expected: 99, guideOnly: false },
  { question: 'Phân biệt trình biên dịch và trình thông dịch?', expected: 101, guideOnly: false },
  { question: 'quantum superconducting qubit', expected: null, guideOnly: false },
  { question: 'Điểm chuẩn ngành y dược 2030', expected: null, guideOnly: false },
  { question: 'Thư viện mượn sách tối đa bao nhiêu cuốn?', expected: null, guideOnly: true },
];

test.each(cases)('retrieval evaluation: $question ($guideOnly)', ({ question, expected, guideOnly }) => {
  const pool = guideOnly ? [guide] : [guide, doc, pythonDoc1];
  const first = retrieve(pool, question)[0];
  let actual = null;
  if (first) {
    actual = first.idTaiLieu === 99 || first.idTaiLieu === 101 ? first.idTaiLieu : first.trang;
  }
  expect(actual).toBe(expected);
});

test('verifiedAnswer separates optional AI-created illustrative example from document facts', () => {
  const sources = [{ ma: 'S1', noiDung: 'Trình thông dịch thực thi từng dòng lệnh trực tiếp.' }];
  const res = verifiedAnswer(
    JSON.stringify({
      duThongTin: true,
      cauTraLoi: [{ noiDung: 'Trình thông dịch thực thi từng dòng lệnh trực tiếp.', nguon: ['S1'] }],
      viDuMinhHoa: 'for i in range(3): print(i)',
    }),
    sources,
  );
  expect(res?.duThongTin).toBe(true);
  expect(res?.coViDuAI).toBe(true);
  expect(res?.traLoi).toContain('[S1]');
  expect(res?.traLoi).toContain('do AI tạo thêm');
});
