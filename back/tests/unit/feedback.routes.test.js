jest.mock('../../src/middlewares/auth.middleware', () => (req, res, next) => {
  req.user = { id: 42 };
  next();
});
jest.mock('../../src/utils/email.util', () => ({
  ...jest.requireActual('../../src/utils/email.util'), guiEmail: jest.fn(),
}));
const { validateFeedbackPayload } = require('../../src/modules/feedback/feedback.routes');

describe('feedback.routes validateFeedbackPayload', () => {
  test('rejects short title or content', () => {
    expect(validateFeedbackPayload({ loai: 'loi', tieuDe: 'ab', noiDung: 'Đủ mười ký tự trở lên' }).error)
      .toMatch(/ít nhất 3 ký tự/);
    expect(validateFeedbackPayload({ loai: 'gop_y', tieuDe: 'Đủ tiêu đề', noiDung: 'Quá ngắn' }).error)
      .toMatch(/ít nhất 10 ký tự/);
  });

  test('normalizes allowed feedback categories and trims control characters', () => {
    const valid = validateFeedbackPayload({
      loai: 'ocr',
      tieuDe: '  Hóa đơn tối bị thiếu tiền\u0000  ',
      noiDung: '  Ảnh chụp dưới đèn vàng nhận sai số 0 thành O.  ',
      trang: '/tai-chinh',
    });
    expect(valid.error).toBeUndefined();
    expect(valid.data).toEqual({
      loai: 'ocr',
      tieuDe: 'Hóa đơn tối bị thiếu tiền',
      noiDung: 'Ảnh chụp dưới đèn vàng nhận sai số 0 thành O.',
      trang: '/tai-chinh',
    });

    const fallbackType = validateFeedbackPayload({
      loai: 'unknown_type',
      tieuDe: 'Góp ý giao diện',
      noiDung: 'Nên thêm nút xuất lịch học sang Google Calendar.',
    });
    expect(fallbackType.data.loai).toBe('gop_y');
    expect(fallbackType.data.trang).toBe('/');
  });
});

describe('feedback delivery', () => {
  const request = require('supertest');
  const express = require('express');
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const os = require('node:os');
  const { guiEmail } = require('../../src/utils/email.util');
  const app = express().use(express.json()).use('/feedback', require('../../src/modules/feedback/feedback.routes'));
  const payload = { tieuDe: 'Kiểm tra', noiDung: 'Góp ý khi thử ứng dụng', trang: '/login?token=private' };
  const env = { ...process.env };
  beforeEach(() => {
    Object.assign(process.env, { NODE_ENV: 'production', FEEDBACK_DIR: '', FEEDBACK_EMAIL: 'test@example.invalid', EMAIL_PROVIDER: 'resend', EMAIL_SIMULATE: 'false' });
  });
  afterEach(() => { process.env = { ...env }; jest.resetAllMocks(); });
  test('reports failure when neither channel accepts the submission', async () => {
    guiEmail.mockRejectedValue(new Error('offline'));
    await request(app).post('/feedback').send(payload).expect(503);
  });
  test('accepts successful email delivery alone', async () => {
    guiEmail.mockResolvedValue({ messageId: 'test' });
    await request(app).post('/feedback').send(payload).expect(201);
    expect(guiEmail).toHaveBeenCalledTimes(1);
  });
  test('keeps a private record without URL parameters when email fails', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lifehub-feedback-'));
    process.env.FEEDBACK_DIR = dir;
    guiEmail.mockRejectedValue(new Error('offline'));
    const file = path.join(dir, 'feedback.jsonl');
    try {
      await request(app).post('/feedback').send(payload).expect(201);
      const entry = JSON.parse(await fs.readFile(file, 'utf8'));
      expect(entry).toMatchObject({ trang: '/login', userId: 42, noiDung: payload.noiDung });
      expect(entry).not.toHaveProperty('userEmail');
    } finally {
      await fs.rm(file, { force: true });
      await fs.rmdir(dir);
    }
  });
});
