import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearDocumentDeck,
  deleteDeckCard,
  loadDeck,
  mergeStudyDecks,
  replaceDeckFromSync,
  saveFlashcardsToDeck,
  subscribeStudyDeck,
} from '../src/services/studyDeckService.js';
import {
  exportEdgeModel,
  mergeEdgeModels,
  replaceEdgeModelFromSync,
  subscribeEdgeAi,
  trainFinanceSample,
} from '../src/services/edgeAiService.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('mergeStudyDecks merges empty local with remote deck cleanly', () => {
  const remoteDeck = {
    version: 1,
    userId: 7,
    totalReviews: 4,
    cards: [
      {
        id: 'r1',
        docId: 'doc-1',
        matTruoc: 'Big O của QuickSort trung bình?',
        matSau: 'O(n log n)',
        repetitions: 2,
        interval: 6,
        easeFactor: 2.5,
        nextReviewAt: '2026-12-01',
        lastReviewedAt: '2026-11-25T10:00:00.000Z',
      },
    ],
  };

  const merged = mergeStudyDecks({ version: 1, userId: 7, cards: [], totalReviews: 0 }, remoteDeck, 7);
  assert.equal(merged.changedLocal, true);
  assert.equal(merged.needsPush, false);
  assert.equal(merged.deck.cards.length, 1);
  assert.equal(merged.deck.totalReviews, 4);
});

test('mergeStudyDecks requests push when local has cards and remote is null', () => {
  const localDeck = {
    version: 1,
    userId: 7,
    totalReviews: 2,
    cards: [
      {
        id: 'l1',
        docId: 'doc-1',
        matTruoc: 'HTTP 401 là gì?',
        matSau: 'Chưa xác thực danh tính',
        repetitions: 1,
        interval: 1,
      },
    ],
  };

  const merged = mergeStudyDecks(localDeck, null, 7);
  assert.equal(merged.changedLocal, false);
  assert.equal(merged.needsPush, true);
  assert.equal(merged.deck.cards.length, 1);
  assert.equal(merged.deck.totalReviews, 2);
});

test('mergeStudyDecks deduplicates docId::front keeping newer lastReviewedAt and max totalReviews', () => {
  const localDeck = {
    version: 1,
    userId: 7,
    totalReviews: 5,
    cards: [
      {
        id: 'l1',
        docId: '10',
        matTruoc: '  ORM  là gì? ',
        matSau: 'Object-Relational Mapping',
        repetitions: 1,
        interval: 1,
        lastReviewedAt: '2026-11-24T08:00:00.000Z',
      },
      {
        id: 'l2',
        docId: '10',
        matTruoc: 'Chỉ có ở máy hiện tại',
        matSau: 'Local card',
        repetitions: 0,
        interval: 0,
      },
    ],
  };
  const remoteDeck = {
    version: 1,
    userId: 7,
    totalReviews: 8,
    cards: [
      {
        id: 'r1',
        docId: '10',
        matTruoc: 'ORM là gì?',
        matSau: 'Object-Relational Mapping',
        repetitions: 3,
        interval: 14,
        lastReviewedAt: '2026-11-26T09:00:00.000Z',
      },
    ],
  };

  const merged = mergeStudyDecks(localDeck, remoteDeck, 7);
  assert.equal(merged.changedLocal, true);
  assert.equal(merged.needsPush, true);
  assert.equal(merged.deck.cards.length, 2);
  assert.equal(merged.deck.totalReviews, 8);
  const orm = merged.deck.cards.find((c) => c.id === 'r1');
  assert.equal(orm.repetitions, 3);
  assert.equal(orm.interval, 14);
});

test('mergeStudyDecks caps total merged cards at 400 and filters corrupt remote cards', () => {
  const manyCards = Array.from({ length: 410 }, (_, idx) => ({
    id: `c_${idx}`,
    docId: '99',
    matTruoc: `Câu ${idx}`,
    matSau: `Trả lời ${idx}`,
    lastReviewedAt: new Date(Date.UTC(2026, 0, 1) + idx * 60000).toISOString(),
  }));

  const merged = mergeStudyDecks(
    { version: 1, userId: 7, cards: [], totalReviews: 0 },
    { version: 1, userId: 7, totalReviews: 1, cards: [...manyCards, { id: 'broken' }] },
    7,
  );
  assert.equal(merged.deck.cards.length, 400);
  assert.equal(merged.deck.cards[0].id, 'c_10');
  assert.equal(merged.deck.cards.at(-1).id, 'c_409');
});

