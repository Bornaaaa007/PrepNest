import { useCallback, useEffect, useMemo, useState } from 'react';
import * as ex from '../../api/experts';
import * as adm from '../../api/admin';
import { Badge, Button, EmptyState, Field, Loading, Modal } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

const TONE = { active: '', onboarding: 'amber', inactive: 'red' };
const date = (ms) => new Date(ms).toLocaleDateString();

export default function AdminExperts() {
  const { t } = useI18n();
  const { user: actor } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState('experts');
  const [experts, setExperts] = useState(null);
  const [asg, setAsg] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [invite, setInvite] = useState(null);
  const [assign, setAssign] = useState(null);
  const [review, setReview] = useState(null);
  const [errs, setErrs] = useState({});
  const load = useCallback(async () => { setExperts(await ex.listExperts()); setAsg(await ex.listAssignments()); setQuestions(await adm.listQuestions()); }, []);
  useEffect(() => { load(); }, [load]);
  const pending = useMemo(() => questions.filter((q) => q.status === 'pending'), [questions]);
  if (!experts || !asg) return <Loading />;

  const say = (e) => toast(t(`p15.err.${e.code}`) === `p15.err.${e.code}` ? e.message : t(`p15.err.${e.code}`), 'error');
  const run = async (fn) => { try { await fn(); toast(t('p5.saved')); load(); } catch (e) { say(e); } };
  const send = async () => {
    setErrs({});
    try { await ex.inviteExpert(actor, invite); toast(t('p5.saved')); setInvite(null); load(); }
    catch (e) { setErrs({ [e.code === 'exists' ? 'email' : e.message]: t(`p15.err.${e.code === 'exists' ? 'exists' : e.message}`) }); }
  };
  const open = asg.filter((a) => a.status === 'open');
  const active = experts.filter((e) => e.status === 'active');

  return (
    <>
      <div className="row between">
        <h1>{t('p15.h')}</h1>
        <div className="row">
          <Button variant="secondary" disabled={!active.length || !pending.length} onClick={() => setAssign({ expertId: active[0]?.id, qids: [] })}>{t('p15.assign')}</Button>
          <Button onClick={() => setInvite({ name: '', email: '', area: 'software', org: '' })}>{t('p15.invite')}</Button>
        </div>
      </div>
      <div className="row" role="tablist">
        {['experts', 'reviews'].map((k) => <button key={k} role="tab" aria-selected={tab === k} className={`btn small ${tab === k ? '' : 'secondary'}`} onClick={() => setTab(k)}>{t(`p15.tab.${k}`)}{k === 'reviews' && open.length > 0 ? ` (${open.length})` : ''}</button>)}
      </div>

      {tab === 'experts' && (!experts.length ? <EmptyState title={t('p5.none')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('p5.users.name')}</th><th>{t('p15.area')}</th><th>{t('p15.onboarding')}</th><th>{t('p15.credit')}</th><th>{t('p15.reviews')}</th><th /></tr></thead>
          <tbody>{experts.map((e) => (
            <tr key={e.id}>
              <td>{e.name} <Badge tone={TONE[e.status]}>{t(`p15.st.${e.status}`)}</Badge><br /><small className="muted">{e.email}{e.org ? ` · ${e.org}` : ''}</small></td>
              <td>{t(`p15.area.${e.area}`)}</td>
              <td>
                <label className="check"><input type="checkbox" checked={!!e.verifiedAt} disabled={e.inactive} onChange={(ev) => run(() => ex.updateExpert(actor, e.id, { verified: ev.target.checked }))} /><span>{t('p15.verified')}</span></label>
                {e.agreement
                  ? <small className="muted">{t('p15.signed', { v: e.agreement.version, d: date(e.agreement.signedAt) })}{e.agreement.version !== ex.AGREEMENT_VERSION && <> · <Badge tone="red">{t('p15.outdated')}</Badge></>}</small>
                  : <small className="muted">{t('p15.unsigned')}</small>}
                {(!e.agreement || e.agreement.version !== ex.AGREEMENT_VERSION) && !e.inactive && <div><Button size="small" variant="ghost" onClick={() => run(() => ex.updateExpert(actor, e.id, { signAgreement: true }))}>{t('p15.sign')}</Button></div>}
              </td>
              <td><label className="check"><input type="checkbox" checked={e.anonymous} onChange={(ev) => run(() => ex.updateExpert(actor, e.id, { anonymous: ev.target.checked }))} /><span>{t('p15.anon')}</span></label><small className="muted">{t('p15.shownas', { n: ex.creditFor(e) })}</small></td>
              <td>{t('p15.counts', { o: e.openReviews, d: e.reviewed })}</td>
              <td><Button size="small" variant="secondary" onClick={() => run(() => ex.updateExpert(actor, e.id, { inactive: !e.inactive }))}>{t(e.inactive ? 'p5.reactivate' : 'p5.staff.deactivate')}</Button></td>
            </tr>))}
          </tbody></table></div>
      ))}

      {tab === 'reviews' && (!asg.length ? <EmptyState title={t('p15.noreviews')} /> : (
        <div className="scroll-x"><table className="table">
          <thead><tr><th>{t('p5.q.question')}</th><th>{t('p15.expert')}</th><th>{t('p15.due')}</th><th>{t('p5.status')}</th><th /></tr></thead>
          <tbody>{asg.map((a) => (
            <tr key={a.id}>
              <td className="q-cell">{a.question?.text || a.qid}<small>{a.qid}</small></td>
              <td>{a.expert?.name}</td><td>{date(a.due)}</td>
              <td>{a.status === 'open' ? <Badge tone="amber">{t('p15.open')}</Badge> : <><Badge tone={a.decision === 'approve' ? '' : 'red'}>{t(`p15.dec.${a.decision}`)}</Badge>{a.note && <small className="muted"><br />{a.note}</small>}</>}</td>
              <td className="row">{a.status === 'open' && <><Button size="small" onClick={() => setReview({ id: a.id, decision: 'approve', note: '' })}>{t('p15.record')}</Button><Button size="small" variant="ghost" onClick={() => run(() => ex.cancelAssignment(actor, a.id))}>{t('p4.cancel')}</Button></>}</td>
            </tr>))}
          </tbody></table></div>
      ))}

      {invite && (
        <Modal title={t('p15.invite')} onClose={() => setInvite(null)} actions={<><Button variant="secondary" onClick={() => setInvite(null)}>{t('p4.cancel')}</Button><Button onClick={send}>{t('p15.send')}</Button></>}>
          <Field label={t('p5.users.name')} value={invite.name} error={errs.name} onChange={(e) => setInvite({ ...invite, name: e.target.value })} />
          <Field label="Email" type="email" value={invite.email} error={errs.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
          <Field as="select" label={t('p15.area')} value={invite.area} onChange={(e) => setInvite({ ...invite, area: e.target.value })}>{ex.AREAS.map((k) => <option key={k} value={k}>{t(`p15.area.${k}`)}</option>)}</Field>
          <Field label={t('p15.org')} value={invite.org} onChange={(e) => setInvite({ ...invite, org: e.target.value })} />
        </Modal>
      )}
      {assign && (
        <Modal title={t('p15.assign')} onClose={() => setAssign(null)} actions={<><Button variant="secondary" onClick={() => setAssign(null)}>{t('p4.cancel')}</Button>
          <Button disabled={!assign.qids.length} onClick={() => run(async () => { await ex.assignReview(actor, assign.qids, assign.expertId); setAssign(null); setTab('reviews'); })}>{t('p15.assign.go', { n: assign.qids.length })}</Button></>}>
          <p className="muted">{t('p15.assign.p')}</p>
          <Field as="select" label={t('p15.expert')} value={assign.expertId} onChange={(e) => setAssign({ ...assign, expertId: e.target.value })}>{active.map((e) => <option key={e.id} value={e.id}>{e.name} ({t(`p15.area.${e.area}`)})</option>)}</Field>
          <div className="stack" style={{ maxHeight: 260, overflow: 'auto' }}>{pending.map((q) => (
            <label key={q.id} className="check"><input type="checkbox" checked={assign.qids.includes(q.id)} onChange={() => setAssign({ ...assign, qids: assign.qids.includes(q.id) ? assign.qids.filter((x) => x !== q.id) : [...assign.qids, q.id] })} /><span>{q.text}</span></label>))}</div>
        </Modal>
      )}
      {review && (
        <Modal title={t('p15.record')} onClose={() => setReview(null)} actions={<><Button variant="secondary" onClick={() => setReview(null)}>{t('p4.cancel')}</Button><Button onClick={() => run(async () => { await ex.recordReview(actor, review.id, review.decision, review.note); setReview(null); })}>{t('p5.save')}</Button></>}>
          <p className="muted">{t('p15.record.p')}</p>
          <Field as="select" label={t('p15.decision')} value={review.decision} onChange={(e) => setReview({ ...review, decision: e.target.value })}><option value="approve">{t('p15.dec.approve')}</option><option value="changes">{t('p15.dec.changes')}</option></Field>
          <Field as="textarea" rows="3" label={t('p15.note')} value={review.note} onChange={(e) => setReview({ ...review, note: e.target.value })} />
        </Modal>
      )}
    </>
  );
}
