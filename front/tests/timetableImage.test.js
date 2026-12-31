import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { imageDay, timeRange, getTimetableColumns, getTimetableGridColumns, extractImageTimetable, validateImageRows, imageRowsUpload } from '../src/pages/thoikhoabieu/imageImportUtils.js';

import { restoreCourseText, confirmedTimeRange } from '../src/pages/thoikhoabieu/ocrTextUtils.js';

const row = (overrides={}) => ({id:'r1',selected:true,tenMon:'Cơ sở dữ liệu',thu:2,gioBatDau:'07:00',gioKetThuc:'09:00',phongHoc:'A201',giangVien:'Nguyễn Văn An',...overrides});
const word=(text,x,y)=>({text,bbox:{x0:x-45,x1:x+45,y0:y,y1:y+14}});
const data=words=>({blocks:[{paragraphs:[{lines:words.map(w=>({words:[w]}))}]}]});

test('unreadable weekday headers may recover a full seven-column grid without guessing weekdays',()=>{
 const width=700,height=240,pixels=new Uint8ClampedArray(width*height*4).fill(255);
 for(let x=0;x<width;x+=100)for(let y=0;y<height;y++){const i=(y*width+x)*4;pixels[i]=pixels[i+1]=pixels[i+2]=230;}
 const columns=getTimetableGridColumns({data:pixels,width,height});
 assert.equal(columns.length,7);assert(columns.every(column=>column.day===null));
 assert.deepEqual(getTimetableGridColumns({data:new Uint8ClampedArray(width*height*4).fill(255),width,height}),[]);
});
test('Vietnamese weekday and OCR time variants preserve correct day and range',()=>{
  assert.equal(imageDay('Thứ 2'),2);assert.equal(imageDay('T6'),6);assert.equal(imageDay('CN'),8);assert.equal(imageDay('Chủ nhật'),8);assert.equal(imageDay('12 Th10'),null);
  for(const text of ['07:00 - 11:15','© 0700 – 1115','13h00 - 17.15'])assert.deepEqual(timeRange(text),text.includes('13')?['13:00','17:15']:['07:00','11:15']);
  assert.equal(timeRange('Tiết 1–5'),null);assert.equal(timeRange('25:00 - 26:00'),null);
});
test('grid columns yield six sessions with suspended class deselected; prior lecturer never becomes the next title',()=>{
  const words=Array.from({length:7},(_,i)=>word(i===6?'CN':`T${i+2}`,100+i*200,10));
  for(const [x,title] of [[100,'Điện toán đám mây'],[700,'Phương pháp nghiên cứu'],[900,'Xử lý ảnh']]){
    if(x===900)words.push(word('Tạm ngưng',x,80));
    words.push(word(title,x,100),word('07:00 - 1115',x,120),word('Tiết 1-5',x,140),word('I3-06 (Phòng máy)',x,160),word('DH23TIN06',x,180),word('Võ Thanh Vinh',x,200),word('Lập trình Python',x,450),word('1300 - 1715',x,470));
  }
  const rows=extractImageTimetable(data(words));assert.equal(rows.length,6);assert.deepEqual(rows.map(r=>r.thu),[2,2,5,5,6,6]);
  assert.equal(rows[4].selected,false);assert.match(rows[4].warning,/tạm ngưng/);assert.equal(rows[1].tenMon,'Lập trình Python');assert.equal(rows[0].giangVien,'Võ Thanh Vinh');
});
test('missing weekdays remain editable and are never silently assigned Monday',()=>{
  const rows=extractImageTimetable({text:'Toán cao cấp\n07:00 - 09:00'});assert.equal(rows.length,1);assert.equal(rows[0].thu,'');assert.match(rows[0].warning,/Chưa xác định/);
  assert.match(validateImageRows(rows,'HK1')[0].errors.join(' '),/Chọn thứ/);
});
test('unknown/invalid fields block selected rows while deselected rows do not block saving',()=>{
  const rows=[row({tenMon:'',thu:9,gioKetThuc:'06:00',phongHoc:'x'.repeat(51)})];assert.equal(validateImageRows(rows,'')[0].errors.length,4);
  assert.deepEqual(validateImageRows([row({...rows[0],selected:false})],'')[0].errors,[]);
});
test('existing duplicates are skipped; within-file and existing overlaps block but adjacent sessions do not',()=>{
  const existing=[{...row(),hocKy:'HK1'}];assert.equal(validateImageRows([row()],'HK1',existing)[0].duplicate,true);
  assert.match(validateImageRows([row({tenMon:'Khác',gioBatDau:'08:00'})],'HK1',existing)[0].errors.join(' '),/Trùng/);
  assert.deepEqual(validateImageRows([row({gioBatDau:'09:00',gioKetThuc:'10:00'})],'HK1',existing)[0].errors,[]);
  const withinFileDup = validateImageRows([row(),row({id:'r2'})],'HK1');
  assert.equal(withinFileDup[0].duplicate,false);assert.equal(withinFileDup[1].duplicate,true);assert.deepEqual(withinFileDup[1].errors,[]);
  assert.match(validateImageRows([row(),row({id:'r2',phongHoc:'B202'})],'HK1')[1].errors.join(' '),/Trùng/);
  assert.match(validateImageRows([row(),row({id:'r2',tenMon:'Vật lý'})],'HK1')[1].errors.join(' '),/Trùng/);
  assert.match(validateImageRows([row()],'HK2',existing)[0].errors.join(' '),/Trùng/);
  assert.match(validateImageRows([row({tenMon:'Khác'})],'HK1',[{...existing[0],hocKy:''}])[0].errors.join(' '),/Trùng/);
});
test('only explicitly selected edited rows enter UTF-8 CSV with escaped commas and quotes',()=>{
  const upload=imageRowsUpload([row({tenMon:'Môn, "đã sửa"'}),row({id:'skip',selected:false})],' HK1 ');
  const csv=Buffer.from(upload.content,'base64').toString('utf8');assert.equal(upload.kind,'timetable');assert.match(csv,/"Môn, ""đã sửa"""/);assert.match(csv,/"HK1"/);assert.equal(csv.split('\r\n').length,2);
});

