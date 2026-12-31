import { test, expect } from './fixtures.js';
import { randomUUID } from 'node:crypto';

test('register, sign in, reload, sign out and browser Back protect private pages',async({page,account})=>{
 const email='register-'+randomUUID()+'@example.invalid';account.trackEmail(email);
 await page.goto('/register');
 await page.getByLabel('Họ tên',{exact:true}).fill('Registration E2E');
 await page.getByLabel('Email',{exact:true}).fill(email);
 await page.getByLabel('Mật khẩu',{exact:true}).fill(account.password);
 await page.getByLabel('Xác nhận mật khẩu',{exact:true}).fill(account.password);
 await page.getByRole('button',{name:'Đăng ký ngay',exact:true}).click();
 await expect(page).toHaveURL(/\/login$/);
 await page.getByLabel('Email',{exact:true}).fill(email);
 await page.getByLabel('Mật khẩu',{exact:true}).fill(account.password);
 await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await expect(page).toHaveURL(/\/dashboard$/);
 await page.reload();await expect(page.locator('main h1')).toContainText('Registration E2E');
 await page.goto('/ho-so'); await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();
 await expect(page).toHaveURL(/\/login$/);
 await page.goBack();await expect(page).toHaveURL(/\/login$/);
 await expect(page.getByLabel('Mật khẩu',{exact:true})).toBeVisible();
});

