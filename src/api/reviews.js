// Reviews: written after a person's first finished mock interview, shown on the home page.
// Cloud accounts -> Supabase (table `reviews`, see supabase/migrations/20261218000000_reviews.sql).
// Demo accounts  -> localStorage, so the feature works without a backend too.
import { supabase, cloudEnabled, isCloudId } from '../lib/supabase';
import { listInterviews, rateInterview } from './part3';

const KEY = 'vm_reviews';
const skipKey = (userId) => `vm_review_skip_${userId}`;
const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const fail = (code, message) => Object.assign(new Error(message), { code });

export const REVIEW_MIN = 10;
export const REVIEW_MAX = 500;

/** "Rahim Khan" -> "Rahim K." */
export function shortName(name, show = true) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!show || !parts.length) return 'Anonymous learner';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

const fromRow = (r) => ({
  id: r.id, rating: r.rating, body: r.body, name: r.display_name, role: r.role_label || '', at: Date.parse(r.created_at),
});

const summarise = (list) => {
  const stars = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  list.forEach((r) => { stars[r.rating] += 1; });
  const avg = list.length ? Math.round((list.reduce((n, r) => n + r.rating, 0) / list.length) * 10) / 10 : 0;
  return { count: list.length, avg, stars };
};

/** Public reviews for the home page: { reviews, summary }. Never throws; an empty result shows the empty state. */
export async function loadPublicReviews(limit = 30) {
  const local = read(KEY, []).map((r) => ({ ...r }));
  let cloud = [];
  let summary = null;
  if (cloudEnabled) {
    try {
      const [{ data, error }, { data: s, error: e2 }] = await Promise.all([
        supabase.from('reviews').select('id, rating, body, display_name, role_label, created_at')
          .eq('hidden', false).order('created_at', { ascending: false }).limit(limit),
        supabase.rpc('review_summary'),
      ]);
      if (error) throw error;
      cloud = data.map(fromRow);
      if (!e2 && s) summary = { count: s.count, avg: Number(s.avg), stars: { 1: s.stars['1'], 2: s.stars['2'], 3: s.stars['3'], 4: s.stars['4'], 5: s.stars['5'] } };
    } catch { /* offline or table not created yet: fall through to local reviews */ }
  }
  const reviews = [...cloud, ...local].sort((a, b) => b.at - a.at).slice(0, limit);
  return { reviews, summary: cloud.length && !local.length && summary ? summary : summarise(reviews) };
}

/** The review this user already wrote, or null. */
export async function getMyReview(user) {
  if (isCloudId(user.id)) {
    const { data, error } = await supabase.from('reviews').select('id, rating, body, display_name, role_label, created_at')
      .eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data ? fromRow(data) : null;
  }
  return read(KEY, []).find((r) => r.userId === user.id) || null;
}

/** True when this person finished at least one interview and has not reviewed PrepNest yet. */
export async function canReview(user) {
  try {
    if (await getMyReview(user)) return false;
    return (await listInterviews(user.id)).length > 0;
  } catch { return false; }
}

export const wasAskedBefore = (userId) => localStorage.getItem(skipKey(userId)) === '1';
export const markAsked = (userId) => localStorage.setItem(skipKey(userId), '1');

/** Saves the review. Returns the saved review. */
export async function submitReview(user, { interviewId, rating, body, showName = true }) {
  const text = String(body || '').trim();
  if (!(rating >= 1 && rating <= 5)) throw fail('rating', 'Pick a star rating first.');
  if (text.length < REVIEW_MIN) throw fail('short', `Write at least ${REVIEW_MIN} characters.`);
  if (text.length > REVIEW_MAX) throw fail('long', `Keep it under ${REVIEW_MAX} characters.`);

  if (isCloudId(user.id)) {
    const { data, error } = await supabase.rpc('submit_review', { p_interview: interviewId || null, p_rating: rating, p_body: text, p_show_name: showName });
    if (error) throw fail(/already/.test(error.message) ? 'dup' : 'server', /already/.test(error.message) ? 'You already reviewed PrepNest. Thank you!' : error.message);
    try { await rateInterview(user.id, interviewId, rating); } catch { /* the private rating is optional */ }
    return fromRow(data);
  }

  const list = read(KEY, []);
  if (list.some((r) => r.userId === user.id)) throw fail('dup', 'You already reviewed PrepNest. Thank you!');
  const review = {
    id: `rv_${Math.random().toString(36).slice(2, 9)}`, userId: user.id, interviewId: interviewId || null, rating, body: text,
    name: shortName(user.name, showName), role: user.prep?.designation || '', at: Date.now(),
  };
  write(KEY, [review, ...list]);
  try { await rateInterview(user.id, interviewId, rating); } catch { /* optional */ }
  return review;
}
