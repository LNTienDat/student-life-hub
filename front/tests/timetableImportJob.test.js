import test from 'node:test';
import assert from 'node:assert/strict';
import { createTimetableImportJob } from '../src/services/timetableImportJob.js';
const urls=()=>({createObjectURL:()=> 'blob:local',revokeObjectURL:()=>{}});
test('detaching a route view preserves recognition and edited draft until explicit cancellation',async()=>{
 let finish,signal;
 const job=createTimetableImportJob((file,options)=>{signal=options.signal;return new Promise(resolve=>{finish=resolve;});},urls());
 const unsubscribe=job.subscribe(()=>{});
 const pending=job.read({},'HK1');unsubscribe();
 assert.equal(signal.aborted,false);assert.equal(job.snapshot().busy,true);
 finish({rows:[{tenMon:'Python'}],text:'source'});await pending;
 assert.equal(job.snapshot().rows.length,1);assert.equal(job.snapshot().semester,'HK1');
 job.set('rows',rows=>rows.map(row=>({...row,tenMon:'Đã sửa'})));
 assert.equal(job.snapshot().rows[0].tenMon,'Đã sửa');job.dispose();
});
test('logout/disposal aborts work, releases image and ignores late results',async()=>{
 let finish,signal,released=0;
 const job=createTimetableImportJob((file,options)=>{signal=options.signal;return new Promise(resolve=>{finish=resolve;});},{createObjectURL:()=> 'blob:private',revokeObjectURL:()=>released++});
 const pending=job.read({},'HK1');job.dispose();
 assert(signal.aborted);assert.equal(released,1);
 finish({rows:[{tenMon:'Private course'}],text:'private'});await pending;
 assert.equal(job.snapshot().image,'');assert.deepEqual(job.snapshot().rows,[]);assert.equal(job.snapshot().text,'');
});
test('new image and explicit stop cannot be overwritten by an older OCR task',async()=>{
 const finishes=[];const job=createTimetableImportJob(()=>new Promise(resolve=>finishes.push(resolve)),urls());
 const first=job.read({},'HK1');const second=job.read({},'HK2');
 finishes[0]({rows:[{tenMon:'Old'}],text:'old'});await first;assert.equal(job.snapshot().busy,true);
 job.cancel();finishes[1]({rows:[{tenMon:'New'}],text:'new'});await second;
 assert.deepEqual(job.snapshot().rows,[]);assert.equal(job.snapshot().busy,false);job.dispose();
});

test('readWithAI uses the kept file and replaces rows cleanly when AI Vision succeeds',async()=>{
 const job=createTimetableImportJob(async()=>({rows:[],text:'empty'}),urls());
 const fakeFile={name:'tkb.png'};
 await job.read(fakeFile,'HK1');
 assert.equal(job.snapshot().file,fakeFile);
 await job.readWithAI(async(file)=>{
  assert.equal(file,fakeFile);
  return {rows:[{tenMon:'Chuyển đổi số',thu:3,gioBatDau:'13:00',gioKetThuc:'17:15',phongHoc:'I7-03 (học đường)',giangVien:'ThS. Trương Thanh Thảo'}],text:'AI Vision'};
 });
 assert.equal(job.snapshot().rows.length,1);
 assert.equal(job.snapshot().rows[0].phongHoc,'I7-03 (học đường)');
 assert.equal(job.snapshot().busy,false);
 job.dispose();
 assert.equal(job.snapshot().file,null);
});

test('startWithAI skips local Tesseract and cleans up image URL on dispose',async()=>{
 let localCalled=0;
 const job=createTimetableImportJob(async()=>{localCalled++;return {rows:[],text:''};},urls());
 const fakeFile={name:'direct-ai.png'};
 await job.startWithAI(fakeFile,'HK2',async(file)=>{
  assert.equal(file,fakeFile);
  return {
   rows:[{tenMon:'Lập trình Python',thu:2,gioBatDau:'13:00',gioKetThuc:'17:15',phongHoc:'I3-01',giangVien:'ThS. Đặng Mạnh Huy'}],
   text:'AI Vision',
  };
 });
 assert.equal(localCalled,0);
 assert.equal(job.snapshot().open,true);
 assert.equal(job.snapshot().semester,'HK2');
 assert.equal(job.snapshot().rows.length,1);
 job.dispose();
 assert.equal(job.snapshot().image,'');
});

test('rereading with preserveDraft keeps edited rows when local or AI read fails',async()=>{
 let shouldFail=false;
 const job=createTimetableImportJob(async()=>{
  if(shouldFail) throw new Error('OCR failed');
  return {rows:[{tenMon:'Toán',thu:2,gioBatDau:'07:00',gioKetThuc:'09:00'}],text:'ok'};
 },urls());
 const file={name:'tkb.png'};
 await job.read(file,'HK1');
 job.set('rows',rows=>rows.map(r=>({...r,tenMon:'Toán đã sửa'})));
 shouldFail=true;
 const okLocal=await job.read(file,'HK1',[],{preserveDraft:true});
 assert.equal(okLocal,false);
 assert.equal(job.snapshot().rows[0].tenMon,'Toán đã sửa');
 assert.equal(job.snapshot().lastErrorMode,'local');
 const okAI=await job.readWithAI(async()=>{throw new Error('AI down');});
 assert.equal(okAI,false);
 assert.equal(job.snapshot().rows[0].tenMon,'Toán đã sửa');
 assert.equal(job.snapshot().lastErrorMode,'gemini');
 shouldFail=false;
 const okAfter=await job.read(file,'HK1',[],{preserveDraft:true});
 assert.equal(okAfter,true);
 assert.equal(job.snapshot().rows[0].tenMon,'Toán');
 job.dispose();
});

test('an empty or failed online scan falls back locally, but cancelling never restarts OCR', async () => {
  const row = { tenMon: 'Toán', thu: 2, gioBatDau: '08:00', gioKetThuc: '09:00' };
  let localReads = 0;
  const job = createTimetableImportJob(async (_file, { knownSubjects }) => {
    localReads++;
    assert.deepEqual(knownSubjects, ['Toán']);
    return { rows: [row], text: 'Toán' };
  }, urls());
  const file = { name: 'schedule.png' };
  for (const scan of [async () => ({ rows: [] }), async () => { throw Error('offline'); }]) {
    assert.equal(await job.startWithAI(file, 'HK1', scan, ['Toán']), true);
    assert.deepEqual(job.snapshot().rows, [row]);
  }
  let rejectScan;
  const pending = job.startWithAI(file, 'HK1', () => new Promise((_, reject) => { rejectScan = reject; }));
  job.cancel();
  rejectScan(Error('cancelled'));
  assert.equal(await pending, false);
  assert.equal(localReads, 2);
  job.dispose();
});
