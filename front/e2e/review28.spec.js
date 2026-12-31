import { test, expect } from './fixtures.js';

const freeze = page => page.clock.setFixedTime(new Date('2026-12-28T08:00:00+07:00'));

test('LH04/LH05: editing rooms preserves occurrence date and linked course', async ({ session: page, account, testAccounts }) => {
  const db = testAccounts.prisma;
  const idNguoiDung = account.user.id;
  await freeze(page);
  const lesson = await db.thoiKhoaBieu.create({ data: { idNguoiDung, tenMon:'Java', thu:2, gioBatDau:'07:00', gioKetThuc:'09:00', hocKy:'HK2' } });
  const move = await db.dieuChinhLich.create({ data: { idNguoiDung, idBuoiHoc:lesson.id, ngayGoc:'2026-12-28', ngayMoi:'2026-12-30', loai:'doi', gioBatDau:'07:00',gioKetThuc:'09:00',phongHoc:'P1' } });
  const make = hocKy => db.monHoc.create({data:{idNguoiDung,ten:'Toán',hocKy,tinChi:2}});
  await make('HK1');
  const linked = await make('HK2');
  const exam = await db.deadline.create({data:{idNguoiDung, tieuDe:'Toán', idMonHoc:linked.id, hanChot:new Date('2026-12-29T08:00:00+07:00'), moTa:JSON.stringify({__slhMeta:1,isExam:true,examRoom:'P1',examEndTime:'10:00',hocKy:'HK2'})}});
  await page.goto('/thoi-khoa-bieu');
  await page.getByRole('button',{name:'Sửa buổi học Java'}).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Ngày học mới')).toHaveValue('2026-12-30');
  await dialog.getByLabel('Phòng học').fill('P2');
  await dialog.getByRole('button',{name:'Lưu điều chỉnh'}).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  expect(await db.dieuChinhLich.findUnique({where:{id:move.id}})).toMatchObject({ngayMoi:'2026-12-30',phongHoc:'P2'});
  await page.getByRole('button',{name:/Thi · Toán/}).first().click();
  await expect(dialog.getByLabel('Liên kết môn học')).toHaveValue(String(linked.id));
  await dialog.getByLabel('Phòng thi').fill('P3');
  await dialog.getByRole('button',{name:'Lưu thay đổi'}).click();
  await expect(dialog).toHaveCount(0);
  expect((await db.deadline.findUnique({where:{id:exam.id}})).idMonHoc).toBe(linked.id);
});

test('LH02: retry quick expense after losing a successful reply', async ({ session: page, account, testAccounts }) => {
  let first = true;
  const requests = [];
  await page.route('**/api/finance/giao-dich', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    requests.push(route.request().postDataJSON());
    if (!first) return route.continue();
    first = false;
    const result = await route.fetch();
    expect(result.status()).toBe(201);
    await route.abort();
  });
  await page.goto('/dashboard');
  await page.getByRole('button',{name:'Thêm nhanh',exact:true}).click();
  await page.getByRole('menuitem',{name:'Ghi khoản chi'}).click();
  const form = page.getByRole('form',{name:'Thêm nhanh'});
  await form.getByLabel('Nội dung chi').fill('An sang');
  await form.getByPlaceholder('Ví dụ: 100 000').fill('55000');
  const save = form.getByRole('button',{name:'Lưu',exact:true});
  await save.click();
  await expect.poll(()=>requests.length).toBe(1);
  await expect(save).toBeEnabled();
  await save.click();
  await expect(form).toHaveCount(0);
  expect(requests[0]).toEqual(requests[1]);
  expect(await testAccounts.prisma.giaoDich.count({where:{idNguoiDung:account.user.id}})).toBe(1);
});

test('LH20: all 501 live notifications stay read on reload and a new deadline is unread', async ({ session: page, account, testAccounts }) => {
  const db = testAccounts.prisma;
  const idNguoiDung = account.user.id;
  await db.deadline.createMany({data:Array.from({length:501},(_,i)=>({idNguoiDung,tieuDe:'QA '+i,hanChot:new Date(Date.now()-86400000)}))});
  await page.goto('/ho-so');
  const bell = page.getByRole('button',{name:/^Thông báo/});
  await expect(bell).toHaveAccessibleName('Thông báo (501 chưa đọc)');
  await bell.click();
  await page.getByRole('button',{name:'Đánh dấu tất cả đã đọc'}).click();
  await expect(bell).toHaveAccessibleName('Thông báo');
  await page.reload();
  await expect.poll(()=>page.evaluate(uid=>JSON.parse(localStorage.getItem('slh:notifications:'+uid)||'[]').length,idNguoiDung)).toBe(501);
  await db.deadline.create({data:{idNguoiDung,tieuDe:'New',hanChot:new Date()}});
  await page.reload();
  await expect(bell).toHaveAccessibleName('Thông báo (1 chưa đọc)');
});

