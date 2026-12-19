// Serves admin-managed content (approved questions, catalog, pricing and rules) to the learner app.
// Demo: reads the admin stores in localStorage. Real build: replace with GET /content and GET /config.
import { questions, bank, retiredQuestions } from '../data/questions';
import { majors, employers } from '../data/catalog';
import { common, technical } from '../data/interviewBank';
import { skillList, skillBank, targetRoles, roleBank, BASE_SKILLS, BASE_ROLES } from '../data/profile';
import { PLANS, PRICE_VERSION } from './part2';
import { COIN_RULES } from './part3';
import { ORG_PLANS, TOPUP, ANALYTICS_MIN } from './part4';
import { setQuotas, FREE_MCQ, FREE_INTERVIEW, UNLOCK_MCQ, UNLOCK_INTERVIEW } from './index';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const swap = (target, next) => target.splice(0, target.length, ...next);
let base; // built-in defaults, captured before the first overlay

export function applyLive() {
  base ||= structuredClone({
    common, technical, questions, majors, employers, PLANS, ORG_PLANS, TOPUP, COIN_RULES,
    quotas: { freeMcq: FREE_MCQ, freeInterview: FREE_INTERVIEW, unlockMcq: UNLOCK_MCQ, unlockInterview: UNLOCK_INTERVIEW },
  });
  const content = read('vm_adm');
  const admin = read('vm_adm2');
  const catalog = admin?.catalog;
  const config = admin?.config;

  // Archived subjects / topics hide their questions from new sessions.
  const off = new Set();
  catalog?.subjects.forEach((s) => {
    if (s.active === false) off.add(s.en);
    s.topics.forEach((x) => { if (x.active === false) off.add(`${s.en}/${x.en}`); });
  });
  const known = new Set(content?.questions?.map((q) => q.id));
  // an admin store seeded before an app update does not hold the newer built-in questions, so add them
  const all = content?.questions ? [...content.questions, ...base.questions.filter((q) => !known.has(q.id))] : base.questions;
  bank.clear();
  [...retiredQuestions, ...base.questions, ...all].forEach((q) => bank.set(q.id, q)); // old results can still open archived questions
  swap(questions, all.filter((q) => (!q.status || q.status === 'approved') && !off.has(q.subject) && !off.has(`${q.subject}/${q.topic}`)));

  const iv = read('vm_adm_iv');
  Object.assign(common, base.common, iv?.common);
  Object.entries(base.technical).forEach(([k, list]) => swap(technical[k], (iv?.technical?.[k] || list).filter((x) => !x.archived)));

  // target roles, role-to-profile mapping and skills list (admin: Roles and skills)
  const pc = read('vm_profilecfg');
  const on = (x) => x.active !== false;
  swap(skillBank, pc?.skills || BASE_SKILLS); swap(skillList, skillBank.filter(on));
  swap(roleBank, pc?.roles || BASE_ROLES); swap(targetRoles, roleBank.filter(on));

  swap(majors, catalog?.majors || base.majors);
  swap(employers, (catalog?.employers || base.employers).filter((e) => e.track === 'tech')); // BCS / bank employers are retired (still resolvable through findEmployer)

  // saved prices / coin rules count only if they were saved for the current price list; an older build's copy is ignored
  const fresh = config?.priceVersion === PRICE_VERSION;
  swap(PLANS, fresh && config.plans ? config.plans : base.PLANS);
  swap(ORG_PLANS, fresh && config.orgPlans ? config.orgPlans : base.ORG_PLANS);
  Object.assign(TOPUP, base.TOPUP, config?.topup);
  Object.assign(COIN_RULES, base.COIN_RULES, fresh ? config.coins : null);
  const q = { ...base.quotas, ...config?.quotas };
  setQuotas(q);
  Object.assign(ANALYTICS_MIN, { mcq: q.unlockMcq, interview: q.unlockInterview });
}

export function startLiveContent() {
  applyLive();
  window.addEventListener('vm:content', applyLive); // saved in this tab
  window.addEventListener('storage', applyLive); // saved in another tab
}
