// Finds likely duplicate questions (requirements section 5). A warning for editors, not an automatic block.
const clean = (s) => String(s ?? '').toLowerCase().replace(/[?!.,;:"'“”‘’।]/g, ' ').replace(/\s+/g, ' ').trim();
const numbers = (s) => (s.match(/[\p{N}]+/gu) || []).join();
const prepare = (q) => { const text = clean(q.text); return { q, text, words: new Set(text.split(' ')), nums: numbers(text), options: new Set((q.options || []).map(clean).filter(Boolean)) }; };

function same(a, b) {
  if (!a.text || a.q.lang !== b.q.lang) return false;
  const written = !a.options.size && !b.options.size; // short / open questions have no options to compare
  if (!written) {
    const shared = [...a.options].filter((o) => b.options.has(o)).length;
    if (shared < 2) return false;
  }
  if (a.text === b.text) return true;
  if (a.nums !== b.nums || a.words.size < 5) return false; // same wording with other numbers is a new question
  const common = [...a.words].filter((w) => b.words.has(w)).length;
  return common / (a.words.size + b.words.size - common) >= 0.8;
}
export function createMatcher(bank) {
  const list = bank.filter((q) => q.status !== 'archived').map(prepare);
  return (q) => { const x = prepare(q); return list.filter((y) => y.q.id !== q.id && same(x, y)).map((y) => y.q); };
}
/** Ids of every non-archived question that has at least one look-alike. */
export function duplicateIds(bank) {
  const match = createMatcher(bank);
  return new Set(bank.filter((q) => q.status !== 'archived' && match(q).length).map((q) => q.id));
}
