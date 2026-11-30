// Chooses MCQs by difficulty. FR-5.1 (learner's choice) and FR-4.4 (readiness check adjusts difficulty).
const MIX = { // share of a session per level when the learner leaves difficulty on "recommended"
  needs: { easy: 0.4, medium: 0.5, hard: 0.1 },
  not: { easy: 0.7, medium: 0.3, hard: 0 },
};
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

export const isAdjusted = (level) => level in MIX;

export function pickQuestions(pool, count, level) {
  const mix = MIX[level];
  if (!mix) return shuffle(pool).slice(0, count);
  const left = { easy: [], medium: [], hard: [] };
  shuffle(pool).forEach((q) => (left[q.difficulty] || left.medium).push(q));
  const total = Math.min(count, pool.length);
  const out = [];
  Object.keys(left).forEach((k) => out.push(...left[k].splice(0, Math.floor(total * mix[k]))));
  // fill what is left over (rounding, or a level that ran out) from the easiest questions available
  const rest = [...left.easy, ...left.medium, ...left.hard];
  out.push(...rest.slice(0, total - out.length));
  return shuffle(out);
}
