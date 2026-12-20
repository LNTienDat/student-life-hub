import { test, expect } from './fixtures.js';

test('desktop sidebar stays open with labels and aligns main content while scrolling', async ({ session: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('slh:sidebar-collapsed', '1');
  });
  await page.goto('/tai-chinh');
  const sidebar = page.getByRole('complementary', { name: 'Thanh điều hướng bên trái' });
  await expect(sidebar).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tài chính', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(1000);

  await expect(sidebar.getByText('Hôm nay', { exact: true })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: 'Thu gọn thanh bên', exact: true })).toHaveCount(0);
  await expect(sidebar.getByRole('button', { name: 'Mở rộng thanh bên', exact: true })).toHaveCount(0);

  for (const fraction of [0, 0.5, 1]) {
    await page.evaluate(value => window.scrollTo(0, value * (document.documentElement.scrollHeight - innerHeight)), fraction);
    await expect.poll(async () => {
      const box = await sidebar.boundingBox();
      return { top: Math.round(box.y) || 0, bottom: Math.round(box.y + box.height) };
    }).toEqual({ top: 0, bottom: 900 });
    const content = await page.locator('main').boundingBox();
    const rail = await sidebar.boundingBox();
    expect(Math.round(rail.width)).toBe(160);
    expect(content.x).toBeGreaterThanOrEqual(rail.x + rail.width - 1);
  }

  await page.screenshot({ path: test.info().outputPath('sidebar-scrolled.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(sidebar).toBeHidden();
  await expect(page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })).toBeVisible();
  expect((await page.locator('main').boundingBox()).x).toBeLessThan(2);
});
