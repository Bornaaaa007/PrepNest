// Removes the IELTS module from PrepNest.
// Run from the project root:  node remove-ielts.mjs
// Everything it changes is tracked by git, so `git restore .` undoes it (see the note at the end).
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';

let problems = 0;
// Files may use Windows (CRLF) or Unix (LF) line endings. Edit with LF, then write back in the file's own style.
const crlf = new Set();
const read = (f) => { const raw = readFileSync(f, 'utf8'); if (raw.includes('\r\n')) crlf.add(f); return raw.replace(/\r\n/g, '\n'); };
const write = (f, s) => writeFileSync(f, crlf.has(f) ? s.replace(/\n/g, '\r\n') : s, 'utf8');

/** Applies a list of [description, fn] steps to one file. Each step must change the text, or it is reported. */
function edit(file, steps) {
  if (!existsSync(file)) { console.log(`MISSING  ${file}`); problems++; return; }
  let s = read(file);
  for (const [what, fn, optional] of steps) {
    const next = fn(s);
    if (next === s) { if (!optional) { console.log(`NO CHANGE  ${file}: ${what}`); problems++; } } else s = next;
  }
  write(file, s);
  console.log(`edited   ${file}`);
}
const replace = (a, b, optional = false) => [`replace ${a.slice(0, 40)}...`, (s) => s.split(a).join(b), optional];
const dropLines = (what, test) => [`drop lines: ${what}`, (s) => s.split('\n').filter((l) => !test(l)).join('\n')];
const between = (what, from, to) => [`cut block: ${what}`, (s) => { const a = s.indexOf(from); const b = s.indexOf(to); return a < 0 || b < a ? s : s.slice(0, a) + s.slice(b); }];
const sub = (what, re, to = '') => [what, (s) => s.replace(re, to)];

// ---------- 1. delete files ----------
for (const f of ['src/pages/Ielts.jsx', 'src/data/ielts.js', 'src/components/ListeningPlayer.jsx', 'public/audio']) {
  if (existsSync(f)) { rmSync(f, { recursive: true, force: true }); console.log(`deleted  ${f}`); } else console.log(`skipped  ${f} (not found)`);
}

// ---------- 2. app shell ----------
edit('src/App.jsx', [dropLines('Ielts imports and routes', (l) => /Ielts/.test(l))]);
edit('src/components/Layouts.jsx', [dropLines('IELTS nav item', (l) => l.includes("to: '/ielts'"))]);
edit('src/pages/Dashboard.jsx', [sub('IELTS dashboard button', /<Button to="\/ielts"[^>]*>\{t\('p4\.dash\.ielts'\)\}<\/Button>/)]);
edit('src/pages/Landing.jsx', [replace(", 'IELTS']", ']')]);

// ---------- 3. API ----------
const BAR = '// ' + '='.repeat(69) + '\n';
edit('src/api/part4.js', [
  replace('Mock API for Part 4: IELTS, analytics', 'Mock API for Part 4: analytics'),
  dropLines('IELTS note + import', (l) => l.startsWith('// NOTE: IELTS') || l.includes("from '../data/ielts'")),
  between('IELTS block', BAR + '// 1. IELTS', BAR + '// 2. Personal analytics'),
  replace('// 2. Personal analytics', '// 1. Personal analytics'),
  replace('// 3. Notifications', '// 2. Notifications'),
  replace('// 4. Billing', '// 3. Billing'),
  replace('// 5. Organization portal v2', '// 4. Organization portal v2'),
  replace('export const ALL_PLANS = PLANS; // PLANS already includes the IELTS pack', 'export const ALL_PLANS = PLANS;'),
  replace(', ielts: p.ielts || 0 });', ' });'),
  replace(', ...(o.ielts ? { ieltsQuota: ieltsCredits(u) + o.ielts } : {}) });', ' });'),
]);
edit('src/api/part2.js', [
  dropLines('IELTS pack', (l) => l.includes("id: 'ielts-pack'")),
  replace(' ielts: plan.ielts || 0,', ''),
  sub('ieltsQuota spread', /, \.\.\.\(plan\.ielts \? \{[^}]*\} : \{\}\)/),
]);
edit('src/api/live.js', [
  replace('ANALYTICS_MIN, setIeltsFree, IELTS_FREE }', 'ANALYTICS_MIN }'),
  replace(' freeIelts: IELTS_FREE,', ''),
  dropLines('setIeltsFree call', (l) => l.includes('setIeltsFree(')),
]);
edit('src/api/admin2.js', [
  dropLines('IELTS_FREE import', (l) => l.includes("import { IELTS_FREE }")),
  replace(' freeIelts: IELTS_FREE,', ''),
  replace("['mcq', 'interview', 'ielts', 'seats', 'days']", "['mcq', 'interview', 'seats', 'days']"),
  replace(", ielts: realOf('vm_ielts_', 'at')", ''),
  sub('ielts demo series', /, ielts: Math\.round\(1 \+ r\(\) \* 6\) \+ inDay\(real\.ielts\)/),
  replace(", ielts: tot('ielts')", ''),
  replace(', ielts: real.ielts.length', ''),
]);
edit('src/api/metrics.js', [
  dropLines('ielts count', (l) => l.includes('const ielts = ')),
  replace(' ielts: perUser(ielts),', ''),
]);

