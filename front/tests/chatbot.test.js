import test from 'node:test';
import assert from 'node:assert/strict';
import { chatbotHistory, ragSessionContext } from '../src/services/chatbotHistory.js';
test('history excludes welcome, current data and failed or canceled AI requests', () => {
  const messages = [{ vaiTro: 'bot', noiDung: 'welcome' }, { vaiTro: 'user', noiDung: 'GPA?', cheDo: 'du_lieu' }, { vaiTro: 'bot', noiDung: '8.00', nguon: 'du_lieu' }, { vaiTro: 'user', noiDung: 'Plan', cheDo: 'ai' }, { vaiTro: 'bot', noiDung: 'Advice', nguon: 'ai' }, { vaiTro: 'user', noiDung: 'Canceled', cheDo: 'ai' }];
  assert.deepEqual(chatbotHistory(messages), [{ vaiTro: 'user', noiDung: 'Plan' }, { vaiTro: 'bot', noiDung: 'Advice' }]);
});
test('history keeps complete recent exchanges within backend limits', () => {
  const messages = Array.from({ length: 20 }, () => [{ vaiTro: 'user', noiDung: 'q'.repeat(2000), cheDo: 'ai' }, { vaiTro: 'bot', noiDung: 'a'.repeat(5000), nguon: 'ai' }]).flat();
  const result = chatbotHistory(messages);
  assert.equal(result.length, 4);
  assert.equal(result.reduce((n, t) => n + t.noiDung.length, 0), 8000);
});
test('unified conversation sends only prior AI exchanges, never retrieved private documents or agent proposals',()=>{
 const messages=[{vaiTro:'user',cheDo:'auto',noiDung:'Explain document'},{vaiTro:'bot',nguon:'tai_lieu',noiDung:'Private document'},
 {vaiTro:'user',cheDo:'auto',noiDung:'Ghi chi 45k'},{vaiTro:'bot',nguon:'agent',noiDung:'Tool call proposal'},
 {vaiTro:'user',cheDo:'auto',noiDung:'Plan'},{vaiTro:'bot',nguon:'ai',noiDung:'Advice'}];
 assert.deepEqual(chatbotHistory(messages),[{vaiTro:'user',noiDung:'Plan'},{vaiTro:'bot',noiDung:'Advice'}]);
});

test('ragSessionContext keeps recent doc Q&A turns scoped to the active document', () => {
  const messages = [
    { vaiTro: 'user', cheDo: 'auto', docId: 10, noiDung: 'Biên dịch khác thông dịch thế nào?' },
    { vaiTro: 'bot', nguon: 'rag', noiDung: 'Biên dịch dịch cả file, thông dịch chạy từng dòng.', thamKhao: [{ idTaiLieu: 10, doan: 1 }] },
    { vaiTro: 'user', cheDo: 'auto', docId: 20, noiDung: 'Học bổng là gì?' },
    { vaiTro: 'bot', nguon: 'tai_lieu', noiDung: 'Học bổng xét theo điểm.', thamKhao: [{ idTaiLieu: 20, doan: 2 }] },
    { vaiTro: 'user', cheDo: 'auto', docId: 10, noiDung: 'Cho ví dụ về cách thứ hai' },
    { vaiTro: 'bot', nguon: 'rag', noiDung: 'Python chạy từng dòng.', thamKhao: [{ idTaiLieu: 10, doan: 2 }] },
  ];
  const ctx = ragSessionContext(messages, { id: 10, phamVi: 'tai_lieu' });
  assert.equal(ctx.lichSuTaiLieu.length, 4);
  assert.equal(ctx.lichSuTaiLieu.some((t) => t.noiDung.includes('Học bổng')), false);
  assert.deepEqual(ctx.nguonTruoc, [{ idTaiLieu: 10, doan: 2 }]);
});