test('academic spelling suggestions restore OCR accents but preserve unknown courses, brands and lecturer-like names',()=>{
  assert.equal(restoreCourseText('Lap trình Python - Thực hanh'), 'Lập trình Python - Thực hành');
  assert.equal(restoreCourseText('Phương phóp nghiên cứu va viết bao cdo khoa học'), 'Phương pháp nghiên cứu và viết báo cáo khoa học');
  assert.equal(restoreCourseText('Điện toón đóm môy-Thực hành'), 'Điện toán đám mây-Thực hành');
  assert.equal(restoreCourseText('Kỹ nöng nghể nghiệp'), 'Kỹ năng nghề nghiệp');
  assert.equal(restoreCourseText('Ngôn ngữ mô hình hóc UML'), 'Ngôn ngữ mô hình hóa UML');
  assert.equal(restoreCourseText('Xử tý ỏnh - thực hành'), 'Xử lý ảnh - thực hành');
  assert.equal(restoreCourseText('Kiểm toán và phân tích ABC'), 'Kiểm toán và phân tích ABC');
  assert.equal(restoreCourseText('ThS. Đặng Mạnh Huy'), 'ThS. Đặng Mạnh Huy');
  assert.equal(restoreCourseText('LÝ THUYẾT ZYX'), 'LÝ THUYẾT ZYX');
  assert.equal(restoreCourseText('Mon chuyen nganh', ['Môn chuyên ngành']), 'Môn chuyên ngành');
});
test('clock OCR requires agreeing valid reads; conflicting, impossible and isolated results stay unresolved',()=>{
  assert.deepEqual(confirmedTimeRange([['18:00','17:15'],['13:00','17:15'],['13:00','17:15']]), ['13:00','17:15']);
  assert.equal(confirmedTimeRange([['15:00','17:15'],['13:00','17:15']]),null);
  assert.equal(confirmedTimeRange([null,['07:00','11:15']]),null);
  assert.equal(confirmedTimeRange([['07:00','07:00'],['25:00','26:00']]),null);
  assert.equal(confirmedTimeRange([['13:00','17:15'],['13:00','17:15'],['15:00','17:15'],['15:00','17:15']]),null);
});
test('column geometry includes empty weekdays and time bounds support targeted clock rereading',()=>{
  const words=[word('T2',100,10),word('T6',900,10),word('Lập trình Python',100,100),word('18:00 - 1715',100,120)];
  const columns=getTimetableColumns(data(words));
  assert.equal(columns.length,7);assert.equal(columns[3].day,5);assert.equal(columns[3].left,600);assert.equal(columns[3].right,800);
  const rows=extractImageTimetable(data(words));
  assert.deepEqual(rows[0].timeBox,{x0:55,x1:145,y0:120,y1:134});
  const fixed=extractImageTimetable(data([word('Lập trình Python',100,100),word('13:00 - 1715',100,120)]),7);
  assert.equal(fixed[0].thu,7);assert.equal(fixed[0].tenMon,'Lập trình Python');
});
test('damaged end-time separators remain recoverable without accepting arbitrary dates as time ranges',()=>{
  assert.deepEqual(timeRange('15:00 - 1/15'),['15:00','01:15']);
  assert.equal(timeRange('26/10/2026'),null);
  const rows=extractImageTimetable({text:'Kỹ năng nghề nghiệp\n15:00 - 1/15'});
  assert.equal(rows.length,1);
  assert.match(validateImageRows(rows.map(row=>({...row,thu:5})),'HK1')[0].errors.join(' '),/giờ/);
});

