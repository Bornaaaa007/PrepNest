// Showcase accounts for the demo (localStorage build). Seeded the first time one of these emails logs in.
// All five use the password  Demo@1234  and the OTP 123456 where a code is asked.
//   1. rafi.candidate@prepnest.test   job candidate, Software Engineer, rich history, paid Weekly pack, 12-day streak
//   2. nusrat.student@prepnest.test   student, course vivas, history, Student pack, 6-day streak
//   3. tahsin.coins@prepnest.test     candidate on a 29-day streak with 260 coins (claim today = 30-day free reward; redeem 25 / 200 coins)
//   4. mim.invited@prepnest.test      candidate invited by Rafi: first real session pays Rafi 50 and Mim 20 coins
//   5. kamal.org@prepnest.test        approved training center, Viva pack, join codes, 16 demo students in the portal
// Admin and editor demo staff already exist: admin@prepnest.test / admin123, editor@prepnest.test / editor123.
import { seedAnalyticsDemo, seedOrgDemo, pushNotification } from './part4';
import { dayKey } from './part3';

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const DAY = 864e5;
export const SEED_PASSWORD = 'Demo@1234';
const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, '');

const tx = (type, amount, label, daysAgo) => ({ id: `tx_seed_${type}_${daysAgo}_${amount}`, type, amount, label, at: Date.now() - daysAgo * DAY, day: dayKey(-daysAgo) });
/** Coin wallet in the same shape as api/part3 getRewards(). Daily logins are 5 coins flat (slides). */
function wallet({ streak, best, claimedToday = false, history, pendingFree = 0 }) {
  const claimed = Array.from({ length: Math.min(streak, 60) }, (_, i) => dayKey(-(streak - 1 - i) - (claimedToday ? 0 : 1)));
  const h = [...history].sort((a, b) => b.at - a.at);
  return { balance: h.reduce((a, x) => a + x.amount, 0), streak, best: best ?? streak, lastClaim: claimed[claimed.length - 1] || null, claimed, pendingFree, history: h };
}
const dailies = (n, from = 1) => Array.from({ length: n }, (_, i) => tx('daily', 5, `Day ${n - i} login`, from + i));

const candidatePrep = (extra = {}) => ({
  track: 'tech', employer: 'tech', designation: 'tech-swe', major: 'cse', targetRole: 'swe',
  education: [{ degree: 'bachelor', field: 'cse', institution: 'Jagannath University', year: '2025' }],
  experience: { fresher: false, years: 1, items: [{ title: 'Junior Frontend Developer', org: 'Dhaka Soft', duration: '1 year', skills: 'React, Tailwind' }] },
  skills: ['dsa', 'oop', 'js', 'react', 'git', 'sql'], extraSkills: [], level: 'junior', fit: 'good', github: '', ...extra,
});

