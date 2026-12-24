// Validates manifest.json: required fields and that every referenced file exists.
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const m = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'));
const errors = [];

if (m.manifest_version !== 3) errors.push('manifest_version must be 3');
for (const k of ['name', 'version', 'description']) if (!m[k]) errors.push(`missing "${k}"`);

const files = [
  ...Object.values(m.icons ?? {}),
  m.action?.default_popup,
  ...Object.values(m.action?.default_icon ?? {}),
  ...(m.content_scripts ?? []).flatMap((c) => [...(c.js ?? []), ...(c.css ?? [])]),
].filter(Boolean);

for (const f of new Set(files)) if (!existsSync(resolve(root, f))) errors.push(`missing file: ${f}`);

// Optional: ensure a release tag matches the manifest version.
const tag = process.env.GITHUB_REF_NAME;
if (process.env.GITHUB_REF_TYPE === 'tag' && tag !== `v${m.version}`) {
  errors.push(`tag ${tag} does not match manifest version v${m.version}`);
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join('\n'));
  process.exit(1);
}
console.log(`✓ manifest OK (v${m.version}, ${new Set(files).size} referenced files)`);
