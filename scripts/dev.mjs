import { spawn } from 'node:child_process';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const tsxCli = path.resolve(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const viteCli = path.resolve(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
const apiPort = process.env.API_PORT || '3001';

const serverProc = spawn(process.execPath, [tsxCli, 'server/index.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, PORT: apiPort, API_PORT: apiPort },
});

const clientProc = spawn(process.execPath, [viteCli, '--port=3000', '--host=0.0.0.0'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, API_PORT: apiPort },
});

function shutdown(code = 0) {
  if (!serverProc.killed) serverProc.kill();
  if (!clientProc.killed) clientProc.kill();
  process.exit(code);
}

serverProc.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});

clientProc.on('exit', (code) => {
  if (code && code !== 0) shutdown(code);
});

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
