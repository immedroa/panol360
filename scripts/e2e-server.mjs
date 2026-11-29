import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const tsxCli = path.resolve(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const dbFile = path.resolve(rootDir, 'data', 'e2e-test.db');

for (const suffix of ['', '-wal', '-shm']) {
  const target = `${dbFile}${suffix}`;
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}

const child = spawn(process.execPath, [tsxCli, 'server/index.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: '3100',
    SERVE_STATIC: 'true',
    SQLITE_DB_PATH: dbFile,
    ENABLE_DEMO_SEED: 'true',
    APP_ENV: 'development',
  },
});

const stop = () => {
  if (!child.killed) child.kill();
};

process.on('SIGINT', () => {
  stop();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stop();
  process.exit(0);
});

child.on('exit', (code) => process.exit(code ?? 0));
