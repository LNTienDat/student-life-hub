// Only completed AI exchanges from this conversation are sent to Google for general chat.
// Any consent narrowing advances `minEpoch`; turns carrying personal data or predating the cutoff are excluded.
export function chatbotHistory(messages, { allowPersonalData = false, minEpoch = 0 } = {}) {
  const paired = [];
  for (let i = 0; i < messages.length - 1; i++) {
    const user = messages[i], bot = messages[i + 1];
    if (user?.vaiTro === 'user' && ['ai', 'auto'].includes(user.cheDo) && bot?.vaiTro === 'bot' && bot.nguon === 'ai') {
      const pairEpoch = Math.min(
        Number.isInteger(user.privacyEpoch) ? user.privacyEpoch : -1,
        Number.isInteger(bot.privacyEpoch) ? bot.privacyEpoch : -1,
      );
      const hasPersonalData = bot.coDuLieuCaNhan === true || user.dungDuLieuCaNhan === true;
      paired.push({ user, bot, pairEpoch, hasPersonalData });
      i++;
    }
  }

  // Start after the latest personal turn whenever personal-data sharing is currently off,
  // and also skip later turns from that same consent epoch because they may echo or reason over it.
  let startIdx = 0;
  let cutEpoch = null;
  if (!allowPersonalData) {
    for (let i = paired.length - 1; i >= 0; i--) {
      if (paired[i].hasPersonalData) {
        startIdx = i + 1;
        if (paired[i].pairEpoch >= 0) cutEpoch = paired[i].pairEpoch;
        break;
      }
    }
  }

  const turns = [];
  for (let i = startIdx; i < paired.length; i++) {
    const { user, bot, pairEpoch } = paired[i];
    if (minEpoch > 0 && pairEpoch < minEpoch) continue;
    if (cutEpoch !== null && pairEpoch >= 0 && pairEpoch <= cutEpoch) continue;
    turns.push(
      { vaiTro: 'user', noiDung: user.noiDung },
      { vaiTro: 'bot', noiDung: bot.noiDung.slice(0, 2000) },
    );
  }

  while (turns.length > 6 || turns.reduce((sum, t) => sum + t.noiDung.length, 0) > 8000) turns.splice(0, 2);
  return turns;
}

/**
 * Extract recent document Q&A turns and last verified sources for conversational RAG follow-ups.
 * When scoped to a specific document (`phamVi !== 'tat_ca'`), excludes turns from other documents.
 */
export function ragSessionContext(messages, docContext = null, { allowPersonalData = false, minEpoch = 0 } = {}) {
  const scopedDocId = docContext?.id && docContext?.phamVi !== 'tat_ca' ? String(docContext.id) : null;
  const turns = [];
  let latestSources = [];

  for (let i = 0; i < messages.length - 1; i++) {
    const user = messages[i], bot = messages[i + 1];
    if (user?.vaiTro !== 'user' || bot?.vaiTro !== 'bot') continue;
    if (!['rag', 'tai_lieu'].includes(bot.nguon)) continue;

    const pairEpoch = Math.min(
      Number.isInteger(user.privacyEpoch) ? user.privacyEpoch : -1,
      Number.isInteger(bot.privacyEpoch) ? bot.privacyEpoch : -1,
    );
    if (minEpoch > 0 && pairEpoch < minEpoch) {
      i++;
      continue;
    }
    if (!allowPersonalData && (bot.coDuLieuCaNhan === true || user.dungDuLieuCaNhan === true)) {
      turns.length = 0;
      latestSources = [];
      i++;
      continue;
    }

    if (scopedDocId) {
      const userDoc = user.docId != null ? String(user.docId) : null;
      const matchingSrc = Array.isArray(bot.thamKhao) && bot.thamKhao.some((s) => String(s.idTaiLieu) === scopedDocId);
      if (userDoc !== scopedDocId && !matchingSrc) continue;
    }

    turns.push(
      { vaiTro: 'user', noiDung: String(user.noiDung || '').slice(0, 800) },
      { vaiTro: 'bot', noiDung: String(bot.noiDung || '').slice(0, 1200) },
    );
    if (Array.isArray(bot.thamKhao) && bot.thamKhao.length > 0) {
      latestSources = bot.thamKhao
        .filter((s) => !scopedDocId || String(s.idTaiLieu) === scopedDocId)
        .slice(0, 3)
        .map((s) => ({ idTaiLieu: s.idTaiLieu, doan: s.doan }));
    }
    i++;
  }

  return {
    lichSuTaiLieu: turns.slice(-4),
    nguonTruoc: latestSources,
  };
}
