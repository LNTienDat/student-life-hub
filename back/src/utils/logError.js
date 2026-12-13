// Provider/Prisma errors can include request data, queries or credentials.
function logError(operation, error) {
  const detail = process.env.NODE_ENV === 'production'
    ? (typeof error?.code === 'string' && /^(P\d{4}|E[A-Z]{2,18}|EMAIL_[A-Z_]{1,24})$/.test(error.code) ? error.code : 'ERROR')
    : error;
  console.error(operation, detail);
}

module.exports = { logError };
