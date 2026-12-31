import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { test, expect } from './fixtures.js';
const requireBack = createRequire(new URL('../../back/package.json', import.meta.url));

// Use UTC getters on this shifted date to keep test data in the same day as the browser.
function vietnamDate(daysAhead = 0) {
  return new Date(Date.now() + (7 + 24 * daysAhead) * 3600000);
}

test('Today opens the right deadline with its links and a temporary subtle highlight', async ({ session: page, account }) => {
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

  // 1. Dashboard Today + 7-day view + click through to the highlighted deadline row
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/dashboard');
  await expect(page.getByText('Bài Cơ sở dữ liệu')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở trang nộp bài' })).toHaveAttribute('href', 'https://lms.example.edu/csdl-nop');

  await page.getByRole('button', { name: '7 ngày tới', exact: true }).click();
  await expect(page.getByLabel('Lịch tổng hợp 7 ngày tới')).toContainText('Bài Cơ sở dữ liệu');

  await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
  await page.getByRole('link', { name: 'Bài Cơ sở dữ liệu' }).click();
  await expect(page).toHaveURL(new RegExp(`/deadline\\?highlight=${dlId}`));
  const highlightedDeadline = page.locator(`#deadline-${dlId}`);
  await expect(highlightedDeadline).toBeVisible();
  await expect(highlightedDeadline).toHaveClass(/\bring-1\b/);
  await expect(highlightedDeadline).not.toHaveClass(/\bring-4\b/);
  await expect(highlightedDeadline.getByRole('link', { name: 'Đề bài' })).toHaveAttribute('href', 'https://example.edu/csdl-de.pdf');
  await expect(highlightedDeadline.getByRole('link', { name: 'Nộp bài' })).toHaveAttribute('href', 'https://lms.example.edu/csdl-nop');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(highlightedDeadline).not.toHaveClass(/ring-1/);
  await expect(page).toHaveURL(/highlightAt=done/);

  await page.goto('/dashboard');
  await page.getByRole('button', { name: /^Thông báo/ }).click();
  await page.getByRole('region', { name: 'Thông báo' }).getByRole('button', { name: /Bài Cơ sở dữ liệu/ }).click();
  await expect(highlightedDeadline).toHaveClass(/\bring-1\b/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(highlightedDeadline).not.toHaveClass(/\bring-1\b/);
  await expect(page).toHaveURL(/highlightAt=done/);
});

test('quick expense saves once and can be copied from the group', async ({ session: page }) => {
  await page.goto('/tai-chinh');
  await page.getByRole('button', { name: /Ăn trưa · 35k/ }).click();
  await expect(page.getByLabel('Mô tả', { exact: true })).toHaveValue('Ăn trưa');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.getByRole('button', { name: /Ăn uống/ }).click();
  await expect(page.getByRole('button', { name: /Sao chép giao dịch/ }).first()).toBeVisible();
});

test('profile keeps help links and page-level exports remain available', async ({ session: page, account }) => {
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
  await account.api('POST', '/academic/mon-hoc', { ten: 'Môn xuất PDF', tinChi: 2, hocKy: 'HK1-2026', tongKetDiem10: 7.5 });
  await page.goto('/mon-hoc');
  await expect(page.getByRole('button', { name: 'Xuất PDF', exact: true })).toBeVisible();
});

test('deadline hints, validation and legacy metadata survive editing', async ({ session: page, account }) => {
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
});

test('finance after reload matches the six half-month periods, list, budget, forecast and Excel', async ({ session: page, account }) => {
  const today = vietnamDate();
  const thang = today.getUTCMonth() + 1;
  const nam = today.getUTCFullYear();
  await account.api('POST', '/finance/ngan-sach', { danhMuc: 'an_uong', soTienToiDa: 3000000, thang, nam });
  const expectedTrend = [];
  const ticks = [];
  for (const offset of [2, 1, 0]) {
    const start = new Date(Date.UTC(nam, thang - 1 - offset, 1));
    const month = start.getUTCMonth() + 1;
    const label = `${month}/${start.getUTCFullYear()}`;
    const period = start.toISOString().slice(0, 7);
    const thu = 500000 - offset * 100000;
    const chi = 80000 - offset * 10000;
    await account.api('POST', '/finance/giao-dich', { loai: 'thu', danhMuc: 'luong', soTien: thu, moTa: 'Trợ cấp', ngayGiaoDich: period + '-14' });
    await account.api('POST', '/finance/giao-dich', { loai: 'chi', danhMuc: 'an_uong', soTien: chi, moTa: 'Ăn trưa', ngayGiaoDich: period + '-15' });
    expectedTrend.push({ thang: label, ngayBatDau: 1, thu, chi: 0 }, { thang: label, ngayBatDau: 15, thu: 0, chi });
    ticks.push('T' + month, '15/' + month);
  }
  await page.goto('/tai-chinh');
  const forecastSection = page.getByRole('region', { name: 'Chia chi tiêu thông minh' });
  await expect(forecastSection).toBeVisible();
  const [trend] = await Promise.all([
    page.waitForResponse(response => response.url().includes('/finance/xu-huong?') && response.ok()),
    page.reload(),
  ]);
  expect((await trend.json()).xuHuong).toMatchObject(expectedTrend);
  for (const [label, amount] of [['Tổng thu', '500.000'], ['Tổng chi', '80.000'], ['Số dư trong tháng', '420.000']]) {
    await expect(page.getByText(label, { exact: true }).locator('..')).toContainText(amount);
  }
  await expect(page.getByRole('button', { name: 'Ghi khoản chi Ăn uống' })).toContainText(/80\.000.*3\.000\.000/);
  const group = page.locator('[data-category-group="chi:an_uong"]');
  await expect(group).toContainText('1 giao dịch');
  await expect(group).toContainText('80.000');
  await expect(page.locator('[data-category-group="thu:luong"]')).toContainText('500.000');

  const budgetHeading = page.getByRole('heading', { name: /Ngân sách/ });
  const chartHeading = page.getByRole('heading', { name: /Thu\/chi 3 tháng/ });
  await expect(budgetHeading).toBeVisible();
  await expect(chartHeading).toBeVisible();
  const budgetBox = await budgetHeading.locator('..').locator('..').boundingBox();
  const chartBox = await chartHeading.locator('..').boundingBox();
  expect(chartBox.width).toBeGreaterThan(budgetBox.width);

  const axisLabels = page.getByRole('application').locator('text').filter({ hasText: /^(T|15\/)\d+$/ });
  await expect(axisLabels).toHaveText(ticks);
  await expect(forecastSection).toContainText('Còn lại');
  await expect(forecastSection).toContainText('420.000');
  await expect(forecastSection).toContainText('Gợi ý');
  await expect(forecastSection).toContainText(/\d+ ngày/);
  await expect(forecastSection.getByRole('button', { name: 'Theo tuần' })).toHaveCount(0);

  // A quick round trip must not export or display the previous month's data.
  const picker = page.getByRole('group', { name: 'Chọn kỳ tài chính' });
  const period = picker.getByLabel('Tháng/năm tài chính');
  const current = await period.inputValue();
  await picker.getByRole('button', { name: 'Tháng trước' }).click();
  await expect(period).not.toHaveValue(current);
  await picker.getByRole('button', { name: 'Tháng sau' }).click();
  await expect(period).toHaveValue(current);
  await expect(forecastSection).toContainText('420.000');
  await expect(group).toContainText('80.000');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Xuất Excel', exact: true }).click(),
  ]);
  const { Workbook } = requireBack('exceljs');
  const book = new Workbook();
  await book.xlsx.readFile(await download.path());
  const detail = book.getWorksheet('Chi tiết giao dịch');
  expect(detail.rowCount).toBe(3);
  expect(detail.getRow(2).values.slice(4)).toEqual(['Trợ cấp', 500000]);
  expect(detail.getRow(3).values.slice(4)).toEqual(['Ăn trưa', 80000]);
  const categories = book.getWorksheet('Tổng hợp theo danh mục');
  expect(categories.rowCount).toBe(3);
  expect(categories.getRow(3).values.slice(1)).toEqual(['Ăn uống', 'Chi tiêu', 80000]);
  const totals = book.getWorksheet('Tổng kết');
  expect(totals.getColumn(2).values.slice(1)).toEqual([`Tháng ${thang}/${nam}`, 500000, 80000, 420000]);
});