test('replaceDeckFromSync notifies listeners with source=sync to prevent re-push loops', () => {
  const store = createMemoryStorage();
  const events = [];
  const unsub = subscribeStudyDeck((uid, meta) => events.push({ uid, meta }));
  try {
    saveFlashcardsToDeck(12, {
      docId: '1',
      flashcards: [{ id: 'a', matTruoc: 'Q1', matSau: 'A1' }],
    }, Date.now(), store);
    assert.deepEqual(events[0], { uid: 12, meta: { source: 'local' } });

    replaceDeckFromSync(12, {
      version: 1,
      userId: 12,
      totalReviews: 2,
      cards: [{ id: 'b', docId: '2', matTruoc: 'Q2', matSau: 'A2' }],
    }, store);
    assert.deepEqual(events[1], { uid: 12, meta: { source: 'sync' } });
    assert.equal(loadDeck(12, store).cards[0].id, 'b');
  } finally {
    unsub();
  }
});

test('mergeEdgeModels picks richer per-task model, handles null/corrupt remote, and emits source=sync', () => {
  const storeA = createMemoryStorage();
  const storeB = createMemoryStorage();

  trainFinanceSample({ userId: 5, loai: 'chi', danhMuc: 'an_uong', moTa: 'phở bò 50k', soTien: 50000, storage: storeA });
  trainFinanceSample({ userId: 5, loai: 'chi', danhMuc: 'an_uong', moTa: 'bún chả 45k', soTien: 45000, storage: storeA });
  trainFinanceSample({ userId: 5, loai: 'thu', danhMuc: 'luong', moTa: 'lương thực tập tháng', soTien: 4000000, storage: storeB });

  const localExport = exportEdgeModel(5, storeA);
  const remoteExport = exportEdgeModel(5, storeB);

  const nullRemote = mergeEdgeModels(localExport, null, 5);
  assert.equal(nullRemote.changedLocal, false);
  assert.equal(nullRemote.needsPush, true);

  const corruptRemote = mergeEdgeModels(localExport, { version: 99 }, 5);
  assert.equal(corruptRemote.changedLocal, false);
  assert.equal(corruptRemote.needsPush, true);

  const combined = mergeEdgeModels(localExport, remoteExport, 5);
  assert.equal(combined.changedLocal, true);
  assert.equal(combined.needsPush, true);
  assert.equal(combined.model.tasks.finance_chi.userSamples, 2);
  assert.equal(combined.model.tasks.finance_thu.userSamples, 1);

  const events = [];
  const unsub = subscribeEdgeAi((uid, meta) => events.push({ uid, meta }));
  try {
    const replaced = replaceEdgeModelFromSync(5, combined.model, storeA);
    assert.equal(replaced, true);
    assert.deepEqual(events[0], { uid: 5, meta: { source: 'sync' } });
  } finally {
    unsub();
  }
});

test('deleteDeckCard and clearDocumentDeck emit immediate=true so deletions sync right away', () => {
  const store = createMemoryStorage();
  const events = [];
  saveFlashcardsToDeck(9, {
    docId: 'doc-9',
    flashcards: [
      { id: 'k1', matTruoc: 'Q1', matSau: 'A1' },
      { id: 'k2', matTruoc: 'Q2', matSau: 'A2' },
    ],
  }, Date.now(), store);

  const unsub = subscribeStudyDeck((uid, meta) => events.push({ uid, meta }));
  try {
    assert.equal(deleteDeckCard(9, 'k1', store), true);
    assert.equal(clearDocumentDeck(9, 'doc-9', store), 1);
    assert.deepEqual(events, [
      { uid: 9, meta: { source: 'local', immediate: true } },
      { uid: 9, meta: { source: 'local', immediate: true } },
    ]);
  } finally {
    unsub();
  }
});

test('offline card deletion tombstones persist across loadDeck and prevent resurrection during mergeStudyDecks', () => {
  const store = createMemoryStorage();
  const baseTime = Date.now() - 60000;
  saveFlashcardsToDeck(15, {
    docId: 'doc-15',
    flashcards: [
      { id: 'c1', matTruoc: 'Keep me', matSau: 'Yes' },
      { id: 'c2', matTruoc: 'Delete me', matSau: 'Gone' },
    ],
  }, baseTime, store);

  assert.equal(deleteDeckCard(15, 'c2', store), true);
  const reloaded = loadDeck(15, store);
  assert.equal(reloaded.cards.length, 1);
  assert.equal(reloaded.deleted.length, 1);
  assert.equal(reloaded.deleted[0].key, 'doc-15::delete me');

  const remoteStale = {
    version: 1,
    userId: 15,
    totalReviews: 0,
    cards: [
      { id: 'c1', docId: 'doc-15', matTruoc: 'Keep me', matSau: 'Yes', lastReviewedAt: new Date(baseTime).toISOString() },
      { id: 'c2', docId: 'doc-15', matTruoc: 'Delete me', matSau: 'Gone', lastReviewedAt: new Date(baseTime).toISOString() },
    ],
  };

  const merged = mergeStudyDecks(reloaded, remoteStale, 15);
  assert.equal(merged.needsPush, true);
  assert.equal(merged.deck.cards.map((c) => c.id).join(','), 'c1');
  assert.equal(merged.deck.deleted.length, 1);

  assert.equal(replaceDeckFromSync(15, merged.deck, store), true);
  const afterSync = loadDeck(15, store);
  assert.equal(afterSync.cards.map((c) => c.id).join(','), 'c1');
  assert.equal(afterSync.deleted.length, 1);

  const resaved = saveFlashcardsToDeck(15, {
    docId: 'doc-15',
    flashcards: [{ id: 'c2-new', matTruoc: 'Delete me', matSau: 'Returned' }],
  }, Date.now(), store);
  assert.equal(resaved.added, 1);
  assert.equal(loadDeck(15, store).deleted.length, 0);
});

