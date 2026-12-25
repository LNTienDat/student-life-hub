const nodemailer = require('nodemailer');

function emailError(code) {
  const error = new Error('Email delivery unavailable');
  error.code = code;
  return error;
}
function mailSettings() {
  const provider = (process.env.EMAIL_PROVIDER || 'smtp').trim().toLowerCase();
  if (provider === 'mock' || provider === 'log' || process.env.EMAIL_SIMULATE === 'true') {
    if (process.env.NODE_ENV === 'production') throw emailError('EMAIL_CONFIG');
    return { provider: 'mock' };
  }
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
  if (!from) throw emailError('EMAIL_CONFIG');
  if (provider === 'resend' && !process.env.RESEND_API_KEY) throw emailError('EMAIL_CONFIG');
  if (!['smtp', 'resend'].includes(provider)) throw emailError('EMAIL_CONFIG');
  return { from, provider };
}

async function withSmtp(action, env = process.env) {
  const host = env.EMAIL_HOST?.trim().toLowerCase();
  const port = Number(env.EMAIL_PORT || 587);
  const gmail = host === 'smtp.gmail.com';
  const user = env.EMAIL_USER?.trim();
  const pass = gmail ? env.EMAIL_PASS?.replace(/\s/g, '') : env.EMAIL_PASS;
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || (gmail && (!user || !pass))) {
    throw emailError('EMAIL_CONFIG');
  }
  if (env.RENDER === 'true' && [25, 465, 587].includes(port)) throw emailError('EMAIL_SMTP_BLOCKED');
  const transporter = nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: gmail && port !== 465,
    ...(user ? { auth: { user, pass } } : {}),
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 12000,
  });
  try {
    return await action(transporter);
  } catch (error) {
    if (error.code === 'EAUTH' || error.responseCode === 535) throw emailError('EMAIL_SMTP_AUTH');
    if (error.code === 'ETIMEDOUT') throw emailError('EMAIL_TIMEOUT');
    if (['EDNS', 'ECONNECTION', 'ESOCKET'].includes(error.code)) throw emailError('EMAIL_SMTP_CONNECTION');
    throw emailError('EMAIL_SMTP');
  } finally {
    transporter.close();
  }
}

const verifySmtp = env => withSmtp(transport => transport.verify(), env);

// Share the sender check across recipients, including unknown addresses.
let smtpCheck;
async function checkRecoveryMailer() {
  const { provider } = mailSettings();
  if (provider !== 'smtp') return;
  if (!smtpCheck || Date.now() >= smtpCheck.expires) {
    smtpCheck = { expires: Date.now() + 60000, result: verifySmtp() };
  }
  await smtpCheck.result;
}

async function guiEmail({ to, subject, html }) {
  const { provider, from } = mailSettings();
  if (provider === 'mock') return { messageId: `mock-${Date.now()}` };
  if (provider === 'resend') {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw emailError(response.status === 429 ? 'EMAIL_QUOTA' : 'EMAIL_PROVIDER');
      const data = await response.json();
      if (typeof data.id !== 'string' || !data.id) throw emailError('EMAIL_RESPONSE');
      return { messageId: data.id };
    } catch (error) {
      if (/^EMAIL_/.test(error.code || '')) throw error;
      throw emailError(error.name === 'TimeoutError' ? 'EMAIL_TIMEOUT' : 'EMAIL_PROVIDER');
    }
  }
  return withSmtp(transport => transport.sendMail({ from, to, subject, html }));
}
function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
async function guiEmailDatLaiMatKhau(to, ten, resetLink) {
  let url;
  try { url = new URL(resetLink); } catch { throw emailError('EMAIL_LINK'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw emailError('EMAIL_LINK');
  const link = escapeHtml(url.href);
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
    <h2>Student Life Hub</h2><p>Xin chào <strong>${escapeHtml(ten)}</strong>,</p>
    <p>Bạn vừa yêu cầu đặt lại mật khẩu. Liên kết có hiệu lực trong <strong>15 phút</strong>.</p>
    <p><a href="${link}">Đặt lại mật khẩu</a></p>
    <p>Nếu bạn không yêu cầu điều này, hãy bỏ qua email này. Mật khẩu của bạn sẽ không thay đổi.</p></div>`;
  return guiEmail({ to, subject: 'Đặt lại mật khẩu - Student Life Hub', html });
}
module.exports = { guiEmail, guiEmailDatLaiMatKhau, escapeHtml, verifySmtp, checkRecoveryMailer };