test('a saved quick expense template persists and records the chosen date', async ({ session: page }) => {
  const date = vietnamDate().toISOString().slice(0, 10);
  await page.goto('/tai-chinh');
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

  await page.getByLabel('Ngày giao dịch').fill(date);
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();

  const foodGroup = page.locator('[data-category-group="chi:an_uong"]');
  await expect(foodGroup).toContainText('1 giao dịch');
  await foodGroup.getByRole('button').first().click();
  await expect(foodGroup.getByText(date.split('-').reverse().join('/'))).toBeVisible();
  await expect(foodGroup.getByText(/-30\.000\s*₫/).first()).toBeVisible();
  await expect(quickBarReloaded.getByRole('button', { name: 'Ăn · 30.000 đ' })).toBeVisible();
});

test('course cards keep options collapsed and GPA tools under details', async ({ session: page, account }) => {
  const hocKy = 'HK1-2026';
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: hocKy });
  await account.api('POST', '/academic/mon-hoc', { ten: 'Mạng máy tính', tinChi: 3, hocKy, tongKetDiem10: 7.5 });
  await account.api('POST', '/academic/mon-hoc', { ten: 'Thực tập doanh nghiệp', tinChi: 2, hocKy, tongKetDiem4: 3.75 });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/mon-hoc');
    const network = page.getByRole('article').filter({ hasText: 'Mạng máy tính' });
    const internship = page.getByRole('article').filter({ hasText: 'Thực tập doanh nghiệp' });
    const options = network.getByRole('button', { name: /tùy chọn môn/ });
    await expect(options).toHaveAttribute('aria-expanded', 'false');
    await expect(internship).toContainText('Chưa có điểm hệ 10');
    await expect(page.getByRole('button', { name: 'Mở rộng tất cả' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Hệ 4', exact: true }).click();
    await expect(network).toContainText('3,00 / 4');
    await expect(internship).toContainText('3,75 / 4');
    await options.click();
    await expect(network.getByRole('button', { name: 'Sửa môn' })).toBeVisible();
    await expect(internship.getByRole('button', { name: /tùy chọn môn/ })).toHaveAttribute('aria-expanded', 'false');
    await options.click();
    const conversion = page.getByRole('button', { name: 'Quy đổi điểm', exact: true });
    await expect(conversion).toHaveCount(0);
    await page.getByRole('button', { name: 'Chi tiết', exact: true }).click();
    await expect(conversion).toBeVisible();
    await expect(options).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: 'Hệ 10', exact: true }).click();
    await expect(network).toContainText('7,50 / 10');
  }
});

