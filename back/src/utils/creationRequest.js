const { createHash } = require('node:crypto');
const { httpError } = require('./transaction.util');

// A retried create must match the original request even after later edits.
function fingerprint(input) {
  const canonical = JSON.stringify(input, (_, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  return createHash('sha256').update(canonical).digest('hex');
}

function replay(existing, expected, legacy) {
  if (existing.xoaLuc || (existing.dauVanTayTao ?? legacy) !== expected) {
    throw Object.assign(httpError(409, 'Lần lưu trước đã ghi nội dung khác hoặc bản ghi đã bị xóa. Hãy kiểm tra danh sách trước khi tạo mới.'), { code: 'CREATE_CONFLICT', existingId: existing.id });
  }
  return { ...existing, replayed: true };
}
module.exports = { fingerprint, replay };
