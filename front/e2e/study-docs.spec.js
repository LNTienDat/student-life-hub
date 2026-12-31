import { test, expect } from './fixtures.js';

test('subject grades align across title lengths and expose custom grading settings', async ({ session: page, account }) => {
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK1-2024' });
  await account.api('POST', '/academic/mon-hoc', { ten: 'Toán', tinChi: 3, tongKetDiem10: 8, hocKy: 'HK1-2024' });
  await account.api('POST', '/academic/mon-hoc', { ten: 'Hệ quản trị Cơ sở dữ liệu Phân tán Nâng cao Thực hành', tinChi: 4, tongKetDiem10: 6.5, hocKy: 'HK1-2024' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/mon-hoc');

  await expect(page.getByRole('navigation', { name: 'Phân khu Học tập' })).toBeVisible();
  await expect(page.locator('main')).toContainText('Hệ quản trị');

  const shortScore = page.locator('article').filter({ hasText: 'Toán' }).getByText('8,00 / 10', { exact: true });
  const longScore = page.locator('article').filter({ hasText: 'Hệ quản trị' }).getByText('6,50 / 10', { exact: true });
  const shortBox = await shortScore.boundingBox();
  const longBox = await longScore.boundingBox();
  expect(Math.abs(shortBox.x - longBox.x)).toBeLessThan(2);

  await page.getByRole('button', { name: 'Hệ 4', exact: true }).click();
  await page.getByRole('button', { name: 'Chi tiết', exact: true }).click();
  await page.getByRole('button', { name: 'Quy đổi điểm', exact: true }).click();
  const scaleDialog = page.getByRole('dialog', { name: 'Quy đổi điểm', exact: true });
  await expect(scaleDialog).toBeVisible();
  await expect(scaleDialog.getByRole('table')).toHaveCount(0);
  await scaleDialog.getByRole('button', { name: /Tùy chỉnh theo trường/ }).click();
  await expect(scaleDialog.getByRole('table')).toBeVisible();
  await scaleDialog.getByRole('button', { name: 'Đóng' }).click();
});

test('study tabs open the reader, preserve Python formatting and scope citations', async ({ session: page, account }) => {
  const docRes = await account.api('POST', '/tai-lieu', {
    tieuDe: 'Bài tập Python Chương 1',
    noiDung: [
      'Chương 1: TỔNG QUAN PYTHON',
      '1. Lệnh in ra màn hình là gì?',
      'for i in range(2):',
      '    print(i)',
      'Đáp án: Dùng hàm print().',
      'Đây là đoạn cuối tài liệu để kiểm tra hiển thị đọc.',
    ].join('\n'),
  });
  const docId = docRes.taiLieu.id;

  await page.goto('/mon-hoc');
  // Two clicks from Học tập -> Tài liệu -> tên bài (on mobile viewport)
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Mở trợ lý LifeHub' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('navigation', { name: 'Phân khu Học tập' }).getByRole('link', { name: 'Tài liệu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Tài liệu của tôi' })).toBeVisible();
  await expect(page.locator('form')).toHaveCount(0);

  await page.getByRole('link', { name: /Bài tập Python Chương 1/ }).click();
  await expect(page).toHaveURL(new RegExp(`/tai-lieu/${docId}`));
  await expect(page.locator('article h2')).toContainText('Chương 1: TỔNG QUAN PYTHON');
  await expect(page.locator('article pre code')).toContainText('    print(i)');

  // Adjust Aa font size & ask assistant about current doc (verify scoped citations & follow-up + "Chưa đúng")
  await account.api('POST', '/tai-lieu', {
    tieuDe: 'Tài liệu Python Thứ Hai Không Liên Quan',
    noiDung: 'Chương 1 Python nâng cao: Trình biên dịch tạo tệp nhị phân trung gian. Trình thông dịch dùng máy ảo bytecode để thực thi.',
  });
  await page.getByRole('button', { name: 'Cỡ chữ khi đọc' }).click();
  await page.getByRole('menuitemradio', { name: 'Lớn (20px)' }).click();
  await page.getByRole('button', { name: /Hỏi/ }).click();
  const chat = page.getByRole('dialog', { name: 'Trợ lý LifeHub' });
  await expect(chat).toBeInViewport({ ratio: 1 });
  await expect(chat).toContainText('Bài tập Python Chương 1');
  await expect(chat.getByRole('button', { name: 'Trong bài này', exact: true })).toBeVisible();
  await chat.getByLabel('Câu hỏi cho trợ lý').fill('Chương 1 Python có lệnh print() không?');
  const send = chat.getByRole('button', { name: 'Gửi tin nhắn', exact: true });
  await expect(send).toBeInViewport({ ratio: 1 });
  await send.click();
  await expect(chat.getByRole('log')).toContainText('Tra cứu tài liệu');
  await expect(chat.getByRole('log')).not.toContainText('Tài liệu Python Thứ Hai Không Liên Quan');
  await expect(chat.getByRole('button', { name: 'Chưa đúng' }).first()).toBeVisible();
  await chat.getByRole('button', { name: 'Đóng trợ lý', exact: true }).click();

  // Citation highlighting via ?doan=1
  await page.goto(`/tai-lieu/${docId}?doan=1`);
  await expect(page.locator('#doan-1')).toContainText('Đoạn 1');

  // Back to library & switch to Ôn tập tab
  await page.getByRole('link', { name: 'Tài liệu', exact: true }).click();
  await expect(page).toHaveURL(/\/tai-lieu$/);
  await page.getByRole('navigation', { name: 'Phân khu Học tập' }).getByRole('link', { name: /Ôn tập/ }).click();
  await expect(page).toHaveURL(/\/on-tap/);
});
