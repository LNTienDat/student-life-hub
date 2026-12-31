import { test, expect } from './fixtures.js';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../../back/package.json', import.meta.url));
const { createPrismaClient } = require('./src/prismaClient');

test('RandomPicker persists edited list across Xong + reload and restores defaults on reset', async ({ session: page }) => {
  await page.goto('/chon-ngau-nhien');
  await page.locator('.student-editor-trigger').click();
  const textarea = page.locator('textarea');
  await textarea.fill('An An\nBình Bình\nChâu Châu');
  await page.getByRole('button', { name: 'Xong', exact: true }).click();
  await expect(page.getByText('Danh sách (3)')).toBeVisible();

  await page.reload();
  await page.locator('.student-editor-trigger').click();
  await expect(page.locator('textarea')).toHaveValue('An An\nBình Bình\nChâu Châu');
  await page.getByRole('button', { name: 'Đóng', exact: true }).click();

  await page.getByRole('button', { name: 'Đặt lại', exact: true }).click();
  await page.reload();
  await page.locator('.student-editor-trigger').click();
  await expect(page.locator('textarea')).toHaveValue(/An, Bình, Châu/);
});

test('QuickEntry deadline creation on Dashboard is idempotent across reload mid-save', async ({ session: page, account }) => {
  const prisma = createPrismaClient();
  const tieuDe = 'QuickEntry Idempotent E2E';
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

    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Thêm nhanh', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Thêm việc', exact: true }).click();

    const quickForm = page.getByRole('form', { name: 'Thêm nhanh' });
    const titleInput = quickForm.getByLabel('Tên công việc', { exact: true });
    const saveBtn = quickForm.getByRole('button', { name: 'Lưu', exact: true });

    await titleInput.fill(tieuDe);
    await saveBtn.click();
    expect(await saved.promise).toBe(201);
    const first = await prisma.deadline.findFirstOrThrow({ where });

    await page.reload();
    releaseResponse.resolve();

    const restoredForm = page.getByRole('form', { name: 'Thêm nhanh' });
    await expect(restoredForm.getByLabel('Tên công việc', { exact: true })).toHaveValue(tieuDe);
    const savedLink = page.getByRole('link', { name: tieuDe, exact: true });
    await expect(savedLink).toBeVisible();
    // Let the refresh triggered by the replay finish before the fixture deletes its user.
    const [refreshed] = await Promise.all([
      page.waitForResponse(r => r.request().method() === 'GET' && new URL(r.url()).pathname === '/api/deadline'),
      restoredForm.getByRole('button', { name: 'Lưu', exact: true }).click(),
    ]);
    expect(refreshed.status()).toBe(200);
    await expect(restoredForm).toHaveCount(0);
    await expect(savedLink).toBeVisible();
    expect(await prisma.deadline.findMany({ where, select: { id: true } })).toEqual([{ id: first.id }]);
  } finally {
    releaseResponse.resolve();
    await prisma.$disconnect();
  }
});

test('Deadline edit form preserves note and links across page reload before saving', async ({ session: page, account }) => {
  const tieuDe = 'Deadline Edit Draft E2E';
  const created = await account.api('POST', '/deadline', {
    tieuDe,
    hanChot: new Date(Date.now() + 86400000).toISOString(),
    doUuTien: 'binh_thuong',
    moTa: JSON.stringify({
      __slhMeta: 1,
      note: 'Ghi chú không được mất khi reload',
      briefUrl: 'https://example.org/de-bai-e2e',
      submitUrl: 'https://example.org/nop-bai-e2e',
    }),
  });

  await page.goto('/deadline');
  await page.getByRole('button', { name: `Sửa deadline: ${tieuDe}`, exact: true }).click();
  await expect(page.getByLabel('Tên công việc', { exact: true })).toHaveValue(tieuDe);

  await page.reload();
  await expect(page.getByLabel('Tên công việc', { exact: true })).toHaveValue(tieuDe);
  await page.getByRole('button', { name: 'Cập nhật', exact: true }).click();
  await expect(page.getByLabel('Tên công việc', { exact: true })).toHaveCount(0);

  const listRes = await account.api('GET', '/deadline');
  const updated = listRes.deadlines.find((d) => d.id === created.deadline.id);
  expect(updated.moTa).toContain('Ghi chú không được mất khi reload');
  expect(updated.moTa).toContain('https://example.org/de-bai-e2e');
  expect(updated.moTa).toContain('https://example.org/nop-bai-e2e');
});

test('/on-tap?doc=<id> opens generate tab immediately and leaves Gemini consent unchecked', async ({ session: page, account }) => {
  const docRes = await account.api('POST', '/tai-lieu', {
    tieuDe: 'Tài liệu Ôn Tập E2E',
    noiDung: 'Chương 1: Python cơ bản.\n1. Hàm len() trả về độ dài chuỗi?\nĐáp án: Đúng.',
  });
  const docId = docRes.taiLieu.id;

  await page.goto(`/on-tap?doc=${docId}`);
  await expect(page.getByRole('button', { name: /Tạo Quiz & Flashcard/ })).toBeVisible();
  const aiCheckbox = page.locator('label', { hasText: 'Google Gemini' }).locator('input[type="checkbox"]');
  await expect(aiCheckbox).toBeVisible();
  await expect(aiCheckbox).not.toBeChecked();
});
