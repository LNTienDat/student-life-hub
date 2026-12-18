import { test, expect } from './fixtures.js';

test('student daily flow: 7-day view, start task with links from Today, quick expense copy, and Profile exports', async ({ session: page, account }) => {
  const dueSoon = new Date(Date.now() + 36 * 3600 * 1000).toISOString();
  const createdDl = await account.api('POST', '/deadline', {
    tieuDe: 'Bài Cơ sở dữ liệu',
    hanChot: dueSoon,
    doUuTien: 'cao',
    moTa: JSON.stringify({
      __slhMeta: 1,
      note: 'Hoàn thiện ERD và câu truy vấn',
      briefUrl: 'https://example.edu/csdl-de.pdf',
      submitUrl: 'https://lms.example.edu/csdl-nop',
      remindMinutes: 2880,
    }),
    checklist: [{ id: 'step-1', title: 'Vẽ sơ đồ ERD', done: false }],
  });
  const dlId = createdDl.deadline.id;

  // 1. Dashboard Today + 7-day view + click straight to deadline detail
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/dashboard');
  await expect(page.getByText('Bài Cơ sở dữ liệu')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở trang nộp bài' })).toHaveAttribute('href', 'https://lms.example.edu/csdl-nop');

  await page.getByRole('button', { name: '7 ngày tới', exact: true }).click();
  await expect(page.getByLabel('Lịch tổng hợp 7 ngày tới')).toContainText('Bài Cơ sở dữ liệu');

  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await page.getByRole('link', { name: 'Bài Cơ sở dữ liệu' }).click();
  await expect(page).toHaveURL(new RegExp(`/deadline\\?open=${dlId}`));

  const detailDialog = page.getByRole('dialog', { name: 'Bài Cơ sở dữ liệu' });
  await expect(detailDialog).toBeVisible();
  await expect(detailDialog.getByRole('link', { name: 'Mở link đề bài' })).toHaveAttribute('href', 'https://example.edu/csdl-de.pdf');
  await expect(detailDialog.getByRole('link', { name: 'Mở trang nộp bài' })).toHaveAttribute('href', 'https://lms.example.edu/csdl-nop');
  await detailDialog.getByRole('checkbox', { name: 'Vẽ sơ đồ ERD' }).check();
  await detailDialog.getByRole('button', { name: 'Nhắc lại tối nay' }).click();
  await expect(detailDialog.getByRole('button', { name: /Đã hẹn nhắc tối nay/ })).toBeVisible();
  await detailDialog.getByRole('button', { name: 'Đóng' }).click();

  // 2. Finance quick expense preset & copy
  await page.goto('/tai-chinh');
  await page.getByRole('button', { name: /Ăn trưa · 35k/ }).click();
  await expect(page.getByLabel('Mô tả', { exact: true })).toHaveValue('Ăn trưa');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.getByRole('button', { name: /Ăn uống/ }).click();
  await expect(page.getByRole('button', { name: /Sao chép giao dịch/ }).first()).toBeVisible();

  // 3. Streamlined Profile page + page-level exports stay intact on Finance/Academic
  await page.goto('/ho-so');
  await expect(page.getByRole('region', { name: 'Xuất dữ liệu của tôi' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Góp ý & Báo lỗi' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Quyền riêng tư' })).toHaveAttribute('href', '/chinh-sach#quyen-rieng-tu');
  await expect(page.getByRole('link', { name: 'Điều khoản' })).toHaveAttribute('href', '/chinh-sach#dieu-khoan');
  await page.getByRole('button', { name: 'Trợ giúp & Góp ý' }).click();
  const helpDialog = page.getByRole('dialog', { name: 'Trợ giúp & Góp ý' });
  await expect(helpDialog).toBeVisible();
  await helpDialog.getByRole('button', { name: 'Đóng' }).click();

  await page.goto('/tai-chinh');
  await expect(page.getByRole('button', { name: 'Xuất Excel' })).toBeVisible();
  await page.goto('/mon-hoc');
  await expect(page.getByRole('button', { name: 'Xuất bảng điểm ra file PDF' })).toBeVisible();
});

test('deadline and finance adjustments: no pct in hint, no trash panel, wider chart, daily split, and reusable templates', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  // 1 + 2. Deadline adjustments
  const doneDl = (await account.api('POST', '/deadline', { tieuDe: 'Việc đã xong', hanChot: '2026-12-20T23:59:00+07:00', doUuTien: 'thap' })).deadline;
  await account.api('PATCH', `/deadline/${doneDl.id}/hoan-thanh`);
  const delDl = (await account.api('POST', '/deadline', { tieuDe: 'Việc bị xóa', hanChot: '2026-12-21T23:59:00+07:00', doUuTien: 'thap' })).deadline;
  await account.api('DELETE', `/deadline/${delDl.id}`);

  await page.goto('/deadline');
  const completedSummary = page.locator('summary').filter({ hasText: 'Đã hoàn thành (1)' });
  await expect(completedSummary).toBeVisible();
  await completedSummary.click();
  await expect(page.getByText('Việc đã xong')).toBeVisible();
  await expect(page.locator('summary').filter({ hasText: 'Đã xóa' })).toHaveCount(0);

  await expect(page.getByText('Tính từ lúc hoàn thành.')).toHaveCount(0);

  // Streamlined DeadlineForm: only core fields visible by default, Chi tiết expands inline, URL error auto-opens Chi tiết
  await page.getByRole('button', { name: 'Tạo deadline', exact: true }).click();
  const createDialog = page.getByRole('dialog', { name: 'Tạo deadline mới' });
  await expect(createDialog.getByLabel('Nhắc trước hạn')).toHaveCount(0);
  await expect(createDialog.getByRole('checkbox', { name: /Đánh dấu là Lịch thi/ })).toHaveCount(0);
  await expect(createDialog.getByRole('button', { name: /Thêm bước/ })).toHaveCount(0);
  const detailsBtn = createDialog.getByRole('button', { name: 'Chi tiết', exact: true });
  await expect(detailsBtn).toHaveAttribute('aria-expanded', 'false');

  await createDialog.getByLabel('Tên công việc').fill('Thi cuối kỳ CSDL');
  await createDialog.getByLabel('Độ ưu tiên').selectOption('thap');
  await expect(createDialog.getByText(/Gợi ý:/)).toBeHidden();

  await detailsBtn.click();
  await expect(detailsBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(createDialog.getByText(/Gợi ý:/)).toBeVisible();
  await expect(createDialog.getByText(/%\)/)).toHaveCount(0);
  await createDialog.getByRole('button', { name: 'Áp dụng' }).click();
  await createDialog.getByLabel('Link đề bài', { exact: true }).fill('not-a-valid-url');
  await detailsBtn.click();
  await expect(detailsBtn).toHaveAttribute('aria-expanded', 'false');
  await createDialog.getByRole('button', { name: 'Lưu công việc', exact: true }).click();
  await expect(detailsBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(createDialog.getByLabel('Link đề bài', { exact: true })).toHaveValue('not-a-valid-url');
  await expect(createDialog.getByRole('alert')).toBeVisible();
  await createDialog.getByLabel('Link đề bài', { exact: true }).fill('');
  await createDialog.getByRole('button', { name: 'Đóng' }).click();
  const discardDialog = page.getByRole('alertdialog', { name: 'Bỏ thay đổi?' });
  await expect(discardDialog).toBeVisible();
  await expect(discardDialog.getByRole('button', { name: 'Tiếp tục nhập', exact: true })).toBeVisible();
  await discardDialog.getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
  await expect(createDialog).toHaveCount(0);

  // Editing an existing deadline with hidden remind/checklist preserves metadata and auto-opens Chi tiết when briefUrl exists
  const legacyDl = (await account.api('POST', '/deadline', {
    tieuDe: 'Deadline cũ có metadata',
    hanChot: '2026-12-22T23:59:00+07:00',
    doUuTien: 'binh_thuong',
    moTa: JSON.stringify({ __slhMeta: 1, note: 'Ghi chú cũ', briefUrl: 'https://example.edu/de.pdf', remindMinutes: 60 }),
    checklist: [{ id: 's1', title: 'Bước 1', done: true }],
  })).deadline;
  await page.reload();
  await page.getByRole('button', { name: 'Sửa deadline: Deadline cũ có metadata', exact: true }).click();
  const editDlDialog = page.getByRole('dialog', { name: 'Cập nhật deadline' });
  await expect(editDlDialog.getByRole('button', { name: 'Chi tiết', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await editDlDialog.getByLabel('Tên công việc').fill('Deadline cũ đã sửa tên');
  await editDlDialog.getByRole('button', { name: 'Cập nhật', exact: true }).click();
  await expect(editDlDialog).toHaveCount(0);
  const allDeadlines = (await account.api('GET', '/deadline')).deadlines;
  const savedLegacy = allDeadlines.find((item) => item.id === legacyDl.id);
  expect(savedLegacy.checklist).toEqual([{ id: 's1', title: 'Bước 1', done: true }]);
  expect(JSON.parse(savedLegacy.moTa).remindMinutes).toBe(60);

  // 3 + 4 + 5. Finance adjustments
  await account.api('POST', '/finance/ngan-sach', { danhMuc: 'an_uong', soTienToiDa: 3000000, thang: 12, nam: 2026 });
  await account.api('POST', '/finance/giao-dich', { loai: 'thu', danhMuc: 'luong', soTien: 3000000, moTa: 'Trợ cấp', ngayGiaoDich: '2026-12-01' });
  await page.goto('/tai-chinh');

  const budgetHeading = page.getByRole('heading', { name: /Ngân sách/ });
  const chartHeading = page.getByRole('heading', { name: /Thu\/chi 6 tháng/ });
  await expect(budgetHeading).toBeVisible();
  await expect(chartHeading).toBeVisible();
  const budgetBox = await budgetHeading.locator('..').locator('..').boundingBox();
  const chartBox = await chartHeading.locator('..').boundingBox();
  expect(chartBox.width).toBeGreaterThan(budgetBox.width);

  const forecastSection = page.getByRole('region', { name: 'Chia chi tiêu thông minh' });
  await expect(forecastSection).toContainText('Còn lại');
  await expect(forecastSection).toContainText('Gợi ý');
  await expect(forecastSection).toContainText(/Còn \d+ ngày/);
  await expect(forecastSection.getByRole('button', { name: 'Theo tuần' })).toHaveCount(0);

  const quickBar = page.getByRole('region', { name: 'Ghi nhanh hay dùng' });
  await quickBar.getByRole('button', { name: 'Thêm mẫu', exact: true }).click();
  const tplDialog = page.getByRole('dialog', { name: 'Lưu mẫu ghi nhanh' });
  await tplDialog.getByLabel('Tên mẫu').fill('Ăn');
  await tplDialog.getByLabel('Số tiền').fill('30000');
  await tplDialog.getByRole('button', { name: 'Lưu mẫu' }).click();
  await expect(quickBar.getByRole('button', { name: 'Ăn · 30.000 đ' })).toBeVisible();

  await page.reload();
  const quickBarReloaded = page.getByRole('region', { name: 'Ghi nhanh hay dùng' });
  await expect(quickBarReloaded.getByRole('button', { name: 'Ăn · 30.000 đ' })).toBeVisible();
  await quickBarReloaded.getByRole('button', { name: 'Ăn · 30.000 đ' }).click();

  await page.getByLabel('Ngày giao dịch').fill('2026-12-05');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();

  const foodGroup = page.locator('[data-category-group="chi:an_uong"]');
  await expect(foodGroup).toContainText('1 giao dịch');
  await foodGroup.getByRole('button').first().click();
  await expect(foodGroup.getByText('05/12/2026')).toBeVisible();
  await expect(foodGroup.getByText(/-30\.000\s*₫/).first()).toBeVisible();
  await expect(quickBarReloaded.getByRole('button', { name: 'Ăn · 30.000 đ' })).toBeVisible();
});

test('subject grade modes: Gọn gàng default, independent expand/collapse, Chi tiết all-open, and scale switch', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK1-2026' });

  const net = (await account.api('POST', '/academic/mon-hoc', { ten: 'Mạng máy tính', tinChi: 3, hocKy: 'HK1-2026' })).monHoc;
  await account.api('POST', `/academic/mon-hoc/${net.id}/diem`, { loaiDanhGia: 'Chuyên cần', diem: 8, trongSo: 10 });
  await account.api('POST', `/academic/mon-hoc/${net.id}/diem`, { loaiDanhGia: 'Giữa kỳ', diem: 7.5, trongSo: 30 });
  await account.api('POST', `/academic/mon-hoc/${net.id}/diem`, { loaiDanhGia: 'Cuối kỳ', diem: 7.5, trongSo: 60 });

  await account.api('POST', '/academic/mon-hoc', { ten: 'Thực tập doanh nghiệp', tinChi: 2, hocKy: 'HK1-2026' });

  await page.goto('/mon-hoc');

  const modeGroup = page.getByRole('group', { name: 'Chế độ xem môn học' });
  await expect(modeGroup.getByRole('button', { name: 'Gọn gàng' })).toHaveAttribute('aria-pressed', 'true');

  const netToggle = page.getByRole('button', { name: /^Mạng máy tính/ });
  const internToggle = page.getByRole('button', { name: /^Thực tập doanh nghiệp/ });
  await expect(netToggle).toContainText('3 tín chỉ');
  await expect(netToggle).toContainText('7.55/10');
  await expect(netToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(internToggle).toContainText('2 tín chỉ');
  await expect(internToggle).toContainText('Chưa có điểm');
  await expect(internToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Chuyên cần')).toHaveCount(0);

  // Switch to Thang 4 while compact
  await page.getByRole('button', { name: 'Thang 4', exact: true }).click();
  await expect(netToggle).toContainText('3.0/4');

  // Expand Mạng máy tính only -> Thực tập stays collapsed
  await netToggle.click();
  await expect(netToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Chuyên cần')).toBeVisible();
  await expect(page.getByText('Giữa kỳ')).toBeVisible();
  await expect(page.getByText('Cuối kỳ')).toBeVisible();
  await expect(internToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('button', { name: 'Thêm điểm cho môn Thực tập doanh nghiệp' })).toHaveCount(0);

  // Collapse Mạng máy tính again
  await netToggle.click();
  await expect(netToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('Chuyên cần')).toHaveCount(0);

  // Switch to Chi tiết -> all open
  await modeGroup.getByRole('button', { name: 'Chi tiết' }).click();
  await expect(netToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(internToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Chuyên cần')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thêm điểm cho môn Thực tập doanh nghiệp' })).toBeVisible();

  // Individual toggle works inside Chi tiết too, and switching Thang 10 updates scores
  await page.getByRole('button', { name: 'Thang 10', exact: true }).click();
  await expect(netToggle).toContainText('7.55/10');
  await internToggle.click();
  await expect(internToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(netToggle).toHaveAttribute('aria-expanded', 'true');

  // Back to Gọn gàng collapses everything
  await modeGroup.getByRole('button', { name: 'Gọn gàng' }).click();
  await expect(netToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(internToggle).toHaveAttribute('aria-expanded', 'false');
});

test('official summary grades: create, scale-4-only scope, mixed sources, validation, PDF export & multi-row batch entry', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK1-2026' });

  await page.goto('/mon-hoc');

  // 1. Add summary-only subject: Nguyên lý hệ điều hành (2 TC, 5.6, 2, C)
  await page.getByRole('button', { name: 'Thêm môn', exact: true }).first().click();
  const dialog1 = page.getByRole('dialog', { name: 'Thêm môn học mới' });
  await dialog1.getByLabel('Tên môn học').fill('Nguyên lý hệ điều hành');
  await dialog1.getByLabel('Tín chỉ').fill('2');
  await dialog1.getByLabel('Học kỳ').fill('HK1-2026');
  await dialog1.getByRole('button', { name: 'Nhập điểm tổng kết' }).click();

  // Criterion 7: missing summary disables save; invalid letter shows validation
  await expect(dialog1.getByRole('button', { name: 'Lưu môn học' })).toBeDisabled();
  await dialog1.getByLabel('Điểm chữ').fill('A+');
  await expect(dialog1.getByRole('alert')).toContainText('chưa có ánh xạ');
  await expect(dialog1.getByRole('button', { name: 'Lưu môn học' })).toBeDisabled();

  await dialog1.getByLabel('Điểm hệ 10').fill('5.6');
  await dialog1.getByLabel('Điểm hệ 4').fill('2');
  await dialog1.getByLabel('Điểm chữ').fill('C');
  await dialog1.getByRole('button', { name: 'Lưu môn học' }).click();

  const osToggle = page.getByRole('button', { name: /^Nguyên lý hệ điều hành/ });
  await expect(osToggle).toContainText('2 tín chỉ');
  await expect(osToggle).toContainText('5.60/10');
  await osToggle.click();
  await expect(page.getByText('Kết quả trường công bố')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sửa điểm tổng kết' })).toBeVisible();
  await expect(page.getByText('Chuyên cần')).toHaveCount(0);

  // 2. Add scale-4-only subject (3 TC, 3.0) via API/UI and check scale-10 GPA scope + missing label
  await page.getByRole('button', { name: 'Thêm môn', exact: true }).first().click();
  const dialog2 = page.getByRole('dialog', { name: 'Thêm môn học mới' });
  await dialog2.getByLabel('Tên môn học').fill('Lập trình tổng kết');
  await dialog2.getByLabel('Tín chỉ').fill('3');
  await dialog2.getByLabel('Học kỳ').fill('HK1-2026');
  await dialog2.getByRole('button', { name: 'Nhập điểm tổng kết' }).click();
  await dialog2.getByLabel('Điểm hệ 4').fill('3.0');
  await dialog2.getByRole('button', { name: 'Lưu môn học' }).click();

  const progToggle = page.getByRole('button', { name: /^Lập trình tổng kết/ });
  await expect(progToggle).toContainText('Chưa có điểm hệ 10');
  await expect(page.getByText('GPA hệ 10 trên 2/5 tín chỉ')).toBeVisible();

  await page.getByRole('button', { name: 'Thang 4', exact: true }).click();
  await expect(progToggle).toContainText('3.0/4');

  // 3. Mixed component + official summary subject: switch source and verify PDF endpoint succeeds
  const compSub = (await account.api('POST', '/academic/mon-hoc', { ten: 'Thuật toán', tinChi: 3, hocKy: 'HK1-2026' })).monHoc;
  await account.api('POST', `/academic/mon-hoc/${compSub.id}/diem`, { loaiDanhGia: 'Giữa kỳ', diem: 7.0, trongSo: 100 });
  await account.api('PUT', `/academic/mon-hoc/${compSub.id}`, { tongKetDiem10: 8.5, tongKetDiem4: 4.0, tongKetDiemChu: 'A', nguonDiem: 'tong_ket' });

  await page.reload();
  await page.getByRole('button', { name: 'Thang 10', exact: true }).click();
  const algoToggle = page.getByRole('button', { name: /^Thuật toán/ });
  await expect(algoToggle).toContainText('8.50/10');
  await algoToggle.click();
  await expect(page.getByText('Nguồn tính GPA:')).toBeVisible();
  await page.getByRole('button', { name: 'Tạm tính từ thành phần', exact: true }).click();
  await expect(algoToggle).toContainText('7.00/10');
  await page.getByRole('button', { name: 'Trường công bố', exact: true }).click();
  await expect(algoToggle).toContainText('8.50/10');

  const [pdfDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Xuất bảng điểm ra file PDF' }).click(),
  ]);
  expect(pdfDownload.suggestedFilename()).toBe('bang-diem.pdf');

  // 4. Multi-row summary batch entry in TranscriptImportModal
  await page.getByRole('button', { name: 'Tùy chọn thêm môn học', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Nhập bảng điểm từ ảnh' }).click();
  const importDialog = page.getByRole('dialog', { name: 'Quét bảng điểm từ ảnh' });
  await importDialog.getByRole('button', { name: 'Nhập nhiều dòng' }).click();
  await importDialog.getByPlaceholder('Tên môn học').fill('Kiến trúc máy tính');
  await importDialog.getByLabel(/Điểm hệ 10/).fill('8.2');
  await importDialog.getByLabel(/Điểm hệ 4/).fill('3.5');
  await importDialog.getByLabel(/Điểm chữ/).fill('B+');
  await importDialog.getByRole('button', { name: /Lưu 1 môn học/ }).click();

  await expect(page.getByRole('button', { name: /^Kiến trúc máy tính/ })).toContainText('8.20/10');
});

test('exam schedule on timetable: week-scoped display, class overlap, cross-screen room edit, and cancellation', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  // Compute Wednesday of the current Monday-based week so it sits on an active weekday column.
  const now = new Date();
  const offsetToMon = (now.getDay() + 6) % 7;
  const wed = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetToMon + 2);
  const wedStr = `${wed.getFullYear()}-${String(wed.getMonth() + 1).padStart(2, '0')}-${String(wed.getDate()).padStart(2, '0')}`;

  await account.api('POST', '/thoi-khoa-bieu', {
    tenMon: 'Lập trình Python',
    phongHoc: 'A101',
    thu: 4,
    gioBatDau: '07:30',
    gioKetThuc: '09:30',
  });

  await page.goto('/thoi-khoa-bieu');
  await expect(page.getByRole('heading', { name: 'Lập trình Python', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Tùy chọn thêm lịch', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Thêm lịch thi' }).click();

  const examDialog = page.getByRole('dialog', { name: 'Thêm lịch thi' });
  await expect(examDialog.getByLabel('Học kỳ (tùy chọn)')).toHaveCount(0);
  await examDialog.getByLabel('Môn thi').fill('Lập trình Python');
  await examDialog.getByLabel('Ngày thi').fill(wedStr);
  await examDialog.getByLabel('Giờ thi').fill('08:00');
  await examDialog.getByLabel('Giờ kết thúc').fill('09:30');
  await examDialog.getByLabel('Phòng thi').fill('B203');
  await examDialog.getByRole('button', { name: 'Lưu lịch thi' }).click();

  await expect(page.getByText('Thi · Lập trình Python').first()).toBeVisible();
  await expect(page.getByText('Phòng B203').first()).toBeVisible();
  await expect(page.getByText('Trùng giờ học').first()).toBeVisible();
  await expect(page.getByText('Trùng lịch thi').first()).toBeVisible();

  // Must NOT repeat on next week
  await page.getByRole('button', { name: 'Tuần sau' }).click();
  await expect(page.getByText('Thi · Lập trình Python')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tuần trước' }).click();
  await expect(page.getByText('Thi · Lập trình Python').first()).toBeVisible();

  // Edit room B203 -> B205 and verify sync across Timetable, Deadline, and Today 7-day
  await page.getByRole('button', { name: /Thi · Lập trình Python/ }).first().click();
  const editDialog = page.getByRole('dialog', { name: 'Cập nhật lịch thi' });
  await editDialog.getByLabel('Phòng thi').fill('B205');
  await editDialog.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(page.getByText('Phòng B205').first()).toBeVisible();

  await page.goto('/deadline');
  await expect(page.getByText('Phòng B205').first()).toBeVisible();

  await page.goto('/dashboard');
  await page.getByRole('button', { name: '7 ngày tới', exact: true }).click();
  await expect(page.getByLabel('Lịch tổng hợp 7 ngày tới')).toContainText('B205');

  // Cancel exam from timetable
  await page.goto('/thoi-khoa-bieu');
  await page.getByRole('button', { name: /Thi · Lập trình Python/ }).first().click();
  await page.getByRole('dialog', { name: 'Cập nhật lịch thi' }).getByRole('button', { name: 'Hủy lịch thi' }).click();
  await expect(page.getByText('Thi · Lập trình Python')).toHaveCount(0);

  await page.goto('/deadline');
  await expect(page.getByText('Thi · Lập trình Python')).toHaveCount(0);
});

test('finance quick-log template manager: max-5 pins, unified delete, 6s undo timer, top forecast position, and mobile layout', async ({ session: page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tai-chinh');

  // Verify Chia chi tiêu thông minh appears above Ngân sách and right below Ghi nhanh hay dùng
  const quickBar = page.getByRole('region', { name: 'Ghi nhanh hay dùng' });
  const forecastRegion = page.getByRole('region', { name: 'Chia chi tiêu thông minh' });
  const budgetHeading = page.getByRole('heading', { name: /Ngân sách/ });
  await expect(forecastRegion).toHaveCount(1);
  const quickBox = await quickBar.boundingBox();
  const forecastBox = await forecastRegion.boundingBox();
  const budgetBox = await budgetHeading.boundingBox();
  expect(forecastBox.y).toBeGreaterThan(quickBox.y);
  expect(forecastBox.y).toBeLessThan(budgetBox.y);

  // Add 2 custom templates so total reaches 6 (5/5 pinned + 1 unpinned)
  for (const [name, amt] of [['Ăn sáng', '30000'], ['Bún bò siêu dài nhiều topping', '45000']]) {
    await quickBar.getByRole('button', { name: 'Thêm mẫu', exact: true }).click();
    const saveDialog = page.getByRole('dialog', { name: 'Lưu mẫu ghi nhanh' });
    await saveDialog.getByLabel('Tên mẫu').fill(name);
    await saveDialog.getByLabel('Số tiền').fill(amt);
    await saveDialog.getByRole('button', { name: 'Lưu mẫu' }).click();
  }

  await expect(quickBar.getByRole('button', { name: /Ăn sáng · 30\.000 đ/ })).toBeVisible();
  await quickBar.getByRole('button', { name: /Ăn sáng · 30\.000 đ/ }).click();
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();

  // Open All Templates modal: compact header without 5/5 counter, check 5-pin cap, unpin 1, pin 6th, and remove duplicate Lưu mẫu mới button
  await quickBar.getByRole('button', { name: 'Tất cả mẫu (6)' }).click();
  const allModal = page.getByRole('dialog', { name: /^Tất cả mẫu \(\d+\)$/ });
  await expect(allModal.getByRole('button', { name: 'Lưu mẫu mới' })).toHaveCount(0);
  await expect(allModal).not.toContainText('Đã ghim ra hàng ghi nhanh');
  await expect(allModal.locator('button[aria-pressed="true"][aria-label^="Bỏ ghim mẫu "]')).toHaveCount(5);

  const unpinnedBtn = allModal.locator('li', { hasText: 'Bún bò siêu dài nhiều topping' }).getByRole('button', { name: 'Ghim mẫu Bún bò siêu dài nhiều topping' });
  await unpinnedBtn.click();
  await expect(allModal.getByRole('alert')).toContainText('Bạn đã ghim 5 mẫu');

  await allModal.locator('li', { hasText: 'Ăn trưa' }).getByRole('button', { name: 'Bỏ ghim mẫu Ăn trưa' }).click();
  await expect(allModal.locator('button[aria-pressed="true"][aria-label^="Bỏ ghim mẫu "]')).toHaveCount(4);
  await allModal.locator('li', { hasText: 'Bún bò siêu dài nhiều topping' }).getByRole('button', { name: 'Ghim mẫu Bún bò siêu dài nhiều topping' }).click();
  await expect(allModal.locator('button[aria-pressed="true"][aria-label^="Bỏ ghim mẫu "]')).toHaveCount(5);

  // Manage mode: no up/down move buttons, keyboard drag handle reorder + Escape cancel, unified Trash icon + undo
  await allModal.getByRole('button', { name: 'Quản lý mẫu' }).click();
  await expect(allModal.getByRole('button', { name: 'Ẩn mẫu' })).toHaveCount(0);
  await expect(allModal.getByRole('button', { name: /Di chuyển lên|Di chuyển xuống/i })).toHaveCount(0);

  const dragHandle = allModal.getByRole('button', { name: 'Kéo để sắp xếp mẫu Bún bò siêu dài nhiều topping' });
  await dragHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Escape');
  await expect(allModal).toBeVisible();

  await dragHandle.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  const orderAfterDrag = await allModal.locator('li').allInnerTexts();

  await allModal.locator('li', { hasText: 'Ăn sáng' }).getByRole('button', { name: 'Xóa mẫu Ăn sáng' }).click();
  await expect(allModal.getByRole('status')).toContainText('Đã xóa mẫu “Ăn sáng”');
  await expect(page.getByRole('dialog', { name: /^Tất cả mẫu \(5\)$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Sửa giao dịch|Thêm giao dịch/ })).toHaveCount(0);

  await allModal.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(allModal.getByRole('status')).toHaveCount(0);
  await expect(allModal.locator('li', { hasText: 'Ăn sáng' })).toBeVisible();

  await allModal.locator('li', { hasText: 'Ăn sáng' }).getByRole('button', { name: 'Xóa mẫu Ăn sáng' }).click();
  await allModal.locator('li', { hasText: 'Gửi xe' }).getByRole('button', { name: 'Xóa mẫu Gửi xe' }).click();
  await expect(allModal.getByRole('status')).toContainText('Đã xóa mẫu “Gửi xe”');

  // Wait 6.3s so auto-dismiss clears Undo status
  await page.waitForTimeout(6300);
  await expect(allModal.getByRole('status')).toHaveCount(0);

  await allModal.getByRole('button', { name: 'Đóng' }).click();

  // Verify Dùng mẫu + Đóng does not save a transaction or change pinned order
  await quickBar.getByRole('button', { name: 'Tất cả mẫu (4)' }).click();
  await page.getByRole('dialog', { name: /^Tất cả mẫu \(4\)$/ }).getByRole('button', { name: 'Dùng mẫu Bún bò siêu dài nhiều topping' }).click();
  const useTemplateDialog = page.getByRole('dialog', { name: 'Thêm giao dịch mới' });
  await expect(useTemplateDialog.getByLabel('Số tiền', { exact: true })).toHaveValue('45 000');
  await useTemplateDialog.getByRole('button', { name: 'Đóng' }).click();
  await page.getByRole('alertdialog', { name: 'Bỏ thay đổi?' }).getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
  await expect(useTemplateDialog).toHaveCount(0);

  await page.reload();

  const quickBarAfter = page.getByRole('region', { name: 'Ghi nhanh hay dùng' });
  await expect(quickBarAfter.getByRole('button', { name: 'Tất cả mẫu (4)' })).toBeVisible();
  await expect(quickBarAfter.getByRole('button', { name: /Ăn sáng/ })).toHaveCount(0);
  await expect(quickBarAfter.getByRole('button', { name: /Gửi xe/ })).toHaveCount(0);
  const bunBoBtn = quickBarAfter.getByRole('button', { name: /Bún bò siêu dài nhiều topping/ });
  await expect(bunBoBtn).toBeVisible();
  // Verify category suggestion bar is simplified (no % or "Đã học") and opens inside modal
  await page.getByRole('button', { name: 'Thêm giao dịch', exact: true }).click();
  const txDialog = page.getByRole('dialog', { name: 'Thêm giao dịch mới' });
  await expect(txDialog).toBeVisible();
  await txDialog.getByLabel('Mô tả', { exact: true }).fill('Đổ xăng xe máy');
  await expect(txDialog.getByText(/Gợi ý danh mục:/)).toBeVisible();
  await expect(txDialog.getByText(/Đã học \d+ mẫu/)).toHaveCount(0);
  await expect(txDialog.getByText(/\(\d+%\)/)).toHaveCount(0);
  await txDialog.getByRole('button', { name: 'Áp dụng', exact: true }).click();
  // Hidden once category matches predicted category
  await expect(txDialog.getByText(/Gợi ý danh mục:/)).toHaveCount(0);
  await txDialog.getByRole('button', { name: 'Đóng' }).click();
  await page.getByRole('alertdialog', { name: 'Bỏ thay đổi?' }).getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
  // Relative drag order persists across reload (Bún bò should appear before the 4th original pinned item)
  const bunBoIndexInReordered = orderAfterDrag.findIndex((text) => text.includes('Bún bò siêu dài nhiều topping'));
  await quickBarAfter.getByRole('button', { name: 'Tất cả mẫu (4)' }).click();
  const persistedItems = await page.getByRole('dialog', { name: /^Tất cả mẫu \(4\)$/ }).locator('li').allInnerTexts();
  expect(persistedItems.findIndex((t) => t.includes('Bún bò siêu dài nhiều topping'))).toBeLessThan(bunBoIndexInReordered + 1);
  await page.getByRole('dialog', { name: /^Tất cả mẫu \(4\)$/ }).getByRole('button', { name: 'Đóng' }).click();

  const foodGroup = page.locator('[data-category-group="chi:an_uong"]');
  await expect(foodGroup).toContainText('1 giao dịch');

  // Verify narrow mobile viewport stays free of horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  const overflowX = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflowX).toBeLessThanOrEqual(1);
});

test('resilience fixes: exam fetch retry banner, semester-scoped exams, partial doc export 2/3, and storage warning', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK1-2026' });

  const now = new Date();
  const offsetToMon = (now.getDay() + 6) % 7;
  const thu = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offsetToMon + 3);
  const thuStr = `${thu.getFullYear()}-${String(thu.getMonth() + 1).padStart(2, '0')}-${String(thu.getDate()).padStart(2, '0')}`;

  await account.api('POST', '/thoi-khoa-bieu', {
    tenMon: 'Môn học kỳ 1',
    phongHoc: 'C101',
    thu: 2,
    gioBatDau: '07:00',
    gioKetThuc: '09:00',
    hocKy: 'HK1-2026',
  });
  await account.api('POST', '/deadline', {
    tieuDe: 'Thi · Môn thi kỳ 1',
    hanChot: `${thuStr}T08:00:00+07:00`,
    doUuTien: 'cao',
    moTa: JSON.stringify({ __slhMeta: 1, isExam: true, examRoom: 'P101', hocKy: 'HK1-2026' }),
  });
  await account.api('POST', '/deadline', {
    tieuDe: 'Thi · Môn thi kỳ 2',
    hanChot: `${thuStr}T10:00:00+07:00`,
    doUuTien: 'cao',
    moTa: JSON.stringify({ __slhMeta: 1, isExam: true, examRoom: 'P202', hocKy: 'HK2-2026' }),
  });

  // 1. Fail only the deadline request while timetable succeeds -> show exam error banner + retry cleanly
  let failDeadlines = true;
  await page.route('**/api/deadline*', (route) => {
    if (failDeadlines && route.request().method() === 'GET') {
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Network error' }) });
    }
    return route.continue();
  });

  await page.goto('/thoi-khoa-bieu');
  await expect(page.getByRole('heading', { name: 'Môn học kỳ 1', exact: true })).toBeVisible();
  const examAlert = page.getByRole('alert').filter({ hasText: 'Chưa cập nhật được lịch thi' });
  await expect(examAlert).toBeVisible();
  await expect(page.getByText('Thi · Môn thi kỳ 1')).toHaveCount(0);

  failDeadlines = false;
  await examAlert.getByRole('button', { name: 'Thử lại' }).click();
  await expect(examAlert).toHaveCount(0);
  await expect(page.getByText('Thi · Môn thi kỳ 1').first()).toBeVisible();
  // Desktop grid + mobile DOM each hold 1 card -> total count 2, so 1 exam instance rendered
  await expect(page.getByRole('button', { name: /Thi · Môn thi kỳ 1/ })).toHaveCount(1);

  // 2. Semester isolation: HK1-2026 hides HK2-2026 exam, switching to HK2-2026 from Header shows only HK2-2026 exam
  await expect(page.getByText('Thi · Môn thi kỳ 2')).toHaveCount(0);
  await page.locator('header').getByRole('button', { name: 'Chọn học kỳ', exact: true }).click();
  const semDialog = page.getByRole('dialog', { name: 'Đổi học kỳ' });
  await semDialog.getByLabel('Nhập học kỳ mới').fill('HK2-2026');
  await semDialog.getByRole('button', { name: 'Áp dụng học kỳ' }).click();
  await expect(semDialog).toHaveCount(0);
  await expect(page.getByText('Thi · Môn thi kỳ 2').first()).toBeVisible();
  await expect(page.getByText('Thi · Môn thi kỳ 1')).toHaveCount(0);

  // 3. Holiday API failure uses local cache + Retry button recovers cleanly while preserving personal deadlines
  let failHolidays = false;
  await page.route('**/api/holidays*', (route) => {
    if (failHolidays) {
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Holiday error' }) });
    }
    return route.continue();
  });
  await account.api('POST', '/deadline', { tieuDe: 'Deadline Tết Dương', hanChot: '2026-01-01T09:00:00+07:00', doUuTien: 'cao' });
  await page.goto('/deadline');
  await page.getByRole('button', { name: 'Xem dạng lịch', exact: true }).click();
  for (let i = 0; i < 24; i++) {
    const h = await page.locator('h2').filter({ hasText: /\d+\s*-\s*\d{4}/ }).first().innerText();
    const m = h.match(/(\d+)\s*-\s*(\d{4})/);
    if (m && Number(m[1]) === 1 && Number(m[2]) === 2026) break;
    await page.getByRole('button', { name: 'Xem tháng trước' }).click();
  }
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Tết Dương lịch');
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Deadline Tết Dương');

  failHolidays = true;
  await page.reload();
  await page.getByRole('button', { name: 'Xem dạng lịch', exact: true }).click();
  for (let i = 0; i < 24; i++) {
    const h = await page.locator('h2').filter({ hasText: /\d+\s*-\s*\d{4}/ }).first().innerText();
    const m = h.match(/(\d+)\s*-\s*(\d{4})/);
    if (m && Number(m[1]) === 1 && Number(m[2]) === 2026) break;
    await page.getByRole('button', { name: 'Xem tháng trước' }).click();
  }
  await expect(page.getByRole('status').filter({ hasText: 'Thử lại' })).toContainText('bản lưu gần nhất');
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Tết Dương lịch');
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Deadline Tết Dương');

  failHolidays = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Thử lại' })).toHaveCount(0);

  // 4. Warn clearly when browser blocks saving quick-log template storage
  await page.goto('/tai-chinh');
  await page.evaluate(() => {
    const origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (String(key).startsWith('slh:tx-template')) {
        throw new Error('QuotaExceededError');
      }
      return origSetItem.call(this, key, value);
    };
  });
  const quickBar = page.getByRole('region', { name: 'Ghi nhanh hay dùng' });
  await quickBar.getByRole('button', { name: 'Thêm mẫu', exact: true }).click();
  const tplDialog = page.getByRole('dialog', { name: 'Lưu mẫu ghi nhanh' });
  await tplDialog.getByLabel('Tên mẫu').fill('Cà phê sữa');
  await tplDialog.getByLabel('Số tiền').fill('28000');
  await tplDialog.getByRole('button', { name: 'Lưu mẫu' }).click();
  await expect(quickBar.getByRole('alert')).toContainText('bộ nhớ cục bộ');
});

test('navigation & action buttons: Dashboard quick-add, split buttons, collapsible sidebar widening week grid, and mobile drawer', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/dashboard');

  // 1. Dashboard Thêm nhanh -> Ghi khoản chi opens expense quick form; header shows Vietnam clock without duplicate Dashboard date
  await expect(page.getByTestId('vietnam-clock')).toBeVisible();
  const greetingText = await page.getByRole('heading', { name: /^Xin chào/ }).locator('..').innerText();
  expect(greetingText).not.toMatch(/tháng \d+, \d{4}/i);

  await page.getByRole('button', { name: 'Thêm nhanh', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Ghi khoản chi' }).click();
  await expect(page.getByRole('heading', { name: /Ghi khoản chi/ })).toBeVisible();

  // Narrow desktop sidebar (160px) with collapse button pinned at bottom of aside (not inside header)
  const sidebarBox = await page.locator('aside').first().boundingBox();
  expect(sidebarBox.width).toBeGreaterThanOrEqual(150);
  expect(sidebarBox.width).toBeLessThanOrEqual(172);
  await expect(page.locator('header').getByRole('button', { name: 'Thu gọn thanh bên', exact: true })).toHaveCount(0);
  const boundaryCollapseBtn = page.locator('aside').first().getByRole('button', { name: 'Thu gọn thanh bên', exact: true });
  await expect(boundaryCollapseBtn).toBeVisible();
  await expect(boundaryCollapseBtn).toHaveText('');
  const toggleBtnStyle = await boundaryCollapseBtn.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { border: parseFloat(cs.borderTopWidth), radius: parseFloat(cs.borderRadius) };
  });
  expect(toggleBtnStyle.border).toBeGreaterThanOrEqual(1);
  expect(toggleBtnStyle.radius).toBeGreaterThanOrEqual(8);
  const toggleBtnBox = await boundaryCollapseBtn.boundingBox();
  expect(toggleBtnBox.y).toBeGreaterThan(700);
  expect(toggleBtnBox.height).toBeGreaterThanOrEqual(40);
  // Centered horizontally inside expanded sidebar
  expect(Math.abs((toggleBtnBox.x + toggleBtnBox.width / 2) - (sidebarBox.x + sidebarBox.width / 2))).toBeLessThanOrEqual(2);

  const desktopNav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const navLinks = desktopNav.getByRole('link');
  await expect(navLinks).toHaveCount(6);
  const taiChinhLink = navLinks.nth(4);
  const hoSoLink = navLinks.nth(5);
  await expect(taiChinhLink).toContainText('Tài chính');
  await expect(hoSoLink).toContainText('Hồ sơ');
  const taiChinhBox = await taiChinhLink.boundingBox();
  const hoSoBox = await hoSoLink.boundingBox();
  expect(hoSoBox.y - (taiChinhBox.y + taiChinhBox.height)).toBeLessThanOrEqual(12);

  // 2. Lịch học split button: text opens class form directly; arrow -> Thêm lịch thi opens ExamModal (using X / Đóng without Hủy)
  await account.api('POST', '/thoi-khoa-bieu', { tenMon: 'Công nghệ phần mềm', thu: 2, gioBatDau: '07:00', gioKetThuc: '09:00', hocKy: '' });
  await desktopNav.getByRole('link', { name: 'Lịch học', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm buổi học', exact: true }).first().click();
  await expect(page.getByLabel('Tên môn học')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hủy bỏ', exact: true })).toHaveCount(0);
  await page.getByRole('dialog', { name: 'Thêm lịch lặp hằng tuần' }).getByRole('button', { name: 'Đóng' }).click();

  await page.getByRole('button', { name: 'Tùy chọn thêm lịch', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Thêm lịch thi' }).click();
  await expect(page.getByRole('dialog', { name: 'Thêm lịch thi' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Thêm lịch thi' }).getByRole('button', { name: 'Hủy', exact: true })).toHaveCount(0);
  await page.getByRole('dialog', { name: 'Thêm lịch thi' }).getByRole('button', { name: 'Đóng' }).click();

  // 4. Collapsing sidebar via boundary handle increases weekly timetable grid width & portal tooltip renders outside clipped sidebar
  const expandedBox = await page.locator('main .overflow-x-auto').first().boundingBox();
  await boundaryCollapseBtn.click();
  await page.waitForTimeout(250);
  const collapsedBox = await page.locator('main .overflow-x-auto').first().boundingBox();
  expect(collapsedBox.width).toBeGreaterThan(expandedBox.width + 80);

  await desktopNav.getByRole('link', { name: 'Deadline', exact: true }).hover();
  const floatingTip = page.getByRole('tooltip');
  await expect(floatingTip).toHaveText('Deadline');
  const tipBox = await floatingTip.boundingBox();
  const asideBoxCollapsed = await page.locator('aside').first().boundingBox();
  expect(tipBox.x).toBeGreaterThan(asideBoxCollapsed.x + asideBoxCollapsed.width);
  const expandBtn = page.locator('aside').first().getByRole('button', { name: 'Mở rộng thanh bên', exact: true });
  const expandBtnBox = await expandBtn.boundingBox();
  expect(Math.abs((expandBtnBox.x + expandBtnBox.width / 2) - (asideBoxCollapsed.x + asideBoxCollapsed.width / 2))).toBeLessThanOrEqual(2);
  await expandBtn.click();

  // Chatbot launcher uses JPG avatar inside circular white button; welcome screen stays concise with 3 chips
  const chatLauncher = page.getByRole('button', { name: 'Mở trợ lý LifeHub', exact: true });
  await expect(chatLauncher.locator('img')).toBeVisible();
  const imgNaturalWidth = await chatLauncher.locator('img').evaluate((img) => img.naturalWidth);
  expect(imgNaturalWidth).toBeGreaterThan(0);
  await chatLauncher.click();
  const chatDialog = page.getByRole('dialog', { name: 'Trợ lý LifeHub' });
  await expect(chatDialog.locator('header img')).toBeVisible();
  await expect(chatDialog).toContainText('Mình giúp xem lịch học, deadline, thu chi và lên kế hoạch học tập.');
  await expect(chatDialog.getByRole('button', { name: 'Hôm nay học gì & deadline sắp tới?' })).toBeVisible();
  await expect(chatDialog.getByRole('button', { name: 'Giúp mình lập kế hoạch học tuần này' })).toBeVisible();
  await expect(chatDialog.getByRole('button', { name: 'Tháng này chi tiêu bao nhiêu?' })).toBeVisible();
  await expect(chatDialog.getByRole('button', { name: /Ghi chi 45k|Tạo deadline nộp báo cáo|Cách tính điểm GPA/ })).toHaveCount(0);
  await chatDialog.getByRole('button', { name: 'Đóng trợ lý' }).click();

  // 3. Tài chính & Deadline primary buttons + Học tập split menu
  await desktopNav.getByRole('link', { name: 'Tài chính', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm giao dịch', exact: true }).click();
  const txAddDialog = page.getByRole('dialog', { name: 'Thêm giao dịch mới' });
  await expect(txAddDialog.getByLabel('Số tiền', { exact: true })).toBeVisible();
  await expect(txAddDialog.getByRole('checkbox', { name: /Lưu thành mẫu ghi nhanh/ })).toHaveCount(0);
  await expect(txAddDialog.getByRole('button', { name: 'Hủy', exact: true })).toHaveCount(0);
  await txAddDialog.getByRole('button', { name: 'Đóng' }).click();
  await expect(txAddDialog).toHaveCount(0);

  await desktopNav.getByRole('link', { name: 'Deadline', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tạo deadline', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tạo deadline', exact: true }).click();
  await expect(page.getByLabel('Tên công việc', { exact: true })).toBeVisible();
  await page.getByRole('dialog', { name: 'Tạo deadline mới' }).getByRole('button', { name: 'Đóng' }).click();

  await desktopNav.getByRole('link', { name: 'Học tập', exact: true }).click();
  await page.getByRole('button', { name: 'Tùy chọn thêm môn học', exact: true }).first().click();
  await expect(page.getByRole('menuitem', { name: 'Nhập bảng điểm từ ảnh' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Nhập từ file' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', { name: 'Tùy chọn thêm môn học' })).toHaveCount(0);

  // Mobile drawer opens, compact Vietnam clock fits cleanly, navigates cleanly, and auto-closes
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileClockBox = await page.getByTestId('vietnam-clock').boundingBox();
  expect(mobileClockBox.width).toBeGreaterThan(20);
  expect(mobileClockBox.x + mobileClockBox.width).toBeLessThanOrEqual(390);

  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  const drawerNav = page.getByRole('navigation', { name: 'Điều hướng trên điện thoại' });
  await expect(drawerNav).toBeVisible();
  await drawerNav.getByRole('link', { name: 'Hôm nay', exact: true }).click();
  await expect(drawerNav).toHaveCount(0);
});

test('deadline calendar Vietnam holidays: solar/lunar holidays, adjacent cells, detail modal, toggle persistence, unverified year & English mode', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await account.api('POST', '/deadline', {
    tieuDe: 'Nộp đồ án 30/4',
    hanChot: '2026-04-30T10:00:00+07:00',
    doUuTien: 'cao',
  });

  await page.goto('/deadline');
  await page.getByRole('button', { name: 'Xem dạng lịch', exact: true }).click();

  const toggle = page.getByRole('checkbox', { name: 'Ngày lễ Việt Nam' });
  await expect(toggle).toBeChecked();

  const gotoCalendarMonth = async (targetMonth, targetYear) => {
    for (let i = 0; i < 60; i++) {
      const heading = await page.locator('h2').filter({ hasText: /^\w+.*\d+ - \d{4}$/ }).first().innerText();
      const match = heading.match(/(\d+)\s*-\s*(\d{4})/);
      if (!match) break;
      const curM = Number(match[1]);
      const curY = Number(match[2]);
      if (curM === targetMonth && curY === targetYear) return;
      const diff = (targetYear - curY) * 12 + (targetMonth - curM);
      await page.getByRole('button', { name: diff > 0 ? 'Xem tháng sau' : 'Xem tháng trước' }).click();
    }
  };

  // Tháng 1 - 2026: Tết Dương lịch on 2026-01-01
  await gotoCalendarMonth(1, 2026);
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Tết Dương lịch');

  // Tháng 2 - 2026: Tết Nguyên đán on 2026-02-17
  await page.getByRole('button', { name: 'Xem tháng sau' }).click();
  await expect(page.locator('[data-calendar-date="2026-02-17"]')).toContainText('Tết Nguyên đán');

  // Tháng 4 - 2026: Giỗ Tổ + Nghỉ bù + 30/4 + personal deadline + adjacent 01/05
  await gotoCalendarMonth(4, 2026);
  await expect(page.locator('[data-calendar-date="2026-04-26"]')).toContainText('Giỗ Tổ Hùng Vương');
  await expect(page.locator('[data-calendar-date="2026-04-27"]')).toContainText('Nghỉ bù Giỗ Tổ Hùng Vương');
  const cell3004 = page.locator('[data-calendar-date="2026-04-30"]');
  await expect(cell3004).toContainText('Ngày Giải phóng miền Nam');
  await expect(cell3004).toContainText('Nộp đồ án 30/4');
  await expect(page.locator('[data-calendar-date="2026-05-01"]')).toContainText('Ngày Quốc tế Lao động');

  // Personal deadline counter counts only personal deadlines (1), excluding holidays
  await expect(page.getByText('Bạn có 1 công việc cần hoàn thành')).toBeVisible();

  // Click holiday opens read-only detail modal with source & scope
  await cell3004.getByRole('button', { name: /Ngày Giải phóng miền Nam/ }).click();
  const detailDialog = page.getByRole('dialog');
  await expect(detailDialog).toContainText('Ngày Giải phóng miền Nam');
  await expect(detailDialog).toContainText('Toàn quốc');
  await expect(detailDialog.getByRole('button', { name: /Hoàn thành|Sửa/i })).toHaveCount(0);
  await detailDialog.getByRole('button', { name: 'Đóng' }).first().click();

  // Toggle OFF persists across reload
  await toggle.uncheck();
  await expect(cell3004).not.toContainText('Ngày Giải phóng miền Nam');
  await page.reload();
  await page.getByRole('button', { name: 'Xem dạng lịch', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Ngày lễ Việt Nam' })).not.toBeChecked();
  await page.getByRole('checkbox', { name: 'Ngày lễ Việt Nam' }).check();

  // Unverified year (2029) displays status notice
  await gotoCalendarMonth(1, 2029);
  await expect(page.getByRole('status')).toContainText('Chưa cập nhật đủ ngày lễ năm này');

  // English mode renders single English label without Vietnamese duplicate
  await page.evaluate(() => { localStorage.setItem('slh:language', 'en'); });
  await page.reload();
  await page.getByRole('button', { name: 'Calendar view', exact: true }).click();
  for (let i = 0; i < 24; i++) {
    const heading = await page.locator('h2').filter({ hasText: /\d+\s*-\s*\d{4}/ }).first().innerText();
    const match = heading.match(/(\d+)\s*-\s*(\d{4})/);
    if (match && Number(match[1]) === 1 && Number(match[2]) === 2026) break;
    await page.getByRole('button', { name: /Previous month/i }).click();
  }
  const jan1En = page.locator('[data-calendar-date="2026-01-01"]');
  await expect(jan1En).toContainText("New Year's Day");
  await expect(jan1En).not.toContainText('Tết Dương lịch');
  await page.evaluate(() => { localStorage.setItem('slh:language', 'vi'); });
});

test('default categories are locked while deleting custom category migrates history/templates to Khác, deletes category budget cleanly, and keeps crisp light contrast', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const now = new Date(Date.now() + 7 * 3600000);
  const thang = now.getUTCMonth() + 1;
  const nam = now.getUTCFullYear();

  const coffee = (await account.api('POST', '/finance/danh-muc', { loai: 'chi', ten: 'Cà phê' })).danhMuc;
  await account.api('POST', '/finance/giao-dich', { loai: 'chi', danhMuc: coffee.ma, soTien: 12000, moTa: 'Cà phê đen' });
  await account.api('POST', '/finance/giao-dich', { loai: 'chi', danhMuc: coffee.ma, soTien: 30000, moTa: 'Cold brew' });
  await account.api('POST', '/finance/ngan-sach', { danhMuc: 'khac', soTienToiDa: 500000, thang, nam });
  await account.api('POST', '/finance/ngan-sach', { danhMuc: coffee.ma, soTienToiDa: 200000, thang, nam });

  await page.goto('/tai-chinh');
  await expect(page.getByRole('heading', { name: 'Tài chính' })).toBeVisible();
  await expect(page.locator(`[data-category-group="chi:${coffee.ma}"]`)).toContainText('42.000');

  // Light theme contrast check (#F1F5F9 canvas vs #FFFFFF cards)
  const lightColors = await page.evaluate(() => {
    const shell = document.querySelector('.app-shell');
    const card = document.querySelector('main .bg-white.rounded-2xl');
    return {
      shellBg: shell ? getComputedStyle(shell).backgroundColor : '',
      cardBg: card ? getComputedStyle(card).backgroundColor : '',
    };
  });
  expect(lightColors.shellBg).toBe('rgb(241, 245, 249)');
  expect(lightColors.cardBg).toBe('rgb(255, 255, 255)');
  expect(lightColors.cardBg).not.toBe(lightColors.shellBg);

  // Create a saved quick template using custom category Cà phê
  const quickBar = page.getByRole('region', { name: 'Ghi nhanh hay dùng' });
  await quickBar.getByRole('button', { name: 'Thêm mẫu', exact: true }).click();
  const tplModal = page.getByRole('dialog', { name: 'Lưu mẫu ghi nhanh' });
  await tplModal.getByLabel('Tên mẫu', { exact: true }).fill('Cà phê sáng');
  await tplModal.getByLabel('Danh mục', { exact: true }).selectOption(coffee.ma);
  await tplModal.getByLabel('Số tiền', { exact: true }).fill('25000');
  await tplModal.getByRole('button', { name: 'Lưu mẫu' }).click();
  await expect(quickBar.getByRole('button', { name: /Cà phê sáng/ })).toBeVisible();

  // Open Thêm giao dịch -> Quản lý danh mục chi tiêu -> verify defaults locked, then delete Cà phê with impact summary
  await page.getByRole('button', { name: 'Thêm giao dịch', exact: true }).click();
  const txModal = page.getByRole('dialog', { name: 'Thêm giao dịch mới' });
  await txModal.getByRole('button', { name: 'Quản lý danh mục chi tiêu', exact: true }).click();
  const manageModal = page.getByRole('dialog', { name: 'Quản lý danh mục' });

  await expect(manageModal.getByText('Mặc định')).toHaveCount(0);
  const otherRow = manageModal.locator('li', { hasText: 'Khác' }).first();
  await expect(otherRow.getByRole('button')).toHaveCount(0);
  for (const editableName of ['Ăn uống', 'Đi lại']) {
    await expect(manageModal.getByRole('button', { name: `Xóa danh mục ${editableName}`, exact: true })).toBeVisible();
  }

  await manageModal.getByRole('button', { name: 'Xóa danh mục Cà phê', exact: true }).click();
  const confirmCat = page.getByRole('dialog', { name: 'Xóa danh mục Cà phê?' });
  await expect(confirmCat).toContainText('2 giao dịch sẽ được chuyển sang Khác');
  await expect(confirmCat).toContainText('1 hạn mức ngân sách của danh mục này sẽ bị xóa');
  await expect(confirmCat).toContainText('1 mẫu ghi nhanh đang dùng danh mục này sẽ được chuyển sang Khác');
  await confirmCat.getByRole('button', { name: 'Giữ lại', exact: true }).click();
  await expect(manageModal.locator('li', { hasText: 'Cà phê' })).toHaveCount(1);

  await manageModal.getByRole('button', { name: 'Xóa danh mục Cà phê', exact: true }).click();
  await page.getByRole('dialog', { name: 'Xóa danh mục Cà phê?' }).getByRole('button', { name: 'Xóa danh mục', exact: true }).click();

  await expect(manageModal.locator('li', { hasText: 'Cà phê' })).toHaveCount(0);
  await manageModal.getByRole('button', { name: 'Đóng' }).click();

  // Dropdown no longer offers deleted Cà phê; close tx modal cleanly
  await expect(txModal.getByLabel('Danh mục', { exact: true }).locator('option', { hasText: 'Cà phê' })).toHaveCount(0);
  await txModal.getByRole('button', { name: 'Đóng' }).click();

  // Both transactions migrated to Khác (42.000 đ) and Khác budget limit stays 500.000 đ
  await expect(page.getByLabel('Lọc theo danh mục', { exact: true }).locator('option', { hasText: 'Cà phê' })).toHaveCount(0);
  await expect(page.locator('[data-category-group="chi:khac"]')).toContainText('42.000');
  await expect(page.locator(`[data-category-group="chi:${coffee.ma}"]`)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Ghi khoản chi Khác/ })).toContainText('500.000');
  await expect(page.getByRole('button', { name: /Ghi khoản chi Cà phê/ })).toHaveCount(0);

  // Budget header uses icon-only + button aligned on same row as Ngân sách tháng heading
  const budgetPlus = page.getByRole('button', { name: 'Đặt ngân sách', exact: true });
  expect((await budgetPlus.innerText()).trim()).toBe('');
  const budgetHeadBox = await page.getByRole('heading', { name: /Ngân sách tháng/ }).boundingBox();
  const plusBox = await budgetPlus.boundingBox();
  expect(plusBox.x).toBeGreaterThan(budgetHeadBox.x);
  expect(Math.abs(plusBox.y - budgetHeadBox.y)).toBeLessThan(18);

  // Standalone Quản lý danh mục next to filter opens directly (without transaction form), switches Chi/Thu, and deletes Ăn uống & Trợ cấp gia đình
  await account.api('POST', '/finance/giao-dich', { loai: 'chi', danhMuc: 'an_uong', soTien: 30000, moTa: 'Phở sáng' });
  await account.api('POST', '/finance/giao-dich', { loai: 'thu', danhMuc: 'tro_cap', soTien: 100000, moTa: 'Ba mẹ gửi' });
  await page.reload();
  const filterCatSelect = page.getByLabel('Lọc theo danh mục', { exact: true });
  await expect(filterCatSelect.locator('option', { hasText: 'Trợ cấp gia đình' })).toHaveCount(1);
  await expect(filterCatSelect.locator('option', { hasText: 'Ăn uống' })).toHaveCount(1);

  // Filter by Ăn uống first, then delete Ăn uống from standalone Quản lý danh mục button beside filter
  await filterCatSelect.selectOption('an_uong');
  await expect(page.locator('[data-category-group="chi:an_uong"]')).toContainText('30.000');

  const standaloneManageBtn = page.getByRole('button', { name: 'Quản lý danh mục', exact: true });
  const filterBox = await filterCatSelect.boundingBox();
  const manageBtnBox = await standaloneManageBtn.boundingBox();
  expect(manageBtnBox.x).toBeGreaterThanOrEqual(filterBox.x + filterBox.width - 4);
  await standaloneManageBtn.click();

  const directManageModal = page.getByRole('dialog', { name: 'Quản lý danh mục' });
  await directManageModal.getByRole('button', { name: 'Xóa danh mục Ăn uống', exact: true }).click();
  await page.getByRole('dialog', { name: 'Xóa danh mục Ăn uống?' }).getByRole('button', { name: 'Xóa danh mục', exact: true }).click();
  await expect(directManageModal.locator('li', { hasText: 'Ăn uống' })).toHaveCount(0);

  // Switch between Chi tiêu and Thu nhập inside the shared manager and delete Trợ cấp gia đình
  await directManageModal.getByRole('button', { name: 'Thu nhập', exact: true }).click();
  await directManageModal.getByRole('button', { name: 'Xóa danh mục Trợ cấp gia đình', exact: true }).click();
  await page.getByRole('dialog', { name: 'Xóa danh mục Trợ cấp gia đình?' }).getByRole('button', { name: 'Xóa danh mục', exact: true }).click();
  await expect(directManageModal.locator('li', { hasText: 'Trợ cấp gia đình' })).toHaveCount(0);
  await directManageModal.getByRole('button', { name: 'Đóng' }).click();

  // Active filter resets to Tất cả danh mục (''), both removed from dropdown, transactions migrated to Khác, and survive reload
  await expect(filterCatSelect).toHaveValue('');
  await expect(filterCatSelect.locator('option', { hasText: 'Ăn uống' })).toHaveCount(0);
  await expect(filterCatSelect.locator('option', { hasText: 'Trợ cấp gia đình' })).toHaveCount(0);
  await expect(page.locator('[data-category-group="chi:khac"]')).toContainText('72.000');
  await expect(page.locator('[data-category-group="thu:khac"]')).toContainText('100.000');

  await page.reload();
  await expect(page.getByLabel('Lọc theo danh mục', { exact: true }).locator('option', { hasText: 'Ăn uống' })).toHaveCount(0);
  await expect(page.getByLabel('Lọc theo danh mục', { exact: true }).locator('option', { hasText: 'Trợ cấp gia đình' })).toHaveCount(0);
  await expect(page.locator('[data-category-group="chi:khac"]')).toContainText('72.000');

  // Quick template migrated automatically from Cà phê -> khac
  await quickBar.getByRole('button', { name: /Cà phê sáng/ }).click();
  const useTplDialog = page.getByRole('dialog', { name: 'Thêm giao dịch mới' });
  await expect(useTplDialog.getByLabel('Danh mục', { exact: true })).toHaveValue('khac');
  await useTplDialog.getByRole('button', { name: 'Đóng' }).click();
  await page.getByRole('alertdialog', { name: 'Bỏ thay đổi?' }).getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
});

test('layout refinements 2026-12-15: compact deadline details, 1-line GPA, integrated profile semester, forecast tooltip & negative state, and 2-col filtered summary', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 680 });

  // 1. Dashboard KPI: single GPA scale line without Thang 4:/Thang 10:/Tạm tính secondary line
  await account.api('POST', '/academic/mon-hoc', {
    ten: 'Toán rời rạc',
    tinChi: 3,
    hocKy: 'HK1-2026',
    nguonDiem: 'tong_ket',
    tongKetDiem10: 8.5,
    tongKetDiem4: 3.7,
    tongKetDiemChu: 'A',
  });
  await page.goto('/dashboard');
  const gpaCard = page.getByRole('link', { name: /GPA/ });
  await expect(gpaCard).toContainText('8.50');
  await expect(gpaCard).not.toContainText('Thang 4:');
  await expect(gpaCard).not.toContainText('Thang 10:');
  await expect(gpaCard).not.toContainText('Tạm tính từ điểm đã nhập');

  // 2. Header SemesterPicker: changing semester in Header preserves unsaved Họ tên draft on /ho-so without remounting
  await page.goto('/ho-so');
  await expect(page.getByText('Học kỳ đang học')).toHaveCount(0);
  const accountCard = page.getByRole('heading', { name: 'Thông tin tài khoản' }).locator('../../..');
  await expect(accountCard.getByRole('region', { name: 'Thiết lập học kỳ' })).toHaveCount(0);
  await expect(page.locator('header').getByRole('region', { name: 'Thiết lập học kỳ' })).toBeVisible();
  const nameInput = accountCard.getByLabel('Họ tên');
  await nameInput.fill('Sinh viên Đang Nhập Dở');
  await page.locator('header').getByRole('button', { name: 'Chọn học kỳ', exact: true }).click();
  const semModal = page.getByRole('dialog', { name: 'Chọn học kỳ đang học' });
  await semModal.getByLabel('Nhập học kỳ mới').fill('HK2-2026');
  await semModal.getByRole('button', { name: 'Áp dụng học kỳ' }).click();
  await expect(semModal).toHaveCount(0);
  await expect(nameInput).toHaveValue('Sinh viên Đang Nhập Dở');

  // 3. Deadline Chi tiết: Link đề bài + Link nộp bài LMS on same row; Giờ hạn chót + Ghi chú on next row; single scroll body
  await page.goto('/deadline');
  await page.getByRole('button', { name: 'Tạo deadline', exact: true }).click();
  const deadlineModal = page.getByRole('dialog', { name: 'Tạo deadline mới' });
  await deadlineModal.getByRole('button', { name: 'Chi tiết' }).click();
  const briefBox = await deadlineModal.getByLabel('Link đề bài').boundingBox();
  const submitBox = await deadlineModal.getByLabel('Link nộp bài LMS').boundingBox();
  expect(Math.abs(briefBox.y - submitBox.y)).toBeLessThan(8);
  expect(submitBox.x).toBeGreaterThan(briefBox.x + briefBox.width - 5);

  const timeBox = await deadlineModal.getByLabel('Giờ hạn chót').boundingBox();
  const noteBox = await deadlineModal.getByLabel('Ghi chú').boundingBox();
  expect(Math.abs(timeBox.y - noteBox.y)).toBeLessThan(8);
  expect(noteBox.x).toBeGreaterThan(timeBox.x + timeBox.width - 5);
  expect(timeBox.y).toBeGreaterThan(briefBox.y + briefBox.height - 2);
  expect(timeBox.height).toBeLessThan(noteBox.height + 2);

  const outerOverflow = await deadlineModal.evaluate((el) => getComputedStyle(el).overflowY);
  expect(outerOverflow).not.toBe('auto');
  const submitBtnBox = await deadlineModal.getByRole('button', { name: 'Lưu công việc' }).boundingBox();
  expect(submitBtnBox.y + submitBtnBox.height).toBeLessThanOrEqual(680);
  await deadlineModal.getByRole('button', { name: 'Đóng' }).click();

  // 4. Finance: click-only explanation popover, grouped-only transactions + expandable pagination, right-hand Thời gian, Ngân sách below Giao dịch
  const now = new Date();
  const vnToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  await account.api('POST', '/finance/giao-dich', { loai: 'thu', danhMuc: 'khac', soTien: 1000000, moTa: 'Trợ cấp', ngayGiaoDich: vnToday });
  for (let i = 1; i <= 12; i += 1) {
    await account.api('POST', '/finance/giao-dich', {
      loai: 'chi',
      danhMuc: i === 1 ? 'di_lai' : 'an_uong',
      soTien: i === 1 ? 300000 : 20000,
      moTa: `Chi tiêu ${i}`,
      ngayGiaoDich: vnToday,
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/tai-chinh');

  // Hover must NOT open popover; click opens, inside click stays open, outside click closes without stealing focus, Enter/Escape works
  const tipBtn = page.getByRole('button', { name: 'Giải thích gợi ý chi tiêu', exact: true });
  await tipBtn.hover();
  await expect(page.getByRole('region', { name: 'Giải thích gợi ý chi tiêu' })).toHaveCount(0);

  await tipBtn.click();
  const tipPopover = page.getByRole('region', { name: 'Giải thích gợi ý chi tiêu' });
  await expect(tipPopover).toContainText('Gợi ý mỗi ngày = số tiền còn lại trong tháng');
  await tipPopover.click();
  await expect(tipPopover).toBeVisible();

  await page.getByRole('heading', { name: 'Tài chính' }).click();
  await expect(page.getByRole('region', { name: 'Giải thích gợi ý chi tiêu' })).toHaveCount(0);
  expect(await tipBtn.evaluate((el) => document.activeElement === el)).toBe(false);

  await tipBtn.focus();
  await page.keyboard.press('Enter');
  await expect(tipPopover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Giải thích gợi ý chi tiêu' })).toHaveCount(0);
  expect(await tipBtn.evaluate((el) => document.activeElement === el)).toBe(true);

  // Từng giao dịch / Theo danh mục toggle and Tổng kết bộ lọc removed; no ngừng sử dụng categories
  await expect(page.getByText('Tổng kết bộ lọc')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Từng giao dịch', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Theo danh mục', exact: true })).toHaveCount(0);
  await expect(page.locator('select option', { hasText: /ngừng sử dụng/i })).toHaveCount(0);

  // Server-aggregated category groups + Xem thêm pagination + Ngân sách below Giao dịch
  const groupList = page.getByRole('list', { name: 'Danh sách giao dịch theo danh mục' });
  const foodGroup = groupList.locator('[data-category-group="chi:an_uong"]');
  await expect(foodGroup).toContainText('11 giao dịch');
  await foodGroup.locator('> button').click();
  await expect(foodGroup.locator('[data-transaction-id]')).toHaveCount(10);
  await foodGroup.getByRole('button', { name: /Xem thêm \(1 giao dịch\)/ }).click();
  await expect(foodGroup.locator('[data-transaction-id]')).toHaveCount(11);
  await foodGroup.locator('> button').click();

  const txListBox = await groupList.boundingBox();
  const budgetHeadingBox = await page.getByRole('heading', { name: 'Ngân sách tháng' }).boundingBox();
  expect(budgetHeadingBox.y).toBeGreaterThan(txListBox.y + txListBox.height - 2);

  const timeAside = page.getByRole('complementary', { name: 'Bộ chọn thời gian' });
  const timeAsideBox = await timeAside.boundingBox();
  expect(timeAsideBox.x).toBeGreaterThan(txListBox.x + txListBox.width - 5);

  // Selecting Mọi thời gian hides month/date picker completely
  await timeAside.getByRole('button', { name: 'Mọi thời gian', exact: true }).click();
  await expect(timeAside.getByLabel('Tháng/năm tìm giao dịch')).toHaveCount(0);
  await timeAside.getByRole('button', { name: 'Tháng', exact: true }).click();
  await expect(timeAside.getByLabel('Tháng/năm tìm giao dịch')).toBeVisible();

  // Mobile 390x844: Thời gian appears BEFORE transaction list with zero horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileTimeBox = await timeAside.boundingBox();
  const mobileListBox = await groupList.boundingBox();
  expect(mobileTimeBox.y + mobileTimeBox.height).toBeLessThanOrEqual(mobileListBox.y + 4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // Overspend scenario: add 780.000 đ expense (total 1.300.000 đ - 1.000.000 đ = -300.000 đ)
  await account.api('POST', '/finance/giao-dich', { loai: 'chi', danhMuc: 'khac', soTien: 780000, moTa: 'Mua sách lớn', ngayGiaoDich: vnToday });
  await page.reload();
  const forecastCard = page.getByRole('region', { name: 'Chia chi tiêu thông minh' });
  await expect(forecastCard).toContainText('Đã chi vượt thu 300.000 đ');
  await expect(forecastCard).not.toContainText('Gợi ý 0 đ/ngày');

  // 5. StudyPlannerModal simplified view: Xếp lịch ôn, 3 short preset chips, collapsed Tùy chỉnh, visible Gemini consent
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/lich-hoc');
  await page.getByRole('button', { name: 'Xếp lịch ôn AI', exact: true }).click();
  const plannerDialog = page.getByRole('dialog', { name: 'Xếp lịch ôn', exact: true });
  await expect(plannerDialog).toBeVisible();
  await expect(plannerDialog.getByLabel('Mục tiêu ôn tập')).toBeVisible();
  for (const chip of ['Ưu tiên môn yếu', 'Ôn buổi tối', 'Lịch nhẹ']) {
    await expect(plannerDialog.getByRole('button', { name: chip, exact: true })).toBeVisible();
  }
  const customizeBtn = plannerDialog.getByRole('button', { name: 'Tùy chỉnh', exact: true });
  await expect(customizeBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(plannerDialog.locator('#planner-custom-panel')).toHaveCount(0);
  await customizeBtn.click();
  await expect(customizeBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(plannerDialog.locator('#planner-custom-panel').getByLabel('Giờ bắt đầu sớm nhất')).toBeVisible();
  await expect(plannerDialog.getByRole('button', { name: 'Tạo lịch ôn', exact: true })).toBeVisible();
  await plannerDialog.getByRole('button', { name: 'Đóng' }).click();
});

test('today column highlight, header clock contrast, and arrow-only sidebar toggle across weeks and viewports', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  // Header clock emphasizes time with tabular-nums and subtle background
  await page.goto('/dashboard');
  const clockEl = page.getByTestId('vietnam-clock');
  await expect(clockEl).toBeVisible();
  const clockStyles = await clockEl.evaluate((el) => {
    const strong = el.querySelector('strong');
    const dateSpan = el.querySelector('span.hidden span');
    const strongStyle = getComputedStyle(strong);
    const dateStyle = getComputedStyle(dateSpan);
    return {
      timeWeight: Number(strongStyle.fontWeight),
      dateWeight: Number(dateStyle.fontWeight),
      tabular: strongStyle.fontVariantNumeric,
    };
  });
  expect(clockStyles.timeWeight).toBeGreaterThanOrEqual(700);
  expect(clockStyles.timeWeight).toBeGreaterThan(clockStyles.dateWeight);
  expect(clockStyles.tabular).toContain('tabular-nums');

  // Seed a class on a DIFFERENT weekday than today in VN time so Today column has 0 classes
  const vnParts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short' }).formatToParts(new Date());
  const wdMap = { Mon: 2, Tue: 3, Wed: 4, Thu: 5, Fri: 6, Sat: 7, Sun: 8 };
  const todayThu = wdMap[vnParts.find((p) => p.type === 'weekday')?.value] || 2;
  const otherThu = todayThu === 2 ? 3 : 2;
  await account.api('POST', '/thoi-khoa-bieu', {
    tenMon: 'Kiểm thử phần mềm',
    thu: otherThu,
    gioBatDau: '07:30',
    gioKetThuc: '09:30',
  });
  await account.api('POST', '/thoi-khoa-bieu', {
    tenMon: 'Phát triển ứng dụng',
    thu: otherThu,
    gioBatDau: '13:30',
    gioKetThuc: '15:30',
  });

  await page.goto('/lich-hoc');
  const todayColHeader = page.locator('[data-today-column="true"]');
  await expect(todayColHeader).toHaveCount(1);
  await expect(todayColHeader).toHaveAttribute('aria-current', 'date');
  await expect(todayColHeader).not.toContainText('Hôm nay');
  const todayCellsCount = await page.locator('[data-today-cell="true"]').count();
  expect(todayCellsCount).toBeGreaterThanOrEqual(2);

  // Next week / previous week must NOT highlight any column merely for sharing the same weekday
  await page.getByRole('button', { name: 'Tuần sau', exact: true }).click();
  await expect(page.locator('[data-today-column="true"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tuần trước', exact: true }).click();
  await expect(page.locator('[data-today-column="true"]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Tuần trước', exact: true }).click();
  await expect(page.locator('[data-today-column="true"]')).toHaveCount(0);

  // Về tuần hiện tại jumps back and restores today's highlight
  await page.getByRole('button', { name: 'Về tuần hiện tại', exact: true }).click();
  await expect(page.locator('[data-today-column="true"]')).toHaveCount(1);

  // Mobile 390x844: Today block renders cleanly without visible Hôm nay badge & compact clock stays clear of notification bell
  await page.setViewportSize({ width: 390, height: 844 });
  const todayMobile = page.locator('[data-today-day="true"]');
  await expect(todayMobile).toHaveCount(1);
  await expect(todayMobile).toHaveAttribute('aria-current', 'date');
  await expect(todayMobile).not.toContainText('Hôm nay');

  const mobileClockBox = await clockEl.boundingBox();
  const bellBox = await page.getByRole('button', { name: /Thông báo/ }).boundingBox();
  expect(mobileClockBox.x + mobileClockBox.width).toBeLessThanOrEqual(bellBox.x + 1);
});
