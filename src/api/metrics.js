// Success metrics (requirements section 11), computed from the data in this browser, including seeded demo records.
// Activity-based numbers (active users, retention, streaks) use real sign-ups only. Real build: GET /admin/metrics.
import { listUsers, listOrgs, listFlags, listQuestions } from './admin';
import { listPayments, listInterviewReviews } from './admin2';
import { listSessions, listAllCodes } from './admin3';
import { COIN_RULES } from './part3';

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const DAY = 864e5;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
const avg = (list, digits = 1) => (list.length ? Number((list.reduce((a, b) => a + b, 0) / list.length).toFixed(digits)) : null);

export async function getMetrics() {
  const [users, orgs, flags, questions, payments, interviews, sessions, codes] = await Promise.all(
    [listUsers(), listOrgs(), listFlags(), listQuestions(), listPayments(), listInterviewReviews(), listSessions(), listAllCodes()],
  );
  const now = Date.now();
  const real = read('vm_users', []).filter((u) => u.role === 'personal');
  const activity = real.map((u) => {
    const times = [u.createdAt, ...(u.coins?.history || []).map((h) => h.at), ...read(`vm_results_${u.id}`, []).filter((r) => !r.demo).map((r) => r.finishedAt), ...read(`vm_interviews_${u.id}`, []).filter((r) => !r.demo).map((r) => r.finishedAt)];
    return { u, times };
  });
  const activeWithin = (days) => activity.filter((a) => a.times.some((x) => x > now - days * DAY)).length;
  // retained = came back on or after day N; only counts accounts at least N days old
  const retention = (days) => { const old = activity.filter((a) => a.u.createdAt <= now - days * DAY); return pct(old.filter((a) => a.times.some((x) => x >= a.u.createdAt + days * DAY)).length, old.length); };
  const paid = payments.filter((p) => p.status === 'paid');
  const revenue = paid.reduce((a, p) => a + p.amount, 0);
  const payers = new Set(paid.map((p) => p.userId));
  const personalPayers = paid.filter((p) => !p.org);
  const ofType = (type) => sessions.filter((s) => s.type === type);
  const perUser = (n) => (users.length ? Number((n / users.length).toFixed(1)) : null);
  const ielts = real.reduce((a, u) => a + read(`vm_ielts_${u.id}`, []).length, 0);
  const seatCodes = codes.filter((c) => c.active && c.limit);
  const orgPayments = paid.filter((p) => p.org && p.planId !== 'topup');
  const buyers = [...new Set(orgPayments.map((p) => p.userId))];

  return {
    growth: {
      users: users.length, dau: activeWithin(1), mau: activeWithin(30), ret7: retention(7), ret30: retention(30),
      streak: avg(real.map((u) => u.coins?.streak || 0)), reached: pct(real.filter((u) => (u.coins?.best || 0) >= COIN_RULES.streakGoal).length, real.length),
    },
    money: {
      revenue, conversion: pct(new Set(personalPayers.map((p) => p.userId)).size, users.length),
      perUser: users.length ? Math.round(personalPayers.reduce((a, p) => a + p.amount, 0) / users.length) : null,
      perPayer: payers.size ? Math.round(revenue / payers.size) : null,
    },
    usage: { mcq: perUser(ofType('mcq').length), interview: perUser(ofType('interview').length), ielts: perUser(ielts), completion: pct(ofType('interview').filter((s) => s.status === 'done').length, ofType('interview').length), rating: avg(interviews.map((i) => i.rating).filter(Boolean)) },
    orgs: { count: orgs.length, seats: pct(seatCodes.reduce((a, c) => a + c.used, 0), seatCodes.reduce((a, c) => a + c.limit, 0)), renewal: pct(buyers.filter((id) => orgPayments.filter((p) => p.userId === id).length > 1).length, buyers.length) },
    quality: { reported: pct(new Set(flags.map((f) => f.qid)).size, questions.length) },
  };
}