test('A1: history drops personal AI turns and earlier turns after personal-data consent is narrowed', () => {
  const messages = [
    { vaiTro: 'user', cheDo: 'auto', noiDung: 'Tư vấn chung trước khi bật dữ liệu', privacyEpoch: 0 },
    { vaiTro: 'bot', nguon: 'ai', noiDung: 'Trả lời chung cũ', coDuLieuCaNhan: false, privacyEpoch: 0 },
    { vaiTro: 'user', cheDo: 'auto', noiDung: 'GPA học kỳ này hệ 10?', dungDuLieuCaNhan: true, privacyEpoch: 0 },
    { vaiTro: 'bot', nguon: 'ai', noiDung: 'SECRET-MARKER-GPA-9/10', coDuLieuCaNhan: true, privacyEpoch: 0 },
    { vaiTro: 'user', cheDo: 'auto', noiDung: 'Nên cải thiện thế nào?', privacyEpoch: 0 },
    { vaiTro: 'bot', nguon: 'ai', noiDung: 'Gợi ý dựa trên mốc 9/10 ở trên', coDuLieuCaNhan: false, privacyEpoch: 0 },
    { vaiTro: 'user', cheDo: 'auto', noiDung: 'Tư vấn nghề nghiệp ngành y khoa', privacyEpoch: 1 },
    { vaiTro: 'bot', nguon: 'ai', noiDung: 'Gợi ý nghề nghiệp sau khi thu hẹp quyền', coDuLieuCaNhan: false, privacyEpoch: 1 },
  ];
  // Even without passing minEpoch, disallowing personal data drops everything up through the last personal turn.
  const withoutPersonal = chatbotHistory(messages, { allowPersonalData: false });
  assert.equal(JSON.stringify(withoutPersonal).includes('SECRET-MARKER-GPA-9/10'), false);
  assert.equal(JSON.stringify(withoutPersonal).includes('9/10'), false);
  assert.deepEqual(withoutPersonal, [
    { vaiTro: 'user', noiDung: 'Tư vấn nghề nghiệp ngành y khoa' },
    { vaiTro: 'bot', noiDung: 'Gợi ý nghề nghiệp sau khi thu hẹp quyền' },
  ]);

  // Passing minEpoch also drops turns that happened in an earlier epoch even if they had no personal flag.
  const afterEpochCutoff = chatbotHistory(messages, { allowPersonalData: true, minEpoch: 1 });
  assert.equal(JSON.stringify(afterEpochCutoff).includes('SECRET-MARKER-GPA-9/10'), false);
  assert.equal(JSON.stringify(afterEpochCutoff).includes('Trả lời chung cũ'), false);
  assert.deepEqual(afterEpochCutoff, [
    { vaiTro: 'user', noiDung: 'Tư vấn nghề nghiệp ngành y khoa' },
    { vaiTro: 'bot', noiDung: 'Gợi ý nghề nghiệp sau khi thu hẹp quyền' },
  ]);

  // Legacy messages without privacyEpoch must also be excluded once minEpoch > 0.
  const legacyAfterNarrow = chatbotHistory([
    { vaiTro: 'user', cheDo: 'ai', noiDung: 'Old question' },
    { vaiTro: 'bot', nguon: 'ai', noiDung: 'Old answer with GPA 9/10' },
  ], { allowPersonalData: false, minEpoch: 1 });
  assert.deepEqual(legacyAfterNarrow, []);

  // General conversation stays intact when no personal data was used and epoch is current.
  const cleanGeneral = chatbotHistory([
    { vaiTro: 'user', cheDo: 'auto', noiDung: 'Cách học tốt', privacyEpoch: 1 },
    { vaiTro: 'bot', nguon: 'ai', noiDung: 'Chia nhỏ thời gian', coDuLieuCaNhan: false, privacyEpoch: 1 },
  ], { allowPersonalData: false, minEpoch: 1 });
  assert.deepEqual(cleanGeneral, [
    { vaiTro: 'user', noiDung: 'Cách học tốt' },
    { vaiTro: 'bot', noiDung: 'Chia nhỏ thời gian' },
  ]);
});
