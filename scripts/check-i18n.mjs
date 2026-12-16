// Checks Bangla coverage: every English key has a Bangla value, placeholders match, and used keys exist.
// Also lists text that looks hard-coded in JSX. Run: npm run check:i18n
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../src/', import.meta.url));
const dir = new URL('../src/i18n/', import.meta.url);
const dicts = { en: {}, bn: {} };
for (const file of readdirSync(dir)) {
  const lang = file.match(/(?:^|\.)(en|bn)\.js$/)?.[1];
  if (lang) Object.assign(dicts[lang], (await import(new URL(file, dir))).default);
}
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const code = walk(root).map((f) => f.replace(/\\/g, '/')).filter((f) => /\.jsx?$/.test(f) && !f.includes('/i18n/'));

const problems = [];
const vars = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
for (const [k, v] of Object.entries(dicts.en)) {
  if (!dicts.bn[k]) problems.push(`missing Bangla: ${k}`);
  else if (vars(v) !== vars(dicts.bn[k])) problems.push(`placeholders differ: ${k}`);
}
const hard = [];
for (const f of code) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/\bt\(\s*'([\w.-]+)'/g)) if (!(m[1] in dicts.en)) problems.push(`unknown key ${m[1]} in ${f}`);
  if (!f.endsWith('.jsx')) continue;
  text.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/>\s*([A-Z][a-z]+(?: [a-z]+)+[.?!]?)\s*<|(?:aria-label|placeholder|title|alt)="([A-Z][a-z]+[^"]*)"|toast\('([A-Z][^']*)'/g)) hard.push(`${f.split('/src/')[1]}:${i + 1}  ${m[1] || m[2] || m[3]}`);
  });
}
console.log(`${Object.keys(dicts.en).length} English keys, ${Object.keys(dicts.bn).length} Bangla keys`);
if (hard.length) console.log(`\nPossible hard-coded English:\n${hard.join('\n')}`);
console.log(problems.length ? `\n${problems.join('\n')}` : '\nNo missing or mismatched keys.');
process.exit(problems.length ? 1 : 0);
