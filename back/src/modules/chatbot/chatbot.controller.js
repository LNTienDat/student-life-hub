const { normalize } = require('../rag/rag.text');
const { answerDocumentQuestion } = require('../rag/rag.service');
const { CHATBOT } = require('../../constants');
const { layThuChiTheoKy, layDuLieuSinhVien, layDeadlineTheoKy, timChuDe, traLoiDuLieu } = require('./chatbot.service');
const { cauHinhAI, hoiGemini } = require('./gemini.service');
const { isActionCommandIntent, proposeAgentAction, suggestClarification } = require('./agent.service');

const lifeHubGuide = require('../rag/lifehub-guide');

function answerLifeHubHelp(q) {
  if (/^(?:xin chao|chao(?: ban)?|hello|hi|ban (?:lam|giup) duoc gi|lifehub co (?:gi|chuc nang gi))[?!. ]*$/.test(q)) {
    return { nguon: 'goi_y', traLoi: 'Mình có thể xem lịch học, deadline, GPA và thu chi của bạn. Bạn cũng có thể hỏi cách dùng LifeHub hoặc chọn tài liệu để hỏi về nội dung.' };
  }
  const rules = [
    [/quen (?:mat khau|mk)|(?:dat|lay) lai (?:mat khau|mk)/, 11],
    [/(?:gpa|diem trung binh).*(?:tinh (?:ra sao|the nao|sao)|tinh theo)|(?:cach tinh|tinh nhu the nao).*gpa|(?:them mon|nhap diem).*(?:o dau|the nao|ra sao)|(?:lam sao|cach|huong dan).*(?:them mon|nhap diem)/, 1],
    [/(?:cach|lam sao|huong dan).*tao deadline|tao deadline.*(?:the nao|o dau)/, 2],
    [/(?:lich hoc|tkb).*(?:bi trung|trung gio)/, 4],
  ];
  const page = rules.find(([pattern]) => pattern.test(q))?.[1];
  const chunk = lifeHubGuide.cacDoan.find(item => item.trang === page);
  if (!chunk) return null;
  return { nguon: 'tai_lieu', traLoi: chunk.noiDung.split('\n').slice(1).join('\n') || chunk.noiDung,
    thamKhao: [{ ma: 'S1', idTaiLieu: lifeHubGuide.id, tieuDe: lifeHubGuide.tieuDe, tenTep: lifeHubGuide.tenTep, trang: page, doan: chunk.thuTu, noiDung: chunk.noiDung }] };
}

function isFinancePeriodQuery(text) {
  const q = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd').toLowerCase();
  if (/tu van|goi y|ke hoach|lam sao|cach |huong dan|nhu the nao|\b(?:nhap|them|sua|xoa|quet)\b/.test(q)) return false;
  const hasFinance = /thu chi|chi tieu|chi bao nhieu|tong chi|tong thu|thu nhap|so du|ngan sach|tai chinh|giao dich/.test(q);
  const hasPeriod = /thang truoc|thang sau|nam ngoai|\b(?:thang|t)\s*(?:1[0-2]|0?[1-9])\b|\b(?:19|20)\d{2}\b|toan bo|tat ca|toan thoi gian|lich su|cac nam/.test(q);
  return hasFinance && hasPeriod;
}

function resolvePeriodFollowUp(question, priorTopic) {
  const match = /^(?:vay |the )?(?:con )?(hom nay|hom qua|mai|ngay mai|ngay kia|tuan nay|tuan sau|tuan truoc|thang nay|thang truoc)(?: thi sao)?[?!. ]*$/.exec(normalize(question.trim()));
  if (!match) return question;
  if (!['lichHoc', 'deadline', 'taiChinh'].includes(priorTopic)) return question;
  const period = match[1];
  const label = { lichHoc: 'Lịch học', deadline: 'Deadline', taiChinh: 'Thu chi' }[priorTopic];
  if (period.startsWith('thang') && priorTopic !== 'taiChinh') return question;
  return label + ' của tôi ' + period;
}

function topicsFor(question) {
  const topics = timChuDe(question);
  return topics.length ? topics : (isFinancePeriodQuery(question) ? ['taiChinh'] : []);
}

