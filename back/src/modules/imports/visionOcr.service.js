const dns = require('node:dns');
const { FINANCE, THOIKHOABIEU, ACADEMIC } = require('../../constants');
const { cauHinhAI } = require('../chatbot/gemini.service');

const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
const VISION_TIMEOUT_MS = 20000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const RECEIPT_AMOUNT_WARNING = 'Chưa xác định chắc số tiền tổng. Hãy kiểm tra và nhập lại số tiền.';
const RECEIPT_DATE_WARNING = 'Chưa xác định chắc ngày giao dịch. Hãy chọn lại ngày.';

function visionError(statusCode, code, message) {
  return Object.assign(new Error(message), { statusCode, code });
}

function cleanText(value, maxLength = 200) {
  return String(value ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function validDateString(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  if (!match) return '';
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() + 1 !== Number(m) || date.getUTCDate() !== Number(d)) {
    return '';
  }
  return `${y}-${m}-${d}`;
}

function validClock(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || '').trim());
  return match ? `${match[1]}:${match[2]}` : '';
}

function parseVisionInput(body = {}) {
  const { kind, imageBase64, mimeType = 'image/jpeg', dongYGuiAI } = body || {};
  if (!['receipt', 'timetable', 'transcript'].includes(kind)) {
    throw visionError(400, 'OCR_AI_KIND', 'Loại ảnh quét AI chỉ hỗ trợ receipt hoặc timetable hoặc transcript.');
  }
  if (dongYGuiAI !== true) {
    throw visionError(400, 'OCR_AI_CONSENT', 'Cần xác nhận đồng ý gửi ảnh đến Google AI trước khi quét.');
  }
  let normalizedMime = String(mimeType || '').toLowerCase().trim();
  let rawBase64 = String(imageBase64 || '').trim();
  const dataUrl = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i.exec(rawBase64);
  if (dataUrl) {
    normalizedMime = dataUrl[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : dataUrl[1].toLowerCase();
    rawBase64 = dataUrl[2].trim();
  }
  if (normalizedMime === 'image/jpg') normalizedMime = 'image/jpeg';
  if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
    throw visionError(400, 'OCR_AI_MIME', 'Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.');
  }
  if (!rawBase64 || rawBase64.length > 3_800_000 || !/^[A-Za-z0-9+/=]+$/.test(rawBase64)) {
    throw visionError(400, 'OCR_AI_IMAGE', 'Dữ liệu ảnh không hợp lệ hoặc quá dung lượng cho phép.');
  }
  const buffer = Buffer.from(rawBase64, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    throw visionError(400, 'OCR_AI_IMAGE_SIZE', 'Ảnh gửi AI tối đa 2.5 MB.');
  }
  return { kind, mimeType: normalizedMime, base64Data: rawBase64 };
}

function normalizeReceiptAi(raw, model) {
  const loai = raw?.loai === 'thu' ? 'thu' : 'chi';
  const allowedCategories = loai === 'thu' ? FINANCE.DANH_MUC_THU : FINANCE.DANH_MUC_CHI;
  const danhMuc = allowedCategories.includes(raw?.danhMuc) ? raw.danhMuc : 'khac';
  const numericAmount = Math.round(Number(raw?.soTien));
  const soTien = Number.isSafeInteger(numericAmount) && numericAmount > 0 && numericAmount <= 1_000_000_000
    ? String(numericAmount)
    : '';
  const ngayGiaoDich = validDateString(raw?.ngayGiaoDich);
  const moTa = cleanText(raw?.moTa, 200) || 'Hóa đơn';
  const warnings = [];
  if (!soTien) warnings.push(RECEIPT_AMOUNT_WARNING);
  if (!ngayGiaoDich) warnings.push(RECEIPT_DATE_WARNING);
  return {
    loai,
    danhMuc,
    soTien,
    ngayGiaoDich,
    moTa,
    warnings,
    text: cleanText(raw?.ghiChu, 500),
    nguon: 'ai_vision',
    model,
  };
}

