// CV text extraction and profile pre-fill (FR-6.1). Runs fully in the browser; the file is not uploaded anywhere.
// .docx: read word/document.xml from the zip. .pdf: only text that is stored uncompressed can be read, so a PDF may give
// little or nothing. Production should use a parser service. Whatever is found is only a suggestion the user edits.

async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter(); w.write(bytes); w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

async function docxText(buf) {
  const dv = new DataView(buf); const u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return '';
  let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true); const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true); const extraLen = dv.getUint16(p + 30, true); const cmtLen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.slice(p + 46, p + 46 + nameLen));
    if (name === 'word/document.xml') {
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const data = u8.slice(start, start + csize);
      const raw = method === 0 ? data : await inflateRaw(data);
      return new TextDecoder().decode(raw).replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    }
    p += 46 + nameLen + extraLen + cmtLen;
  }
  return '';
}

export async function extractCvText(file) {
  try {
    const buf = await file.arrayBuffer();
    if (/\.docx$/i.test(file.name)) return await docxText(buf);
    // PDF (or anything else): keep printable runs; compressed streams will not show up
    return new TextDecoder('latin1').decode(new Uint8Array(buf)).replace(/[^\x20-\x7e\n]+/g, ' ');
  } catch { return ''; }
}

const DEGREES = [['phd', /\b(ph\.?d|doctorate)\b/i], ['master', /\b(m\.?sc|msc|master'?s?|m\.?s\.?|mba)\b/i], ['bachelor', /\b(b\.?sc|bsc|bachelor'?s?|b\.?eng|b\.?tech)\b/i], ['diploma', /\bdiploma\b/i]];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Suggests profile fields from CV text. Returns only what it could find. */
export function suggestProfile(text, { skills = [], majors = [] } = {}) {
  const out = { skills: [], education: null, years: null };
  if (!text || text.trim().length < 20) return out;
  skills.forEach((s) => {
    const names = [s.en, ...s.en.split(/\s*[\/&()]\s*/)].filter((x) => x && x.length >= 2);
    if (names.some((n) => new RegExp(`(^|[^a-z0-9])${esc(n)}(?![a-z0-9])`, 'i').test(text))) out.skills.push(s.id);
  });
  const degree = DEGREES.find(([, re]) => re.test(text))?.[0];
  const major = majors.find((m) => m.en.split(/\s*\/\s*/).some((n) => new RegExp(`(^|[^a-z])${esc(n)}(?![a-z])`, 'i').test(text)) || (m.id === 'cse' && /software engineering/i.test(text)));
  if (degree || major) out.education = { degree: degree || '', field: major?.id || '' };
  const ys = [...text.matchAll(/(\d{1,2})\+?\s*(?:years?|yrs?)\b/gi)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 40);
  if (ys.length) out.years = Math.max(...ys);
  return out;
}