test('one final grade in any of three scales saves and missing scores stay out of scale-10 GPA', async ({ session: page, account }) => {
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK1-2026' });
  await page.goto('/mon-hoc');
  const rows = [
    ['Nguyên lý hệ điều hành', '2', '10', '5.6'],
    ['Lập trình tổng kết', '3', '4', '3.75'],
    ['Thuật toán', '2', 'letter', 'A+'],
  ];
  for (const [name, credits, scale, score] of rows) {
    await page.getByRole('button', { name: 'Thêm môn', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Thêm môn', exact: true });
    await dialog.getByLabel(/^Tên môn/).fill(name);
    await dialog.getByLabel(/^Tín chỉ/).fill(credits);
    await dialog.getByLabel(/^Học kỳ/).fill('HK1-2026');
    await dialog.getByLabel('Thang điểm').selectOption(scale);
    const save = dialog.getByRole('button', { name: 'Lưu môn', exact: true });
    await expect(save).toBeDisabled();
    const input = dialog.getByLabel(/^Điểm tổng kết \(/);
    if (scale === 'letter') await input.selectOption(score);
    else await input.fill(score);
    await save.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('article').filter({ hasText: name })).toContainText(credits + ' tín chỉ');
  }
  await page.reload();
  await expect(page.getByText('GPA hệ 10 tính trên 2/7 tín chỉ đủ điều kiện')).toBeVisible();
  await expect(page.getByText('Chưa có điểm hệ 10', { exact: true })).toHaveCount(2);
  await expect(page.getByText('5,60 / 10', { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Hệ 4', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: rows[1][0] })).toContainText('3,75 / 4');
  await page.getByRole('button', { name: 'Điểm chữ', exact: true }).click();
  await expect(page.getByRole('article').filter({ hasText: rows[2][0] })).toContainText('A+');
  const { monHocs } = await account.api('GET', '/academic/mon-hoc');
  expect(monHocs).toHaveLength(3);
  for (const [i, expected] of [[0, [5.6, null, null]], [1, [null, 3.75, null]], [2, [null, null, 'A+']]]) {
    const subject = monHocs.find(m => m.ten === rows[i][0]);
    expect([subject.tongKetDiem10, subject.tongKetDiem4, subject.tongKetDiemChu]).toEqual(expected);
  }
});

test('multi-row import preserves school grades on reimport and exports the selected semester PDF', async ({ session: page, account }) => {
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK2' });
  await page.goto('/mon-hoc');
  await expect(page.getByRole('button', { name: 'Chọn học kỳ', exact: true })).toContainText('HK2');
  const name = 'Kiến trúc máy tính';
  const dialog = page.getByRole('dialog', { name: 'Quét bảng điểm từ ảnh' });
  async function startImport() {
    await page.getByRole('button', { name: 'Tùy chọn thêm môn học', exact: true }).first().click();
    await page.getByRole('menuitem', { name: 'Quét bảng điểm', exact: true }).click();
    await dialog.getByRole('button', { name: 'Nhập nhiều dòng' }).click();
    await dialog.getByPlaceholder('Tên môn học').first().fill(name);
  }
  async function save(count) {
    await dialog.getByRole('button', { name: 'Lưu ' + count + ' môn học' }).click();
    await dialog.getByRole('button', { name: 'Xem môn vừa lưu' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('article')).toHaveCount(2);
  }
  await startImport();
  await dialog.getByLabel('Điểm hệ 10 ' + name).fill('8.86');
  await dialog.getByLabel('Điểm hệ 4 ' + name).fill('3.5');
  await dialog.getByLabel('Điểm chữ ' + name).fill('B+');
  await dialog.getByRole('button', { name: 'Thêm dòng tổng kết mới' }).click();
  await dialog.getByPlaceholder('Tên môn học').last().fill('Tin');
  await expect(dialog.getByRole('button', { name: 'Lưu 2 môn học' })).toBeDisabled();
  await dialog.getByLabel('Điểm hệ 4 Tin').fill('3.75');
  await save(2);
  await startImport();
  await dialog.getByLabel('Điểm hệ 10 ' + name).fill('7');
  await expect(dialog.getByLabel(/Thay thế toàn bộ/)).not.toBeChecked();
  await dialog.getByRole('button', {name: 'Lưu 1 môn học'}).click();
  await expect(dialog.getByRole('status')).toContainText('Không có thay đổi');
  await expect(dialog.getByRole('status')).toContainText('Giữ nguyên điểm hiện có');
  await dialog.getByRole('button', {name: 'Xem danh sách môn'}).click();
  await page.reload();
  const course = page.getByRole('article').filter({ hasText: name });
  for (const [button, value] of [['Hệ 10','8,86 / 10'], ['Hệ 4','3,50 / 4'], ['Điểm chữ','B+']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(course).toContainText(value);
    await expect(course).not.toContainText('Kiểm tra');
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Xuất PDF' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('bang-diem.pdf');
  const { extractInput } = requireBack('./src/modules/rag/document.service');
  const data = await readFile(await download.path());
  const { cacDoan } = await extractInput({ tieuDe: 'HK2', tep: { ten: 'bang-diem.pdf', base64: data.toString('base64') } });
  const text = cacDoan.map(part => part.noiDung).join(' ').replace(/\s+/g, ' ');
  expect(text).toContain(name + ' 3 HK2 8.86 3.50 (B+)');
  expect(text).toContain('Tin 3 HK2 Chưa có 3.75');
  expect(text).toContain('GPA học kỳ HK2 (thang 10): 8.86 (trên 3/6 tín chỉ)');
  expect(text).toContain('Tổng số tín chỉ tính GPA: 6');

  // Only an explicit replacement may clear the two existing numeric grades.
  await startImport();
  await dialog.getByLabel('Điểm chữ ' + name).fill('C+');
  await dialog.getByLabel(/Thay thế toàn bộ/).check();
  await save(1);
  await page.reload();
  await page.getByRole('button', { name: 'Điểm chữ', exact: true }).click();
  await expect(course).toContainText('C+');
  const { monHocs } = await account.api('GET', '/academic/mon-hoc');
  expect(monHocs).toHaveLength(2);
  expect(monHocs.find(row => row.ten === name)).toMatchObject({
    tongKetDiem10: null, tongKetDiem4: null, tongKetDiemChu: 'C+',
  });
  expect(monHocs.find(row => row.ten === 'Tin').tongKetDiem4).toBe(3.75);
});

test('exam schedule on timetable: week-scoped display, class overlap, cross-screen room edit, and cancellation', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  // Use tomorrow in Vietnam, including the Sunday -> Monday week boundary.
  const tomorrow = vietnamDate(1);
  const examDate = tomorrow.toISOString().slice(0, 10);
  const nextWeek = tomorrow.getUTCDay() === 1;
  const showExamWeek = async () => {
    await page.goto('/thoi-khoa-bieu');
    if (nextWeek) await page.getByRole('button', { name: 'Tuần sau', exact: true }).click();
  };

  await account.api('POST', '/thoi-khoa-bieu', {
    tenMon: 'Lập trình Python',
    phongHoc: 'A101',
    thu: (tomorrow.getUTCDay() || 7) + 1,
    gioBatDau: '07:30',
    gioKetThuc: '09:30',
  });

  await showExamWeek();
  await expect(page.getByRole('heading', { name: 'Lập trình Python', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Tùy chọn thêm lịch', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Thêm lịch thi' }).click();

  const examDialog = page.getByRole('dialog', { name: 'Thêm lịch thi' });
  await expect(examDialog.getByLabel('Học kỳ (tùy chọn)')).toHaveCount(0);
  await examDialog.getByLabel('Môn thi').fill('Lập trình Python');
  await examDialog.getByLabel('Ngày thi').fill(examDate);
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
  await showExamWeek();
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
  await quickBar.getByRole('button', { name: 'Mẫu ghi nhanh', exact: true }).click();
  const allModal = page.getByRole('dialog', { name: /^Tất cả mẫu \(\d+\)$/ });
  await expect(allModal).toHaveAccessibleName('Tất cả mẫu (6)');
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

  // Management controls are directly available on each row.
  async function deleteTemplate(name) {
    await allModal.getByRole('button', { name: 'Xóa mẫu ' + name, exact: true }).click();
    const confirm = allModal.getByRole('alertdialog', { name: 'Xóa mẫu' });
    await expect(confirm).toContainText(name);
    await confirm.getByRole('button', { name: 'Xóa mẫu', exact: true }).click();
  }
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

  await deleteTemplate('Ăn sáng');
  await expect(allModal.getByRole('status')).toContainText('Đã xóa mẫu “Ăn sáng”');
  await expect(page.getByRole('dialog', { name: /^Tất cả mẫu \(5\)$/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Sửa giao dịch|Thêm giao dịch/ })).toHaveCount(0);

  await allModal.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(allModal.getByRole('status')).toHaveCount(0);
  await expect(allModal.locator('li', { hasText: 'Ăn sáng' })).toBeVisible();

  await deleteTemplate('Ăn sáng');
  await deleteTemplate('Gửi xe');
  await expect(allModal.getByRole('status')).toContainText('Đã xóa mẫu “Gửi xe”');

  // Expect the undo notice to expire on its own.
  await expect(allModal.getByRole('status')).toHaveCount(0, { timeout: 10000 });

  await allModal.getByRole('button', { name: 'Đóng' }).click();

  // Verify Dùng mẫu + Đóng does not save a transaction or change pinned order
  await quickBar.getByRole('button', { name: 'Mẫu ghi nhanh', exact: true }).click();
  await page.getByRole('dialog', { name: /^Tất cả mẫu \(4\)$/ }).getByRole('button', { name: 'Dùng mẫu Bún bò siêu dài nhiều topping' }).click();
  const useTemplateDialog = page.getByRole('dialog', { name: 'Thêm giao dịch mới' });
  await expect(useTemplateDialog.getByLabel('Số tiền', { exact: true })).toHaveValue('45 000');
  await useTemplateDialog.getByRole('button', { name: 'Đóng' }).click();
  await page.getByRole('alertdialog', { name: 'Bỏ thay đổi?' }).getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
  await expect(useTemplateDialog).toHaveCount(0);

  await page.reload();

  const quickBarAfter = page.getByRole('region', { name: 'Ghi nhanh hay dùng' });
  await expect(quickBarAfter.getByRole('button', { name: 'Mẫu ghi nhanh', exact: true })).toBeVisible();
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
  await quickBarAfter.getByRole('button', { name: 'Mẫu ghi nhanh', exact: true }).click();
  await expect(allModal).toHaveAccessibleName('Tất cả mẫu (4)');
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

test('exam fetch can be retried and the timetable only displays exams in the selected semester', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK1-2026' });

  const thu = vietnamDate();
  thu.setUTCDate(thu.getUTCDate() - (thu.getUTCDay() + 6) % 7 + 3);
  const thuStr = thu.toISOString().slice(0, 10);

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
    moTa: JSON.stringify({ __slhMeta: 1, isExam: true, examRoom: 'P202', hocKy: 'HK2 2026-2027' }),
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

  // 2. Semester isolation: HK1-2026 hides HK2 2026-2027 exam, switching to HK2 2026-2027 from Header shows only HK2 2026-2027 exam
  await expect(page.getByText('Thi · Môn thi kỳ 2')).toHaveCount(0);
  await page.locator('header').getByRole('button', { name: 'Chọn học kỳ', exact: true }).click();
  const semDialog = page.getByRole('dialog', { name: 'Đổi học kỳ' });
  await semDialog.getByLabel('Số học kỳ').fill('2');
  await expect(semDialog.getByRole('button', { name: 'Áp dụng học kỳ' })).toBeDisabled();
  await semDialog.getByLabel('Hai số cuối của năm bắt đầu').fill('26');
  await expect(semDialog.getByLabel('Năm kết thúc')).toHaveValue('2027');
  await semDialog.getByRole('button', { name: 'Áp dụng học kỳ' }).click();
  await expect(semDialog).toHaveCount(0);
  await expect(page.getByText('Thi · Môn thi kỳ 2').first()).toBeVisible();
  await expect(page.getByText('Thi · Môn thi kỳ 1')).toHaveCount(0);
});

test('holiday query failure keeps cached dates and personal deadlines until retry', async ({ session: page, account }) => {
  await page.clock.setFixedTime(new Date('2026-01-12T09:00:00+07:00'));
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
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Tết Dương lịch');
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Deadline Tết Dương');

  failHolidays = true;
  await page.reload();
  await page.getByRole('button', { name: 'Xem dạng lịch', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Thử lại' })).toContainText('bản lưu gần nhất');
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Tết Dương lịch');
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Deadline Tết Dương');

  failHolidays = false;
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Thử lại' })).toHaveCount(0);
});

test('quick expense templates warn when the browser blocks local storage', async ({ session: page }) => {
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

test('dashboard quick expense, fixed desktop navigation and timetable actions', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/dashboard');

  // 1. Dashboard Thêm nhanh -> Ghi khoản chi opens expense quick form; header shows Vietnam clock without duplicate Dashboard date
  await expect(page.getByTestId('vietnam-clock')).toBeVisible();
  const greetingText = await page.getByRole('heading', { name: /^Xin chào/ }).locator('..').innerText();
  expect(greetingText).not.toMatch(/tháng \d+, \d{4}/i);

  await page.getByRole('button', { name: 'Thêm nhanh', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Ghi khoản chi' }).click();
  await expect(page.getByRole('heading', { name: /Ghi khoản chi/ })).toBeVisible();

  const sidebar = page.locator('aside').first();
  const sidebarBox = await sidebar.boundingBox();
  expect(sidebarBox.width).toBeGreaterThanOrEqual(150);
  expect(sidebarBox.width).toBeLessThanOrEqual(172);
  await expect(page.getByRole('button', { name: /Thu gọn thanh bên|Mở rộng thanh bên/ })).toHaveCount(0);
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

  await expect(desktopNav.getByRole('link', { name: 'Lịch học' })).toBeVisible();
  expect((await sidebar.boundingBox()).width).toBe(sidebarBox.width);
  expect((await page.locator('main').boundingBox()).x).toBeGreaterThanOrEqual(sidebarBox.x + sidebarBox.width);
});

test('chatbot launcher opens a concise welcome with three suggested questions', async ({ session: page }) => {
  await page.goto('/thoi-khoa-bieu');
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
});

test('finance and deadline actions and grade import options open from the desktop menu', async ({ session: page }) => {
  await page.goto('/dashboard');
  const desktopNav = page.getByRole('navigation', { name: 'Điều hướng chính' });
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
  await expect(page.getByRole('menuitem', { name: 'Quét bảng điểm' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Nhập từ tệp' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu', { name: 'Tùy chọn thêm môn học' })).toHaveCount(0);
});

test('mobile navigation fits the clock and closes on route changes', async ({ session: page }) => {
  await page.goto('/mon-hoc');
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
  await page.clock.setFixedTime(new Date('2026-01-12T09:00:00+07:00'));
  await account.api('POST', '/deadline', {
    tieuDe: 'Nộp đồ án 30/4',
    hanChot: '2026-04-30T10:00:00+07:00',
    doUuTien: 'cao',
  });

  await page.goto('/deadline');
  await page.getByRole('button', { name: 'Xem dạng lịch', exact: true }).click();

  const toggle = page.getByRole('checkbox', { name: 'Ngày lễ Việt Nam' });
  await expect(toggle).toBeChecked();

  // January 2026, independent of the real month on the test runner.
  await expect(page.locator('[data-calendar-date="2026-01-01"]')).toContainText('Tết Dương lịch');

  // Tháng 2 - 2026: Tết Nguyên đán on 2026-02-17
  await page.getByRole('button', { name: 'Xem tháng sau' }).click();
  await expect(page.locator('[data-calendar-date="2026-02-17"]')).toContainText('Tết Nguyên đán');

  // Tháng 4 - 2026: Giỗ Tổ + Nghỉ bù + 30/4 + personal deadline + adjacent 01/05
  const nextMonth = page.getByRole('button', { name: 'Xem tháng sau' });
  await nextMonth.click();
  await nextMonth.click();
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
  // Keep one navigation across a year boundary, even if the test runs years later.
  for (let month = 0; month < 36; month++) await nextMonth.click();
  await expect(page.getByRole('heading', { name: 'Tháng 1 - 2029' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Chưa cập nhật đủ ngày lễ năm này');

  // English mode renders single English label without Vietnamese duplicate
  await page.evaluate(() => { localStorage.setItem('slh:language', 'en'); });
  await page.reload();
  await page.getByRole('button', { name: 'Calendar view', exact: true }).click();
  const jan1En = page.locator('[data-calendar-date="2026-01-01"]');
  await expect(jan1En).toContainText("New Year's Day");
  await expect(jan1En).not.toContainText('Tết Dương lịch');
  await page.evaluate(() => { localStorage.setItem('slh:language', 'vi'); });
});

test('Khác stays locked and deleting a custom category migrates history and templates without merging budgets', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const now = vietnamDate();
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

  // Open Thêm giao dịch -> Quản lý danh mục -> verify defaults locked, then delete Cà phê with impact summary
  await page.getByRole('button', { name: 'Thêm giao dịch', exact: true }).click();
  const txModal = page.getByRole('dialog', { name: 'Thêm giao dịch mới' });
  await txModal.getByRole('button', { name: 'Quản lý danh mục', exact: true }).click();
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

test('dashboard GPA has a single scale line', async ({ session: page, account }) => {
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
});

test('changing semester from the header preserves an unsaved profile name', async ({ session: page, account }) => {
  await page.goto('/ho-so');
  await expect(page.getByText('Học kỳ đang học')).toHaveCount(0);
  const accountCard = page.getByRole('region', { name: 'Tài khoản', exact: true });
  await expect(accountCard.getByRole('region', { name: 'Thiết lập học kỳ' })).toHaveCount(0);
  await expect(page.locator('header').getByRole('region', { name: 'Thiết lập học kỳ' })).toBeVisible();
  await accountCard.getByRole('button', { name: 'Sửa tên' }).click();
  const nameInput = accountCard.getByLabel('Họ tên');
  await nameInput.fill('Sinh viên Đang Nhập Dở');
  await page.locator('header').getByRole('button', { name: 'Chọn học kỳ', exact: true }).click();
  const semModal = page.getByRole('dialog', { name: 'Chọn học kỳ đang học' });
  await semModal.getByLabel('Số học kỳ').fill('2');
  await expect(semModal.getByRole('button', { name: 'Áp dụng học kỳ' })).toBeDisabled();
  await semModal.getByLabel('Hai số cuối của năm bắt đầu').fill('26');
  await expect(semModal.getByLabel('Năm kết thúc')).toHaveValue('2027');
  await semModal.getByRole('button', { name: 'Áp dụng học kỳ' }).click();
  await expect(semModal).toHaveCount(0);
  await expect(nameInput).toHaveValue('Sinh viên Đang Nhập Dở');

  const profile = (await account.api('GET', '/auth/ho-so')).user;
  expect(profile.ten).toBe(account.user.ten);
  expect(profile.hocKyHienTai).toBe('HK2 2026-2027');
  await accountCard.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(nameInput).toHaveCount(0);
  await page.reload();
  await expect(accountCard).toContainText('Sinh viên Đang Nhập Dở');
});

test('deadline details fit a short desktop window with aligned fields', async ({ session: page }) => {
  await page.setViewportSize({ width: 1280, height: 680 });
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
});

test('finance tooltip, grouped pagination, date controls and overspend state', async ({ session: page, account }) => {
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
  await expect(tipPopover).toContainText('Gợi ý mỗi ngày = số tiền còn lại ÷ số ngày còn lại');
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

  const timeControls = page.getByRole('group', { name: 'Bộ chọn thời gian giao dịch' });
  const timeControlsBox = await timeControls.boundingBox();
  expect(timeControlsBox.y + timeControlsBox.height).toBeLessThanOrEqual(txListBox.y + 4);

  // Selecting Mọi thời gian hides month/date picker completely
  await timeControls.getByRole('button', { name: 'Mọi thời gian', exact: true }).click();
  await expect(timeControls.getByLabel('Tháng/năm tìm giao dịch')).toHaveCount(0);
  await timeControls.getByRole('button', { name: 'Tháng', exact: true }).click();
  await expect(timeControls.getByLabel('Tháng/năm tìm giao dịch')).toBeVisible();

  // Mobile 390x844: Thời gian appears BEFORE transaction list with zero horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileTimeBox = await timeControls.boundingBox();
  const mobileListBox = await groupList.boundingBox();
  expect(mobileTimeBox.y + mobileTimeBox.height).toBeLessThanOrEqual(mobileListBox.y + 4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);

  // Overspend scenario: add 780.000 đ expense (total 1.300.000 đ - 1.000.000 đ = -300.000 đ)
  await account.api('POST', '/finance/giao-dich', { loai: 'chi', danhMuc: 'khac', soTien: 780000, moTa: 'Mua sách lớn', ngayGiaoDich: vnToday });
  await page.reload();
  const forecastCard = page.getByRole('region', { name: 'Chia chi tiêu thông minh' });
  await expect(forecastCard).toContainText('Đã chi vượt thu 300.000 đ');
  await expect(forecastCard).not.toContainText('Gợi ý 0 đ/ngày');
});

test('today column highlight and header clock contrast across weeks and viewports', async ({ session: page, account }) => {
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
