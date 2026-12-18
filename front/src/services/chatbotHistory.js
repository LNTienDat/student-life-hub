// Only completed AI exchanges from this conversation are sent to Google for general chat.
export function chatbotHistory(messages) {
  const turns = [];
  for (let i = 0; i < messages.length - 1; i++) {
    const user = messages[i], bot = messages[i + 1];
    if (user.vaiTro === 'user' && ['ai', 'auto'].includes(user.cheDo) && bot.vaiTro === 'bot' && bot.nguon === 'ai') {
      turns.push({ vaiTro: 'user', noiDung: user.noiDung }, { vaiTro: 'bot', noiDung: bot.noiDung.slice(0, 2000) });
      i++;
    }
  }
  while (turns.length > 6 || turns.reduce((sum, t) => sum + t.noiDung.length, 0) > 8000) turns.splice(0, 2);
  return turns;
}

/**
 * Extract recent document Q&A turns and last verified sources for conversational RAG follow-ups.
 * When scoped to a specific document (`phamVi !== 'tat_ca'`), excludes turns from other documents.
 */
export function ragSessionContext(messages, docContext = null) {
  const scopedDocId = docContext?.id && docContext?.phamVi !== 'tat_ca' ? String(docContext.id) : null;
  const turns = [];
  let latestSources = [];

  for (let i = 0; i < messages.length - 1; i++) {
    const user = messages[i], bot = messages[i + 1];
    if (user?.vaiTro !== 'user' || bot?.vaiTro !== 'bot') continue;
    if (!['rag', 'tai_lieu'].includes(bot.nguon)) continue;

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
