const { searchableDocuments } = require('./document.service');
const { retrieve, verifiedAnswer, isFollowUpQuery } = require('./rag.text');
const { cauHinhAI, hoiGemini } = require('../chatbot/gemini.service');
const { httpError } = require('../../utils/transaction.util');

function sanitizeRagHistory(lichSuTaiLieu) {
  if (!Array.isArray(lichSuTaiLieu)) return [];
  return lichSuTaiLieu
    .filter((t) => t && ['user', 'bot'].includes(t.vaiTro) && typeof t.noiDung === 'string' && t.noiDung.trim())
    .slice(-4)
    .map((t) => ({ vaiTro: t.vaiTro, noiDung: t.noiDung.trim().slice(0, 1200) }));
}

function resolvePriorVerifiedSources(documents, nguonTruoc) {
  if (!Array.isArray(nguonTruoc) || !nguonTruoc.length || !Array.isArray(documents)) return [];
  const docMap = new Map(documents.map((d) => [String(d.id), d]));
  const carried = [];
  for (const ref of nguonTruoc.slice(0, 3)) {
    const doc = docMap.get(String(ref?.idTaiLieu ?? ''));
    if (!doc || !Array.isArray(doc.cacDoan)) continue;
    const chunk = doc.cacDoan.find((c) => Number(c.thuTu) === Number(ref?.doan));
    if (!chunk) continue;
    carried.push({ doc, chunk });
  }
  return carried;
}

function mergeSources(primarySources, carriedEntries, limit = 6) {
  if (!carriedEntries.length) return primarySources;
  const result = [...primarySources];
  const seen = new Set(primarySources.map((s) => `${s.idTaiLieu}::${s.doan}`));
  for (const { doc, chunk } of carriedEntries) {
    const key = `${doc.id}::${chunk.thuTu}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      ma: 'S' + (result.length + 1),
      idTaiLieu: doc.id,
      tieuDe: doc.tieuDe,
      tenTep: doc.tenTep,
      trang: chunk.trang,
      doan: chunk.thuTu,
      noiDung: chunk.noiDung,
    });
    if (result.length >= limit) break;
  }
  return result.map((s, idx) => ({ ...s, ma: 'S' + (idx + 1) }));
}

async function answerDocumentQuestion(
  idNguoiDung,
  question,
  { dungAI = false, dongYGuiAI = false, nguCanhTaiLieu = null, lichSuTaiLieu = [], nguonTruoc = [] } = {},
) {
  if (typeof dungAI !== 'boolean') throw httpError(400, 'Lựa chọn giải thích bằng AI không hợp lệ.');
  if (dungAI && dongYGuiAI !== true) throw httpError(400, 'Cần đồng ý gửi câu hỏi và các đoạn tài liệu liên quan đến Google trước khi dùng AI.');
  if (dungAI && !cauHinhAI().sanSang) throw Object.assign(httpError(503, 'AI chưa được bật. Bạn vẫn có thể tìm và đọc tài liệu miễn phí.'), { code: 'CHATBOT_NOT_CONFIGURED' });

  const scope = nguCanhTaiLieu || {};
  const documents = await searchableDocuments(idNguoiDung, scope);
  const safeHistory = sanitizeRagHistory(lichSuTaiLieu);
  const followUp = isFollowUpQuery(question) && (safeHistory.length > 0 || (Array.isArray(nguonTruoc) && nguonTruoc.length > 0));
  const lastUserTurn = [...safeHistory].reverse().find((t) => t.vaiTro === 'user')?.noiDung || '';
  const retrievalQuery = followUp && lastUserTurn ? `${lastUserTurn} ${question}`.slice(0, 1200) : question;

  const hits = retrieve(documents, retrievalQuery, 6, {
    trang: scope.trang || 0,
    doan: scope.doan || 0,
  });
  const carried = followUp ? resolvePriorVerifiedSources(documents, nguonTruoc) : [];
  const sources = mergeSources(hits, carried, 6);

  const scopedOnly = Boolean(scope.idTaiLieu && scope.phamVi !== 'tat_ca');
  if (!sources.length) {
    return {
      nguon: 'tai_lieu',
      ketQua: 'khong_tim_thay',
      traLoi: scopedOnly
        ? 'Chưa tìm thấy nội dung phù hợp trong tài liệu đang chọn. Bạn có thể mở rộng sang cả thư viện hoặc hỏi cụ thể hơn.'
        : 'Chưa tìm thấy nội dung phù hợp trong kho tài liệu. Bạn hãy bổ sung tài liệu hoặc hỏi cụ thể hơn; mình chưa có đủ căn cứ để trả lời.',
      thamKhao: [],
      coTheMoRongThuVien: scopedOnly,
    };
  }
  if (!dungAI) {
    return {
      nguon: 'tai_lieu',
      ketQua: 'trich_doan',
      traLoi: followUp
        ? 'Đang đối chiếu tiếp theo ngữ cảnh trước. Đây là các đoạn nguyên văn liên quan trong tài liệu để bạn kiểm tra:'
        : 'Tìm thấy các đoạn liên quan bên dưới. Đây là trích đoạn nguyên văn để bạn đối chiếu, chưa phải câu trả lời do AI diễn giải.',
      thamKhao: sources,
    };
  }

  const answer = await hoiGemini({
    tinNhan: question,
    lichSu: safeHistory,
    trichDoan: sources,
  });
  const verified = !answer.biRutGon && verifiedAnswer(answer.traLoi, sources);
  if (!verified) {
    return {
      nguon: 'tai_lieu',
      ketQua: 'khong_xac_minh_duoc',
      traLoi: 'AI chưa tạo được câu trả lời có dẫn nguồn đầy đủ từ tài liệu. Bạn hãy xem các đoạn gốc bên dưới hoặc chọn giải thích bằng kiến thức chung.',
      thamKhao: sources,
      canXacNhanKienThucChung: true,
      coTheMoRongThuVien: scopedOnly,
    };
  }
  if (!verified.duThongTin) {
    return {
      nguon: 'tai_lieu',
      ketQua: 'chua_du_thong_tin',
      traLoi: 'Tài liệu hiện có chưa chứa đủ thông tin để trả lời trọn vẹn câu hỏi này. Bạn có thể xem lại đoạn gốc hoặc chọn giải thích bằng kiến thức chung.',
      thamKhao: sources,
      canXacNhanKienThucChung: true,
      coTheMoRongThuVien: scopedOnly,
    };
  }
  return {
    nguon: 'rag',
    ketQua: 'tra_loi',
    traLoi: verified.traLoi,
    thamKhao: verified.thamKhao,
    coViDuAI: Boolean(verified.coViDuAI),
    model: answer.model,
  };
}

module.exports = { answerDocumentQuestion };
