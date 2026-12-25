const request = require('supertest'), jwt = require('jsonwebtoken'), { randomUUID } = require('crypto');
const app = require('../../app'), prisma = require('../../src/prismaClient');
const { layDuLieuSinhVien } = require('../../src/modules/chatbot/chatbot.service');
let a,b; const ids=[];
const call=(u,m,p,body)=>{const r=request(app)[m]('/api'+p);if(u)r.set('Authorization','Bearer '+u.token);return body===undefined?r:r.send(body);};
const makeClass=(u,tenMon,hocKy,thu=2,gioBatDau='07:00',gioKetThuc='09:00')=>prisma.thoiKhoaBieu.create({data:{idNguoiDung:u.id,tenMon,hocKy,thu,gioBatDau,gioKetThuc}});
beforeAll(async()=>{
 const url=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1'].includes(url.hostname)||!url.pathname.endsWith('_test'))throw Error('Test DB required');
 const create=async()=>{const u=await prisma.nguoiDung.create({data:{ten:'Audit fixes',email:randomUUID()+'@example.invalid',matKhau:'test-only',hocKyHienTai:'HK2'}});ids.push(u.id);return {...u,token:jwt.sign({id:u.id,matKhauDoiLuc:u.matKhauDoiLuc.getTime()},process.env.JWT_SECRET,{expiresIn:'10m'})};};a=await create();b=await create();
});
beforeEach(async()=>{await prisma.thoiKhoaBieu.deleteMany({where:{idNguoiDung:{in:ids}}});await prisma.nguoiDung.updateMany({where:{id:{in:ids}},data:{hocKyHienTai:'HK2'}});});
afterAll(async()=>{await prisma.nguoiDung.deleteMany({where:{id:{in:ids}}});await prisma.$disconnect();});
test('chat schedule uses current semester, shared classes and actual cancellations/moves across Sunday/Monday',async()=>{
 const now=new Date('2026-11-01T10:00:00Z'); // Sunday 17:00 VN; tomorrow belongs to another week
 const gone=await makeClass(a,'Cancelled','HK2',8),moved=await makeClass(a,'Moved in','HK2',2,'10:00','11:00');
 await makeClass(a,'Old semester','HK1',8);await makeClass(a,'Shared','',8,'12:00','13:00');await makeClass(b,'Other account','HK2',8);
 await prisma.dieuChinhLich.createMany({data:[
  {idNguoiDung:a.id,idBuoiHoc:gone.id,ngayGoc:'2026-11-01',loai:'nghi'},
  {idNguoiDung:a.id,idBuoiHoc:moved.id,ngayGoc:'2026-10-26',loai:'doi',ngayMoi:'2026-11-02',gioBatDau:'14:00',gioKetThuc:'15:00',phongHoc:'B202'},
 ]});
 const data=await layDuLieuSinhVien(a.id,['lichHoc'],now);
 expect(data.lichHoc.hocKy).toBe('HK2');expect(data.lichHoc.homNay.map(c=>c.mon)).toEqual(['Shared']);
 expect(data.lichHoc.ngayMai).toEqual(expect.arrayContaining([expect.objectContaining({mon:'Moved in',batDau:'10:00'}),expect.objectContaining({mon:'Moved in',batDau:'14:00',phong:'B202'})]));
 expect(JSON.stringify(data)).not.toMatch(/Old semester|Other account/);
 expect(data.lichHoc.lich.filter(c=>c.ngay==='2026-11-01').map(c=>c.mon)).not.toContain('Cancelled');
 // The cancellation applies to one occurrence, not the other weeks now in AI context.
 expect(data.lichHoc.lich).toEqual(expect.arrayContaining([expect.objectContaining({ngay:'2026-11-08',mon:'Cancelled'})]));
});
test('chat with no current semester explains all-semester fallback and respects rescheduled time',async()=>{
 await prisma.nguoiDung.update({where:{id:a.id},data:{hocKyHienTai:''}});
 const row=await makeClass(a,'Shifted','HK1',2);
 await prisma.dieuChinhLich.create({data:{idNguoiDung:a.id,idBuoiHoc:row.id,ngayGoc:'2026-11-02',loai:'doi',ngayMoi:'2026-11-02',gioBatDau:'14:00',gioKetThuc:'15:00'}});
 const data=await layDuLieuSinhVien(a.id,['lichHoc'],new Date('2026-11-02T00:00:00Z'));
 expect(data.lichHoc.hocKy).toBe('');expect(data.lichHoc.homNay).toEqual([expect.objectContaining({batDau:'14:00',ketThuc:'15:00'})]);
});
test('built-in retrieval guide describes current dated schedules without public sharing',async()=>{
 const r=await call(a,'post','/chatbot/hoi-dap',{cheDo:'tai_lieu',tinNhan:'Nhập thời khóa biểu từ ảnh lịch lặp theo tuần trong học kỳ',dungAI:false});
 expect(r.status).toBe(200);const source=r.body.thamKhao.find(s=>s.trang===3);expect(source).toBeDefined();expect(source.noiDung).toContain('báo nghỉ hoặc đổi riêng một ngày');expect(source.noiDung).not.toContain('chưa có ngoại lệ');
 const guide=require('../../src/modules/rag/lifehub-guide');expect(guide.tenTep).toContain('28/10/2026');expect(guide.cacDoan.some(c=>c.noiDung.includes('Link giữ nguyên phạm vi'))).toBe(false);
});
