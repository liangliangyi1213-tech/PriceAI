/* eslint-disable @typescript-eslint/no-require-imports -- standalone Node preload/CLI */
// A disposable sanitized checkout: no .env files are copied or read.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const target = fs.mkdtempSync(path.join(path.dirname(root), 'priceai-consumer-preview-'));
fs.cpSync(root, target, { recursive: true, filter: (source) => {
  const relative = path.relative(root, source);
  const top = relative.split(path.sep)[0];
  return (!relative || ['src', 'public', 'scripts', 'package.json', 'package-lock.json', 'tsconfig.json', 'next-env.d.ts', 'next.config.ts', 'postcss.config.mjs', 'eslint.config.mjs'].includes(top))
    && !relative.split(path.sep).some((part) => ['.git', '.next', 'node_modules', '.vercel'].includes(part) || part.startsWith('.env'));
} });
fs.symlinkSync(path.join(root, 'node_modules'), path.join(target, 'node_modules'), 'junction');
const env = {};
if (process.argv.includes('--boundaries')) env.PRICEAI_OFFLINE_BOUNDARIES = '1';
for (const name of ['PATH', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'COMSPEC', 'PATHEXT']) if (process.env[name]) env[name] = process.env[name];
Object.assign(env, { NODE_ENV: 'development', NEXT_TELEMETRY_DISABLED: '1', PRICEAI_OFFLINE_PREVIEW: '1',
  NODE_OPTIONS: `--require="${path.join(target, 'scripts/offline-network-guard.cjs').replaceAll('\\', '/')}"` });
const child = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'dev', target, '--webpack', '--hostname', '127.0.0.1', '--port', '3415'], { env, stdio: 'inherit', cwd: target });
console.log('Offline consumer preview: http://127.0.0.1:3415 (disposable local copy)');
child.on('exit', (code) => {
  // Only the explicitly created disposable directory, never a developer resource.
  if (path.dirname(target) === path.dirname(root) && path.basename(target).startsWith('priceai-consumer-preview-')) fs.rmSync(target, { recursive: true, force: true });
  process.exitCode = code ?? 1;
});
process.on('SIGINT', () => child.kill('SIGINT'));
