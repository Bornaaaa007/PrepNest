import { useCallback, useEffect, useMemo, useState } from 'react';
import * as p2 from '../api/part2';
import * as p4 from '../api/part4';
import { getUser, updateUser } from '../api';
import { BarList, LineChart } from '../components/charts';
import { BillingTable } from './Billing';
import TwoFactorPanel from '../components/TwoFactorPanel';
import { Badge, Button, EmptyState, Field, Loading, Modal, ProgressBar } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { LogoField, OrgLogo } from '../components/OrgLogo';
import { useI18n } from '../i18n';
import { useOrgT } from '../i18n/orgsets';
import OrgQuestionSets from './OrgQuestionSets';
import { findRole, findSkill } from '../data/profile';

const dateOf = (ts) => (ts ? new Date(ts).toLocaleDateString() : '-');
const DAY = 864e5;

function downloadCsv(rows, name) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); // BOM keeps Bangla names readable in Excel
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
}

const TABS = ['overview', 'plan', 'codes', 'students', 'analytics', 'questions', 'billing', 'security'];

export default function OrgPortal() {
  const { t, tr } = useI18n();
  const ot = useOrgT();
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('overview');
  const [codes, setCodes] = useState(null);
  const [students, setStudents] = useState(null);
  const [plan, setPlan] = useState(null);
  const load = useCallback(async () => {
    const cs = await p2.getOrgCodes(user.id);
    const withFlags = await Promise.all(cs.map(async (c) => ({ ...c, suspicious: (await p4.codeUsage(user, c.code)).suspicious })));
    setCodes(withFlags); setStudents(await p4.listStudentsV2(user)); setPlan(p4.getOrgPlan(user.id));
  }, [user]);
  useEffect(() => { load(); }, [load]);

  if (user.status === 'pending') return (
    <div className="page narrow stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{user.orgInfo.name}</h1>
      <div className="panel rule">
        <Badge tone="amber">{t('org.pending')}</Badge>
        <p style={{ marginTop: '.6rem' }}>{t('org.pending.p')}</p>
        <Button variant="secondary" size="small" onClick={async () => { await p2.approveOrg(user.id); setUser(await getUser(user.id)); }}>{t('p2.approve.demo')}</Button>
      </div>
    </div>
  );
  if (!codes || !students) return <Loading />;

  const batch = p4.batchAnalytics(students);
  const usedMcq = students.reduce((a, s) => a + s.sessions, 0);
  const usedInt = students.reduce((a, s) => a + s.interviews.length, 0);
  const daysLeft = plan ? Math.ceil((plan.expiresAt - Date.now()) / DAY) : null;

  return (
    <div className="page container stack">
      <div className="row between">
        <div className="row"><OrgLogo src={user.orgInfo.logo} /><h1 style={{ fontSize: 'var(--step-3)', margin: 0 }}>{user.orgInfo.name}</h1></div>
        <div className="row"><Badge>{t('p2.approved')}</Badge>{plan && <Badge tone={daysLeft < 8 ? 'amber' : ''}>{t('p4.org.expires', { n: Math.max(daysLeft, 0) })}</Badge>}</div>
      </div>
      <div className="row no-print" role="tablist">
        {TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{k === 'questions' ? ot('tab') : t(k === 'security' ? 'p6.org.security' : `p4.org.tab.${k}`)}</button>)}
      </div>

      {!plan && tab !== 'plan' && tab !== 'billing' && tab !== 'security' && <div className="panel rule row between"><span>{t('p4.org.noplan')}</span><Button size="small" onClick={() => setTab('plan')}>{t('p4.org.tab.plan')}</Button></div>}
      {tab === 'overview' && <div className="panel no-print"><LogoField value={user.orgInfo.logo} onChange={async (logo) => {
        try { setUser(await updateUser(user.id, { orgInfo: { ...user.orgInfo, logo } })); toast(t('p10.logo.saved')); } catch { toast(t('p10.logo.err'), 'error'); }
      }} /></div>}
      {tab === 'overview' && <Overview {...{ students, codes, plan, usedMcq, usedInt, batch, daysLeft, t }} />}
      {tab === 'plan' && <PlanTab {...{ user, plan, students, reload: load, t, tr, toast }} />}
      {tab === 'codes' && <CodesTab {...{ user, codes, plan, students, reload: load, t, toast }} />}
      {tab === 'students' && <StudentsTab {...{ user, students, codes, reload: load, t, tr, toast }} />}
      {tab === 'analytics' && <BatchTab {...{ students, batch, t }} />}
      {tab === 'questions' && <OrgQuestionSets user={user} students={students} />}
      {tab === 'billing' && <BillingTable compact />}
      {tab === 'security' && <TwoFactorPanel />}
    </div>
  );
}

