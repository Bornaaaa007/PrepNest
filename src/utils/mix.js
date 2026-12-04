// Chooses MCQs by difficulty. FR-5.1 (learner's choice) and FR-4.4 (level and basics check adjust difficulty).
// Share of a session per level when the learner leaves difficulty on "recommended".
const READINESS_MIX = { // basics-quiz result: a clear gap makes the set easier
  needs: { easy: 0.4, medium: 0.5, hard: 0.1 },
  not: { easy: 0.7, medium: 0.3, hard: 0 },
};
const LEVEL_MIX = { // experience level from the profile (requirements 4.4); thresholds are an assumption to confirm
  fresher: { easy: 0.4, medium: 0.5, hard: 0.1 },
  junior: { easy: 0.25, medium: 0.5, hard: 0.25 },
  mid: { easy: 0.1, medium: 0.4, hard: 0.5 },
};
/** The basics-quiz result wins when it shows a gap; otherwise the profile's experience level decides. */
const mixFor = (opts) => READINESS_MIX[opts?.readiness] || LEVEL_MIX[opts?.level] || null;
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

export const isAdjusted = (opts) => !!mixFor(opts);
export const adjustedBy = (opts) => (READINESS_MIX[opts?.readiness] ? 'readiness' : LEVEL_MIX[opts?.level] ? 'level' : null);

// opts = { readiness: 'ready'|'needs'|'not', level: 'fresher'|'junior'|'mid' }; both optional
export function pickQuestions(pool, count, opts) {
  const mix = mixFor(opts);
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
