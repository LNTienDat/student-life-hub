import { validDong, moneyError } from '../../utils/money.js';

const STORAGE_PREFIX = 'slh:tx-templates:v1:';
const PREFS_PREFIX = 'slh:tx-template-prefs:v1:';
const MAX_TEMPLATES = 30;
export const MAX_PINNED_TEMPLATES = 5;

export const BUILTIN_TEMPLATES = [
  { id: 'builtin:an_trua_35k', builtin: true, loai: 'chi', danhMuc: 'an_uong', soTien: 35000, moTa: 'Ăn trưa', compactAmount: '35k' },
  { id: 'builtin:gui_xe_5k', builtin: true, loai: 'chi', danhMuc: 'di_lai', soTien: 5000, moTa: 'Gửi xe', compactAmount: '5k' },
  { id: 'builtin:ca_phe_25k', builtin: true, loai: 'chi', danhMuc: 'an_uong', soTien: 25000, moTa: 'Cà phê', compactAmount: '25k' },
  { id: 'builtin:do_xang_50k', builtin: true, loai: 'chi', danhMuc: 'di_lai', soTien: 50000, moTa: 'Đổ xăng', compactAmount: '50k' },
];

export function templateStorageKey(userId) {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function templatePrefsKey(userId) {
  return `${PREFS_PREFIX}${userId || 'guest'}`;
}

function normalizeTemplate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const loai = raw.loai === 'thu' ? 'thu' : 'chi';
  const danhMuc = typeof raw.danhMuc === 'string' && raw.danhMuc.trim() ? raw.danhMuc.trim() : (loai === 'thu' ? 'khac' : 'an_uong');
  const moTa = typeof raw.moTa === 'string' ? raw.moTa.trim().slice(0, 100) : '';
  const soTien = Number(raw.soTien);
  if (!moTa || !validDong(soTien)) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `tpl-${loai}-${danhMuc}-${soTien}-${moTa}`,
    loai,
    danhMuc,
    soTien,
    moTa,
  };
}

export function loadTransactionTemplates(userId, storage = globalThis?.localStorage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = JSON.parse(storage.getItem(templateStorageKey(userId)) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeTemplate).filter(Boolean).slice(0, MAX_TEMPLATES);
  } catch {
    return [];
  }
}

export function persistTransactionTemplates(userId, templates, storage = globalThis?.localStorage) {
  const clean = (Array.isArray(templates) ? templates : []).map(normalizeTemplate).filter(Boolean).slice(0, MAX_TEMPLATES);
  let persisted = false;
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(templateStorageKey(userId), JSON.stringify(clean));
      persisted = true;
    } catch {
      persisted = false;
    }
  }
  return { templates: clean, persisted };
}

export function saveTransactionTemplates(userId, templates, storage = globalThis?.localStorage) {
  return persistTransactionTemplates(userId, templates, storage).templates;
}

export function loadTemplatePrefs(userId, storage = globalThis?.localStorage) {
  const empty = { hiddenBuiltinIds: [], deletedBuiltinIds: [], orderIds: [], pinnedIds: null };
  if (!storage || typeof storage.getItem !== 'function') return empty;
  try {
    const parsed = JSON.parse(storage.getItem(templatePrefsKey(userId)) || '{}');
    const deleted = [...new Set([
      ...(Array.isArray(parsed?.deletedBuiltinIds) ? parsed.deletedBuiltinIds : []),
      ...(Array.isArray(parsed?.hiddenBuiltinIds) ? parsed.hiddenBuiltinIds : []),
    ].filter((x) => typeof x === 'string'))];
    return {
      hiddenBuiltinIds: deleted,
      deletedBuiltinIds: deleted,
      orderIds: Array.isArray(parsed?.orderIds) ? parsed.orderIds.filter((x) => typeof x === 'string') : [],
      pinnedIds: Array.isArray(parsed?.pinnedIds)
        ? [...new Set(parsed.pinnedIds.filter((x) => typeof x === 'string'))].slice(0, MAX_PINNED_TEMPLATES)
        : null,
    };
  } catch {
    return empty;
  }
}

export function persistTemplatePrefs(userId, prefs, storage = globalThis?.localStorage) {
  const deleted = [...new Set([
    ...(prefs?.deletedBuiltinIds || []),
    ...(prefs?.hiddenBuiltinIds || []),
  ].filter((x) => typeof x === 'string'))];
  const hasPinned = Array.isArray(prefs?.pinnedIds);
  const pinnedIds = hasPinned
    ? [...new Set(prefs.pinnedIds.filter((x) => typeof x === 'string'))].slice(0, MAX_PINNED_TEMPLATES)
    : null;
  const clean = {
    hiddenBuiltinIds: deleted,
    deletedBuiltinIds: deleted,
    orderIds: [...new Set((prefs?.orderIds || []).filter((x) => typeof x === 'string'))],
    pinnedIds,
  };
  let persisted = false;
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(templatePrefsKey(userId), JSON.stringify(clean));
      persisted = true;
    } catch {
      persisted = false;
    }
  }
  return { prefs: clean, persisted };
}

export function saveTemplatePrefs(userId, prefs, storage = globalThis?.localStorage) {
  return persistTemplatePrefs(userId, prefs, storage).prefs;
}