const SEEDS = [
  {
    id: 'seed_rafi', email: 'rafi.candidate@prepnest.test', name: 'Rafi Ahmed', kind: 'candidate',
    prep: candidatePrep(), analytics: true,
    patch: {
      quota: { mcq: 6, interview: 3, coding: 5 }, bought: { mcq: 0, interview: 5, coding: 5 }, mcqUnlimitedUntil: Date.now() + 5 * DAY,
      orders: [{ id: 'ord_seed_rafi', userId: 'seed_rafi', planId: 'iv-week', method: 'bkash', amount: 220, mcq: 0, interview: 5, status: 'paid', at: Date.now() - 2 * DAY, expiresAt: Date.now() + 5 * DAY }],
    },
    coins: wallet({ streak: 12, best: 12, history: [tx('profile', 20, 'Profile setup completed', 14), ...dailies(12, 1), tx('mcq_first', 10, 'MCQ session completed', 13), tx('interview_first', 10, 'Mock interview completed', 12), tx('invite', 50, 'Friend completed first session', 3)] }),
  },
  {
    id: 'seed_nusrat', email: 'nusrat.student@prepnest.test', name: 'Nusrat Jahan', kind: 'student',
    prep: { kind: 'student', track: 'tech', employer: 'tech', designation: 'tech-swe', major: 'cse', education: [{ degree: 'bachelor', field: 'cse', institution: 'Jagannath University', year: '2027' }], courses: [], skills: [], extraSkills: [], github: '', experience: { fresher: true, years: 0, items: [] } },
    analytics: true,
    patch: {
      quota: { mcq: 4, interview: 1, coding: 0 }, courseCredits: 5, courses: [], bought: { mcq: 0, interview: 0, coding: 0 },
      orders: [{ id: 'ord_seed_nusrat', userId: 'seed_nusrat', planId: 'st-5', method: 'nagad', amount: 150, mcq: 0, interview: 0, status: 'paid', at: Date.now() - 6 * DAY, expiresAt: null }],
    },
    coins: wallet({ streak: 6, history: [tx('profile', 20, 'Profile setup completed', 9), ...dailies(6, 1), tx('mcq_first', 10, 'MCQ session completed', 8)] }),
  },
  {
    id: 'seed_tahsin', email: 'tahsin.coins@prepnest.test', name: 'Tahsin Karim', kind: 'candidate',
    prep: candidatePrep({ designation: 'tech-swe' }), analytics: false,
    patch: { quota: { mcq: 2, interview: 1, coding: 0 } },
    // 260 coins (20 + 10 + 10 + 50 - 25 + 29 x 5 + 50) and a 29-day streak ending yesterday: claim today for the 30-day reward,
    // then redeem 25 for an MCQ pack or 200 for a mock interview
    coins: wallet({ streak: 29, best: 29, history: [tx('profile', 20, 'Profile setup completed', 40), tx('mcq_first', 10, 'MCQ session completed', 38), tx('interview_first', 10, 'Mock interview completed', 36), tx('invite', 50, 'Friend completed first session', 20), tx('redeem', -25, 'Redeemed for 1 MCQ session', 15), ...dailies(29, 1), tx('invite', 50, 'Friend completed first session', 10)] }),
  },
  {
    id: 'seed_mim', email: 'mim.invited@prepnest.test', name: 'Mim Akter', kind: 'candidate',
    prep: candidatePrep({ experience: { fresher: true, years: 0, items: [] }, level: 'fresher', fit: 'gap' }), analytics: false,
    patch: { invitedBy: 'seed_rafi', quota: { mcq: 2, interview: 1, coding: 0 } },
    coins: wallet({ streak: 1, history: [tx('profile', 20, 'Profile setup completed', 1), tx('daily', 5, 'Day 1 login', 0)], claimedToday: true }),
  },
];
const ORG = { id: 'o_seed_kamal', email: 'kamal.org@prepnest.test', name: 'Kamal Hossain' };
const RAFI_EMAIL = 'rafi.candidate@prepnest.test';

/** The Billing page reads payments from `vm_orders`, so a seeded paid plan must be there too, not only on the user. */
function addOrders(orders) {
  const saved = read('vm_orders', []);
  const missing = orders.filter((o) => !saved.some((x) => x.id === o.id));
  if (missing.length) write('vm_orders', [...missing, ...saved]);
}

