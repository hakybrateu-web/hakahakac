// Small overrides the operator can change from the panel without a redeploy
// (currently the conversation model). They live next to the TTS cache, so they
// survive a restart of the process. A host with an ephemeral disk - Render's free
// tier included - loses the file on the next deploy, which is why the panel says
// so and the environment variables still work.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

function fileFor(name) {
  return path.join(config.dataDir, `runtime-${name}.json`);
}

export function readRuntime(name) {
  try {
    const file = fileFor(name);
    if (!fs.existsSync(file)) return null;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

export function writeRuntime(name, data) {
  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    const file = fileFor(name);
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
    return true;
  } catch {
    return false;
  }
}

export function clearRuntime(name) {
  try {
    fs.rmSync(fileFor(name), { force: true });
    return true;
  } catch {
    return false;
  }
}
