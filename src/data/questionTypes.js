// Question types and levels (requirements v1.1, FR-5.3 / FR-5.4).
// A question without a `type` is an MCQ, so every existing question and saved result keeps working.
export const TYPES = ['mcq', 'short', 'open'];
export const LEVELS = ['fresher', 'junior', 'mid']; // same names as `prep.level`; a question may also be 'all' (any level)

// Types a practice session can run. Short / open answers are graded by api/written.js (alignment slice 4).
export const SESSION_TYPES = ['mcq', 'short', 'open'];

export const typeOf = (q) => q?.type || 'mcq';
export const levelOf = (q) => q?.level || 'all';
export const isMcq = (q) => typeOf(q) === 'mcq';

/** Types that actually occur in a list of questions, in the fixed order of TYPES. */
export const typesIn = (list) => TYPES.filter((k) => list.some((q) => typeOf(q) === k));
/** Types worth offering to a learner: present in the list AND runnable in a session. */
export const offeredTypes = (list) => typesIn(list).filter((k) => SESSION_TYPES.includes(k));

/** Rubric criteria as a clean array. Accepts an array or text with one criterion per line (or separated by | from a CSV file). */
export const rubricLines = (r) => (Array.isArray(r) ? r : String(r ?? '').split(/\r?\n|\|/)).map((x) => String(x).trim()).filter(Boolean);
export const isWritten = (q) => typeOf(q) !== 'mcq';