test('colored note following a course title stays out of the title even when OCR garbles its label', () => {
  const words = [
    word('Kỹ năng nghề nghiệp', 100, 100),
    { ...word('(@NchöHpephòngmáy |', 100, 125), coloredNote: true },
    word('13:00 - 17:15', 100, 150),
    word('I4-03', 100, 175),
    word('GV. Võ Văn Phúc', 100, 200),
  ];
  const rows = extractImageTimetable(data(words), 5);
  assert.equal(rows[0].tenMon, 'Kỹ năng nghề nghiệp');
  assert.equal(rows[0].phongHoc, 'I4-03');
  assert.equal(rows[0].annotationBeforeTime, true);
  assert.equal(rows[0].selected, true);
});
test('note labels are excluded without dropping wrapped course titles', () => {
  for (const note of ['Ghi chú: Học phòng máy', 'Ghichú: Học phòng máy']) {
    const rows = extractImageTimetable({ text: 'Phương pháp nghiên cứu và viết\nbáo cáo khoa học\n' + note + '\n07:00 - 11:15' });
    assert.equal(rows[0].tenMon, 'Phương pháp nghiên cứu và viết báo cáo khoa học');
  }
  const rows = extractImageTimetable(data([
    { ...word('Môn có tiêu đề màu cam', 100, 100), coloredNote: true },
    { ...word('xuống dòng thứ hai', 100, 125), coloredNote: true },
    word('13:00 - 17:15', 100, 150),
  ]), 5);
  assert.equal(rows[0].tenMon, 'Môn có tiêu đề màu cam xuống dòng thứ hai');
});

test('a fixed-day OCR reading preserves the course even when only plain text is available',()=>{
 const r=extractImageTimetable({text:'Lộp trình Python - Thực hành\n13:00 - 17:15'},2);
 const words=[word('Lộp trình Python - Thực hành',100,100),word('13:00 - 17:15',100,125)];
 const parsed=extractImageTimetable(data(words),2);
 assert.equal(parsed[0].tenMon,'Lộp trình Python - Thực hành');
 assert.equal(r[0].tenMon, parsed[0].tenMon);
 assert.equal(r[0].thu, 2);
 assert.equal(r[0].timeBox, null);
});

test('a cursor time, notes and two neighboring sessions keep distinct metadata', () => {
  const rows = extractImageTimetable({ text: [
    'Kỹ năng nghề nghiệp Ghi chú: Học phòng máy',
    '13:51 13:00 - 17:15',
    '9 I4-03',
    'DH23TIN06',
    'Võ Văn Phúc',
    'Lập trình Python - Thực hành 18:00 - 20:15 Phòng: 13-01 (Phòng móy)',
    'ThS. Đặng Mạnh Huy',
  ].join('\n') }, 5);
  assert.deepEqual(rows.map(row => [row.tenMon, row.gioBatDau, row.gioKetThuc, row.phongHoc, row.giangVien]), [
    ['Kỹ năng nghề nghiệp', '13:00', '17:15', 'I4-03', 'Võ Văn Phúc'],
    ['Lập trình Python - Thực hành', '18:00', '20:15', 'I3-01 (Phòng máy)', 'ThS. Đặng Mạnh Huy'],
  ]);
});

test('supports English weekday headers and general university course spelling restoration', () => {
  assert.equal(imageDay('Mon'), 2);
  assert.equal(imageDay('Thursday'), 5);
  assert.equal(imageDay('Sunday'), 8);
  assert.equal(restoreCourseText('Triết hoc va Pháp luột'), 'Triết học và Pháp luật');
  assert.equal(restoreCourseText('Chuyển đội số'), 'Chuyển đổi số');
  assert.equal(restoreCourseText('Phương pháp nghiên cứu vờ viết báo cáo khoa học'), 'Phương pháp nghiên cứu và viết báo cáo khoa học');
});

