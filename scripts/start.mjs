import { spawn } from 'node:child_process';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const tsxCli = path.resolve(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const child = spawn(process.execPath, [tsxCli, 'server/index.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    SERVE_STATIC: 'true',
    PORT: process.env.PORT || '3000',
  },
});

child.on('exit', (code) => process.exit(code ?? 0));
