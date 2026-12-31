const { logError } = require('../../utils/logError');
const prisma = require('../../prismaClient');

const MAX_SYNC_PAYLOAD_BYTES = 350_000;

function exceedPayloadSize(value) {
  return Buffer.byteLength(JSON.stringify(value), 'utf8') > MAX_SYNC_PAYLOAD_BYTES;
}

function decode(row, userId, deck) {
  if (!row) return null;
  const common = { version: row.phienBan, userId, updatedAt: row.capNhatLuc.getTime() };
  if (deck) {
    const raw = Array.isArray(row.cacThe) ? { cards: row.cacThe } : row.cacThe || {};
    return { ...common, cards: raw.cards || [], deleted: raw.deleted || [], totalReviews: row.tongLuotOn, resetAt: raw.resetAt || 0 };
  }
  const { __resetAt = 0, ...tasks } = row.duLieu || {};
  return { ...common, tasks, resetAt: __resetAt };
}

function mergeCards(previous, input) {
  // A late PUT must also respect deletions made since the device's last GET.
  const removed = new Map();
  for (const d of [...(previous?.deleted || []), ...input.deleted]) {
    removed.set(d.key, Math.max(removed.get(d.key) || 0, Date.parse(d.deletedAt)));
  }
  const kept = new Map();
  for (const card of [...(previous?.cards || []), ...input.cards]) {
    const key = String(card.docId) + '::' + card.matTruoc.trim().toLowerCase().replace(/\s+/g, ' ');
    const created = Date.parse(card.createdAt) || 0;
    if (removed.has(key) && created <= removed.get(key)) continue;
    const prior = kept.get(key);
    if (!prior || created > (Date.parse(prior.createdAt) || 0) ||
        (created === (Date.parse(prior.createdAt) || 0) && (Date.parse(card.lastReviewedAt) || 0) >= (Date.parse(prior.lastReviewedAt) || 0))) kept.set(key, card);
  }
  const deleted = Array.from(removed, ([key, at]) => ({ key, deletedAt: new Date(at).toISOString() }));
  return { cards: Array.from(kept.values()).slice(-400), deleted, resetAt: input.resetAt };
}

function syncHandler(deck, method) {
  const table = deck ? 'boTheOnTap' : 'moHinhEdgeAi';
  const key = deck ? 'deck' : 'model';
  return async (req, res) => {
    const idNguoiDung = req.user.id;
    const where = { idNguoiDung };
    try {
      if (method === 'get') {
        const row = await prisma[table].findUnique({ where });
        return res.json({ [key]: decode(row, idNguoiDung, deck) });
      }
      const reset = method === 'reset';
      const input = req.body;
      if (!reset && exceedPayloadSize(input)) return res.status(413).json({ message: 'Dữ liệu vượt quá giới hạn đồng bộ.' });
      const result = await prisma.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "NguoiDung" WHERE id = ${idNguoiDung} FOR UPDATE`;
        const previous = decode(await tx[table].findUnique({ where }), idNguoiDung, deck);
        const epoch = previous?.resetAt || 0;
        if (!reset && epoch !== (input.resetAt || 0)) return { status: 409, message: 'Dữ liệu đã được đặt lại. Hãy tải lại trước khi đồng bộ.' };
        const resetAt = reset ? Math.max(Date.now(), epoch + 1) : epoch;
        const data = deck ? {
          phienBan: 1, tongLuotOn: reset ? 0 : Math.max(previous?.totalReviews || 0, input.totalReviews),
          cacThe: reset ? { resetAt, cards: [], deleted: [] } : mergeCards(previous, { ...input, resetAt, deleted: input.deleted || [] }),
        } : { phienBan: 1, duLieu: { ...(reset ? {} : input.tasks), __resetAt: resetAt } };
        if (exceedPayloadSize(data)) return { status: 413, message: 'Dữ liệu vượt quá giới hạn đồng bộ.' };
        const row = await tx[table].upsert({ where, create: { idNguoiDung, ...data }, update: data });
        return { [key]: decode(row, idNguoiDung, deck) };
      });
      if (result.status) return res.status(result.status).json({ message: result.message });
      return res.json(result);
    } catch (error) {
      logError('sync ' + key, error);
      return res.status(503).json({ message: 'Chưa đồng bộ được dữ liệu.' });
    }
  };
}
const getSm2Deck = syncHandler(true, 'get');
const putSm2Deck = syncHandler(true, 'put');
const deleteSm2Deck = syncHandler(true, 'reset');
const getEdgeModel = syncHandler(false, 'get');
const putEdgeModel = syncHandler(false, 'put');
const deleteEdgeModel = syncHandler(false, 'reset');

module.exports = {
  getSm2Deck,
  putSm2Deck,
  deleteSm2Deck,
  getEdgeModel,
  putEdgeModel,
  deleteEdgeModel,
};
