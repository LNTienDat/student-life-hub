import { test, expect } from './fixtures.js';
test('mobile drawer navigation closes on selection and finance controls stay balanced', async ({session: page, account}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/tai-chinh');
  await expect(page.getByRole('button',{name:'Xuất Excel',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Thêm giao dịch',exact:true})).toBeVisible();
  const period=await page.getByLabel('Tháng/năm tài chính').boundingBox();expect(period.width).toBeGreaterThan(220);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const task=(await account.api('POST','/deadline',{tieuDe:'Xóa khỏi danh sách',hanChot:'2026-11-10',doUuTien:'thap'})).deadline;
  await account.api('POST','/deadline',{tieuDe:'Việc còn lại',hanChot:'2026-11-12',doUuTien:'binh_thuong'});
  await account.api('DELETE','/deadline/'+task.id);
  await page.getByRole('button',{name:'Mở menu điều hướng',exact:true}).click();
  const nav=page.getByRole('navigation',{name:'Điều hướng trên điện thoại'});
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link')).toHaveCount(6);
  await nav.getByRole('link',{name:'Deadline',exact:true}).click();
  await expect(nav).toHaveCount(0);
  await expect(page.getByText('Cần hoàn thành (1)',{exact:true})).toBeVisible();
  await expect(page.getByText('Xóa khỏi danh sách')).toHaveCount(0);
  await expect(page.locator('summary').filter({hasText:'Đã xóa ('})).toHaveCount(0);
});

