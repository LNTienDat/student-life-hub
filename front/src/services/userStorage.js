import { clearDrafts } from './drafts.js';

const accountKeys = [
  'sm2:v1', 'edge_ai:v1', 'grade-prefs:v1', 'grade_prefs:v1', 'notifications',
  'semester', 'tx-templates:v1', 'tx-template-prefs:v1', 'rent-reminder:v1',
  'random-picker:v1', 'chatbot-ai-consent',
];

export function clearAccountStorage(uid, local, session) {
  if (!uid) return;
  clearDrafts(session, uid);
  for (const name of accountKeys) {
    try { local.removeItem(`slh:${name}:${uid}`); } catch { /* Storage may be blocked. */ }
  }
}
