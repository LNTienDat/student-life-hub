import { test, expect } from './fixtures.js';
test('mobile drawer navigation, Dashboard quick-add menu, and header controls align', async ({ session: page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');

  const menuBtn = page.getByRole('button', { name: 'Mở menu điều hướng', exact: true });
  await expect(menuBtn).toBeVisible();

  const quickBtn = page.getByRole('button', { name: 'Thêm nhanh', exact: true });
  await expect(quickBtn).toBeVisible();
  for (const name of ['Thêm việc', 'Thêm lịch', 'Ghi khoản chi']) {
    await quickBtn.click();
    await page.getByRole('menuitem', { name }).click();
    await expect(page.getByRole('menu', { name: 'Thêm nhanh' })).toHaveCount(0);
  }

  await menuBtn.click();
  const mobileNav = page.getByRole('navigation', { name: 'Điều hướng trên điện thoại' });
  await expect(mobileNav).toBeVisible();
  await mobileNav.getByRole('link', { name: 'Học tập', exact: true }).click();
  await expect(mobileNav).toHaveCount(0);

  await expect(page.getByRole('button', { name: 'Thêm môn', exact: true }).first()).toBeVisible();

  await menuBtn.click();
  await mobileNav.getByRole('link', { name: 'Hồ sơ', exact: true }).click();
  await expect(mobileNav).toHaveCount(0);
  const semester = page.getByRole('region', { name: 'Thiết lập học kỳ' });
  await expect(semester).toBeVisible();
  expect((await semester.boundingBox()).height).toBeLessThan(110);

  await menuBtn.click();
  await mobileNav.getByRole('link', { name: 'Deadline', exact: true }).click();
  await expect(mobileNav).toHaveCount(0);
  const list = await page.getByRole('button', { name: 'Xem dạng danh sách' }).boundingBox();
  const calendar = await page.getByRole('button', { name: 'Xem dạng lịch' }).boundingBox();
  expect(Math.abs(list.width - calendar.width)).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await menuBtn.click();
  await mobileNav.locator('a[href="/lich-hoc"]').click();
  await expect(mobileNav).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Thêm buổi học', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tùy chọn thêm lịch', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xếp lịch ôn AI', exact: true })).toBeVisible();
});
