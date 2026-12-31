import { test, expect } from './fixtures.js';

test('voice keeps a corrected deadline editable and sends only after confirmation', async ({ session: page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        const options = [{ transcript: 'Ngày mai có dislike nào không?' }];
        this.onresult({ results: [Object.assign(options, { isFinal: true })] });
        this.onend();
      }
      abort() { this.onend(); }
    };
  });
  const sent = [];
  page.on('request', req => {
    if (req.method() === 'POST' && req.url().endsWith('/chatbot/hoi-dap')) sent.push(req.postDataJSON().tinNhan);
  });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Mở trợ lý LifeHub', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Trợ lý LifeHub' });
  await panel.getByRole('button', { name: 'Ra lệnh bằng giọng nói' }).click();
  const input = panel.getByPlaceholder('Hỏi trợ lý LifeHub…');
  await expect(input).toHaveValue('Ngày mai có deadline nào không?');
  await expect(input).toBeEditable();
  expect(sent).toEqual([]);
  await panel.getByRole('button', { name: 'Gửi tin nhắn' }).click();
  await expect(panel.getByText('Ngày mai: 0 công việc')).toBeVisible();
  expect(sent).toEqual(['Ngày mai có deadline nào không?']);
  await input.fill('Có dislike nào không?');
  await expect(input).toHaveValue('Có dislike nào không?');
});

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


test('header semester persists across routes with a fixed desktop sidebar', async ({session:page,account}) => {
  await account.api('PUT','/auth/ho-so',{hocKyHienTai:'HK1 UI Test'});
  await page.goto('/ho-so');
  await expect(page.locator('main').getByRole('region',{name:'Thiết lập học kỳ'})).toHaveCount(0);
  await page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true}).click();
  await page.getByLabel('Số học kỳ').fill('1');
  await expect(page.getByRole('button', { name: 'Áp dụng học kỳ' })).toBeDisabled();
  await page.getByLabel('Hai số cuối của năm bắt đầu').fill('25');
  const ending = page.getByLabel('Năm kết thúc');
  await expect(ending).toHaveValue('2026');
  await page.getByLabel('Hai số cuối của năm bắt đầu').fill('22');
  await expect(ending).toHaveValue('2023');
  const gap = await page.getByLabel('Hai số cuối của năm bắt đầu').evaluate(input =>
    input.getBoundingClientRect().left - input.previousElementSibling.getBoundingClientRect().right);
  expect(Math.abs(gap)).toBeLessThan(1);
  await ending.fill('2021');
  await expect(page.getByRole('button', { name: 'Áp dụng học kỳ' })).toBeDisabled();
  await ending.fill('2024');
  await page.getByRole('button',{name:'Áp dụng học kỳ',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const headerSemBtn = page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true});
  await expect(headerSemBtn).toContainText('HK1 2022-2024');
  const semNotClipped = await headerSemBtn.locator('span').first().evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(semNotClipped).toBe(true);
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await expect(nav.getByRole('link')).toHaveCount(6);
  await expect(page.getByRole('button', { name: /Thu gọn thanh bên|Mở rộng thanh bên/ })).toHaveCount(0);
  await nav.getByRole('link', { name: 'Lịch học', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lịch học', exact: true })).toBeVisible();
  const emptyTimetable = page.getByRole('heading', { name: 'Lịch học trống', exact: true });
  await expect(emptyTimetable).toBeVisible();
  await page.reload();
  await expect(emptyTimetable).toBeVisible();
  await expect(page.getByText('Chưa cập nhật được lịch thi')).toHaveCount(0);
  await expect(headerSemBtn).toContainText('HK1 2022-2024');
  await expect(page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true})).toBeVisible();
});

test('typing a semester reuses the saved timetable spelling', async ({ session: page, account }) => {
  await account.api('PUT', '/auth/ho-so', { hocKyHienTai: 'HK1_2026-2027' });
  await page.goto('/lich-hoc');
  const header = page.locator('header').getByRole('button', { name: 'Chọn học kỳ', exact: true });
  await expect(header).toHaveText('HK1_2026-2027');
  await header.click();
  const dialog = page.getByRole('dialog', { name: 'Đổi học kỳ' });
  await dialog.getByLabel('Số học kỳ').fill('1');
  await dialog.getByLabel('Hai số cuối của năm bắt đầu').fill('26');
  await dialog.getByRole('button', { name: 'Áp dụng học kỳ' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(header).toHaveText('HK1_2026-2027');
  expect((await account.api('GET', '/auth/ho-so')).user.hocKyDaLuu).toEqual(['HK1_2026-2027']);
});