function Overview({ students, codes, plan, usedMcq, usedInt, batch, t }) {
  const seats = plan?.seats ?? 0;
  const mcqTotal = plan ? plan.seats * plan.mcqPer : 0; const intTotal = plan ? plan.seats * plan.interviewsPer : 0;
  const pool = (label, used, total) => (
    <div className="panel"><div className="row between"><span>{label}</span><b>{used}/{total || '-'}</b></div><ProgressBar value={used} max={Math.max(total, 1)} label={label} /><div className="muted" style={{ fontSize: '.85rem' }}>{t('p4.org.left', { n: Math.max(total - used, 0) })}</div></div>
  );
  return (
    <>
      <div className="grid three">
        <div className={`stat ${plan && students.length >= seats ? 'warn' : ''}`}><b>{students.length}{plan ? `/${seats}` : ''}</b>{t('p4.org.seats')}</div>
        <div className="stat"><b>{batch.activeWeek}</b>{t('p4.org.active')}</div>
        <div className="stat"><b>{codes.filter((c) => c.active).length}</b>{t('p2.stat.codes')}</div>
        <div className="stat"><b>{batch.avg == null ? '-' : `${batch.avg}%`}</b>{t('p4.org.classavg')}</div>
        <div className="stat"><b>{usedMcq}</b>{t('p2.stat.sessions')}</div>
        <div className="stat"><b>{usedInt}</b>{t('p4.org.interviews')}</div>
      </div>
      {plan && <div className="grid two">{pool(t('p4.org.pool.mcq'), usedMcq, mcqTotal)}{pool(t('p4.org.pool.int'), usedInt, intTotal)}</div>}
      <p className="muted">{t('p4.org.privacy')}</p>
    </>
  );
}

function PlanTab({ user, plan, students, reload, t, tr, toast }) {
  const [method, setMethod] = useState('bkash');
  const [busy, setBusy] = useState(false);
  const [top, setTop] = useState({ seats: 0, interviews: 0, mcq: 0 });
  const price = p4.topUpPrice(Number(top.seats), Number(top.interviews), Number(top.mcq), students.length);
  const run = async (fn, okMsg) => { setBusy(true); try { await fn(); toast(okMsg); await reload(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); } };
  const methods = (
    <Field label={t('p2.method')} as="select" value={method} onChange={(e) => setMethod(e.target.value)}>{p2.METHODS.map((m) => <option key={m} value={m}>{t(`p2.m.${m}`)}</option>)}</Field>
  );
  return (
    <>
      <p className="muted">{t('p4.org.plan.note')}</p>
      {plan && (
        <div className="panel lift">
          <h3>{t('p4.org.current')}</h3>
          <div className="grid three">
            <div className="stat"><b>{plan.seats}</b>{t('p4.org.seats')}</div>
            <div className="stat"><b>{plan.interviewsPer}</b>{t('p4.org.per.int')}</div>
            <div className="stat"><b>{plan.mcqPer}</b>{t('p4.org.per.mcq')}</div>
          </div>
          <p className="muted">{t('p4.org.valid', { a: dateOf(plan.startedAt), b: dateOf(plan.expiresAt) })}</p>
        </div>
      )}
      {methods}
      <div className="grid three">
        {p4.ORG_PLANS.filter((p) => p.active !== false).map((p) => (
          <div className="panel" key={p.id}>
            <h3>{tr(p)}</h3>
            <p style={{ font: '800 1.8rem var(--font-head)', margin: '0 0 .4rem' }}>Tk {p.price.toLocaleString()}</p>
            <p className="muted">{t('p4.org.plan.inc', { s: p.seats, i: p.interviews, m: p.mcq, d: p.days })}</p>
            <Button variant={plan?.planId === p.id ? 'secondary' : 'primary'} block loading={busy} onClick={() => run(() => p4.buyOrgPlan(user, p.id, method), method === 'bank' ? t('p2.pending.h') : t('p2.ok.h'))}>{plan ? t('p4.org.renew') : t('p2.buy')}</Button>
          </div>
        ))}
      </div>
      {plan && (
        <div className="panel">
          <h3>{t('p4.org.topup')}</h3>
          <div className="grid three">
            <Field label={t('p4.org.top.seats')} type="number" min="0" value={top.seats} onChange={(e) => setTop({ ...top, seats: e.target.value })} />
            <Field label={t('p4.org.top.int')} type="number" min="0" value={top.interviews} onChange={(e) => setTop({ ...top, interviews: e.target.value })} />
            <Field label={t('p4.org.top.mcq')} type="number" min="0" value={top.mcq} onChange={(e) => setTop({ ...top, mcq: e.target.value })} />
          </div>
          <Button disabled={!price} loading={busy} onClick={() => run(async () => { await p4.topUpOrgPlan(user, { seats: Number(top.seats), interviews: Number(top.interviews), mcq: Number(top.mcq) }, method === 'bank' ? 'bank' : method); setTop({ seats: 0, interviews: 0, mcq: 0 }); }, t('p4.org.top.ok'))}>{t('p2.pay', { n: price.toLocaleString() })}</Button>
        </div>
      )}
    </>
  );
}