test('mergeStudyDecks and mergeEdgeModels drop pre-reset local state when remote has resetAt', () => {
  const store = createMemoryStorage();
  const beforeReset = Date.now() - 10000;
  saveFlashcardsToDeck(21, {
    docId: 'doc-21',
    flashcards: [{ id: 'old-1', matTruoc: 'Old Q', matSau: 'Old A' }],
  }, beforeReset, store);
  trainFinanceSample({ userId: 21, loai: 'chi', danhMuc: 'an_uong', moTa: 'cà phê 30k', soTien: 30000, storage: store });

  const resetAt = Date.now();
  const deckResult = mergeStudyDecks(loadDeck(21, store), {
    version: 1,
    userId: 21,
    totalReviews: 0,
    cards: [],
    resetAt,
  }, 21);
  assert.equal(deckResult.changedLocal, true);
  assert.equal(deckResult.needsPush, false);
  assert.equal(deckResult.deck.cards.length, 0);

  const localEdge = exportEdgeModel(21, store);
  localEdge.updatedAt = beforeReset;
  const edgeResult = mergeEdgeModels(localEdge, {
    version: 1,
    userId: 21,
    updatedAt: resetAt,
    resetAt,
    tasks: {},
  }, 21);
  assert.equal(edgeResult.changedLocal, true);
  assert.equal(edgeResult.needsPush, false);
  assert.equal(edgeResult.model.tasks.finance_chi.userSamples, 0);
});

test('LH03: three replicas respect deletion, recreation, and reset of reviews', () => {
  const store = createMemoryStorage();
  saveFlashcardsToDeck(7, { docId: 'doc', flashcards: [{id:'q', matTruoc:'Q', matSau:'A'}] }, Date.now() - 5000, store);
  const old = { ...loadDeck(7, store), totalReviews: 19 };
  deleteDeckCard(7,'q',store);
  const b = mergeStudyDecks(old, loadDeck(7,store), 7);
  const c = mergeStudyDecks(b.deck, old, 7);
  assert.equal(c.deck.cards.length,0);
  assert.equal(c.deck.deleted.length,1);
  saveFlashcardsToDeck(7,{docId:'doc',flashcards:[{id:'new',matTruoc:'Q',matSau:'New'}]},Date.now()+50,store);
  assert.equal(mergeStudyDecks(c.deck,loadDeck(7,store),7).deck.cards[0].id,'new');
  const reset = mergeStudyDecks(old,{resetAt:1,totalReviews:0,cards:[]},7);
  assert.equal(reset.deck.totalReviews,0);
  replaceDeckFromSync(7,reset.deck,store);
  assert.equal(loadDeck(7,store).resetAt,1);
});

test('LH08: exporting is read-only and an old clock cannot override a reset', () => {
  const store = createMemoryStorage();
  const train = () => trainFinanceSample({ userId: 7, loai: 'chi', danhMuc: 'an_uong', moTa: 'phở bò', soTien: 30000, storage: store });
  train();
  const old = exportEdgeModel(7,store);
  const clock = Date.now;
  try {
    Date.now = () => old.updatedAt + 1000000;
    assert.equal(exportEdgeModel(7,store).updatedAt,old.updatedAt);
    const result = mergeEdgeModels(old,{version:1,tasks:{},resetAt:1},7);
    assert.equal(result.needsPush,false);
    replaceEdgeModelFromSync(7,result.model,store);
    train();
    const fresh = exportEdgeModel(7,store);
    assert.equal(fresh.resetAt,1);
    assert.equal(fresh.tasks.finance_chi.userSamples,1);
  } finally { Date.now = clock; }
});
