// Balances and payments live in Supabase for cloud accounts. Demo accounts stay in the browser.
import { supabase, isCloudId } from '../lib/supabase';
import { getUser, updateUser } from './index';
import { orgAllowance, spend, spendViva } from './quota';

export async function walletFields() {
  const { data: w, error } = await supabase.rpc('my_wallet');
  if (error) throw error;
  return { quota: w.quota, bought: w.bought, used: w.used, courseCredits: w.course_credits, courses: w.courses,
    codingUnlocked: w.coding_opened, mcqUnlimitedUntil: w.unlimited_until ? Date.parse(w.unlimited_until) : 0 };
}

export async function serverPurchase(planId, method, account) {
  const { data: o, error } = await supabase.rpc('purchase', { p_plan: planId, p_method: method, p_account: account });
  if (error) throw error;
  return { id: o.id, userId: o.user_id, planId: o.plan_id, method: o.method, amount: o.amount, status: o.status, at: Date.parse(o.created_at) };
}

/** Uses one mcq / interview / coding / viva (ref = problem or course id). Returns { user, source }. */
export async function charge(user, kind, ref) {
  if (kind === 'coding' && user.codingUnlocked?.includes(ref)) return { user, source: 'personal' };
  const orgPays = orgAllowance(user)?.[kind === 'viva' ? 'interview' : kind] > 0;
  if (isCloudId(user.id) && !orgPays) {
    const { error } = await supabase.rpc('consume', { p_kind: kind, p_ref: ref || null });
    if (error) throw Object.assign(new Error(error.message), { code: error.message.includes('quota') ? 'quota' : error.code });
    return { user: await getUser(user.id), source: 'personal' };
  }
  const { source, patch } = kind === 'viva' ? spendViva(user, ref) : spend(user, kind);
  const extra = kind === 'coding' ? { codingUnlocked: [...(user.codingUnlocked || []), ref] } : {};
  return { user: await updateUser(user.id, { ...patch, ...extra }), source };
}
