function isRetryableConflict(error) {
  if (!error) return false;
  if (error.code === 'P2034') return true;
  if (error.code === 'P2010') {
    if (['40001', '40P01'].includes(error.meta?.code)) return true;
    const driverErr = error.meta?.driverAdapterError;
    if (driverErr) {
      if (driverErr.cause?.kind === 'TransactionWriteConflict') return true;
      if (String(driverErr.message || '').includes('TransactionWriteConflict')) return true;
    }
    if (/\b(?:40001|40P01)\b|could not serialize access|deadlock detected/i.test(String(error.message || ''))) {
      return true;
    }
  }
  return false;
}

async function serializable(prisma, action) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try { return await prisma.$transaction(action, { isolationLevel: 'Serializable' }); }
    catch (error) {
      if (!isRetryableConflict(error)) throw error;
      if (attempt === 2) throw httpError(409, 'Dữ liệu vừa được thay đổi đồng thời. Hãy tải lại rồi thử lại.');
    }
  }
}
function httpError(statusCode, message) { return Object.assign(new Error(message), { statusCode }); }
module.exports = { serializable, httpError, isRetryableConflict };
