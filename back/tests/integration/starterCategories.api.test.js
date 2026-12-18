const request=require('supertest'),jwt=require('jsonwebtoken'),{randomUUID}=require('crypto'),ExcelJS=require('exceljs');
const app=require('../../app'),prisma=require('../../src/prismaClient');let a,b;const ids=[];
const call=(u,method,path,body)=>{const r=request(app)[method]('/api/finance'+path).set('Authorization','Bearer '+u.token);return body?r.send(body):r;};
beforeAll(async()=>{const db=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(db.hostname)||!db.pathname.endsWith('_test'))throw Error('Isolated DB required');
const make=async()=>{const u=await prisma.nguoiDung.create({data:{ten:'Starter QA',email:randomUUID()+'@example.invalid',matKhau:'test'}});ids.push(u.id);return {...u,token:jwt.sign({id:u.id,matKhauDoiLuc:u.matKhauDoiLuc.getTime()},process.env.JWT_SECRET,{expiresIn:'10m'})};};a=await make();b=await make();});
afterAll(async()=>{await prisma.nguoiDung.deleteMany({where:{id:{in:ids}}});await prisma.$disconnect();});

test('default Other category (khac) is locked per account and type and cannot be renamed or deleted',async()=>{
  const list=(await call(a,'get','/danh-muc')).body.danhMucs;
  for(const loai of ['chi','thu']){
    const item=list.find(c=>c.ma==='khac'&&c.loai===loai);
    expect(item).toMatchObject({ma:'khac',loai,macDinh:true,coTheXoa:false,daAn:false});
    expect((await call(a,'put','/danh-muc/khac',{loai,ten:'Đổi tên'})).status).toBe(400);
    expect((await call(a,'delete','/danh-muc/khac?loai='+loai)).status).toBe(400);
  }
});

test('custom and legacy non-default categories can be renamed, searched, exported and deleted without duplicate names',async()=>{
  const gift=(await call(a,'post','/danh-muc',{loai:'thu',ten:'Quà tặng'})).body.danhMuc;
  expect(gift).toMatchObject({loai:'thu',macDinh:false,coTheXoa:true});
  const coffee=(await call(a,'post','/danh-muc',{loai:'chi',ten:'Cà phê'})).body.danhMuc;
  expect(coffee).toMatchObject({loai:'chi',macDinh:false,coTheXoa:true});
  expect((await call(a,'put','/danh-muc/'+coffee.ma,{loai:'chi',ten:'Ăn uống'})).status).toBe(409);

  await call(a,'post','/giao-dich',{loai:'chi',danhMuc:coffee.ma,soTien:35000,moTa:'Latte'});
  await call(a,'post','/giao-dich',{loai:'thu',danhMuc:gift.ma,soTien:200000,moTa:'Sinh nhật'});

  const search=await call(a,'get','/giao-dich?q=qua%20tang');
  expect(search.body.giaoDichs).toHaveLength(1);
  expect(search.body.giaoDichs[0].loai).toBe('thu');

  const response=await call(a,'get','/xuat-bao-cao').buffer(true).parse((res,done)=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>done(null,Buffer.concat(chunks)));});
  const book=new ExcelJS.Workbook();await book.xlsx.load(response.body);const rows=[];book.getWorksheet('Chi tiết giao dịch').eachRow(row=>rows.push(row.values));
  expect(rows.some(row=>row.includes('Quà tặng')&&row.includes(200000))).toBe(true);
  expect(rows.some(row=>row.includes('Cà phê')&&row.includes(35000))).toBe(true);

  const other=(await call(b,'get','/danh-muc')).body.danhMucs;
  expect(other.some(c=>c.ma===coffee.ma)).toBe(false);
});


test('food, transport and legacy non-default categories can be renamed and deleted without reappearing or losing spending', async () => {
  for (const ma of ['an_uong', 'di_lai', 'hoc_phi']) {
    const seeded = await call(b, 'post', '/giao-dich', { loai: 'chi', danhMuc: ma, soTien: 30000, moTa: 'Test ' + ma });
    expect(seeded.status).toBeLessThan(300);
    const initial = (await call(b, 'get', '/danh-muc')).body.danhMucs.find(c => c.ma === ma && c.loai === 'chi');
    expect(initial).toMatchObject({ macDinh: false, coTheXoa: true });
    expect((await call(b, 'put', '/danh-muc/' + ma, { loai: 'chi', ten: 'Đổi ' + ma })).status).toBe(200);
    expect((await call(b, 'delete', '/danh-muc/' + ma + '?loai=chi')).status).toBe(200);
    const after = (await call(b, 'get', '/danh-muc')).body.danhMucs;
    expect(after.some(c => c.ma === ma && c.loai === 'chi' && !c.daAn)).toBe(false);
    expect((await call(b, 'post', '/giao-dich', { loai: 'chi', danhMuc: ma, soTien: 30000 })).status).toBe(400);
    const rows = (await call(b, 'get', '/giao-dich?danhMuc=khac')).body.giaoDichs;
    expect(rows.some(g => g.moTa === 'Test ' + ma && g.soTien === 30000)).toBe(true);
  }
});

test('non-default starter income and expense categories delete cleanly even without prior rename', async () => {
  for (const [loai, ma] of [['thu', 'tro_cap'], ['thu', 'luong'], ['thu', 'hoc_bong'], ['chi', 'tro']]) {
    const seeded = await call(b, 'post', '/giao-dich', { loai, danhMuc: ma, soTien: 100000, moTa: 'Seed ' + ma });
    expect(seeded.status).toBeLessThan(300);
    expect((await call(b, 'delete', `/danh-muc/${ma}?loai=${loai}`)).status).toBe(200);
    const list = (await call(b, 'get', '/danh-muc')).body.danhMucs;
    expect(list.some(c => c.ma === ma && c.loai === loai)).toBe(false);
    const khacRows = (await call(b, 'get', `/giao-dich?loai=${loai}&danhMuc=khac`)).body.giaoDichs;
    expect(khacRows.some(g => g.moTa === 'Seed ' + ma && g.soTien === 100000)).toBe(true);
  }
});

test('deleting a legacy income category with a duplicate display name moves only its income to Other', async () => {
  const custom = (await call(a, 'post', '/danh-muc', { loai: 'thu', ten: 'Tiền thưởng cá nhân' })).body.danhMuc;
  expect((await call(a, 'put', `/danh-muc/${custom.ma}`, { loai: 'thu', ten: 'Thưởng' })).status).toBe(200);
  expect((await call(a, 'post', '/giao-dich', { loai: 'thu', danhMuc: 'thuong', soTien: 320000, moTa: 'Khoản thưởng cũ' })).status).toBeLessThan(300);

  const deleted = await call(a, 'delete', '/danh-muc/thuong?loai=thu');
  expect(deleted.status).toBe(200);
  expect(deleted.body).toMatchObject({ movedTransactions: 1, deletedBudgets: 0, targetCategory: 'khac' });

  const categories = (await call(a, 'get', '/danh-muc')).body.danhMucs;
  expect(categories).toEqual(expect.arrayContaining([expect.objectContaining({ ma: custom.ma, loai: 'thu', ten: 'Thưởng' })]));
  expect(categories.some(c => c.ma === 'thuong' && c.loai === 'thu')).toBe(false);
  const { giaoDichs } = (await call(a, 'get', '/giao-dich?loai=thu&danhMuc=khac')).body;
  expect(giaoDichs).toEqual(expect.arrayContaining([
    expect.objectContaining({ loai: 'thu', danhMuc: 'khac', soTien: 320000, moTa: 'Khoản thưởng cũ' }),
  ]));
});
