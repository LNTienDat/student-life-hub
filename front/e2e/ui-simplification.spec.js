import { test, expect } from './fixtures.js';

test.use({ hasTouch: true });

for (const width of [1440, 390]) {
  test.describe(`UI acceptance at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('appearance button cycles through light, soft and dark and persists', async ({ session: page }) => {
      await page.goto('/ho-so');
      const header = page.locator('header');
      const toggle = header.getByRole('button', { name: /Giao diện hiện tại/ });
      await expect(toggle).toHaveCount(1);
      await expect(header.getByRole('button', { name: 'Dịu mắt', exact: true })).toHaveCount(0);
      await expect(page.getByRole('main').getByText('Giao diện', { exact: true })).toHaveCount(0);
      await page.evaluate(() => { localStorage.removeItem('theme'); localStorage.removeItem('eyeComfort'); });
      await page.reload();
      const root = page.locator('html');
      const cycleButton = header.getByRole('button', { name: /Giao diện hiện tại/ });
      if (width === 390) await cycleButton.tap();
      else await cycleButton.press('Enter');
      await expect(root).toHaveClass(/\bsoft\b/);
      await expect(root).not.toHaveClass(/\bdark\b/);
      await expect(cycleButton).toBeFocused();
      await cycleButton.click();
      await expect(root).toHaveClass(/\bdark\b/);
      await expect(root).not.toHaveClass(/\bsoft\b/);
      await page.reload();
      await expect(root).toHaveClass(/\bdark\b/);
      const afterReload = header.getByRole('button', { name: /Giao diện hiện tại/ });
      await afterReload.click();
      await expect(root).not.toHaveClass(/\bdark\b/);
      await expect(root).toHaveAttribute('data-eye-comfort', 'off');
      await afterReload.click();
      await expect(root).toHaveClass(/\bsoft\b/);
    });

    test('danger dialogs have one exit, require seven seconds and lock while submitting', async ({ session: page, account }) => {
      await page.goto('/ho-so');
      await page.clock.install();
      let intercepted = 0;
      let releaseRequest;
      await page.route('**/api/auth/xoa-*', async route => {
        intercepted++;
        await new Promise(resolve => { releaseRequest = resolve; });
        await route.fulfill({ status: 400, json: { message: 'Từ chối kiểm thử' } });
      });
      for (const [index, title] of ['Xóa dữ liệu', 'Xóa tài khoản'].entries()) {
        const opener = page.getByRole('button', { name: title, exact: true });
        const dialog = page.getByRole('dialog', { name: title });
        const cancel = dialog.getByRole('button', { name: 'Hủy', exact: true });
        await opener.click();
        await expect(dialog.getByRole('button', { name: 'Đóng', exact: true })).toHaveCount(0);
        await expect(dialog.getByRole('button', { name: `${title} (7 giây)` })).toBeDisabled();
        await cancel.click();
        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
        await opener.click();
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
        expect(intercepted).toBe(index);

        await opener.click();
        const password = dialog.getByLabel('Mật khẩu hiện tại', { exact: true });
        await page.clock.runFor(6000);
        await expect(dialog.getByRole('button', { name: `${title} (1 giây)` })).toBeDisabled();
        await page.clock.runFor(1000);
        const submit = dialog.getByRole('button', { name: title, exact: true });
        await expect(submit).toBeDisabled();
        await password.fill(account.password);
        await submit.click();
        await expect.poll(() => intercepted).toBe(index + 1);
        await expect(cancel).toBeDisabled();
        await expect(password).toBeDisabled();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        releaseRequest();
        await expect(dialog.getByRole('alert')).toContainText('Từ chối kiểm thử');
        await cancel.click();
        await expect(opener).toBeFocused();
      }
    });

    test('receipt retry stays local and online failure falls back before a single save', async ({ session: page, account }) => {
      let cloudCalls = 0;
      await page.route('**/api/imports/ocr-ai/status', route => route.fulfill({ json: { aiSanSang: true } }));
      await page.route('**/api/imports/ocr-ai', route => {
        cloudCalls++;
        return route.fulfill({ status: 503, json: { message: 'Dịch vụ thử đang bận' } });
      });
      await page.route(url => url.pathname.includes('tesseract') && url.pathname.endsWith('.js'), route => route.fulfill({
        contentType: 'application/javascript',
        body: `export const PSM = { SINGLE_COLUMN: 4, SINGLE_BLOCK: 6 };
export async function createWorker() {
  if (!globalThis.lifehubOcrTestReady) throw Error('Simulated local OCR failure');
  return { setParameters: async () => {}, recognize: async () => ({ data: { text: 'CA PHE E2E\\nTONG TIEN 20000' } }), terminate: async () => {} };
}
export default { createWorker, PSM };`,
      }));
      await page.goto('/tai-chinh');
      const base64 = await page.evaluate(() => {
        const img = document.createElement('canvas');
        img.width = 300;
        img.height = 250;
        img.getContext('2d').fillRect(0, 0, 300, 250);
        return img.toDataURL('image/png').split(',')[1];
      });
      const receipt = { name: 'receipt-test.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
      const picker = page.getByRole('dialog', { name: 'Quét hóa đơn' });
      const methods = picker.getByRole('button', { name: /Cách đọc/ });
      const upload = picker.getByLabel('Chọn ảnh hóa đơn', { exact: true });
      const review = page.getByRole('dialog', { name: 'Kiểm tra giao dịch từ hóa đơn' });
      async function openPicker() {
        await page.getByRole('button', { name: 'Tùy chọn thêm giao dịch' }).click();
        await page.getByRole('menuitem', { name: 'Quét hóa đơn' }).click();
      }
      await openPicker();
      await expect(picker.getByText('Ảnh sẽ được gửi đến Google Gemini để đọc.', { exact: true })).toBeVisible();
      await methods.click();
      await picker.getByRole('radio', { name: 'Trên thiết bị' }).click();
      await upload.setInputFiles([]);
      await expect(picker).toBeVisible();
      expect(cloudCalls).toBe(0);
      await upload.setInputFiles(receipt);
      await expect(picker.getByRole('alert')).toContainText('Chưa đọc được hóa đơn');
      await picker.getByRole('button', { name: 'Thử lại', exact: true }).click();
      await expect(picker.getByRole('alert')).toContainText('Chưa đọc được hóa đơn');
      expect(cloudCalls).toBe(0);
      await picker.getByText('Chi tiết lỗi', { exact: true }).click();
      await expect(picker.getByText(/Simulated local OCR failure/)).toBeVisible();
      await picker.getByRole('button', { name: 'Nhập tay', exact: true }).click();
      await expect(review).toBeVisible();
      await review.getByRole('button', { name: 'Đóng', exact: true }).click();
      await expect(review).toHaveCount(0);

      await openPicker();
      await expect(methods).toContainText('Trên thiết bị');
      await methods.click();
      await picker.getByRole('radio', { name: 'Trực tuyến' }).click();
      await page.evaluate(() => { globalThis.lifehubOcrTestReady = true; });
      const cameraInput = picker.getByLabel('Chụp hóa đơn', { exact: true });
      await expect(cameraInput).toHaveAttribute('capture', 'environment');
      const cameraPicker = page.waitForEvent('filechooser');
      await picker.getByRole('button', { name: 'Chụp ảnh', exact: true }).click();
      await (await cameraPicker).setFiles(receipt);
      await expect(review).toBeVisible();
      expect(cloudCalls).toBe(1);
      await expect(review.getByLabel('Số tiền', { exact: true })).toHaveValue('20 000');
      await expect(review.getByText('Không đọc được trực tuyến — đã đọc trên thiết bị.')).toBeVisible();
      await review.getByLabel('Ngày giao dịch', { exact: true }).fill('2026-12-20');
      await review.getByLabel('Danh mục', { exact: true }).selectOption('an_uong');
      expect((await account.api('GET', '/finance/giao-dich')).giaoDichs).toHaveLength(0);
      await review.getByRole('button', { name: 'Lưu giao dịch', exact: true }).click();
      await expect(review).toHaveCount(0);
      await page.reload();
      const transactions = (await account.api('GET', '/finance/giao-dich')).giaoDichs;
      expect(transactions).toHaveLength(1);
      expect(transactions[0].soTien).toBe(20000);
      expect(transactions[0].danhMuc).toBe('an_uong');
    });
  });
}

test('a receipt chosen before the online notice uses real on-device OCR', async ({ session: page }) => {
  test.setTimeout(90000);
  let allowStatus;
  let cloudCalls = 0;
  await page.route('**/api/imports/ocr-ai/status', async route => {
    await new Promise(resolve => { allowStatus = resolve; });
    await route.fulfill({ json: { aiSanSang: true } });
  });
  await page.route('**/api/imports/ocr-ai', route => {
    cloudCalls++;
    return route.abort();
  });
  await page.goto('/tai-chinh');
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 830;
    canvas.height = 450;
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'black';
    context.font = 'bold 46px Arial';
    context.fillText('CA PHE SINH VIEN', 45, 90);
    context.fillText('NGAY: 20/12/2026', 45, 170);
    context.fillText('CA PHE       20.000 VND', 45, 250);
    context.fillText('TONG TIEN: 20.000 VND', 45, 340);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByRole('button', { name: 'Tùy chọn thêm giao dịch' }).click();
  await page.getByRole('menuitem', { name: 'Quét hóa đơn' }).click();
  const picker = page.getByRole('dialog', { name: 'Quét hóa đơn' });
  const notice = picker.getByText('Ảnh sẽ được gửi đến Google Gemini để đọc.', { exact: true });
  await expect(notice).toHaveCount(0);
  const chooserPromise = page.waitForEvent('filechooser');
  await picker.getByRole('button', { name: 'Chọn ảnh', exact: true }).click();
  const chooser = await chooserPromise;
  await expect.poll(() => typeof allowStatus).toBe('function');
  allowStatus();
  await expect(notice).toBeVisible();
  await chooser.setFiles({ name: 'receipt-ocr-test.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const review = page.getByRole('dialog', { name: 'Kiểm tra giao dịch từ hóa đơn' });
  await expect(review).toBeVisible({ timeout: 60000 });
  await expect(review.getByLabel('Số tiền', { exact: true })).toHaveValue('20 000');
  await expect(review.getByRole('button', { name: 'Đọc lại trên thiết bị' })).toBeVisible();
  expect(cloudCalls).toBe(0);
});

test('final grades save, reload, and calculate credit-weighted GPA', async ({ session: page, account }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const semester = 'HK TEST TINH GON';
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: semester });
  await account.api('POST', '/academic/mon-hoc', { ten: 'Môn hai tín chỉ', tinChi: 2, hocKy: semester, allowEmptySubject: true });
  await account.api('POST', '/academic/mon-hoc', { ten: 'Môn ba tín chỉ', tinChi: 3, hocKy: semester, allowEmptySubject: true });
  await page.goto('/mon-hoc');
  const first = page.locator('article').filter({ hasText: 'Môn hai tín chỉ' });
  const second = page.locator('article').filter({ hasText: 'Môn ba tín chỉ' });
  for (const [subject, score] of [[first, '7.60'], [second, '8.50']]) {
    await subject.getByRole('button', { name: 'Nhập điểm', exact: true }).click();
    await subject.getByLabel('Điểm tổng kết hệ 10').fill(score);
    await subject.getByRole('button', { name: 'Lưu điểm', exact: true }).click();
  }
  await expect(page.locator('main')).toContainText('8,14 / 10');
  await expect(first).toContainText('7,60 / 10');
  await expect(second).toContainText('8,50 / 10');
  await page.reload();
  await expect(page.locator('main')).toContainText('8,14 / 10');
  await expect(page.locator('main')).not.toContainText('Chuyên cần');
  await expect(page.locator('main')).not.toContainText('Giữa kỳ');
  await expect(page.locator('main')).not.toContainText('Cuối kỳ');
});