function CodesTab({ user, codes, plan, students, reload, t, toast }) {
  const [form, setForm] = useState({ limit: 50, expiry: '' });
  const [usage, setUsage] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const create = async () => {
    const expiresAt = form.expiry ? new Date(form.expiry).getTime() + 86399999 : null;
    const c = await p2.createCode(user, { limit: Number(form.limit), expiresAt });
    toast(t('p2.code.created', { code: c.code })); reload();
  };
  const seatsLeft = plan ? plan.seats - students.length : null;
  return (
    <>
      {plan && <p className="muted">{t('p4.org.seatsleft', { n: seatsLeft })}</p>}
      <div className="panel">
        <h3>{t('p2.code.new')}</h3>
        <div className="grid two">
          <Field label={t('p2.code.limit')} type="number" min="1" value={form.limit} onChange={(e) => setForm({ ...form, limit: e.target.value })} />
          <Field label={t('p2.code.expiry')} type="date" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} />
        </div>
        <Button onClick={create}>{t('p2.code.create')}</Button>
      </div>
      {codes.length === 0 ? <EmptyState title={t('p2.code.empty')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('auth.referral.short')}</th><th>{t('p2.code.used')}</th><th>{t('p2.code.expiry')}</th><th>{t('p2.status')}</th><th /></tr></thead>
          <tbody>{codes.map((c) => {
            const expired = c.expiresAt && c.expiresAt < Date.now();
            return (
              <tr key={c.code}>
                <td><strong>{c.code}</strong> <button className="btn ghost small" onClick={() => { navigator.clipboard?.writeText(c.code); toast(t('p2.copied')); }}>{t('p2.copy')}</button></td>
                <td>{c.used}/{c.limit || '∞'}</td><td>{dateOf(c.expiresAt)}</td>
                <td><Badge tone={c.active && !expired ? '' : 'red'}>{c.active && !expired ? t('p2.active') : expired ? t('p2.expired') : t('p2.inactive')}</Badge>{c.suspicious && <> <Badge tone="amber">{t('p4.org.suspicious')}</Badge></>}</td>
                <td className="row" style={{ gap: '.3rem' }}>
                  <Button size="small" variant="secondary" onClick={async () => { await p2.setCodeActive(c.code, !c.active); reload(); }}>{c.active ? t('p2.deactivate') : t('p2.activate')}</Button>
                  <Button size="small" variant="ghost" onClick={async () => setUsage({ code: c.code, ...(await p4.codeUsage(user, c.code)) })}>{t('p4.org.log')}</Button>
                  <Button size="small" variant="ghost" onClick={() => setConfirm({ kind: 'regen', code: c.code })}>{t('p4.org.regen')}</Button>
                  <Button size="small" variant="ghost" onClick={() => setConfirm({ kind: 'del', code: c.code })}>{t('p4.delete')}</Button>
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
      {usage && (
        <Modal title={`${t('p4.org.log')}: ${usage.code}`} onClose={() => setUsage(null)} actions={<Button onClick={() => setUsage(null)}>{t('p4.close')}</Button>}>
          {usage.suspicious && <p><Badge tone="amber">{t('p4.org.suspicious')}</Badge> {t('p4.org.suspicious.p')}</p>}
          {usage.students.length === 0 ? <p className="muted">{t('p4.org.log.empty')}</p> : <ul>{usage.students.map((s) => <li key={s.id}>{s.name} · {new Date(s.joinedAt).toLocaleString()}</li>)}</ul>}
        </Modal>
      )}
      {confirm && (
        <Modal title={confirm.kind === 'del' ? t('p4.org.del.h') : t('p4.org.regen.h')} onClose={() => setConfirm(null)}
          actions={<><Button variant="ghost" onClick={() => setConfirm(null)}>{t('p4.cancel')}</Button><Button onClick={async () => { if (confirm.kind === 'del') await p4.deleteCode(confirm.code); else toast(t('p2.code.created', { code: await p4.regenerateCode(confirm.code) })); setConfirm(null); reload(); }}>{t('p4.confirm')}</Button></>}>
          <p>{confirm.kind === 'del' ? t('p4.org.del.p') : t('p4.org.regen.p')}</p>
        </Modal>
      )}
    </>
  );
}

function StudentsTab({ user, students, codes, reload, t, tr, toast }) {
  const [q, setQ] = useState(''); const [sort, setSort] = useState('name'); const [filter, setFilter] = useState('all'); const [code, setCode] = useState('all');
  const [open, setOpen] = useState(null); const [removing, setRemoving] = useState(null);
  const list = useMemo(() => {
    const week = Date.now() - 7 * DAY;
    const f = students.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())
      && (filter === 'all' || (filter === 'active' ? s.lastAt > week : !s.lastAt || s.lastAt <= week)) && (code === 'all' || s.code === code));
    const by = { name: (a, b) => a.name.localeCompare(b.name), sessions: (a, b) => b.sessions - a.sessions, accuracy: (a, b) => (b.accuracy ?? -1) - (a.accuracy ?? -1), last: (a, b) => (b.lastAt || 0) - (a.lastAt || 0), joined: (a, b) => b.joinedAt - a.joinedAt };
    return [...f].sort(by[sort]);
  }, [students, q, sort, filter, code]);
  return (
    <>
      <div className="row between">
        <div className="row">
          <Field label={t('p2.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          <Field label={t('p2.sort')} as="select" value={sort} onChange={(e) => setSort(e.target.value)}>{['name', 'sessions', 'accuracy', 'last', 'joined'].map((k) => <option key={k} value={k}>{t(`p4.org.sort.${k}`)}</option>)}</Field>
          <Field label={t('p4.org.filter')} as="select" value={filter} onChange={(e) => setFilter(e.target.value)}>{['all', 'active', 'inactive'].map((k) => <option key={k} value={k}>{t(`p4.org.f.${k}`)}</option>)}</Field>
          <Field label={t('auth.referral.short')} as="select" value={code} onChange={(e) => setCode(e.target.value)}><option value="all">{t('p4.org.f.all')}</option>{[...new Set(students.map((s) => s.code))].map((c) => <option key={c}>{c}</option>)}</Field>
        </div>
        <div className="row">
          <Button variant="secondary" disabled={!list.length} onClick={() => downloadCsv([['Name', 'Code', 'Joined', 'Sessions', 'Accuracy %', 'Interviews', 'Interview avg', 'Last active'], ...list.map((s) => [s.name, s.code, dateOf(s.joinedAt), s.sessions, s.accuracy ?? '', s.interviews.length, s.interviewAvg ?? '', dateOf(s.lastAt)])], 'students.csv')}>{t('p2.export')}</Button>
          <Button variant="secondary" disabled={!list.length} onClick={() => window.print()}>{t('p4.org.pdf')}</Button>
        </div>
      </div>
      {p4.hasOrgDemo(user.id) ? <Button size="small" variant="ghost" onClick={async () => { await p4.clearOrgDemo(user.id); reload(); }}>{t('p4.org.demo.clear')}</Button> : null}
      {students.length === 0 ? (
        <EmptyState title={t('p2.students.empty')} text={t('p2.students.empty.p')} action={<Button variant="secondary" onClick={async () => { await p4.seedOrgDemo(user); reload(); toast(t('p4.org.demo.done')); }}>{t('p4.org.demo.load')}</Button>} />
      ) : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('auth.name')}</th><th>{t('p4.org.joined')}</th><th>{t('p2.sort.sessions')}</th><th>{t('res.acc')}</th><th>{t('p4.org.interviews')}</th><th>{t('p2.last')}</th><th /></tr></thead>
          <tbody>{list.map((s) => (
            <tr key={s.id}>
              <td>{s.name}{s.demo && <> <Badge tone="amber">{t('p7.demo')}</Badge></>}</td><td>{dateOf(s.joinedAt)}</td><td>{s.sessions}</td>
              <td>{s.accuracy == null ? '-' : `${s.accuracy}%`}</td><td>{s.interviews.length}{s.interviewAvg != null && ` (${s.interviewAvg})`}</td><td>{dateOf(s.lastAt)}</td>
              <td><Button size="small" variant="secondary" onClick={() => setOpen(s)}>{t('res.view')}</Button></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)}
          actions={<><Button variant="ghost" onClick={() => { setRemoving(open); setOpen(null); }}>{t('p4.org.remove')}</Button><Button onClick={() => setOpen(null)}>{t('p4.close')}</Button></>}>
          <p className="muted">{t('p4.org.privacy.short')}</p>
          <h4>{t('p17.org.profile')}</h4>
          {open.profile?.role ? (
            <p style={{ margin: 0 }}><b>{tr(findRole(open.profile.role))}</b> · {t(`p11.lv.${open.profile.level}`)} · {t(`p11.fit.${open.profile.fit}`)}<br />
              <span className="muted">{[...open.profile.skills.map((id) => tr(findSkill(id))), ...open.profile.extra].join(', ') || '-'}</span></p>
          ) : <p className="muted">{open.demo ? t('p17.org.profile.demo') : t('p17.org.profile.none')}</p>}
          <h4>{t('p4.org.marks')}</h4>
          {open.trend.length ? <LineChart series={[{ name: t('res.acc'), points: open.trend.map((p) => ({ label: dateOf(p.at).slice(0, 5), y: p.pct })) }]} height={150} label={t('p4.org.marks')} /> : <p className="muted">{t('p4.org.nodata')}</p>}
          {Object.keys(open.topics).length > 0 && <>
            <h4>{t('p4.an.sw')}</h4>
            <p style={{ margin: '0 0 .3rem' }}><b>{t('p4.an.strong')}:</b> {Object.entries(open.topics).filter(([, v]) => v >= 70).map(([k]) => k).join(', ') || '-'}</p>
            <p style={{ margin: 0 }}><b>{t('p4.an.weak')}:</b> {Object.entries(open.topics).filter(([, v]) => v < 60).map(([k]) => k).join(', ') || '-'}</p>
            <BarList rows={Object.entries(open.topics).map(([label, value]) => ({ label, value }))} />
          </>}
          <h4>{t('p4.org.intsum')}</h4>
          {open.interviews.length ? <ul>{open.interviews.map((i, k) => <li key={k}>{dateOf(i.at)}: <b>{i.overall}/100</b></li>)}</ul> : <p className="muted">{t('p4.org.nodata')}</p>}
        </Modal>
      )}
      {removing && (
        <Modal title={t('p4.org.remove')} onClose={() => setRemoving(null)}
          actions={<><Button variant="ghost" onClick={() => setRemoving(null)}>{t('p4.cancel')}</Button><Button onClick={async () => { await p4.removeStudent(user, removing); setRemoving(null); toast(t('p4.org.removed')); reload(); }}>{t('p4.confirm')}</Button></>}>
          <p>{t('p4.org.remove.p', { name: removing.name })}</p>
        </Modal>
      )}
    </>
  );
}

function BatchTab({ students, batch, t }) {
  if (!students.length) return <EmptyState title={t('p4.org.analytics.empty')} text={t('p4.org.analytics.empty.p')} />;
  const row = (s) => ({ label: s.name, value: s.accuracy });
  return (
    <>
      <div className="row between no-print"><p className="muted" style={{ margin: 0 }}>{t('p4.org.privacy.short')}</p><Button variant="secondary" onClick={() => window.print()}>{t('p4.org.pdf')}</Button></div>
      <div className="grid three">
        <div className="stat"><b>{batch.avg == null ? '-' : `${batch.avg}%`}</b>{t('p4.org.classavg')}</div>
        <div className="stat"><b>{students.length}</b>{t('p4.org.f.all')}</div>
        <div className="stat"><b>{batch.activeWeek}</b>{t('p4.org.active')}</div>
      </div>
      <div className="grid two">
        <div className="panel"><h3>{t('p4.org.weakest')}</h3><BarList rows={batch.topics.slice(0, 6).map((x) => ({ label: x.subject, value: x.pct }))} /></div>
        <div className="stack">
          <div className="panel"><h3>{t('p4.org.top')}</h3><BarList rows={batch.top.map(row)} /></div>
          <div className="panel"><h3>{t('p4.org.bottom')}</h3><BarList rows={batch.bottom.map(row)} /></div>
        </div>
      </div>
    </>
  );
}
