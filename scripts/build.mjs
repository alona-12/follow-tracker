// Builds dist/follow-tracker-v<version>.zip from the extension/ folder.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(resolve(root, 'extension/manifest.json'), 'utf8'));
const out = resolve(root, 'dist', `follow-tracker-v${version}.zip`);

mkdirSync(resolve(root, 'dist'), { recursive: true });
rmSync(out, { force: true });
execFileSync('zip', ['-r', '-X', out, '.'], { cwd: resolve(root, 'extension'), stdio: 'inherit' });
console.log(`\nBuilt: ${out}`);
