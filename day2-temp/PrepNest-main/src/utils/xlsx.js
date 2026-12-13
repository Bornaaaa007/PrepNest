// Minimal .xlsx reader (first sheet, cell values only), so no extra package is needed.
const MAX_XML = 20 * 1024 * 1024; // stops a tiny file from expanding without limit
const MAX_ROWS = 5000;
const bad = () => new Error('bad xlsx');

function entries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw bad();
  const map = new Map();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw bad();
    const nameLen = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    map.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen)), {
      method: view.getUint16(at + 10, true), data: bytes.subarray(start, start + view.getUint32(at + 20, true)),
    });
    at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return map;
}

async function xml(files, name) {
  const f = files.get(name);
  if (!f) return null;
  let stream = new Blob([f.data]).stream();
  if (f.method === 8) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
  else if (f.method !== 0) throw bad();
  const reader = stream.getReader(); const parts = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_XML) { reader.cancel(); throw bad(); }
    parts.push(value);
  }
  return new DOMParser().parseFromString(await new Blob(parts).text(), 'application/xml');
}

const all = (node, tag) => [...(node?.getElementsByTagNameNS('*', tag) || [])];
const textOf = (node) => all(node, 't').filter((x) => x.parentNode.localName !== 'rPh').map((x) => x.textContent).join('');
const column = (ref) => [...ref.replace(/[^A-Z]/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Returns rows of strings, like parseCsv. Blank rows are dropped. */
export async function readXlsx(buffer) {
  const files = entries(new Uint8Array(buffer));
  const first = all(await xml(files, 'xl/workbook.xml'), 'sheet')[0];
  const relId = first && [...first.attributes].find((a) => a.localName === 'id' && a.prefix)?.value;
  const rel = all(await xml(files, 'xl/_rels/workbook.xml.rels'), 'Relationship').find((r) => r.getAttribute('Id') === relId);
  if (!rel) throw bad();
  const target = rel.getAttribute('Target');
  const sheet = await xml(files, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  if (!sheet) throw bad();
  const shared = all(await xml(files, 'xl/sharedStrings.xml'), 'si').map(textOf);
  return all(sheet, 'row').slice(0, MAX_ROWS + 1).map((row) => {
    const cells = [];
    all(row, 'c').forEach((c, i) => {
      const ref = c.getAttribute('r');
      const at = ref ? column(ref) : i;
      if (at < 0 || at > 100) return;
      const type = c.getAttribute('t');
      const v = all(c, 'v')[0]?.textContent ?? '';
      cells[at] = type === 's' ? shared[Number(v)] ?? '' : type === 'inlineStr' ? textOf(c) : v;
    });
    return Array.from(cells, (x) => x ?? '');
  }).filter((r) => r.some((x) => x.trim()));
}
