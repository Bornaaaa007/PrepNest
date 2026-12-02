// Mock API: admin management of target roles, role-to-profile mappings and the skills list (requirements 4.12, FR-4.1).
// Own store `vm_profilecfg` = { roles, skills }. Learner pages read it through api/live.js. Real build: /admin/roles, /admin/skills.
import { BASE_ROLES, BASE_SKILLS, roleBank, skillBank } from '../data/profile';
import { addAudit } from './admin';

const delay = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const KEY = 'vm_profilecfg';
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const fail = (code) => Object.assign(new Error(code), { code });
const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const withActive = (list) => list.map((x) => ({ ...x, active: x.active !== false }));
const save = (cfg) => { localStorage.setItem(KEY, JSON.stringify(cfg)); window.dispatchEvent(new Event('vm:content')); };
const load = () => { const c = read(KEY); return { roles: withActive(c?.roles || BASE_ROLES), skills: withActive(c?.skills || BASE_SKILLS) }; };

export const MIN_SKILLS = 4; // deriveProfile() treats 4 matching expected skills as a full skills score, so a role needs at least 4

export async function listProfileConfig() { await delay(); return load(); }
export async function resetProfileConfig(actor) { await delay(); localStorage.removeItem(KEY); window.dispatchEvent(new Event('vm:content')); addAudit(actor, 'profilecfg.reset', 'roles and skills', 'Defaults restored'); }

export function validateSkill(x) {
  const e = [];
  if (!x.en?.trim()) e.push('en');
  if (!x.bn?.trim()) e.push('bn');
  return e;
}
export function validateRole(x, skills) {
  const e = [];
  if (!x.en?.trim()) e.push('en');
  if (!x.bn?.trim()) e.push('bn');
  if (!x.designation) e.push('designation');
  if (!x.fields?.length) e.push('fields');
  const live = new Set(skills.filter((s) => s.active).map((s) => s.id));
  if ((x.skills || []).filter((id) => live.has(id)).length < MIN_SKILLS) e.push('skills');
  return e;
}

export async function saveSkill(actor, x) {
  await delay();
  const errs = validateSkill(x); if (errs.length) throw fail(errs[0]);
  const cfg = load(); const i = cfg.skills.findIndex((s) => s.id === x.id);
  const rec = { en: x.en.trim(), bn: x.bn.trim() };
  if (i >= 0) { cfg.skills[i] = { ...cfg.skills[i], ...rec }; addAudit(actor, 'skill.edit', x.id, rec.en); }
  else {
    const id = slug(rec.en) || `skill-${cfg.skills.length + 1}`;
    if (cfg.skills.some((s) => s.id === id)) throw fail('exists');
    cfg.skills.push({ id, ...rec, active: true }); addAudit(actor, 'skill.add', id, rec.en);
  }
  save(cfg);
}
export async function setSkillActive(actor, id, active) {
  await delay();
  const cfg = load();
  if (!active) { // an active role must keep at least MIN_SKILLS usable skills
    const live = new Set(cfg.skills.filter((s) => s.active && s.id !== id).map((s) => s.id));
    const hit = cfg.roles.find((r) => r.active && r.skills.includes(id) && r.skills.filter((k) => live.has(k)).length < MIN_SKILLS);
    if (hit) throw fail('inuse');
  }
  cfg.skills.find((s) => s.id === id).active = active;
  save(cfg); addAudit(actor, active ? 'skill.restore' : 'skill.archive', id);
}
export async function saveRole(actor, x) {
  await delay();
  const cfg = load();
  const errs = validateRole(x, cfg.skills); if (errs.length) throw fail(errs[0]);
  const i = cfg.roles.findIndex((r) => r.id === x.id);
  const rec = { en: x.en.trim(), bn: x.bn.trim(), designation: x.designation, fields: x.fields, skills: x.skills.filter((id) => cfg.skills.some((s) => s.id === id)) };
  if (i >= 0) { cfg.roles[i] = { ...cfg.roles[i], ...rec }; addAudit(actor, 'role.edit', x.id, rec.en); }
  else {
    const id = slug(rec.en) || `role-${cfg.roles.length + 1}`;
    if (cfg.roles.some((r) => r.id === id)) throw fail('exists');
    cfg.roles.push({ id, ...rec, active: true }); addAudit(actor, 'role.add', id, rec.en);
  }
  save(cfg);
}
export async function setRoleActive(actor, id, active) {
  await delay();
  const cfg = load();
  if (!active && cfg.roles.filter((r) => r.active && r.id !== id).length < 1) throw fail('lastrole'); // onboarding needs at least one role
  cfg.roles.find((r) => r.id === id).active = active;
  save(cfg); addAudit(actor, active ? 'role.restore' : 'role.archive', id);
}
export const sizes = () => ({ roles: roleBank.length, skills: skillBank.length });