test('extracts building I7 classroom with hoc duong label and digital transformation title intact', () => {
  const rows = extractImageTimetable({
    text: 'Chuyển đổi số\n13:00 - 17:15\nTiết 7-11\n9 17-03 (học đường)\nDH23TIN06\nThS. Trương Thơnh Thảo',
  }, 3);
  assert.equal(rows[0].phongHoc, 'I7-03 (học đường)');
  assert.equal(rows[0].giangVien, 'ThS. Trương Thanh Thảo');
  const pythonRows = extractImageTimetable({
    text: 'Lập trình Python\n13:00 - 17:15\nThS. Đặng Mgnh Huy',
  }, 2);
  assert.equal(pythonRows[0].giangVien, 'ThS. Đặng Mạnh Huy');
});

test('repairs O/l/I digits and comma clock separators, and recognizes general building room codes', () => {
  assert.deepEqual(timeRange('O7:00 - l1,15'), ['07:00', '11:15']);
  assert.deepEqual(timeRange('I3:OO - I7:I5'), ['13:00', '17:15']);

  const b2Rows = extractImageTimetable({
    text: 'Chuyển đổi số\nO7:00 - l1,15\nB2-04 (Phòng máy)\nGV. Nguyễn Văn An',
  }, 2);
  assert.equal(b2Rows.length, 1);
  assert.equal(b2Rows[0].gioBatDau, '07:00');
  assert.equal(b2Rows[0].gioKetThuc, '11:15');
  assert.equal(b2Rows[0].phongHoc, 'B2-04 (Phòng máy)');

  const h1Rows = extractImageTimetable({
    text: 'Lập trình Web\n07:00 - 09:30\nH1.201',
  }, 4);
  assert.equal(h1Rows.length, 1);
  assert.equal(h1Rows[0].phongHoc, 'H1.201');

  const labRows = extractImageTimetable({
    text: 'Thị giác máy tính\n07:00 - 11:15\nLab-01 (Phòng máy)',
  }, 6);
  assert.equal(labRows[0].phongHoc, 'Lab-01 (Phòng máy)');

  const prefixedRoom = extractImageTimetable({
    text: 'Kỹ thuật phần mềm\n07:00 - 09:30\nP.A101',
  }, 2);
  assert.equal(prefixedRoom[0].phongHoc, 'A101');
});


test('filters out session band headers such as Sang 06:00-12:00 from OCR output', () => {
  const rows = extractImageTimetable({
    text: 'Thứ 2\nSáng 06:00–12:00\nVật lý\n07:00 - 09:00\nPhòng D2\nChiều 12:00-18:00\nTối\n18:00 - 23:59',
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].tenMon, 'Vật lý');
  assert.equal(rows[0].gioBatDau, '07:00');
  assert.equal(rows[0].gioKetThuc, '09:00');
});

test('validateImageRows flags both conflicting draft rows with specific conflict details and allows adjacent slots', () => {
  const first = row({ id: 'a', tenMon: 'Vật lý', thu: 2, gioBatDau: '07:00', gioKetThuc: '09:00' });
  const second = row({ id: 'b', tenMon: 'Hóa học', thu: 2, gioBatDau: '07:00', gioKetThuc: '09:00' });
  const checks = validateImageRows([first, second], 'HK1 2026-2027', []);
  assert.match(checks[0].errors.join(' '), /Trùng Hóa học · Thứ 2, 07:00–09:00/);
  assert.match(checks[1].errors.join(' '), /Trùng Vật lý · Thứ 2, 07:00–09:00/);
  assert.equal(checks[0].conflict?.source, 'draft');

  const adjacent = row({ id: 'c', tenMon: 'Toán', thu: 2, gioBatDau: '09:00', gioKetThuc: '11:00' });
  const adjChecks = validateImageRows([first, adjacent], 'HK1 2026-2027', []);
  assert.deepEqual(adjChecks[0].errors, []);
  assert.deepEqual(adjChecks[1].errors, []);
});

test('LH13: semester and dash variants match, another room remains a conflict', () => {
  const old = row({tenMon:'Java - Lab',hocKy:'HK1-2026'});
  const incoming = row({tenMon:'JAVA – Lab'});
  const check = r => validateImageRows([r], 'HK1 - 2026', [old])[0];
  assert.equal(check(incoming).duplicate,true);
  assert.equal(check({...incoming,phongHoc:'Other'}).duplicate,false);
  assert.ok(check({...incoming,phongHoc:'Other'}).errors.length);
});