async function answerPeriod(userId, topics, period, question) {
  const others = topics.filter(topic => topic !== 'deadline');
  const data = others.length ? await layDuLieuSinhVien(userId, others) : { capNhatLuc: new Date().toISOString() };
  return { nguon: 'du_lieu', chuDe: topics.length === 1 ? topics[0] : null, traLoi: traLoiDuLieu({ ...data, deadline: { period } }, question), capNhatLuc: data.capNhatLuc };
}

async function financePeriodAnswer(userId, topics, question) {
  if (topics.length !== 1 || topics[0] !== 'taiChinh' || !/hom nay|hom qua|\bmai\b|ngay kia|tuan (?:nay|sau|toi|truoc)/.test(normalize(question))) return null;
  const answer = await layThuChiTheoKy(userId, question);
  return answer && { nguon: 'du_lieu', chuDe: 'taiChinh', traLoi: answer, capNhatLuc: new Date().toISOString() };
}

function parseDocScope(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const idTaiLieu = raw.idTaiLieu !== undefined && raw.idTaiLieu !== null ? String(raw.idTaiLieu).trim().slice(0, 64) : '';
  const phamVi = raw.phamVi === 'tat_ca' ? 'tat_ca' : 'tai_lieu';
  const trang = Number.isInteger(Number(raw.trang)) && Number(raw.trang) > 0 ? Number(raw.trang) : 0;
  const doan = Number.isInteger(Number(raw.doan)) && Number(raw.doan) > 0 ? Number(raw.doan) : 0;
  if (!idTaiLieu) return null;
  return { idTaiLieu, phamVi, trang, doan };
}

function parsePriorSources(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && item.idTaiLieu !== undefined && Number.isInteger(Number(item.doan)) && Number(item.doan) > 0)
    .slice(0, 4)
    .map((item) => ({ idTaiLieu: String(item.idTaiLieu).slice(0, 64), doan: Number(item.doan) }));
}

function trangThaiChatbot(req, res) {
  const { sanSang, model } = cauHinhAI();
  res.set('Cache-Control', 'no-store');
  return res.json({ aiSanSang: sanSang, model, duLieuSanSang: true, ragSanSang: true, agentSanSang: true, coCheRag: 'hybrid-bm25-vector-64d-verified' });
}