test('LH15: no spend suggestion when statistics fail', async ({session:page,account})=>{
  await freeze(page);
  for (const [loai,soTien] of [['thu',300000],['chi',100000]]) {
    await account.api('POST','/finance/giao-dich',{loai,soTien,danhMuc:'khac',ngayGiaoDich:'2026-12-28'});
  }
  await page.goto('/tai-chinh');
  const card = page.getByRole('region',{name:'Chia chi tiêu thông minh'});
  await expect(card).toContainText(/66[. ,]667/);
  await page.route('**/api/finance/thong-ke*', r=>r.fulfill({status:500,json:{message:'QA'}}));
  const loaded = page.waitForResponse(r=>r.url().includes('/finance/thong-ke') && r.status()===500);
  await page.reload();
  await loaded;
  await expect(card).toHaveCount(0);
});

test('LH07: reset removes only this account’s local settings and refreshes other tabs', async ({session:page, account, context}) => {
  await page.goto('/ho-so');
  const id = account.user.id;
  const keys = ['grade-prefs','tx-templates','tx-template-prefs','rent-reminder','random-picker'].map(k=>'slh:'+k+':v1:'+id);
  const other = await context.newPage();
  await other.goto('/ho-so');
  await expect(other.getByRole('button',{name:'Xóa dữ liệu', exact:true})).toBeVisible();
  await page.evaluate(keys => { for(const key of keys) { localStorage.setItem(key,'qa');localStorage.setItem(key+'0','foreign'); } },keys);
  await page.getByRole('button',{name:'Xóa dữ liệu',exact:true}).click();
  await page.locator('#danger-confirm-password').fill(account.password);
  const refresh = other.waitForEvent('framenavigated',frame=>frame===other.mainFrame());
  await page.getByRole('dialog').getByRole('button',{name:'Xóa dữ liệu',exact:true}).click();
  await page.waitForURL('**/dashboard');
  await refresh;
  await page.reload();
  expect(await page.evaluate(keys=>keys.every(k=>localStorage.getItem(k)===null && localStorage.getItem(k+'0')==='foreign'),keys)).toBe(true);
  await other.close();
});

test('LH10: a C+ alone does not become zero on Dashboard',async ({session:page,account,testAccounts})=>{
  await testAccounts.prisma.monHoc.create({data:{ten:'Java',tinChi:3,idNguoiDung:account.user.id,hocKy:'HK1',tongKetDiemChu:'C+',nguonDiem:'tong_ket'}});
  await page.goto('/dashboard');
  await expect(page.getByText('Chưa có điểm hệ 10',{exact:true})).toBeVisible();
  await page.evaluate(id=>localStorage.setItem('slh:grade-prefs:v1:'+id,JSON.stringify({version:2,scaleId:'9_level',displayMode:'letter'})),account.user.id);
  await page.reload();
  await expect(page.getByText('2.50',{exact:true})).toBeVisible();
});

test('LH14: a changed draft after a lost deadline response is never silently discarded',async ({session:page,account,testAccounts})=>{
  let first=true;
  await page.route('**/api/deadline',async route=>{
    if (!first || route.request().method()!=='POST') return route.continue();
    first=false;
    expect((await route.fetch()).status()).toBe(201);
    return route.abort();
  });
  await page.goto('/deadline');
  await page.getByRole('button',{name:'Tạo deadline',exact:true}).click();
  const title=page.locator('#deadline-title');
  await title.fill('First QA');
  const save=page.getByRole('button',{name:'Lưu công việc'});
  await save.click();
  await expect.poll(()=>first).toBe(false);
  await expect(save).toBeEnabled();
  await title.fill('Second QA');
  await save.click();
  await expect(page.getByRole('button',{name:'Giữ bản nháp'})).toBeVisible();
  await page.getByRole('button',{name:'Giữ bản nháp'}).click();
  await expect(title).toHaveValue('Second QA');
  const rows=await testAccounts.prisma.deadline.findMany({where:{idNguoiDung:account.user.id}});
  expect(rows.map(r=>r.tieuDe)).toEqual(['First QA']);
});
