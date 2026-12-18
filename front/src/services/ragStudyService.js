import api from './api';

export function generateRagStudyPack(docId, { soLuong = 6, chuDe = '', dungAI = false, dongYGuiAI = false } = {}, options = {}) {
  return api.post(
    '/tai-lieu/' + encodeURIComponent(docId) + '/tao-on-tap',
    { soLuong, chuDe, dungAI, dongYGuiAI },
    { timeout: 30000, ...options },
  );
}
