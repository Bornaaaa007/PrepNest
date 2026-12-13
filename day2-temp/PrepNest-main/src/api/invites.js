// Friend invite rewards (FR-9.3). Demo: both accounts must be on this device.
// Real build: the server verifies phone numbers and checks for duplicate devices before paying (FR-9.6).
import { getUser, updateUser, listResults } from './index';

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
export const MAX_REWARDED = 10;
export const inviteCode = (user) => `INV-${user.id.split('_').pop().toUpperCase()}`;
export const findInviter = (code) => read('vm_users', []).find((u) => u.role === 'personal' && inviteCode(u) === String(code || '').trim().toUpperCase()) || null;
export const listFriends = (user) => read('vm_users', []).filter((u) => u.invitedBy === user.id).map((u) => ({ id: u.id, name: u.name, at: u.createdAt, rewarded: !!u.invitePaid }));

/** True once the user has answered at least half of one real session, so empty sessions earn nothing. */
async function hasRealSession(userId) {
  const mcq = (await listResults(userId)).some((r) => !r.retry && !r.demo && r.total - r.skipped >= r.total / 2);
  return mcq || read(`vm_interviews_${userId}`, []).some((r) => !r.demo && r.answers.filter((a) => !a.skipped).length >= r.answers.length / 2);
}

/** Pays both sides after the invited friend's first real session. addTx(coins, type, amount, label) comes from the rewards API. */
export async function settleInvite(user, rules, getCoins, addTx) {
  if (!user.invitedBy || user.invitePaid || !(await hasRealSession(user.id))) return user;
  const inviter = await getUser(user.invitedBy);
  if (inviter && listFriends(inviter).filter((f) => f.rewarded).length < MAX_REWARDED) {
    const theirs = getCoins(inviter);
    addTx(theirs, 'invite', rules.invite, 'Friend completed first session');
    await updateUser(inviter.id, { coins: theirs });
  }
  const mine = getCoins(user);
  addTx(mine, 'invited', rules.invited, 'Welcome bonus: invited by a friend');
  return updateUser(user.id, { coins: mine, invitePaid: true });
}
