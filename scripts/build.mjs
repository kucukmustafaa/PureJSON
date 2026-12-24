// Packages the extension into dist/purejson-<version>.zip
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { version } = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'));
const dist = resolve(root, 'dist');
const out = resolve(dist, `purejson-${version}.zip`);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
execFileSync('zip', ['-r', '-q', out, 'manifest.json', 'src', 'icons', 'LICENSE', 'README.md'], { cwd: root, stdio: 'inherit' });
console.log(`Built ${out}`);