// ---------- 4. pages ----------
edit('src/pages/Pricing.jsx', [replace("{p.ielts ? t('p4.plan.ielts', { n: p.ielts }) : t('p2.plan.includes', { m: p.mcq, i: p.interview })}", "{t('p2.plan.includes', { m: p.mcq, i: p.interview })}")]);
edit('src/pages/Checkout.jsx', [
  replace("(order.ielts ? t('p4.ok.ielts', { n: order.ielts }) : t('p2.ok.p', { m: order.mcq, i: order.interview }))", "t('p2.ok.p', { m: order.mcq, i: order.interview })"),
  replace("{plan.ielts ? t('p4.plan.ielts', { n: plan.ielts }) : t('p2.plan.includes', { m: plan.mcq, i: plan.interview })}", "{t('p2.plan.includes', { m: plan.mcq, i: plan.interview })}"),
]);
edit('src/pages/admin/AdminPricing.jsx', [
  replace("'freeIelts', ", ''),
  replace("'interview', 'ielts', 'seats', 'days'", "'interview', 'seats', 'days'"),
  replace("['price', 'mcq', 'interview', 'ielts']", "['price', 'mcq', 'interview']"),
]);
edit('src/pages/admin/AdminPayments.jsx', [
  replace(', c: usage.realCounts.ielts }', ' }'),
  replace("{stat(usage.totals.ielts, t('p5.pay.u.ielts'))}", ''),
  replace(", { name: t('p5.pay.u.ielts'), points: usage.series.map((d) => ({ label: d.label, y: d.ielts })) }", ''),
]);

// ---------- 5. translations ----------
const key = (re) => dropLines(String(re), (l) => re.test(l));
for (const lang of ['en', 'bn']) {
  edit(`src/i18n/p4.${lang}.js`, [replace('(IELTS, analytics,', '(analytics,', true), key(/^\s*"p4\.(ie\.|nav\.ielts|plan\.ielts|ok\.ielts|dash\.ielts)/)]);
  edit(`src/i18n/p5b.${lang}.js`, [key(/^\s*"p5\.(price\.f\.ielts|price\.q\.freeIelts|pay\.u\.ielts)"/), replace(', {c} IELTS attempts.', '.', true), replace(', আইইএলটিএস {c}।', '।', true)]);
  edit(`src/i18n/p8.${lang}.js`, [key(/'p8\.m\.ielts'/)]);
  edit(`src/i18n/${lang}.js`, [
    sub('soon.ielts line', /\n  'soon\.ielts\.h'.*\n/, '\n'),
    replace('Practice scores and any future IELTS band estimates are for practice only', 'Practice scores are for practice only', true),
    replace('অনুশীলনের স্কোর এবং ভবিষ্যতের আইইএলটিএস ব্যান্ড অনুমান শুধু অনুশীলনের জন্য', 'অনুশীলনের স্কোর শুধু অনুশীলনের জন্য', true),
  ]);
}
edit('src/i18n/messages.js', [key(/'No IELTS credits left\.'/)]);

// ---------- 6. README ----------
edit('README.md', [
  dropLines('IELTS note', (l) => l.startsWith('> The prototype also contains an IELTS')),
  replace(', IELTS practice, rewards', ', rewards'),
  replace('Interview, written-answer, and IELTS results', 'Interview and written-answer results'),
]);

// ---------- report anything left ----------
import { readdirSync, statSync } from 'node:fs';
const walk = (d) => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? walk(p) : [p]; });
const left = [...walk('src'), ...(existsSync('public') ? walk('public') : []), 'README.md', 'scripts/check-i18n.mjs']
  .filter((f) => existsSync(f) && /\.(jsx?|mjs|css|md|json|html|svg)$/.test(f) && /ielts|আইইএলটিএস/i.test(read(f)));
console.log('\nLeft-over mentions (should be none):');
console.log(left.length ? left.join('\n') : '(none)');
console.log(problems ? `\n${problems} step(s) did not apply, see the lines above.` : '\nAll steps applied.');
console.log('Next: npm run check:i18n && npm run build.   To undo everything: git restore . && git clean -fd');