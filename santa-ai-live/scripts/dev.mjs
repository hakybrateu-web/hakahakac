// Runs the API/connector and the Vite dev server together: `npm run dev`.
import { spawn } from 'node:child_process';

const children = [];
function run(name, cmd, args, color) {
  const child = spawn(cmd, args, { stdio: ['inherit', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream, out) =>
    stream.on('data', (buf) => {
      for (const line of buf.toString().split(/\n/)) if (line.trim()) out.write(prefix + line + '\n');
    });
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    process.stdout.write(prefix + `exited (${code}). Stopping the other process.\n`);
    shutdown(code ?? 0);
  });
  children.push(child);
  return child;
}

let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      child.kill('SIGTERM');
    } catch {
      /* ignore */
    }
  }
  setTimeout(() => process.exit(code), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

run('server', process.execPath, ['--watch', 'server/index.js'], '36');
run('vite', process.execPath, ['node_modules/vite/bin/vite.js'], '35');
console.log('\nStage (dev):   http://localhost:5173/\nAdmin (dev):   http://localhost:5173/admin\nAPI:           http://localhost:3000/health\n');
