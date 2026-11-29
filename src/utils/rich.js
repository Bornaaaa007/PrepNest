// Splits question text into plain text, code and math parts.
// A single $ opens math only when a non-space follows, and closes only after a non-space and not before a digit,
// so prices such as "$5 and $10" stay plain text. Write \$ for a literal dollar sign.
const TOKEN = /```(?:[\w+-]*\n)?([\s\S]*?)```|`([^`\n]+)`|\$\$([\s\S]+?)\$\$|(?<!\\)\$(?!\s)((?:\\.|[^$\n\\])+?)(?<!\s)\$(?!\d)/g;
const plain = (s) => s.replace(/\\\$/g, '$');

export function splitRich(text) {
  const out = []; let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push({ type: 'text', value: plain(text.slice(last, m.index)) });
    if (m[1] !== undefined) out.push({ type: 'block', value: m[1].replace(/\n$/, '') });
    else if (m[2] !== undefined) out.push({ type: 'code', value: m[2] });
    else if (m[3] !== undefined) out.push({ type: 'display', value: m[3] });
    else out.push({ type: 'math', value: m[4] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', value: plain(text.slice(last)) });
  return out;
}
