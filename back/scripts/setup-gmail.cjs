const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { Writable } = require('node:stream');
const { randomUUID } = require('node:crypto');
const dotenv = require('dotenv');
const { verifySmtp } = require('../src/utils/email.util');

async function readPassword() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw Error('TTY');
  const prompt = readline.createInterface({
    input: process.stdin,
    output: new Writable({ write(_chunk, _encoding, done) { done(); } }),
    terminal: true,
    historySize: 0,
  });
  try {
    process.stdout.write('Dán mật khẩu ứng dụng Google rồi nhấn Enter (nhập ẩn) ');
    return (await prompt.question('')).replace(/\s/g, '');
  } finally {
    prompt.close();
    console.log();
  }
}

async function main() {
  const file = path.resolve(__dirname, '../.env');
  const original = fs.readFileSync(file, 'utf8');
  const env = dotenv.parse(original);
  if (env.EMAIL_HOST !== 'smtp.gmail.com' || !env.EMAIL_USER ||
      (env.EMAIL_PROVIDER || 'smtp') !== 'smtp' || env.EMAIL_SIMULATE === 'true' ||
      !['465', '587'].includes(env.EMAIL_PORT || '587')) throw Error('CONFIG');

  console.log('Tài khoản gửi thư trong back/.env —', env.EMAIL_USER);
  if (process.argv.includes('--check')) {
    await verifySmtp(env);
    console.log('Gmail đã chấp nhận đăng nhập. Chưa gửi thư.');
    return;
  }
  const line = /^[ \t]*EMAIL_PASS[ \t]*=[^\r\n]*/gm;
  if (original.match(line)?.length !== 1) throw Error('CONFIG');
  const pass = await readPassword();
  if (!/^[a-zA-Z0-9]{16}$/.test(pass)) throw Error('FORMAT');
  const updated = original.replace(line, 'EMAIL_PASS=' + pass);
  await verifySmtp(dotenv.parse(updated));

  const temp = file + '.' + randomUUID();
  try {
    fs.writeFileSync(temp, updated, { flag: 'wx', mode: 0o600 });
    if (fs.readFileSync(file, 'utf8') !== original) throw Error('CHANGED');
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
  console.log('Gmail đã chấp nhận đăng nhập. Đã lưu EMAIL_PASS. Hãy khởi động lại backend.');
}

main().catch(error => {
  const messages = {
    TTY: 'Hãy chạy lệnh trực tiếp trong terminal.',
    CONFIG: 'Kiểm tra cấu hình Gmail SMTP và một dòng EMAIL_PASS duy nhất trong back/.env.',
    FORMAT: 'Cần mật khẩu ứng dụng Google gồm 16 ký tự.',
    CHANGED: 'File .env vừa thay đổi. Hãy chạy lại lệnh.',
    EMAIL_SMTP_AUTH: 'Gmail từ chối đăng nhập. Tạo mật khẩu ứng dụng mới cho đúng tài khoản gửi tại https://myaccount.google.com/apppasswords',
    EMAIL_SMTP_CONNECTION: 'Không kết nối được tới máy chủ Gmail.',
    EMAIL_TIMEOUT: 'Kết nối tới Gmail quá thời gian chờ.',
  };
  console.error(messages[error.code || error.message] || 'Không thể xác minh hoặc lưu cấu hình Gmail.');
  process.exitCode = 1;
});
