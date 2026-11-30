// Admin-managed interview question bank (requirements section 5).
// Demo: stored in localStorage. Real build: GET/PUT /admin/interview-bank.
import { common, technical } from '../data/interviewBank';
import { addAudit } from './admin';

const KEY = 'vm_adm_iv';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const fail = (code, message) => Object.assign(new Error(message), { code });

/** Includes archived questions. Until the first edit this is the built-in bank. */
export async function getBank() { return read() || structuredClone({ common, technical }); }

export const parseKeys = (text) => [...new Set(text.split(/[,\n]/).map((k) => k.trim().toLowerCase()).filter(Boolean))];

export function validateIv(q) {
  const errs = ['en', 'bn'].filter((k) => !q[k].trim());
  if (!q.model.en.trim()) errs.push('modelEn');
  if (!q.model.bn.trim()) errs.push('modelBn');
  if (q.keys.en.length < 3) errs.push('keys');
  return errs;
}

async function commit(bank, actor, action, q) {
  localStorage.setItem(KEY, JSON.stringify(bank));
  window.dispatchEvent(new Event('vm:content'));
  addAudit(actor, action, q.id, q.en.slice(0, 60));
  return bank;
}

/** group: 'common' or a track. New questions can only be added to a track. */
export async function saveIv(actor, group, q) {
  if (validateIv(q).length) throw fail('invalid', 'Fill in every field.');
  const bank = await getBank();
  if (group === 'common') {
    const key = Object.keys(bank.common).find((k) => bank.common[k].id === q.id);
    if (!key) throw fail('missing', 'Question not found.');
    bank.common[key] = q;
    return commit(bank, actor, 'interview.edit', q);
  }
  const list = bank.technical[group];
  const i = list.findIndex((x) => x.id === q.id);
  if (i >= 0) { list[i] = q; return commit(bank, actor, 'interview.edit', q); }
  const added = { ...q, id: `iv_${Math.random().toString(36).slice(2, 9)}`, kind: 'tech' };
  list.push(added);
  return commit(bank, actor, 'interview.add', added);
}

export async function setIvArchived(actor, track, id, archived) {
  const bank = await getBank();
  const list = bank.technical[track];
  const q = list.find((x) => x.id === id);
  if (!q) throw fail('missing', 'Question not found.');
  if (archived && list.filter((x) => !x.archived).length <= 1) throw fail('last', 'Keep at least one active question in each track.');
  q.archived = archived;
  return commit(bank, actor, archived ? 'interview.archive' : 'interview.restore', q);
}
