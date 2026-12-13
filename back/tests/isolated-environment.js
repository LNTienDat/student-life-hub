// Run before importing the app, Prisma or dotenv in an integration test.
if (/[\\/]integration[\\/]/.test(expect.getState().testPath)) {
  const message = 'Integration tests require an explicit local PostgreSQL DATABASE_URL ending in _test.';
  let db;
  try { db = new URL(process.env.DATABASE_URL); } catch { throw new Error(message); }
  if (!['postgresql:', 'postgres:'].includes(db.protocol)
    || !['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname)
    || !/^\/[a-z0-9_]+_test$/i.test(db.pathname)
    || [...db.searchParams.keys()].some(key => key !== 'schema')) throw new Error(message);
  Object.assign(process.env, {
    ENABLE_CRON_JOBS: 'false', CHATBOT_AI_ENABLED: 'false', GEMINI_API_KEY: '',
    EMAIL_PROVIDER: 'disabled', EMAIL_SIMULATE: 'false', RESEND_API_KEY: '',
  });
}
