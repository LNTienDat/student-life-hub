import {test,expect} from './fixtures.js';
test('one chat preserves data and document questions; completed work remains visible without a trash panel',async({session:page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/deadline');
 const completed=page.locator('details').filter({has:page.locator('summary').filter({hasText:'Đã hoàn thành ('})});
 const trash=page.locator('details').filter({has:page.locator('summary').filter({hasText:'Đã xóa ('})});
 await expect(completed).toBeVisible();
 await expect(trash).toHaveCount(0);
 await page.screenshot({path: test.info().outputPath('deadline-panels-20261103.png'), fullPage:true});
 await page.getByRole('button',{name:'Mở trợ lý LifeHub',exact:true}).click();
 await expect(page.getByRole('group',{name:'Chế độ trợ lý'})).toHaveCount(0);
 const input=page.getByRole('textbox',{name:'Câu hỏi cho trợ lý'});
 await input.fill('GPA hiện tại của mình?');await page.getByRole('button',{name:'Gửi tin nhắn'}).click();
 for (const scale of [10, 4]) {
   await expect(page.getByRole('log')).toContainText('Chưa có điểm để tính GPA hệ ' + scale + '.');
 }
 await input.fill('mai học môn gì');await page.getByRole('button',{name:'Gửi tin nhắn'}).click();
 await expect(page.getByRole('log')).toContainText('Ngày mai');
 await input.fill('Nhập thời khóa biểu từ ảnh ra sao?');await page.getByRole('button',{name:'Gửi tin nhắn'}).click();
 await expect(page.getByRole('log')).toContainText('Tra cứu tài liệu');
 for (const scale of [10, 4]) {
   await expect(page.getByRole('log')).toContainText('Chưa có điểm để tính GPA hệ ' + scale + '.');
 }
 await page.screenshot({path: test.info().outputPath('unified-chat-20261103.png'), fullPage:true});
});

test('chat remembers explicit consent and starts with private data sharing off', async ({session: page}) => {
  await page.route('**/api/chatbot/trang-thai', route => route.fulfill({json:{aiSanSang:true}}));
  const openOptions = async () => {
    await page.getByRole('button', {name:'Mở trợ lý LifeHub',exact:true}).click();
    await page.getByText('Tùy chọn trợ lý',{exact:true}).click();
  };
  await page.goto('/deadline');
  await openOptions();
  const choices = page.locator('details').filter({hasText:'Tùy chọn trợ lý'}).getByRole('checkbox');
  await expect(choices).toHaveCount(2);
  await expect(choices.first()).not.toBeChecked();
  await expect(choices.last()).toBeDisabled();
  await choices.first().check();
  await expect(choices.last()).not.toBeChecked();
  await choices.last().check();
  await page.reload();
  await openOptions();
  await expect(choices.last()).toBeChecked();
  await choices.first().uncheck();
  await page.reload();
  await openOptions();
  await expect(choices.first()).not.toBeChecked();
  await expect(choices.last()).toBeDisabled();
});

// Exercise the bundled OCR engine even when no personal timetable file is supplied.
async function timetableFixture(page) {
  if (process.env.TEST_TIMETABLE_IMAGE) return process.env.TEST_TIMETABLE_IMAGE;
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1750;
    canvas.height = 350;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'black';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px Arial';
    for (let i = 0; i < 7; i++) ctx.fillText(i === 6 ? 'Chủ nhật' : 'Thứ ' + (i + 2), 125 + 250 * i, 45);
    ctx.font = '22px Arial';
    ['Lập trình Python', 'Xử lý ảnh', 'Phân tích UML'].forEach((name, index) => {
      const x = 125 + index * 250;
      ctx.fillText(name, x, 150);
      ctx.fillText('07:00 - 09:00', x, 182);
      ctx.fillText('A10' + (index + 1), x, 214);
    });
    return canvas.toDataURL().split(',')[1];
  });
  return { name: 'timetable.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}

test('local timetable OCR continues across routes and retains three editable sessions', async ({ session: page, account }) => {
  test.setTimeout(150000);
  const uploads = [];
  await page.route('**/api/imports/ocr-ai', route => {
    uploads.push(route.request().method());
    return route.abort();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/lich-hoc');
  const image = await timetableFixture(page);
  await page.getByRole('button', { name: 'Nhập lịch từ ảnh' }).click();
  await page.getByLabel('Chọn ảnh thời khóa biểu', { exact: true }).setInputFiles(image);
  await expect(page.getByText('Dừng đọc', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
  await page.getByRole('navigation', { name: 'Điều hướng trên điện thoại' }).locator('a[href="/mon-hoc"]').click();
  await page.getByRole('link', { name: /Xem tiến trình|Kiểm tra và lưu/ }).click();
  const preview = page.getByRole('group', { name: 'Xem trước lịch từ ảnh' });
  await expect(page.getByText('Đã nhận 3 buổi. Kiểm tra từng buổi trước khi lưu.', { exact: true })).toBeVisible({ timeout: 120000 });
  await page.setViewportSize({ width: 1440, height: 900 });
  const edit = preview.getByRole('button', { name: /^Sửa / });
  await expect(edit).toHaveCount(3);
  for (const subject of [/Python/, /Xử lý ảnh/, /UML/]) {
    await expect(edit.and(page.getByRole('button', { name: subject }))).toBeVisible();
  }
  await edit.first().click();
  const dialog = page.getByRole('dialog', { name: 'Sửa buổi học nháp' });
  await dialog.getByLabel('Tên môn', { exact: true }).fill('Bản nháp đã sửa');
  await dialog.getByRole('button', { name: 'Xong' }).click();
  const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });
  await nav.getByRole('link', { name: 'Tài chính' }).click();
  await expect(page.getByRole('heading', { name: 'Tài chính', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Lịch học' }).click();
  await expect(preview.getByRole('button', { name: 'Sửa Bản nháp đã sửa' })).toBeVisible();
  expect(uploads).toEqual([]);
  expect((await account.api('GET', '/thoi-khoa-bieu')).thoiKhoaBieu).toEqual([]);
});

 test('compact mobile pickers and equal form actions',async({session:page,account})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/tai-chinh');
  await page.getByRole('button',{name:'Quét hóa đơn'}).click();
  const picker=page.getByRole('dialog',{name:'Quét hóa đơn'});
  await expect(picker.getByRole('button',{name:/Cách đọc/})).toHaveCount(0);
  const choose=await picker.getByRole('button',{name:'Chọn ảnh',exact:true}).boundingBox();
  const camera=await picker.getByRole('button',{name:'Chụp ảnh',exact:true}).boundingBox();
  expect(Math.abs(choose.y-camera.y)).toBeLessThan(2);expect(Math.abs(choose.width-camera.width)).toBeLessThan(2);
  await page.screenshot({path: test.info().outputPath('compact-receipt-picker-20261103.png'), fullPage:true});
  await picker.getByRole('button',{name:'Đóng',exact:true}).click();
  await page.getByRole('button',{name:'Thêm giao dịch',exact:true}).click();
  await page.getByLabel('Mô tả',{exact:true}).fill('Bản nháp');
  await expect(page.getByRole('button',{name:'Hủy',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Lưu',exact:true})).toBeVisible();
  await page.getByRole('dialog',{name:'Thêm giao dịch mới'}).getByRole('button',{name:'Đóng'}).click();
  const confirm=page.getByRole('alertdialog',{name:'Bỏ thay đổi?'});
  await expect(confirm).toBeVisible();
  await expect.poll(()=>confirm.evaluate(node=>{const buttons=[...node.querySelectorAll('button')].slice(-2);return Math.abs(buttons[0].getBoundingClientRect().y-buttons[1].getBoundingClientRect().y);})).toBeLessThan(2);
  await page.screenshot({path: test.info().outputPath('compact-confirm-20261103.png'), fullPage:true});
  await confirm.getByRole('button',{name:'Bỏ thay đổi',exact:true}).click();
  await account.api('POST','/thoi-khoa-bieu',{tenMon:'Lập trình Python',thu:2,gioBatDau:'13:00',gioKetThuc:'17:15',phongHoc:'A101',giangVien:'Giảng viên thử',hocKy:''});
  await page.goto('/thoi-khoa-bieu');
  await expect(page.getByRole('heading', { name: 'Lập trình Python', exact: true })).toBeVisible();
  const add=await page.getByRole('button',{name:'Thêm buổi học',exact:true}).first().boundingBox();
  const title=await page.getByRole('heading',{name:'Lịch học',exact:true}).boundingBox();expect(Math.abs(add.y-title.y)).toBeLessThan(12);
  await page.screenshot({path: test.info().outputPath('compact-timetable-20261103.png'), fullPage:true});
 });
