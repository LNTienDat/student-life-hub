const request=require('supertest'),jwt=require('jsonwebtoken'),{randomUUID}=require('crypto'),ExcelJS=require('exceljs');
const app=require('../../app'),prisma=require('../../src/prismaClient');
let a,b;const ids=[];
const call=(u,method,url,body)=>{const req=request(app)[method]('/api/finance'+url).set('Authorization','Bearer '+u.token);return body?req.send(body):req;};
const makeCategory=async(u,name='Cà phê')=>(await call(u,'post','/danh-muc',{loai:'chi',ten:name})).body.danhMuc;

beforeAll(async()=>{const db=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(db.hostname)||!db.pathname.endsWith('_test'))throw Error('Isolated test database required');
const make=async()=>{const user=await prisma.nguoiDung.create({data:{ten:'Category delete test',email:randomUUID()+'@example.invalid',matKhau:'test-only'}});ids.push(user.id);return {...user,token:jwt.sign({id:user.id,matKhauDoiLuc:user.matKhauDoiLuc.getTime()},process.env.JWT_SECRET,{expiresIn:'10m'})};};a=await make();b=await make();});
afterAll(async()=>{if(ids.length)await prisma.nguoiDung.deleteMany({where:{id:{in:ids}}});await prisma.$disconnect();});

test('category delete requires auth, locks defaults, and only deletes for owner',async()=>{
  expect((await request(app).delete('/api/finance/danh-muc/an_uong')).status).toBe(401);
  for(const ma of ['khac'])expect((await call(a,'delete','/danh-muc/'+ma+'?loai=chi')).status).toBe(400);
  expect((await call(a,'delete','/danh-muc/khac?loai=thu')).status).toBe(400);

  const c=await makeCategory(a,'Đồ dùng');
  expect((await call(b,'get','/danh-muc/'+c.ma+'/tac-dong?loai=chi')).status).toBe(404);
  expect((await call(b,'delete','/danh-muc/'+c.ma+'?loai=chi')).status).toBe(404);
  expect((await call(a,'delete','/danh-muc/'+c.ma+'?loai=chi')).status).toBe(200);
  expect((await call(a,'delete','/danh-muc/'+c.ma+'?loai=chi')).status).toBe(404);
});

test('deleting custom category reports impact, migrates transactions to khac, deletes budgets without altering khac limit, and preserves totals',async()=>{
  const c=await makeCategory(a,'Trà sữa'),now=new Date(Date.now()+7*3600000);
  const thang=now.getUTCMonth()+1,nam=now.getUTCFullYear();
  const prevMonth=thang===1?12:thang-1,prevYear=thang===1?nam-1:nam;

  await call(a,'post','/giao-dich',{loai:'chi',danhMuc:c.ma,soTien:12000,moTa:'Sữa tươi',ngayGiaoDich:new Date(Date.UTC(prevYear,prevMonth-1,15)).toISOString()});
  await call(a,'post','/giao-dich',{loai:'chi',danhMuc:c.ma,soTien:30000,moTa:'Matcha latte',ngayGiaoDich:new Date(Date.UTC(nam,thang-1,10)).toISOString()});
  expect((await call(a,'post','/ngan-sach',{danhMuc:'khac',soTienToiDa:500000,thang,nam})).status).toBe(200);
  expect((await call(a,'post','/ngan-sach',{danhMuc:c.ma,soTienToiDa:250000,thang,nam})).status).toBe(200);

  const impact=(await call(a,'get','/danh-muc/'+c.ma+'/tac-dong?loai=chi')).body;
  expect(impact).toMatchObject({ma:c.ma,loai:'chi',transactionsCount:2,budgetsCount:1});

  const deleted=await call(a,'delete','/danh-muc/'+c.ma+'?loai=chi');
  expect(deleted.status).toBe(200);
  expect(deleted.body).toMatchObject({
    deleted: { ma: c.ma, loai: 'chi', ten: 'Trà sữa' },
    movedTransactions: 2,
    deletedBudgets: 1,
    targetCategory: 'khac',
  });

  // Custom category row removed cleanly and cannot be filtered or reused directly
  expect(await prisma.danhMucTaiChinh.findFirst({where:{idNguoiDung:a.id,loai:'chi',ma:c.ma}})).toBeNull();
  expect((await call(a,'post','/giao-dich',{loai:'chi',danhMuc:c.ma,soTien:15000})).status).toBe(400);
  expect((await call(a,'post','/ngan-sach',{danhMuc:c.ma,soTienToiDa:100000,thang,nam})).status).toBe(400);

  // Old transactions moved to khac and sums/breakdowns stay accurate
  const khacList=(await call(a,'get','/giao-dich?danhMuc=khac')).body.giaoDichs;
  expect(khacList.filter(g=>['Sữa tươi','Matcha latte'].includes(g.moTa))).toHaveLength(2);
  const statsCur=(await call(a,'get',`/thong-ke?thang=${thang}&nam=${nam}`)).body;
  expect(statsCur.tongChi).toBe(30000);
  expect(statsCur.theoDanhMuc.khac).toBe(30000);
  const statsPrev=(await call(a,'get',`/thong-ke?thang=${prevMonth}&nam=${prevYear}`)).body;
  expect(statsPrev.tongChi).toBe(12000);
  expect(statsPrev.theoDanhMuc.khac).toBe(12000);

  // Category budget deleted without touching khac budget limit
  const budgets=await prisma.nganSach.findMany({where:{idNguoiDung:a.id,thang,nam}});
  expect(budgets.find(n=>n.danhMuc===c.ma)).toBeUndefined();
  expect(budgets.find(n=>n.danhMuc==='khac').soTienToiDa).toBe(500000);

  // Excel uses Khác label rather than deleted category code
  const response=await call(a,'get','/xuat-bao-cao').buffer(true).parse((res,done)=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>done(null,Buffer.concat(chunks)));});
  const book=new ExcelJS.Workbook();await book.xlsx.load(response.body);const rows=[];book.getWorksheet('Chi tiết giao dịch').eachRow(row=>rows.push(row.values));
  expect(rows.some(row=>row.includes('Khác')&&row.includes(30000))).toBe(true);
  expect(JSON.stringify(rows)).not.toContain(c.ma);
});

