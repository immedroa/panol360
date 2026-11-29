import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const viteCli = path.resolve(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
const distDir = path.resolve(rootDir, 'dist');

fs.rmSync(distDir, { recursive: true, force: true });

let output = '';
const child = spawn(process.execPath, [viteCli, 'build'], {
  cwd: rootDir,
  stdio: ['ignore', 'pipe', 'pipe'],
});

child.stdout.on('data', (chunk) => {
  const s = chunk.toString();
  output += s;
  process.stdout.write(chunk);
});

child.stderr.on('data', (chunk) => {
  const s = chunk.toString();
  output += s;
  process.stderr.write(chunk);
});

child.on('exit', (code) => {
  if (code === 0) {
    process.exit(0);
  }

  const isWinOxideTeardown =
    process.platform === 'win32' &&
    (code === -1073740791 || code === 3221226505 || code === null) &&
    output.includes('built in ');

  if (isWinOxideTeardown) {
    const indexHtml = path.join(distDir, 'index.html');
    const assetsDir = path.join(distDir, 'assets');
    const assets = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
    const cssFile = assets.find((f) => f.endsWith('.css'));
    const jsFile = assets.find((f) => f.endsWith('.js'));
    const cssSize = cssFile ? fs.statSync(path.join(assetsDir, cssFile)).size : 0;
    const jsSize = jsFile ? fs.statSync(path.join(assetsDir, jsFile)).size : 0;

    if (fs.existsSync(indexHtml) && cssSize > 10_000 && jsSize > 10_000) {
      console.log(
        `[build] Artefactos verificados en dist/ (${cssFile}: ${cssSize} B, ${jsFile}: ${jsSize} B).`
      );
      process.exit(0);
    }
  }

  process.exit(code ?? 1);
});
