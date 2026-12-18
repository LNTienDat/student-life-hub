const { execFileSync } = require('node:child_process');
const path = require('node:path');

let cachedGitCommit = null;

function resolveGitCommit() {
  if (cachedGitCommit !== null) return cachedGitCommit;
  try {
    cachedGitCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      windowsHide: true,
      timeout: 2000,
    }).trim();
  } catch {
    cachedGitCommit = 'local';
  }
  return cachedGitCommit;
}

function releaseInfo(env = process.env) {
  let commit = env.RENDER_GIT_COMMIT || env.LIFEHUB_RELEASE || '';
  if (!/^[a-f0-9]{7,40}$/i.test(commit)) {
    commit = resolveGitCommit();
  }
  return { application: 'LifeHub', commit, environment: env.RENDER === 'true' ? 'render' : 'local' };
}
module.exports = { releaseInfo };