test('hard-deleting custom category frees an active slot immediately',async()=>{
  await prisma.danhMucTaiChinh.deleteMany({where:{idNguoiDung:b.id}});
  await prisma.danhMucTaiChinh.createMany({data:Array.from({length:50},(_,i)=>({idNguoiDung:b.id,loai:'chi',ma:'custom_'+randomUUID(),ten:'Danh mục '+i,tenChuanHoa:'danh muc '+i}))});
  expect((await call(b,'post','/danh-muc',{loai:'chi',ten:'Mới'})).status).toBe(400);
  const first=await prisma.danhMucTaiChinh.findFirst({where:{idNguoiDung:b.id}});
  expect((await call(b,'delete','/danh-muc/'+first.ma+'?loai=chi')).status).toBe(200);
  expect((await call(b,'post','/danh-muc',{loai:'chi',ten:'Mới'})).status).toBe(201);
  expect(await prisma.danhMucTaiChinh.count({where:{idNguoiDung:b.id}})).toBe(50);
});

test('legacy archived (daAn: true) categories never appear in listCategories and migrate old spending/budgets cleanly', async () => {
  const legacyUser = await prisma.nguoiDung.create({
    data: { ten: 'Legacy Archive', email: randomUUID() + '@example.invalid', matKhau: 'test-only' },
  });
  ids.push(legacyUser.id);
  const legacyToken = jwt.sign(
    { id: legacyUser.id, matKhauDoiLuc: legacyUser.matKhauDoiLuc.getTime() },
    process.env.JWT_SECRET,
    { expiresIn: '10m' }
  );
  const lCall = (method, url, body) => {
    const req = request(app)[method]('/api/finance' + url).set('Authorization', 'Bearer ' + legacyToken);
    return body ? req.send(body) : req;
  };

  const now = new Date(Date.now() + 7 * 3600000);
  const thang = now.getUTCMonth() + 1;
  const nam = now.getUTCFullYear();

  await prisma.danhMucTaiChinh.createMany({
    data: [
      { idNguoiDung: legacyUser.id, loai: 'chi', ma: 'tro', ten: 'Nhà trọ', tenChuanHoa: 'nha tro', daAn: true },
      { idNguoiDung: legacyUser.id, loai: 'chi', ma: 'hoc_phi', ten: 'Học phí', tenChuanHoa: 'hoc phi', daAn: true },
      { idNguoiDung: legacyUser.id, loai: 'chi', ma: 'custom_old', ten: 'Trọ cũ', tenChuanHoa: 'tro cu', daAn: true },
    ],
  });
  await prisma.giaoDich.createMany({
    data: [
      { idNguoiDung: legacyUser.id, loai: 'chi', danhMuc: 'tro', soTien: 2500000, moTa: 'Tiền phòng cũ', ngayGiaoDich: new Date(Date.UTC(nam, thang - 1, 5)) },
      { idNguoiDung: legacyUser.id, loai: 'chi', danhMuc: 'hoc_phi', soTien: 1500000, moTa: 'Học phí kỳ trước', ngayGiaoDich: new Date(Date.UTC(nam, thang - 1, 6)) },
      { idNguoiDung: legacyUser.id, loai: 'chi', danhMuc: 'custom_old', soTien: 100000, moTa: 'Khoản cũ', ngayGiaoDich: new Date(Date.UTC(nam, thang - 1, 7)) },
    ],
  });
  await prisma.nganSach.createMany({
    data: [
      { idNguoiDung: legacyUser.id, danhMuc: 'tro', soTienToiDa: 3000000, thang, nam },
      { idNguoiDung: legacyUser.id, danhMuc: 'hoc_phi', soTienToiDa: 2000000, thang, nam },
      { idNguoiDung: legacyUser.id, danhMuc: 'khac', soTienToiDa: 500000, thang, nam },
    ],
  });

  const listRes = await lCall('get', '/danh-muc');
  expect(listRes.status).toBe(200);
  expect(listRes.body.danhMucs.some((c) => c.daAn)).toBe(false);
  for (const hiddenMa of ['tro', 'hoc_phi', 'custom_old']) {
    expect(listRes.body.danhMucs.some((c) => c.ma === hiddenMa)).toBe(false);
  }

  // Exact money totals preserved under Khác; archived budgets removed without altering Khác limit
  const stats = await lCall('get', `/thong-ke?thang=${thang}&nam=${nam}`);
  expect(stats.status).toBe(200);
  expect(stats.body.tongChi).toBe(4100000);
  expect(stats.body.theoDanhMuc.khac).toBe(4100000);

  const budgets = await prisma.nganSach.findMany({ where: { idNguoiDung: legacyUser.id, thang, nam } });
  expect(budgets).toHaveLength(1);
  expect(budgets[0]).toMatchObject({ danhMuc: 'khac', soTienToiDa: 500000 });

  // Creating a category with the same name as a previously archived builtin works cleanly
  const recreated = await lCall('post', '/danh-muc', { loai: 'chi', ten: 'Học phí' });
  expect(recreated.status).toBe(201);
  expect(recreated.body.danhMuc).toMatchObject({ ma: 'hoc_phi', daAn: false });
});