/** Adds the account (if missing) and its data once. Cheap no-op for any other identifier. */
export async function ensureDemoAccounts(hash, identifier) {
  const key = norm(identifier || '');
  const hit = SEEDS.find((s) => s.email === key) || (ORG.email === key ? ORG : null);
  if (!hit) return;
  const now = Date.now();
  // payments for the Billing page; also run for accounts seeded by an earlier build that did not add them
  addOrders(hit === ORG
    ? [{ id: 'ord_seed_kamal', userId: ORG.id, planId: 'viva-5', method: 'bank', amount: 12000, status: 'paid', at: now - 10 * DAY, expiresAt: now + 80 * DAY, org: true }]
    : hit.patch?.orders || []);
  const users = read('vm_users', []);
  if (users.some((u) => u.id === hit.id) && localStorage.getItem(`vm_seeded_${hit.id}`)) return;
  if (hit === ORG) {
    const user = { id: ORG.id, role: 'org', key: ORG.email, name: ORG.name, contact: ORG.email, password: hash(SEED_PASSWORD), status: 'approved', createdAt: now - 30 * DAY,
      orgInfo: { name: 'Dhaka Job Prep Academy', phone: '01700000000', address: 'Motijheel, Dhaka', license: 'TL-2026-0142', logo: '' } };
    write('vm_users', [...users.filter((u) => u.id !== ORG.id), user]);
    write(`vm_orgplan_${ORG.id}`, { planId: 'viva-5', seats: 50, baseSeats: 50, extraSeats: 0, interviewsPer: 5, mcqPer: 0, startedAt: now - 10 * DAY, expiresAt: now + 80 * DAY });
    const codes = read('vm_codes', []).filter((c) => c.orgId !== ORG.id);
    write('vm_codes', [{ code: 'DJPA2026', orgId: ORG.id, orgName: 'Dhaka Job Prep Academy', limit: 50, expiresAt: now + 80 * DAY, active: true, createdAt: now - 10 * DAY },
      { code: 'DJPAEVE1', orgId: ORG.id, orgName: 'Dhaka Job Prep Academy', limit: 25, expiresAt: now + 80 * DAY, active: true, createdAt: now - 5 * DAY }, ...codes]);
    localStorage.setItem(`vm_seeded_${ORG.id}`, '1');
    await seedOrgDemo(user);
    pushNotification(user.id, { key: 'seed_plan', type: 'plan', title: { en: 'Viva pack active', bn: 'ভাইভা প্যাক চালু আছে' }, body: { en: '5 vivas per student, 50 seats, 80 days left.', bn: 'প্রতি শিক্ষার্থী ৫টি ভাইভা, ৫০ সিট, ৮০ দিন বাকি।' }, link: '/org' });
    return;
  }
  // Mim was invited by Rafi: Rafi must exist before Mim's first session, or Rafi's invite reward is lost
  if (hit.id === 'seed_mim') await ensureDemoAccounts(hash, RAFI_EMAIL);
  const user = { id: hit.id, role: 'personal', kind: hit.kind, key: hit.email, name: hit.name, contact: hit.email, password: hash(SEED_PASSWORD), lang: 'en',
    prep: hit.prep, org: null, quota: { mcq: 2, interview: 1 }, createdAt: now - 45 * DAY, coins: hit.coins, ...hit.patch };
  write('vm_users', [...read('vm_users', []).filter((u) => u.id !== hit.id), user]); // read again: seeding Rafi above may have added him
  localStorage.setItem(`vm_seeded_${hit.id}`, '1');
  if (hit.analytics) await seedAnalyticsDemo(user); // 14 MCQ sessions, mock interviews / vivas, mistake notebook
  pushNotification(user.id, { key: 'seed_welcome', type: 'system', title: { en: 'Welcome back', bn: 'স্বাগতম' }, body: { en: 'Your demo history, coins and plan are loaded.', bn: 'আপনার ডেমো ইতিহাস, কয়েন ও প্ল্যান লোড হয়েছে।' } });
}

/**
 * Fills the account that is logged in right now with showcase data (history, coins, quota, plan).
 * Run it from the browser console (npm run dev):
 *   const m = await import('/src/api/seedAccounts.js'); await m.seedCurrentUser(); location.reload();
 * Works for a student or a job candidate; keeps the person's name, email and password.
 */
export async function seedCurrentUser() {
  const id = localStorage.getItem('vm_auth');
  const users = read('vm_users', []);
  const me = users.find((u) => u.id === id);
  if (!me) throw new Error('Log in first, then run this again.');
  if (me.role !== 'personal') throw new Error('This helper fills student and candidate accounts only.');
  const student = me.kind === 'student';
  const base = SEEDS.find((s) => s.kind === (student ? 'student' : 'candidate') && s.analytics);
  const now = Date.now();
  const coins = JSON.parse(JSON.stringify(base.coins).replaceAll(base.id, me.id));
  const user = {
    ...me, prep: me.prep?.track ? me.prep : base.prep, ...base.patch, coins, createdAt: Math.min(me.createdAt || now, now - 30 * DAY),
    orders: base.patch.orders.map((o) => ({ ...o, id: `ord_seed_${me.id}`, userId: me.id })),
  };
  write('vm_users', users.map((u) => (u.id === me.id ? user : u)));
  await seedAnalyticsDemo(user); // 14 MCQ sessions, mock interviews / vivas, mistake notebook
  pushNotification(me.id, { key: 'seed_welcome', type: 'system', title: { en: 'Welcome back', bn: 'স্বাগতম' }, body: { en: 'Your demo history, coins and plan are loaded.', bn: 'আপনার ডেমো ইতিহাস, কয়েন ও প্ল্যান লোড হয়েছে।' } });
  return user.id;
}
