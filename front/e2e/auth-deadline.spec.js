import { test, expect } from './fixtures.js';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../back/package.json', import.meta.url));
const { createPrismaClient } = require('./src/prismaClient');

test('public auth theme persists and password visibility is independently controlled', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  const toggle = page.getByRole('button', { name: /Giao diện hiện tại/ });
  await expect(toggle).toHaveAccessibleName(/Sáng.*Dịu mắt/);
  await toggle.click();
  await expect(page.locator('html')).toHaveClass(/\bsoft\b/);
  await toggle.click();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(toggle).toBeFocused();
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Password-only-test');
  await page.getByRole('button', { name: 'Hiện mật khẩu', exact: true }).click();
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Ẩn mật khẩu', exact: true }).click();
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveAttribute('type', 'password');
  await page.goto('/register');
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAccessibleName(/Tối.*Sáng/);
  await toggle.click();
  await expect(page.locator('html')).not.toHaveClass(/\b(dark|soft)\b/);
  await page.getByRole('button', { name: 'Hiện xác nhận mật khẩu', exact: true }).click();
  await expect(page.getByLabel('Xác nhận mật khẩu', { exact: true })).toHaveAttribute('type', 'text');
  await expect(page.getByLabel('Mật khẩu', { exact: true })).toHaveAttribute('type', 'password');
  await page.goto('/dat-lai-mat-khau?token=test-only&email=test%40example.invalid');
  await page.getByRole('button', { name: 'Hiện mật khẩu mới', exact: true }).click();
  await expect(page.getByLabel('Mật khẩu mới', { exact: true })).toHaveAttribute('type', 'text');
  await expect(page.getByLabel('Xác nhận mật khẩu mới', { exact: true })).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Hiện xác nhận mật khẩu mới', exact: true }).click();
  await expect(page.getByLabel('Xác nhận mật khẩu mới', { exact: true })).toHaveAttribute('type', 'text');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('form > div').last()).toHaveCSS('opacity', '1');
  await expect(page.getByRole('heading', { name: 'Đặt lại mật khẩu', exact: true }).locator('..')).toHaveCSS('opacity', '1');
});

test('retrying a deadline after reload creates it only once', async ({ session: page, account }) => {
  const prisma = createPrismaClient();
  const tieuDe = 'Deadline kiểm thử lưu lại';
  const where = { idNguoiDung: account.user.id, tieuDe };
  const saved = Promise.withResolvers();
  const releaseResponse = Promise.withResolvers();
  let firstPost = true;
  try {
    await page.route('**/api/deadline', async (route) => {
      if (!firstPost || route.request().method() !== 'POST') return route.continue();
      firstPost = false;
      try {
        const response = await route.fetch();
        saved.resolve(response.status());
        await releaseResponse.promise;
        await route.abort().catch(() => {});
      } catch (error) {
        saved.reject(error);
        throw error;
      }
    });
    await page.goto('/deadline');
    const openForm = page.getByRole('button', { name: 'Tạo deadline', exact: true });
    const title = page.getByLabel('Tên công việc', { exact: true });
    const save = page.getByRole('button', { name: 'Lưu công việc', exact: true });
    await openForm.click();
    await title.fill(tieuDe);
    await save.click();
    expect(await saved.promise).toBe(201);
    const first = await prisma.deadline.findFirstOrThrow({ where });

    await page.reload();
    releaseResponse.resolve();
    await expect(title).toHaveValue(tieuDe);
    await save.click();
    await expect(title).toHaveCount(0);
    expect(await prisma.deadline.findMany({ where, select: { id: true } })).toEqual([{ id: first.id }]);

    // A separately opened form can intentionally create another deadline with the same title.
    await openForm.click();
    await title.fill(tieuDe);
    await save.click();
    await expect(title).toHaveCount(0);
    expect(await prisma.deadline.count({ where })).toBe(2);
  } finally {
    releaseResponse.resolve();
    await prisma.$disconnect();
  }
});

test('completed work collapses; 24h countdown survives reload, trash restores and settings persist', async ({ session: page, account }) => {
  const prisma = createPrismaClient();
  try {
    const d = await prisma.deadline.create({ data: { idNguoiDung: account.user.id, tieuDe: 'Completed E2E', hanChot: new Date(), trangThai: 'hoan_thanh', hoanThanhLuc: new Date() } });
    await page.goto('/deadline');
    await expect(page.getByLabel('Tự xóa việc đã hoàn thành sau 24 giờ')).not.toBeChecked();
    const undo = page.getByRole('button', { name: 'Đánh dấu chưa hoàn thành: Completed E2E', exact: true });
    await expect(undo).toBeHidden();
    await page.locator('summary').filter({ hasText: 'Đã hoàn thành (1)' }).click();
    await expect(undo).toBeVisible();
    await page.getByLabel('Tự xóa việc đã hoàn thành sau 24 giờ').check();
    await expect(page.getByText(/Xóa sau 2[34]h/)).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Tự xóa việc đã hoàn thành sau 24 giờ')).toBeChecked();
    await expect(undo).toBeHidden();
    await prisma.deadline.update({ where: { id: d.id }, data: { hoanThanhLuc: new Date(Date.now() - 90000000) } });
    await page.reload();
    await expect(page.locator('summary').filter({ hasText: 'Đã hoàn thành (0)' })).toBeVisible();
    await expect(page.locator('summary').filter({ hasText: 'Đã xóa (' })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('deadline-cleanup-mobile-20261030.png'), fullPage: true });
  } finally { await prisma.$disconnect(); }
});
