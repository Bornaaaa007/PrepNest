// Runs the user's code against a problem's tests. JavaScript and Python run in a Web Worker; C++ uses Judge0.
export const LANGUAGES = { js: 'JavaScript', py: 'Python', cpp: 'C++' };

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
const params = (p) => p.starter.slice(p.starter.indexOf('(') + 1, p.starter.indexOf(')')).split(',').map((s) => s.trim()).filter(Boolean);

// ---------- C++ types, worked out from the test values ----------
function merge(a, b) {
  if (a === null) return b;
  if (b === null || a === b) return a;
  if (a.of !== undefined && b.of !== undefined) return { of: merge(a.of, b.of) };
  const nums = ['int', 'long long', 'double'];
  if (nums.includes(a) && nums.includes(b)) return nums[Math.max(nums.indexOf(a), nums.indexOf(b))];
  throw new Error('unsupported');
}
function typeOf(v) {
  if (typeof v === 'boolean') return 'bool';
  if (typeof v === 'string') return 'string';
  if (typeof v === 'number') return !Number.isInteger(v) ? 'double' : Math.abs(v) > 2147483647 ? 'long long' : 'int';
  if (Array.isArray(v)) return { of: v.map(typeOf).reduce(merge, null) };
  throw new Error('unsupported'); // trees, maps and null
}
const name = (t) => (t === null ? 'int' : t.of !== undefined ? `vector<${name(t.of)}>` : t);
const literal = (v) => (Array.isArray(v) ? `{${v.map(literal).join(',')}}` : JSON.stringify(v));

function signature(p) {
  try {
    const args = params(p).map((_, i) => name(p.tests.map(([a]) => typeOf(a[i])).reduce(merge, null)));
    return { args, ret: name(p.tests.map(([, e]) => typeOf(e)).reduce(merge, null)) };
  } catch { return null; }
}

export function starterFor(lang, p) {
  if (lang === 'js') return p.starter;
  if (lang === 'py') return `def ${p.fn}(${params(p).join(', ')}):\n    # write your code here\n    pass\n`;
  const s = signature(p);
  if (!s) return '// C++ is not available for this problem (it uses trees, maps or mixed values).\n';
  return `${s.ret} ${p.fn}(${params(p).map((n, i) => `${s.args[i]} ${n}`).join(', ')}) {\n    // write your code here\n}\n`;
}

// ---------- JavaScript and Python ----------
const JS_WORKER = `onmessage = ({ data: { code, fn, tests } }) => {
  const logs = [];
  console.log = (...a) => { if (logs.length < 50) logs.push(a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); };
  postMessage({ ready: true });
  try {
    const f = new Function(code + '\\n;return ' + fn + ';')();
    const got = tests.map(([args]) => { try { return { value: f(...structuredClone(args)) }; } catch (e) { return { error: String(e) }; } });
    postMessage({ got, logs });
  } catch (e) { postMessage({ error: String(e), logs }); }
};`;

const PY_WORKER = `importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js');
onmessage = async ({ data: { code, fn, tests } }) => {
  const logs = [];
  try {
    const py = await loadPyodide();
    py.setStdout({ batched: (s) => { if (logs.length < 50) logs.push(s); } });
    postMessage({ ready: true });
    py.runPython(code);
    py.globals.set('_tests', JSON.stringify(tests));
    py.globals.set('_fn', fn);
    const out = py.runPython([
      'import json',
      'def _run():',
      '    res = []',
      '    for args, _ in json.loads(_tests):',
      '        try:',
      '            res.append(json.dumps({"value": globals()[_fn](*args)}))',
      '        except Exception as e:',
      '            res.append(json.dumps({"error": repr(e)}))',
      '    return "[" + ",".join(res) + "]"',
      '_run()',
    ].join('\\n'));
    postMessage({ got: JSON.parse(out), logs });
  } catch (e) { postMessage({ error: String(e.message || e), logs }); }
};`;

function inWorker(source, payload) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const worker = new Worker(url);
    let timer;
    const done = (r) => { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(url); resolve(r); };
    const limit = (ms, error) => { clearTimeout(timer); timer = setTimeout(() => done({ error }), ms); };
    limit(60000, 'Could not load the language. Check your internet.');
    worker.onmessage = ({ data }) => (data.ready ? limit(5000, 'Time limit exceeded. Check for an endless loop.') : done(data));
    worker.onerror = (e) => done({ error: e.message });
    worker.postMessage(payload);
  });
}

// ---------- C++ ----------
export function cppProgram(code, p) {
  const s = signature(p);
  if (!s) throw new Error('C++ is not available for this problem. Use JavaScript or Python.');
  const calls = p.tests.map(([args]) => `  {\n${args.map((a, i) => `    ${s.args[i]} a${i} = ${literal(a)};\n`).join('')}    auto r = ${p.fn}(${args.map((_, i) => `a${i}`).join(', ')});\n    cout << "\\n@@" << J(r) << endl;\n  }`).join('\n');
  return `#include <bits/stdc++.h>
using namespace std;
${code}
string J(bool v) { return v ? "true" : "false"; }
string J(const string& v) { string o = "\\""; for (char c : v) { if (c == '"' || c == '\\\\') o += '\\\\'; if (c == '\\n') o += "\\\\n"; else o += c; } return o + "\\""; }
template <class T> typename enable_if<is_arithmetic<T>::value, string>::type J(T v) { ostringstream o; o << setprecision(15) << v; return o.str(); }
template <class T> string J(const vector<T>& v) { string o = "["; bool first = true; for (const auto& x : v) { if (!first) o += ","; first = false; o += J(x); } return o + "]"; }
int main() {
${calls}
}
`;
}

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = (s) => (s ? new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0))) : '');

async function runCpp(code, p) {
  const res = await fetch('https://ce.judge0.com/submissions?base64_encoded=true&wait=true', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language_id: 54, source_code: b64(cppProgram(code, p)) }),
  });
  if (!res.ok) throw new Error(`Compiler service error (${res.status}). Try again in a moment.`);
  const r = await res.json();
  const lines = unb64(r.stdout).split('\n');
  const got = lines.filter((l) => l.startsWith('@@')).map((l) => ({ value: JSON.parse(l.slice(2)) }));
  const logs = lines.filter((l) => l && !l.startsWith('@@'));
  if (got.length < p.tests.length) return { error: unb64(r.compile_output) || unb64(r.stderr) || r.status?.description, logs };
  return { got, logs };
}

export async function runTests(lang, code, p) {
  const payload = { code, fn: p.fn, tests: p.tests };
  const out = lang === 'cpp' ? await runCpp(code, p) : await inWorker(lang === 'py' ? PY_WORKER : JS_WORKER, payload);
  if (!out.got) return out;
  return {
    logs: out.logs,
    results: p.tests.map(([args, expected], i) => {
      const { value, error } = out.got[i];
      return { args, expected, got: error ?? String(canon(value)), pass: !error && canon(value) === canon(expected) };
    }),
  };
}