function normalizeTimetableAi(raw, model) {
  const rawRows = Array.isArray(raw?.rows) ? raw.rows : [];
  const rows = [];
  for (const item of rawRows.slice(0, 100)) {
    const tenMon = cleanText(item?.tenMon, THOIKHOABIEU.MAX_TEN_MON_LENGTH);
    const thu = Number(item?.thu);
    const gioBatDau = validClock(item?.gioBatDau);
    const gioKetThuc = validClock(item?.gioKetThuc);
    if (!tenMon || !Number.isInteger(thu) || thu < THOIKHOABIEU.THU_MIN || thu > THOIKHOABIEU.THU_MAX) continue;
    if (!gioBatDau || !gioKetThuc || gioKetThuc <= gioBatDau) continue;
    rows.push({
      tenMon,
      thu,
      gioBatDau,
      gioKetThuc,
      phongHoc: cleanText(item?.phongHoc, THOIKHOABIEU.MAX_PHONG_HOC_LENGTH),
      giangVien: cleanText(item?.giangVien, THOIKHOABIEU.MAX_GIANG_VIEN_LENGTH),
    });
  }
  return { rows, nguon: 'ai_vision', model };
}

function normalizeTranscriptAi(raw, model) {
  const rawRows = Array.isArray(raw?.rows) ? raw.rows : [];
  const rows = [];
  for (const item of rawRows.slice(0, 120)) {
    const ten = cleanText(item?.tenMon, 100);
    if (!ten) continue;
    const rawCredits = Number(item?.tinChi);
    const hasCredits = Number.isInteger(rawCredits) && rawCredits >= ACADEMIC.MIN_TIN_CHI_MON && rawCredits <= ACADEMIC.MAX_TIN_CHI_MON;
    const tinChi = hasCredits ? rawCredits : 3;
    const hocKy = cleanText(item?.hocKy, 100);

    const rawSummary = item?.tongKet && typeof item.tongKet === 'object' ? item.tongKet : null;
    const parseOptNum = (v, max) => {
      if (v === null || v === undefined || String(v).trim() === '') return null;
      const rawValue = cleanText(v, 40).replace(',', '.');
      const n = Number(rawValue);
      return Number.isFinite(n) && n >= 0 && n <= max ? n : rawValue;
    };
    const cleanLetter = (v) => {
      const s = cleanText(v, 4).toUpperCase();
      return s || null;
    };
    let tongKetDiem10 = rawSummary ? parseOptNum(rawSummary.diem10, 10) : null;
    let tongKetDiem4 = rawSummary ? parseOptNum(rawSummary.diem4, 4) : null;
    let tongKetDiemChu = rawSummary ? cleanLetter(rawSummary.diemChu) : null;
    const isSummaryLabel = (label) => /^(tong ket|diem tong ket|tong|tk|final|overall|ket qua)$/i.test(
      String(label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').trim()
    );
    // Some OCR models put an official final grade under `diems`; accept only a
    // clearly labelled final column. Fill only axes missing from `tongKet`.
    const finalRows = (Array.isArray(item?.diems) ? item.diems : []).filter((grade) => isSummaryLabel(grade?.loaiDanhGia));
    for (const grade of finalRows) {
      const rawValue = grade?.rawValue ?? grade?.diem;
      const inputScale = ['10', '4', 'letter'].includes(String(grade?.scale || grade?.inputScale))
        ? String(grade.scale || grade.inputScale)
        : typeof rawValue === 'string' && /^[A-Za-z][+-]?$/.test(rawValue.trim()) ? 'letter' : '10';
      if (inputScale === '10' && tongKetDiem10 === null) tongKetDiem10 = parseOptNum(rawValue, 10);
      if (inputScale === '4' && tongKetDiem4 === null) tongKetDiem4 = parseOptNum(rawValue, 4);
      if (inputScale === 'letter' && tongKetDiemChu === null) tongKetDiemChu = cleanLetter(rawValue);
    }

    rows.push({
      ten,
      tinChi,
      tinChiMacDinh: !hasCredits,
      hocKy,
      mode: 'tong_ket',
      tongKetDiem10,
      tongKetDiem4,
      tongKetDiemChu,
      diems: [],
    });
  }
  return { rows, nguon: 'ai_vision', model };
}

function buildVisionRequest(kind) {
  if (kind === 'transcript') {
    return {
      prompt: [
        'Hãy đọc ảnh bảng điểm chính thức và trích xuất tên môn, tín chỉ, học kỳ, và điểm tổng kết cuối cùng của từng môn thành JSON.',
        'Quy tắc:',
        '- tenMon: Tên môn học tiếng Việt chính xác (bỏ mã học phần thừa nếu có).',
        '- tinChi: Số tín chỉ (số nguyên 1..20; nếu ảnh không ghi cột tín chỉ thì trả 0).',
        '- hocKy: Tên học kỳ nếu có trên bảng (ví dụ "HK1 2025-2026"), không thấy thì trả chuỗi rỗng "".',
        '- tongKet: Chỉ điểm tổng kết chính thức cuối cùng của môn (không lấy chuyên cần, giữa kỳ, cuối kỳ, điểm thành phần hay điểm dự đoán). Trả null cho mỗi thang không có trên ảnh; không suy diễn thang điểm khác:',
        '  + diem10: Điểm hệ 10 (0..10) hoặc null.',
        '  + diem4: Điểm hệ 4 (0..4) hoặc null.',
        '  + diemChu: Một trong A+, A, B+, B, C+, C, D+, D, F hoặc null.',
        '- diems: luôn trả mảng rỗng []; tuyệt đối không trích điểm thành phần hoặc tỷ lệ phần trăm.',
      ].join('\n'),
      schema: {
        type: 'OBJECT',
        required: ['rows'],
        properties: {
          rows: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: ['tenMon', 'tinChi', 'hocKy', 'diems'],
              properties: {
                tenMon: { type: 'STRING' },
                tinChi: { type: 'INTEGER' },
                hocKy: { type: 'STRING' },
                tongKet: {
                  type: 'OBJECT',
                  properties: {
                    diem10: { type: 'NUMBER', nullable: true },
                    diem4: { type: 'NUMBER', nullable: true },
                    diemChu: { type: 'STRING', nullable: true },
                    tichLuy: { type: 'BOOLEAN', nullable: true },
                  },
                },
                diems: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    required: ['loaiDanhGia', 'diem', 'scale', 'trongSo'],
                    properties: {
                      loaiDanhGia: { type: 'STRING' },
                      diem: { type: 'STRING' },
                      scale: { type: 'STRING' },
                      trongSo: { type: 'NUMBER' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    };
  }
  if (kind === 'receipt') {
    return {
      prompt: [
        'Hãy đọc ảnh hóa đơn / biên lai tiếng Việt (hoặc song ngữ) này và trích xuất đúng thông tin giao dịch.',
        'Quy tắc:',
        '- soTien: tổng tiền thanh toán cuối cùng tính bằng VND (chỉ trả số nguyên, ví dụ 3976000 hoặc 54000; bỏ dấu chấm/phẩy ngăn cách nghìn; nếu là ngoại tệ USD/EUR không ghi rõ VND hoặc không chắc chắn thì trả 0).',
        '- ngayGiaoDich: ngày giao dịch theo định dạng YYYY-MM-DD (nếu năm viết tắt 2 số như 11.02.16 thì hiểu là 2016-02-11; nếu không chắc thì trả chuỗi rỗng "").',
        '- loai: "chi" hoặc "thu" (thông thường hóa đơn mua hàng là "chi").',
        `- danhMuc: chọn 1 trong ${FINANCE.DANH_MUC_CHI.join(', ')} nếu chi, hoặc ${FINANCE.DANH_MUC_THU.join(', ')} nếu thu.`,
        '- moTa: tên cửa hàng/quán hoặc nội dung ngắn gọn nhất (tối đa 80 ký tự).',
        '- ghiChu: tóm tắt ngắn các món chính nếu có.',
      ].join('\n'),
      schema: {
        type: 'OBJECT',
        required: ['loai', 'danhMuc', 'soTien', 'ngayGiaoDich', 'moTa'],
        properties: {
          loai: { type: 'STRING' },
          danhMuc: { type: 'STRING' },
          soTien: { type: 'INTEGER' },
          ngayGiaoDich: { type: 'STRING' },
          moTa: { type: 'STRING' },
          ghiChu: { type: 'STRING' },
        },
      },
    };
  }
  return {
    prompt: [
      'Hãy đọc ảnh thời khóa biểu / lịch học đại học này và trích xuất danh sách các buổi học thành JSON.',
      'Quy tắc:',
      '- thu: số nguyên từ 2 đến 8 (2=Thứ 2, 3=Thứ 3, ..., 7=Thứ 7, 8=Chủ nhật).',
      '- gioBatDau, gioKetThuc: định dạng 24h HH:mm (ví dụ "07:00", "13:00", "17:15"). Nếu ảnh chỉ ghi Tiết mà có khung giờ chuẩn thì quy đổi; nếu thấy rõ giờ bắt đầu/kết thúc hãy dùng đúng giờ trong ảnh.',
      '- tenMon: tên môn học tiếng Việt đầy đủ chính xác dấu (không gộp mã lớp hay ghi chú tạm ngưng vào tên môn).',
      '- phongHoc: mã phòng và mô tả ngắn nếu có (ví dụ "I7-03 (học đường)", "B2-04 (Phòng máy)").',
      '- giangVien: học hàm/học vị + họ tên giảng viên đầy đủ (ví dụ "ThS. Trương Thanh Thảo").',
    ].join('\n'),
    schema: {
      type: 'OBJECT',
      required: ['rows'],
      properties: {
        rows: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            required: ['tenMon', 'thu', 'gioBatDau', 'gioKetThuc', 'phongHoc', 'giangVien'],
            properties: {
              tenMon: { type: 'STRING' },
              thu: { type: 'INTEGER' },
              gioBatDau: { type: 'STRING' },
              gioKetThuc: { type: 'STRING' },
              phongHoc: { type: 'STRING' },
              giangVien: { type: 'STRING' },
            },
          },
        },
      },
    },
  };
}

async function extractWithVisionAI(body, deps = {}) {
  const config = (deps.getAiConfig || cauHinhAI)();
  if (!config.sanSang) {
    throw visionError(503, 'OCR_AI_NOT_CONFIGURED', 'Quét ảnh bằng AI Vision chưa được bật trên máy chủ. Hệ thống vẫn hỗ trợ quét trực tiếp trên thiết bị.');
  }
  const { kind, mimeType, base64Data } = parseVisionInput(body);
  const { prompt, schema } = buildVisionRequest(kind);
  const generationConfig = {
    temperature: 0.1,
    maxOutputTokens: kind === 'receipt' ? 500 : 3072,
    responseMimeType: 'application/json',
    responseSchema: schema,
  };
  if (config.model === 'gemini-3.5-flash-lite') {
    generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL', includeThoughts: false };
  }

  try {
    dns.setDefaultResultOrder('ipv4first');
    const fetchImpl = deps.fetchImpl || fetch;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`;
    const payload = JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { mimeType, data: base64Data } },
        ],
      }],
      generationConfig,
    });

    let response;
    for (let attempt = 0; attempt < 2; attempt++) {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(VISION_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.key },
        body: payload,
      });
      if (response.status !== 503 || attempt === 1) break;
      await new Promise((r) => setTimeout(r, 700));
    }

    if (!response.ok) {
      if (response.status === 429) throw visionError(429, 'OCR_AI_QUOTA', 'AI Vision đang hết hạn mức hoặc quá tải. Bạn vui lòng thử lại sau hoặc chỉnh tay.');
      if ([400, 401, 403, 404].includes(response.status)) throw visionError(503, 'OCR_AI_CONFIGURATION', 'Chưa gọi được AI Vision. Cần kiểm tra khóa Gemini API trên máy chủ.');
      throw visionError(502, 'OCR_AI_PROVIDER', 'Dịch vụ AI Vision đang bận. Bạn hãy thử lại sau.');
    }

    const data = await response.json();
    const candidate = data?.candidates?.[0];
    const textPart = candidate?.content?.parts?.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('').trim();
    if (data?.promptFeedback?.blockReason || !textPart) {
      throw visionError(422, 'OCR_AI_NO_ANSWER', 'AI Vision chưa trích xuất được nội dung từ ảnh này. Thử chụp rõ nét hơn.');
    }
    let parsed;
    try {
      parsed = JSON.parse(textPart);
    } catch {
      throw visionError(422, 'OCR_AI_INVALID_JSON', 'Phản hồi AI không đúng định dạng dữ liệu. Hãy thử quét lại.');
    }
    return kind === 'receipt'
      ? normalizeReceiptAi(parsed, config.model)
      : kind === 'transcript'
        ? normalizeTranscriptAi(parsed, config.model)
        : normalizeTimetableAi(parsed, config.model);
  } catch (error) {
    if (typeof error.code === 'string' && error.code.startsWith('OCR_AI_')) throw error;
    if (['TimeoutError', 'AbortError'].includes(error.name)) {
      throw visionError(504, 'OCR_AI_TIMEOUT', 'AI Vision phản hồi quá lâu. Bạn hãy thử lại hoặc dùng ảnh dung lượng nhỏ hơn.');
    }
    throw visionError(502, 'OCR_AI_PROVIDER', 'Chưa kết nối được dịch vụ AI Vision. Hãy thử lại sau.');
  }
}

module.exports = {
  parseVisionInput,
  normalizeReceiptAi,
  normalizeTimetableAi,
  normalizeTranscriptAi,
  extractWithVisionAI,
};
