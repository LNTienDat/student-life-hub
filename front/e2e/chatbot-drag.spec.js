import { test, expect } from './fixtures.js';

test('drag tracks pointer, does not open chat, and keeps launcher position after moving the panel', async ({session:page}) => {
  await page.goto('/dashboard');
  const launcher=page.getByRole('button',{name:'Mở trợ lý LifeHub',exact:true});
  await expect(launcher).toBeVisible();
  const box=await launcher.boundingBox();
  await page.mouse.move(box.x+28,box.y+28);
  await page.mouse.down();
  for (const [x,y] of [[950,500],[700,400],[800,450]]) {
    await page.mouse.move(x,y,{steps:10});
    await expect.poll(async()=>{const b=await launcher.boundingBox();return Math.abs(b.x+28-x)+Math.abs(b.y+28-y);}).toBeLessThan(3);
  }
  await page.mouse.up();
  await expect(page.getByRole('dialog',{name:'Trợ lý LifeHub'})).toHaveCount(0);
  const saved=await launcher.boundingBox();
  await launcher.click();
  const panel=page.getByRole('dialog',{name:'Trợ lý LifeHub'});
  await expect(panel).toBeVisible();
  const header=panel.locator('header');const h=await header.boundingBox();
  await page.mouse.move(h.x+70,h.y+15);await page.mouse.down();
  await page.mouse.move(h.x-50,h.y+45,{steps:20});await page.mouse.up();
  await page.getByRole('button',{name:'Đóng trợ lý',exact:true}).click();
  await expect.poll(async()=>{const b=await launcher.boundingBox();return Math.abs(b.x-saved.x)+Math.abs(b.y-saved.y);}).toBeLessThan(2);
  await page.reload();await expect(launcher).toBeVisible();
  await expect.poll(async()=>{const b=await launcher.boundingBox();return Math.abs(b.x-saved.x)+Math.abs(b.y-saved.y);}).toBeLessThan(2);
  await page.setViewportSize({width:600,height:700});
  await expect.poll(async()=>{const b=await launcher.boundingBox();return b.x+b.width<=600 && b.y+b.height<=700;}).toBe(true);
});


test('semester settings live in Header and arrow-only sidebar toggle stays centered at the bottom', async ({session:page,account}) => {
  await account.api('PUT','/auth/ho-so',{hocKyHienTai:'HK1 UI Test'});
  await page.goto('/ho-so');
  await expect(page.locator('main').getByRole('region',{name:'Thiết lập học kỳ'})).toHaveCount(0);
  await page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true}).click();
  await page.getByLabel('Nhập học kỳ mới',{exact:true}).fill('HK1 2025-2026');
  await page.getByRole('button',{name:'Áp dụng học kỳ',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const headerSemBtn = page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true});
  await expect(headerSemBtn).toContainText(/HK1 2025-2026/i);
  const semNotClipped = await headerSemBtn.locator('span').first().evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(semNotClipped).toBe(true);
  const asideBox = await page.locator('aside').first().boundingBox();
  const toggle = page.locator('aside').first().getByRole('button',{name:'Thu gọn thanh bên',exact:true});
  const bounds = await toggle.boundingBox();
  const svgBox = await toggle.locator('svg').boundingBox();
  const toggleStyles = await toggle.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { border: parseFloat(cs.borderTopWidth), radius: parseFloat(cs.borderRadius) };
  });
  expect(toggleStyles.border).toBeGreaterThanOrEqual(1);
  expect(toggleStyles.radius).toBeGreaterThanOrEqual(8);
  expect(svgBox.width).toBeGreaterThanOrEqual(72);
  expect(svgBox.width).toBeGreaterThan(svgBox.height * 1.5);
  expect(asideBox.width).toBeGreaterThanOrEqual(150);
  expect(asideBox.width).toBeLessThanOrEqual(172);
  expect(bounds.y).toBeGreaterThan(800);
  expect(Math.abs((bounds.x + bounds.width / 2) - (asideBox.x + asideBox.width / 2))).toBeLessThanOrEqual(4);
  expect((await toggle.innerText()).trim()).toBe('');
  await toggle.click();
  await page.locator('aside').first().getByRole('button',{name:'Mở rộng thanh bên',exact:true}).click();
  await page.goto('/thoi-khoa-bieu');
  await expect(page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true})).toBeVisible();
});