async function guiTinNhan(req, res) {
  res.set('Cache-Control', 'no-store');
  const {
    tinNhan: input,
    lichSu = [],
    cheDo = 'du_lieu',
    dongYGuiAI,
    dungDuLieuCaNhan = false,
    dungAI = false,
    nguCanhTaiLieu = null,
    lichSuTaiLieu = [],
    nguonTruoc = [],
  } = req.body || {};
  let tinNhan = input;
  const rawDungAI = req.body?.dungAI;

  if (typeof tinNhan !== 'string' || !tinNhan.trim() || tinNhan.length > CHATBOT.MAX_MESSAGE_LENGTH) return res.status(400).json({ message: 'Nhập câu hỏi từ 1 đến 2000 ký tự.' });
  if (!['auto', 'du_lieu', 'ai', 'tai_lieu'].includes(cheDo) || typeof dungDuLieuCaNhan !== 'boolean') return res.status(400).json({ message: 'Chế độ trò chuyện không hợp lệ.' });
  if (!Array.isArray(lichSu) || lichSu.length > CHATBOT.MAX_HISTORY_LENGTH || lichSu.some(t => !t || !['user', 'bot'].includes(t.vaiTro) || typeof t.noiDung !== 'string' || !t.noiDung.trim() || t.noiDung.length > CHATBOT.MAX_MESSAGE_LENGTH) || lichSu.reduce((n, t) => n + t.noiDung.length, 0) > CHATBOT.MAX_HISTORY_CHARACTERS) return res.status(400).json({ message: 'Lịch sử trò chuyện quá dài hoặc không hợp lệ. Hãy bắt đầu cuộc trò chuyện mới.' });

  const docScope = parseDocScope(nguCanhTaiLieu);
  const priorSources = parsePriorSources(nguonTruoc);
  const ragOpts = {
    nguCanhTaiLieu: docScope,
    lichSuTaiLieu: Array.isArray(lichSuTaiLieu) ? lichSuTaiLieu : [],
    nguonTruoc: priorSources,
  };

  try {
    if (cheDo === 'auto') {
      if (!docScope && !/tai lieu|van ban|giao trinh/.test(normalize(tinNhan))) {
        const guideAnswer = answerLifeHubHelp(normalize(tinNhan));
        if (guideAnswer) return res.json(guideAnswer);
      }
      if (isActionCommandIntent(tinNhan)) {
        const proposal = await proposeAgentAction({
          tinNhan: tinNhan.trim(),
          dungAI: dungAI === true,
          dongYGuiAI: dongYGuiAI === true,
        });
        if (proposal) return res.json(proposal);
      }

      const scopedDocActive = Boolean(docScope?.idTaiLieu && docScope.phamVi !== 'tat_ca');
      tinNhan = resolvePeriodFollowUp(tinNhan, req.body.chuDeTruoc);
      const q = normalize(tinNhan);
      const refersToDocument = /\b(?:tai lieu|van ban|doan (?:nay|tren|van)|trong bai|theo bai|giao trinh|trang \d+)\b/.test(q);
      const ownContext = /\b(?:toi|minh|cua em|hom nay|hom qua|mai|tuan nay|tuan sau|thang nay)\b/.test(q);
      if (!refersToDocument && (!scopedDocActive || ownContext)) {
        const topics = topicsFor(tinNhan);
        if (topics.length) {
          if (topics.includes('deadline')) {
            const period = await layDeadlineTheoKy(req.user.id, tinNhan.trim());
            if (period) return res.json(await answerPeriod(req.user.id, topics, period, tinNhan));
          }
          const financeAnswer = await financePeriodAnswer(req.user.id, topics, tinNhan);
          if (financeAnswer) return res.json(financeAnswer);
          const useAI = dungAI === true && dongYGuiAI === true && dungDuLieuCaNhan === true && cauHinhAI().sanSang;
          const data = useAI ? await layDuLieuSinhVien(req.user.id) : await layDuLieuSinhVien(req.user.id, topics);
          if (useAI) {
            try {
              const answer = await hoiGemini({ tinNhan: tinNhan.trim(), lichSu, duLieu: data });
              return res.json({ ...answer, nguon: 'ai', chuDe: topics.length === 1 ? topics[0] : null, coDuLieuCaNhan: true, capNhatLuc: data.capNhatLuc });
            } catch (error) {
              if (typeof error.code !== 'string' || !error.code.startsWith('CHATBOT_')) throw error;
              // Known facts remain available if the provider is slow or quota is exhausted.
              const selected = { ...data, hocTap: topics.includes('hocTap') ? data.hocTap : undefined, deadline: topics.includes('deadline') ? data.deadline : undefined, taiChinh: topics.includes('taiChinh') ? data.taiChinh : undefined, lichHoc: topics.includes('lichHoc') ? data.lichHoc : undefined };
              return res.json({ nguon: 'du_lieu', chuDe: topics.length === 1 ? topics[0] : null, traLoi: traLoiDuLieu(selected, tinNhan) + '\nAI tạm không phản hồi; đây là kết quả tra cứu trực tiếp.', capNhatLuc: data.capNhatLuc });
            }
          }
          return res.json({ nguon: 'du_lieu', chuDe: topics.length === 1 ? topics[0] : null, traLoi: traLoiDuLieu(data, tinNhan), capNhatLuc: data.capNhatLuc });
        }
      }

      const document = await answerDocumentQuestion(req.user.id, tinNhan.trim(), { ...ragOpts, dungAI: false, dongYGuiAI: false });
      if (document.thamKhao?.length) {
        if (dungAI === true && dongYGuiAI === true && cauHinhAI().sanSang) {
          const ragAnswer = await answerDocumentQuestion(req.user.id, tinNhan.trim(), { ...ragOpts, dungAI: true, dongYGuiAI: true });
          // Never fall back silently to general AI when document excerpts exist (prevents hallucinated citations).
          return res.json(ragAnswer);
        }
        return res.json(document);
      }

      if (scopedDocActive) {
        return res.json({
          ...document,
          canXacNhanKienThucChung: cauHinhAI().sanSang && rawDungAI !== false && dongYGuiAI === true,
          coTheMoRongThuVien: true,
        });
      }

      const clarification = suggestClarification(tinNhan.trim());
      if (clarification) return res.json(clarification);
      if (!cauHinhAI().sanSang || rawDungAI === false || dongYGuiAI !== true) return res.json({ nguon: 'tai_lieu', traLoi: document.traLoi + (cauHinhAI().sanSang ? ' Nếu muốn nhận gợi ý từ AI, bạn có thể bật trong Tùy chọn trợ lý.' : ' Hiện tư vấn AI chưa được bật; tra cứu dữ liệu và tài liệu vẫn dùng được.'), thamKhao: [] });
      const data = dungDuLieuCaNhan ? await layDuLieuSinhVien(req.user.id) : null;
      const answer = await hoiGemini({ tinNhan: tinNhan.trim(), lichSu, duLieu: data });
      return res.json({ ...answer, nguon: 'ai', coDuLieuCaNhan: dungDuLieuCaNhan, capNhatLuc: data?.capNhatLuc });
    }
    if (cheDo === 'tai_lieu') return res.json(await answerDocumentQuestion(req.user.id, tinNhan.trim(), { ...ragOpts, dungAI, dongYGuiAI }));
    if (cheDo === 'du_lieu') {
      const topics = topicsFor(tinNhan);
      if (topics.includes('deadline')) {
        const period = await layDeadlineTheoKy(req.user.id, tinNhan.trim());
        if (period) return res.json(await answerPeriod(req.user.id, topics, period, tinNhan));
      }
      const financeAnswer = await financePeriodAnswer(req.user.id, topics, tinNhan);
      if (financeAnswer) return res.json(financeAnswer);
      if (!topics.length) return res.json({ nguon: 'du_lieu', traLoi: 'Mình tra cứu được GPA, deadline quá hạn và 7 ngày tới, thu/chi (tháng này, các tháng trước, từng năm và toàn bộ thời gian), lịch học hôm qua, hôm nay, ngày mai và tuần trước/này/sau. Để tư vấn hoặc lập kế hoạch, bật AI trong Tùy chọn trợ lý.' });
      const data = await layDuLieuSinhVien(req.user.id, topics);
      return res.json({ nguon: 'du_lieu', chuDe: topics.length === 1 ? topics[0] : null, traLoi: traLoiDuLieu(data, tinNhan), capNhatLuc: data.capNhatLuc });
    }
    if (dongYGuiAI !== true) return res.status(400).json({ code: 'CHATBOT_CONSENT', message: 'Vui lòng đồng ý gửi câu hỏi đến Google trước khi dùng AI.' });
    if (!cauHinhAI().sanSang) return res.status(503).json({ code: 'CHATBOT_NOT_CONFIGURED', message: 'Phần tư vấn AI chưa được bật. Bạn vẫn có thể chọn Xem dữ liệu để tra cứu.' });
    const data = dungDuLieuCaNhan ? await layDuLieuSinhVien(req.user.id) : null;
    const answer = await hoiGemini({ tinNhan: tinNhan.trim(), lichSu, duLieu: data });
    return res.json({ ...answer, nguon: 'ai', coDuLieuCaNhan: dungDuLieuCaNhan, capNhatLuc: data?.capNhatLuc, kienThucChung: true });
  } catch (error) {
    if (['auto', 'tai_lieu'].includes(cheDo) && error.statusCode) return res.status(error.statusCode).json({ code: error.code || 'CHATBOT_DOCUMENT', message: error.message });
    if (typeof error.code === 'string' && error.code.startsWith('CHATBOT_')) return res.status(error.statusCode).json({ code: error.code, message: error.message });
    return res.status(503).json({ code: 'CHATBOT_DATA', message: 'Chưa đọc được dữ liệu của bạn. Hãy thử lại sau; mình chưa gửi câu hỏi đến AI.' });
  }
}

module.exports = { guiTinNhan, trangThaiChatbot };
