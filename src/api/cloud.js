// Supabase implementation of accounts and interview reports (backend phase 1).
// index.js and part3.js call into this file for cloud accounts; demo accounts keep using localStorage.
import { supabase } from '../lib/supabase';

import { walletFields } from './wallet';

const fail = (code, message) => Object.assign(new Error(message), { code });
const isEmail = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(s).trim());

/**
 * Supabase signs people in with email or phone. Phone sign-up needs an SMS provider, so until
 * one is connected a Bangladeshi phone number is stored as a private placeholder email.
 * NOTE: that means phone numbers are not verified yet (see SUPABASE_SETUP.md, "Known gaps").
 */
export function authEmail(contact) {
  const c = String(contact).trim();
  if (isEmail(c)) return c.toLowerCase();
  const digits = c.replace(/\D/g, '');
  return `${digits}@phone.prepnest.invalid`;
}

// Turns a profiles row into the user object the rest of the app already expects.
const toUser = (row) => (row ? {
  ...row.data,
  id: row.id,
  role: row.role,
  ...(row.suspended ? { suspended: true } : {}),
  createdAt: row.data?.createdAt ?? Date.parse(row.created_at),
} : null);

function mapAuthError(error) {
  const msg = (error.message || '').toLowerCase();
  if (error.code === 'user_already_exists' || msg.includes('already registered')) {
    return fail('exists', 'An account with this phone or email already exists. Log in instead.');
  }
  if (error.code === 'weak_password' || msg.includes('password')) return fail('weak', error.message);
  if (error.code === 'over_request_rate_limit' || error.status === 429) {
    return fail('rate', 'Too many attempts. Please wait a minute and try again.');
  }
  return fail('credentials', 'Phone, email or password is incorrect.');
}

// ---------- accounts ----------
export async function getProfile(id) {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? { ...toUser(data), ...(await walletFields()) } : null;
}

export async function signUp(contact, password, profile) {
  const { data, error } = await supabase.auth.signUp({
    email: authEmail(contact), password, options: { data: { profile } },
  });
  if (error) {
    const mapped = mapAuthError(error);
    // on sign-up, show Supabase's real reason instead of "password is incorrect"
    throw mapped.code === 'credentials' ? fail('signup', error.message) : mapped;
  }
  if (!data.session) throw fail('confirm', 'Check your email to confirm your account, then log in.');
  return getProfile(data.user.id);
}

export async function signIn(identifier, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail(identifier), password });
  if (error) throw mapAuthError(error);
  const user = await getProfile(data.user.id);
  if (user?.suspended) {
    await supabase.auth.signOut();
    throw fail('suspended', 'This account is suspended. Contact support.');
  }
  return user;
}

export async function signOut() { await supabase.auth.signOut(); }

export async function restoreSession() {
  const { data } = await supabase.auth.getSession();
  return data.session ? getProfile(data.session.user.id) : null;
}

export function onSignedOut(cb) {
  const { data } = supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') cb(); });
  return () => data.subscription.unsubscribe();
}

export async function updateProfile(patch) {
  const { data, error } = await supabase.rpc('update_my_profile', { patch });
  if (error) throw error;
  if (!data) throw fail('missing', 'Account not found.');
  return { ...toUser(data), ...(await walletFields()) };
}

export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut();
}

// ---------- interview reports ----------
const rowToReport = (r) => ({ ...r.report, rating: r.rating ?? r.report?.rating ?? null, ...(r.flag ? { flag: r.flag } : {}) });

export async function saveReport(report) {
  const { error } = await supabase.from('interview_reports').upsert({
    user_id: report.userId,
    id: report.id,
    created_at: new Date(report.createdAt).toISOString(),
    finished_at: new Date(report.finishedAt).toISOString(),
    overall: report.overall,
    camera: report.delivery?.camera ?? null,
    report,
  });
  if (error) throw error;
}

/** Replace the locally computed score with the backend's score, so history and analytics match the results page. */
export async function syncBackendScore(userId, id, overall) {
  const { data, error } = await supabase.from('interview_reports')
    .select('report').eq('user_id', userId).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return;
  const { error: upErr } = await supabase.from('interview_reports')
    .update({ overall, report: { ...data.report, overall } }).eq('user_id', userId).eq('id', id);
  if (upErr) throw upErr;
}

export async function listReports(userId) {
  const { data, error } = await supabase.from('interview_reports')
    .select('report, rating, flag').eq('user_id', userId).order('finished_at', { ascending: false }).limit(200);
  if (error) throw error;
  return data.map(rowToReport);
}

export async function getReport(userId, id) {
  const { data, error } = await supabase.from('interview_reports')
    .select('report, rating, flag').eq('user_id', userId).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? rowToReport(data) : null;
}

export async function rateReport(userId, id, rating) {
  const { error } = await supabase.from('interview_reports').update({ rating }).eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

export async function flagReport(userId, id, note) {
  const flag = { note: String(note).trim().slice(0, 500), at: Date.now() };
  const { error } = await supabase.from('interview_reports').update({ flag }).eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

export async function deleteReport(userId, id) {
  const { error } = await supabase.from('interview_reports').delete().eq('user_id', userId).eq('id', id);
  if (error) throw error;
}

/** Per-interview camera numbers for the analytics page (empty until camera feedback is recorded). */
export async function cameraTrend(userId) {
  const { data, error } = await supabase.from('camera_trend').select('*')
    .eq('user_id', userId).order('interview_no');
  if (error) throw error;
  return data;
}

// ---------- MCQ practice results and the Mistake Notebook (feed the analytics page) ----------
export async function saveMcqResults(results) {
  if (!results.length) return;
  const rows = results.map((r) => ({ user_id: r.userId, id: r.id, finished_at: new Date(r.finishedAt || Date.now()).toISOString(), result: r }));
  const { error } = await supabase.from('mcq_results').upsert(rows);
  if (error) throw error;
}

export async function listMcqResults(userId) {
  const { data, error } = await supabase.from('mcq_results')
    .select('result').eq('user_id', userId).order('finished_at', { ascending: false }).limit(500);
  if (error) throw error;
  return data.map((r) => r.result);
}

export async function listMistakes(userId) {
  const { data, error } = await supabase.from('mcq_mistakes').select('qid').eq('user_id', userId);
  if (error) throw error;
  return data.map((r) => r.qid);
}

/** Make the saved notebook equal to `ids`. */
export async function setMistakes(userId, ids) {
  const have = await listMistakes(userId);
  const want = new Set(ids);
  const gone = have.filter((q) => !want.has(q));
  if (gone.length) {
    const { error } = await supabase.from('mcq_mistakes').delete().eq('user_id', userId).in('qid', gone);
    if (error) throw error;
  }
  const add = ids.filter((q) => !have.includes(q));
  if (add.length) {
    const { error } = await supabase.from('mcq_mistakes').upsert(add.map((qid) => ({ user_id: userId, qid })));
    if (error) throw error;
  }
}