export function createTransactionTemplate({ moTa, soTien, loai = 'chi', danhMuc }) {
  const name = typeof moTa === 'string' ? moTa.trim().slice(0, 100) : '';
  if (!name) throw new Error('Nhập tên mẫu giao dịch (ví dụ: Ăn, Đổ xăng).');
  if (!validDong(soTien)) throw new Error(moneyError);
  const type = loai === 'thu' ? 'thu' : 'chi';
  const cat = typeof danhMuc === 'string' && danhMuc.trim() ? danhMuc.trim() : (type === 'thu' ? 'khac' : 'an_uong');
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return { id, loai: type, danhMuc: cat, soTien: Number(soTien), moTa: name };
}

export function upsertTransactionTemplate(existing, nextTemplate) {
  const list = Array.isArray(existing) ? existing : [];
  const key = (t) => `${t.loai}:${t.danhMuc}:${t.moTa.trim().toLowerCase()}:${Number(t.soTien)}`;
  const targetKey = key(nextTemplate);
  return [nextTemplate, ...list.filter((item) => key(item) !== targetKey)].slice(0, MAX_TEMPLATES);
}

export function removeTransactionTemplate(existing, id) {
  return (Array.isArray(existing) ? existing : []).filter((item) => item.id !== id);
}

export function formatTemplateAmount(template, locale = 'vi-VN') {
  if (template?.builtin && template?.compactAmount) {
    return template.compactAmount;
  }
  const amountText = Number(template.soTien).toLocaleString(locale);
  return `${amountText} đ`;
}

export function formatTemplateLabel(template, locale = 'vi-VN') {
  return `${template.moTa} · ${formatTemplateAmount(template, locale)}`;
}

export function buildOrderedTemplates({ userTemplates = [], prefs = {}, locale = 'vi-VN' } = {}) {
  const deletedSet = new Set([
    ...(prefs?.deletedBuiltinIds || []),
    ...(prefs?.hiddenBuiltinIds || []),
  ]);
  const orderIds = Array.isArray(prefs?.orderIds) ? prefs.orderIds : [];
  const orderRank = new Map(orderIds.map((id, idx) => [id, idx]));

  const customItems = (userTemplates || []).map((tpl, idx) => ({
    ...tpl,
    saved: true,
    builtin: false,
    label: formatTemplateLabel(tpl, locale),
    _fallbackOrder: idx,
  }));

  const activeBuiltins = [];
  BUILTIN_TEMPLATES.forEach((b, idx) => {
    if (deletedSet.has(b.id)) return;
    activeBuiltins.push({
      ...b,
      saved: false,
      builtin: true,
      label: formatTemplateLabel(b, locale),
      _fallbackOrder: 1000 + idx,
    });
  });

  const merged = [...customItems, ...activeBuiltins].sort((a, b) => {
    const ra = orderRank.has(a.id) ? orderRank.get(a.id) : 10000 + a._fallbackOrder;
    const rb = orderRank.has(b.id) ? orderRank.get(b.id) : 10000 + b._fallbackOrder;
    if (ra !== rb) return ra - rb;
    return a._fallbackOrder - b._fallbackOrder;
  });

  const byId = new Map(merged.map((item) => [item.id, item]));
  const rawPins = Array.isArray(prefs?.pinnedIds)
    ? prefs.pinnedIds.filter((id) => byId.has(id)).slice(0, MAX_PINNED_TEMPLATES)
    : merged.slice(0, MAX_PINNED_TEMPLATES).map((item) => item.id);
  const pinnedIds = [...new Set(rawPins)];
  const pinnedSet = new Set(pinnedIds);

  const templates = merged.map((item) => ({
    ...item,
    pinned: pinnedSet.has(item.id),
  }));
  const pinnedTemplates = pinnedIds.map((id) => templates.find((t) => t.id === id)).filter(Boolean);

  return { templates, pinnedTemplates, pinnedIds, hiddenBuiltins: [] };
}

export function togglePinTemplate(pinnedIds = [], targetId, maxPins = MAX_PINNED_TEMPLATES) {
  const list = [...new Set(pinnedIds)];
  if (list.includes(targetId)) {
    return { ok: true, action: 'unpinned', pinnedIds: list.filter((id) => id !== targetId) };
  }
  if (list.length >= maxPins) {
    return { ok: false, reason: 'limit_reached', pinnedIds: list };
  }
  return { ok: true, action: 'pinned', pinnedIds: [...list, targetId] };
}

export function promoteTemplateInOrder(orderIds = [], targetId, visibleIds = []) {
  const current = visibleIds.length ? visibleIds : orderIds;
  const normalized = [targetId, ...current.filter((id) => id !== targetId)];
  return [...new Set(normalized)];
}

export function moveTemplateInOrder(visibleIds = [], id, delta) {
  const idx = visibleIds.indexOf(id);
  const swapIdx = idx + delta;
  if (idx < 0 || swapIdx < 0 || swapIdx >= visibleIds.length) return visibleIds;
  const copy = [...visibleIds];
  [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
  return copy;
}

export function migrateTemplatesCategory(userTemplates = [], loai, fromCode, toCode = 'khac') {
  const list = Array.isArray(userTemplates) ? userTemplates : [];
  let movedCount = 0;
  const templates = list.map((tpl) => {
    if (tpl && tpl.loai === loai && tpl.danhMuc === fromCode) {
      movedCount += 1;
      return { ...tpl, danhMuc: toCode };
    }
    return tpl;
  });
  return { templates, movedCount };
}