test('saved empty semester survives changes and explicit deletion',async({session:page,account})=>{
 await account.api('PUT','/auth/ho-so',{hocKyHienTai:'HK1 E2E'});
 await account.api('PUT','/auth/ho-so',{hocKyHienTai:'HK2 E2E'});
 await page.goto('/ho-so');await page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true}).click();
 await page.getByLabel('Chọn học kỳ đã lưu',{exact:true}).selectOption('HK1 E2E');
 await page.getByRole('button',{name:'Áp dụng học kỳ',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.reload();
 await expect(page.locator('header').getByRole('region',{name:'Thiết lập học kỳ'})).toContainText('HK1 E2E');
 await page.locator('header').getByRole('button',{name:'Chọn học kỳ',exact:true}).click();
 await page.getByRole('button',{name:'Xóa học kỳ đã chọn',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Xóa học kỳ?',exact:true});
 await dialog.getByLabel('Tên học kỳ xác nhận xóa').fill('HK1 E2E');
 await dialog.getByRole('button',{name:'Xóa học kỳ',exact:true}).click();
 await expect(dialog).toHaveCount(0);
 const profile=await account.api('GET','/auth/ho-so');
 expect(profile.user.hocKyDaLuu).toEqual(['HK2 E2E']);
 expect(profile.user.hocKyHienTai).toBe('');
});

test('a course requires a valid final grade and rejects component scores', async ({ session: page, account, request }) => {
  const url = 'http://127.0.0.1:5063/api/academic/mon-hoc';
  const headers = { Authorization: 'Bearer ' + account.token };
  const data = { ten: 'Kiểm thử E2E', tinChi: 3, hocKy: 'HK1 E2E' };
  const empty = await request.post(url, { headers, data: { ...data, allowEmptySubject: true } });
  expect(empty.status()).toBe(400);
  await page.goto('/mon-hoc');
  await page.getByRole('button', { name: 'Thêm môn', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Thêm môn' });
  await dialog.getByLabel(/^Tên môn/).fill(data.ten);
  await dialog.getByLabel(/^Tín chỉ/).fill(String(data.tinChi));
  await dialog.getByLabel(/^Học kỳ/).fill(data.hocKy);
  const save = dialog.getByRole('button', { name: 'Lưu môn' });
  await expect(save).toBeDisabled();
  await expect(dialog.getByText(/Chuyên cần|Giữa kỳ|Cuối kỳ|Tỷ lệ/)).toHaveCount(0);
  const scale = dialog.getByLabel('Thang điểm');
  for (const [mode, invalid] of [['4', '4.1'], ['10', '-1'], ['10', '10.1']]) {
    await scale.selectOption(mode);
    await dialog.getByRole('spinbutton', { name: /Điểm tổng kết/ }).fill(invalid);
    await expect(save).toBeDisabled();
    await expect(dialog.getByRole('alert')).toBeVisible();
  }
  await dialog.getByRole('spinbutton', { name: /Điểm tổng kết/ }).fill('9.2');
  await save.click();
  const subject = page.getByRole('article').filter({ hasText: data.ten });
  await expect(subject).toContainText('9,20 / 10');
  const { monHocs } = await account.api('GET', '/academic/mon-hoc');
  expect(monHocs).toHaveLength(1);
  expect(monHocs[0].tongKetDiem10).toBe(9.2);
  const oldApi = await request.post(url + '/' + monHocs[0].id + '/diem', {
    headers, data: { loaiDanhGia: 'Giữa kỳ', diem: 7, trongSo: 100 },
  });
  expect(oldApi.status()).toBe(410);
  await page.reload();
  await expect(subject).toContainText('9,20 / 10');
  await expect(page.getByText('9,20 / 10', { exact: true })).toHaveCount(2);
});

test('timetable blocks overlapping classes and accepts a touching boundary',async({session:page,account})=>{
 await account.api('PUT','/auth/ho-so',{hocKyHienTai:'HK1 E2E'});
 await page.goto('/thoi-khoa-bieu');
 async function fill(name,start,end){
  await page.getByLabel('Tên môn học',{exact:true}).fill(name);
  await page.getByLabel('Thứ',{exact:true}).selectOption('2');
  await page.getByLabel('Giờ bắt đầu',{exact:true}).fill(start);
  await page.getByLabel('Giờ kết thúc',{exact:true}).fill(end);
 }
 await page.getByRole('button',{name:'Thêm buổi học',exact:true}).first().click();
 await fill('Toán E2E','07:00','09:00');
 await page.getByRole('button',{name:'Lưu buổi học',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Toán E2E',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Thêm buổi học',exact:true}).first().click();
 await fill('Lý E2E','08:00','10:00');
 await page.getByRole('button',{name:'Lưu buổi học',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Trùng Toán E2E');
 await fill('Lý E2E','09:00','10:00');
 await page.getByRole('button',{name:'Lưu buổi học',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Lý E2E',exact:true})).toBeVisible();
 await page.reload();await expect(page.getByRole('heading',{name:'Toán E2E',exact:true})).toBeVisible();
});

test('deadline completion and reopening stay consistent with Today',async({session:page})=>{
 await page.goto('/deadline');
 await page.getByRole('button',{name:'Tạo deadline',exact:true}).click();
 await page.getByLabel('Tên công việc',{exact:true}).fill('Nộp bài E2E');
 const tomorrow=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()+1);return d.toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});});
 await page.getByLabel('Ngày hạn chót',{exact:true}).fill(tomorrow);
 await page.getByLabel('Độ ưu tiên',{exact:true}).selectOption('cao');
 await page.getByRole('button',{name:'Lưu công việc',exact:true}).click();
 await page.getByRole('button',{name:'Đánh dấu hoàn thành: Nộp bài E2E',exact:true}).click();
 await expect(page.getByRole('button',{name:'Đánh dấu chưa hoàn thành: Nộp bài E2E',exact:true})).toBeHidden();
 await page.locator('summary').filter({hasText:'Đã hoàn thành (1)'}).click();
 await expect(page.getByRole('button',{name:'Đánh dấu chưa hoàn thành: Nộp bài E2E',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Đánh dấu chưa hoàn thành: Nộp bài E2E',exact:true}).click();
 await page.getByRole('link',{name:'Hôm nay',exact:true}).first().click();
 await expect(page.locator('main')).toContainText('Nộp bài E2E');
 await expect(page.locator('main').getByRole('button',{name:/Hoàn thành/})).toHaveCount(0);
});

test('finance creates, edits and deletes exact dong amounts',async({session:page,account})=>{
 await page.goto('/tai-chinh');
 async function add(type,amount,desc){
  await page.getByRole('button',{name:'Thêm giao dịch',exact:true}).click();
  await page.getByLabel('Loại',{exact:true}).selectOption(type);
  await page.getByLabel('Số tiền',{exact:true}).fill(amount);
  await page.getByLabel('Mô tả',{exact:true}).fill(desc);
  await page.getByRole('button',{name:'Lưu',exact:true}).click();
  await expect(page.getByLabel('Số tiền',{exact:true})).toHaveCount(0);
 }
 await add('thu','100000','Thu E2E');await add('chi','20000','Chi E2E');
 let stats=await account.api('GET','/finance/thong-ke');
 expect(Number(stats.tongThu)).toBe(100000);expect(Number(stats.tongChi)).toBe(20000);
 await page.locator('[data-category-group="chi:an_uong"] > button').click();
 await page.getByRole('button',{name:/Sửa giao dịch.*20.000/}).click();
 await page.getByLabel('Số tiền',{exact:true}).fill('30000');
 await page.getByRole('button',{name:'Lưu thay đổi',exact:true}).click();
 await expect(page.getByLabel('Số tiền',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:/Xóa giao dịch.*30.000/}).click();
 await page.getByRole('alertdialog').getByRole('button',{name:'Xác nhận xóa',exact:true}).click();
 await expect(page.getByRole('alertdialog')).toHaveCount(0);
 stats=await account.api('GET','/finance/thong-ke');expect(Number(stats.tongChi)).toBe(0);
 await page.reload();await expect(page.locator('main')).toContainText('100.000');
});

test('deleting an income category moves its transactions to income Khác', async ({ session: page, account }) => {
  await account.api('POST', '/finance/giao-dich', {
    loai: 'thu', danhMuc: 'hoc_bong', soTien: 700000, moTa: 'Học bổng E2E',
  });
  await account.api('POST', '/finance/giao-dich', {
    loai: 'chi', danhMuc: 'khac', soTien: 25000, moTa: 'Chi khác E2E',
  });

  await page.goto('/tai-chinh');
  await page.getByRole('button', { name: 'Quản lý danh mục', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Thu nhập', exact: true }).click();
  const deleteScholarship = dialog.getByRole('button', { name: 'Xóa danh mục Học bổng', exact: true });
  await deleteScholarship.click();
  await expect(dialog).toContainText('1 giao dịch sẽ được chuyển sang Khác trong nhóm Thu nhập.');
  await dialog.getByRole('button', { name: 'Xóa danh mục', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Quản lý danh mục' })).toBeVisible();
  await expect(deleteScholarship).toHaveCount(0);
  await expect(dialog.getByText('Khác', { exact: true })).toBeVisible();

  const { giaoDichs } = await account.api('GET', '/finance/giao-dich');
  expect(giaoDichs).toEqual(expect.arrayContaining([
    expect.objectContaining({ loai: 'thu', danhMuc: 'khac', soTien: 700000, moTa: 'Học bổng E2E' }),
    expect.objectContaining({ loai: 'chi', danhMuc: 'khac', soTien: 25000, moTa: 'Chi khác E2E' }),
  ]));
  const { tongThu, tongChi } = await account.api('GET', '/finance/thong-ke');
  expect(tongThu).toBe(700000);
  expect(tongChi).toBe(25000);
});

test('optional OCR failure preserves a reviewable unsaved draft',async({session:page,account})=>{
 let cloudCalls = 0;
 await page.route('**/api/imports/ocr-ai/status', route => route.fulfill({json:{aiSanSang:false}}));
 await page.route('**/api/imports/ocr-ai', route => { cloudCalls++; return route.abort(); });
 await page.route(url=>url.pathname.includes('tesseract')&&url.pathname.endsWith('.js'),route=>route.fulfill({
  contentType:'application/javascript',body:`export const PSM={SINGLE_COLUMN:4,SINGLE_BLOCK:6};
export async function createWorker(languages){if(languages[0]==='eng')throw Error('simulated secondary download failure');return{setParameters:async()=>{},recognize:async()=>({data:{text:'CƠM SINH VIÊN\\nTổng tiền 20000'}}),terminate:async()=>{}};} export default {createWorker,PSM};`
 }));
 await page.goto('/tai-chinh');await page.getByRole('button',{name:'Quét hóa đơn'}).click();
 const png=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=300;canvas.height=200;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,300,200);return canvas.toDataURL().split(',')[1];});
 await page.getByLabel('Chọn ảnh hóa đơn',{exact:true}).setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 const reviewDialog = page.getByRole('dialog', { name: 'Kiểm tra giao dịch từ hóa đơn' });
 await expect(reviewDialog).toBeVisible();
 await expect(reviewDialog).toContainText('Chưa lưu');
 await expect(reviewDialog.getByLabel('Số tiền',{exact:true})).toHaveValue('20 000');
 await expect(reviewDialog.getByText(/Chưa đọc đối chiếu được/)).toBeVisible();
 await expect(reviewDialog.getByText(/Chưa xác định chắc ngày giao dịch/)).toBeVisible();
 await expect(reviewDialog.getByRole('button', { name: 'Lưu giao dịch', exact: true })).toBeVisible();
 const list=await account.api('GET','/finance/giao-dich');expect(list.giaoDichs).toHaveLength(0);
 expect(cloudCalls).toBe(0);
});

for (const width of [1440, 390]) {
 test('main pages align their edges at ' + width + 'px', async ({ session: page }) => {
  await page.setViewportSize({width,height:1000});
  for(const route of ['/mon-hoc','/thoi-khoa-bieu','/dashboard','/deadline','/tai-chinh','/ho-so']){
   await page.goto(route);await expect(page.locator('main h1')).toBeVisible();
   const result=await page.evaluate(()=>{
    const main=document.querySelector('main'),rect=main.getBoundingClientRect(),style=getComputedStyle(main);
    const left=rect.left+parseFloat(style.paddingLeft),right=rect.right-parseFloat(style.paddingRight);
    const content = main.querySelector(':scope > div > .w-full') || main.querySelector('h1').parentElement;
    const r = content.getBoundingClientRect();
    const expectedWidth = location.pathname === '/ho-so' ? Math.min(right - left, 1040) : right - left;
    return {aligned:Math.abs(r.left+r.right-left-right)<3 && Math.abs(r.width-expectedWidth)<2, overflow:document.documentElement.scrollWidth>innerWidth};
   });
   expect(result.aligned,route+' at '+width).toBe(true);expect(result.overflow,route+' at '+width).toBe(false);
  }
 });
}
