const ERROR_MESSAGES = {
  'not-allowed': 'Bạn chưa cấp quyền micro cho trình duyệt.',
  'service-not-allowed': 'Dịch vụ nhận diện giọng nói đang bị chặn trên trình duyệt này.',
  'no-speech': 'Chưa nghe thấy giọng nói. Hãy thử nói lại gần micro hơn.',
  'audio-capture': 'Không tìm thấy micro hoạt động trên thiết bị.',
  network: 'Không kết nối được dịch vụ nhận diện giọng nói của trình duyệt.',
  aborted: '',
};

export function isSpeechRecognitionSupported(win = typeof window !== 'undefined' ? window : null) {
  return Boolean(win && (win.SpeechRecognition || win.webkitSpeechRecognition));
}

export function mapSpeechError(code) {
  if (!code) return 'Chưa nhận diện được giọng nói. Hãy thử lại.';
  if (Object.hasOwn(ERROR_MESSAGES, code)) return ERROR_MESSAGES[code];
  return 'Chưa nhận diện được giọng nói. Hãy thử lại.';
}

export function mergeVoiceTranscript(existingDraft = '', transcript = '') {
  const base = String(existingDraft || '').trim();
  const spoken = String(transcript || '').trim();
  if (!spoken) return base;
  if (!base) return spoken;
  return `${base} ${spoken}`;
}

// Correct only the microphone's words. A typed prefix can supply context, but never changes.
const MISHEARD_DEADLINE = /(?<![\p{L}\p{N}_])(?:dis[\s-]*like|dead[\s-]+line|đ[ée]t[\s-]+(?:lai[n]?|line))(?![\p{L}\p{N}_])/giu;

function correctSpokenDeadline(text, prefix, alternatives) {
  const corrected = text.replace(MISHEARD_DEADLINE, 'deadline');
  if (corrected === text) return text;
  const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd').replace(/[^a-z0-9]+/g, ' ').trim();
  const q = fold(mergeVoiceTranscript(prefix, corrected));
  if (/\b(?:video|youtube|tiktok|bai dang|bai hat|bo phim|binh luan|luot|nut|bam|like|nghia la|dich tu|tieng anh|khong thich)\b/.test(q)) return text;
  const taskContext = q === 'deadline' ||
    /\b(?:hom nay|hom qua|ngay kia|mai|tuan|thang|qua han|sap toi|den han|can nop|nop bai|bai tap|cong viec|khan cap|uu tien|chua xong|hoan thanh)\b/.test(q) ||
    /\b(?:tao|them|dat|xem|kiem tra|nhac|con|co|cac|may|liet ke) (?:cac |nhung |mot |\d+ )?deadline\b|\bdeadline (?:gi|nao|cua|mon|gan nhat|khi nao|bao gio|hom|thu)\b/.test(q);
  // An alternative may resolve ambiguity, but must agree on every other word.
  const matchesAlternative = alternatives.some(alt => fold(alt) === fold(corrected));
  return taskContext || matchesAlternative ? corrected : text;
}

export function createVoiceSession({
  lang = 'vi-VN',
  prefix = '',
  onInterim = null,
  onFinal = null,
  onError = null,
  onEnd = null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  const SpeechCtor = win?.SpeechRecognition || win?.webkitSpeechRecognition;
  if (!SpeechCtor) {
    onError?.('Trình duyệt hiện tại chưa hỗ trợ nhập liệu giọng nói.');
    onEnd?.();
    return { start() {}, stop() {}, abort() {} };
  }

  const recognition = new SpeechCtor();
  recognition.lang = lang;
  recognition.interimResults = true;
  recognition.continuous = false;
  const vietnamese = /^vi(?:-|$)/i.test(lang);
  recognition.maxAlternatives = vietnamese ? 3 : 1;

  let ended = false;
  let finalEmitted = false;
  let aborted = false;

  function finish() {
    if (ended) return;
    ended = true;
    onEnd?.();
  }

  recognition.onresult = (event) => {
    if (aborted) return;
    const results = event?.results;
    if (!results) return;

    const parts = [];
    let isFinal = true;
    for (let i = 0; i < results.length; i++) {
      const item = results[i];
      const text = item?.[0]?.transcript?.trim();
      if (!text) continue;
      parts.push(text);
      if (!item.isFinal) isFinal = false;
    }

    const text = parts.join(' ');
    if (!text) return;
    const alternatives = results.length === 1
      ? Array.from(results[0] || []).slice(1).map(alt => alt?.transcript || '') : [];
    const preview = vietnamese ? correctSpokenDeadline(text, prefix, alternatives) : text;
    onInterim?.(preview);
    if (isFinal && !finalEmitted) {
      finalEmitted = true;
      onFinal?.(preview);
    }
  };

  recognition.onerror = (event) => {
    const code = event?.error;
    if (!aborted && code !== 'aborted') {
      const msg = mapSpeechError(code);
      if (msg) onError?.(msg);
    }
    finish();
  };

  recognition.onend = () => {
    finish();
  };

  return {
    start() {
      try {
        recognition.start();
      } catch {
        onError?.('Không thể khởi động micro lúc này.');
        finish();
      }
    },
    stop() {
      try {
        recognition.stop();
      } catch {
        finish();
      }
    },
    abort() {
      aborted = true;
      try {
        recognition.abort();
      } catch {
        // Ignore abort errors during cleanup.
      }
      finish();
    },
  };
}
