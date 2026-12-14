import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, EmptyState, Field, Loading, ProgressBar } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { backendRole } from '../api/interviewQuestions';
import { accountAvailable, getProblems, getSolved, setSolved } from '../api/prepquest';

const LEVELS = ['easy', 'medium', 'hard'];
const ROLES = ['Developer', 'IT', 'Data Analyst', 'AI/ML', 'Product Manager'];
const pretty = (topic) => topic.replace(/-/g, ' ');

export default function PrepQuest() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [problems, setProblems] = useState(null);
  const [solved, setSolvedIds] = useState(new Set());
  const [deviceOnly, setDeviceOnly] = useState(true);
  const [failed, setFailed] = useState(false);
  const [topic, setTopic] = useState('');
  const [role, setRole] = useState(() => { const r = backendRole(user?.prep); return ROLES.includes(r) ? r : ''; });
  const [hideSolved, setHideSolved] = useState(false);

  const level = LEVELS.includes(params.get('level')) ? params.get('level') : 'easy';

  useEffect(() => {
    let live = true;
    Promise.all([getProblems(), getSolved(user), accountAvailable(user)])
      .then(([p, s, acc]) => { if (!live) return; setProblems(p); setSolvedIds(s); setDeviceOnly(!acc); })
      .catch((e) => { console.log('[prepquest] load failed', e); if (live) { setFailed(true); setProblems([]); } });
    return () => { live = false; };
  }, [user]);

  const topics = useMemo(() => [...new Set((problems || []).flatMap((p) => p.topics))].sort(), [problems]);
  // Totals count the whole level; filters only change the list.
  const totals = useMemo(() => Object.fromEntries(LEVELS.map((l) => {
    const all = (problems || []).filter((p) => p.difficulty === l);
    return [l, { total: all.length, solved: all.filter((p) => solved.has(p.id)).length }];
  })), [problems, solved]);
  const overall = LEVELS.reduce((a, l) => ({ total: a.total + totals[l].total, solved: a.solved + totals[l].solved }), { total: 0, solved: 0 });

  if (!problems) return <Loading />;

  const shown = problems.filter((p) => p.difficulty === level
    && (!topic || p.topics.includes(topic))
    && (!role || p.suggested_roles.includes(role))
    && !(hideSolved && solved.has(p.id)));
  const filtered = !!(topic || role || hideSolved);
  const clear = () => { setTopic(''); setRole(''); setHideSolved(false); };

  const tick = async (p, checked) => {
    const before = solved;
    const next = new Set(before);
    if (checked) next.add(p.id); else next.delete(p.id);
    setSolvedIds(next); // update the screen at once
    try {
      const onAccount = await setSolved(user, p.id, checked);
      setDeviceOnly(!onAccount);
    } catch (e) {
      console.log('[prepquest] tick failed, undoing', e);
      setSolvedIds(before);
      toast(t('p19.saveFail'), 'error');
    }
  };

  return (
    <div className="page narrow stack">
      <div className="row between">
        <div>
          <h1 style={{ fontSize: 'var(--step-3)', marginBottom: '.2rem' }}>{t('p19.title')}</h1>
          <p className="muted" style={{ margin: 0 }}>{t('p19.sub')}</p>
        </div>
        <strong>{t('p19.solved', { n: overall.solved, total: overall.total })}</strong>
      </div>

      {failed && <div className="panel" role="alert">{t('p19.loadFail')}</div>}

      <div className="row" role="tablist">
        {LEVELS.map((l) => (
          <Button key={l} size="small" variant={l === level ? 'primary' : 'secondary'} role="tab" aria-selected={l === level}
            onClick={() => setParams({ level: l }, { replace: true })}>
            {t(`p19.${l}`)} · {totals[l].solved}/{totals[l].total}
          </Button>
        ))}
      </div>

      <div className="panel stack">
        <div className="row between">
          <strong>{t(`p19.${level}`)}</strong>
          <span className="muted">{t('p19.solved', { n: totals[level].solved, total: totals[level].total })}</span>
        </div>
        <ProgressBar value={totals[level].solved} max={totals[level].total || 1} label={t(`p19.${level}`)} />
      </div>

      <div className="row">
        <Field label={t('p19.topic')} as="select" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">{t('p19.allTopics')}</option>
          {topics.map((x) => <option key={x} value={x}>{pretty(x)}</option>)}
        </Field>
        <Field label={t('p19.role')} as="select" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">{t('p19.allRoles')}</option>
          {ROLES.map((x) => <option key={x} value={x}>{x}</option>)}
        </Field>
        <label className="row" style={{ gap: '.4rem' }}>
          <input type="checkbox" checked={hideSolved} onChange={(e) => setHideSolved(e.target.checked)} />
          {t('p19.hideSolved')}
        </label>
      </div>

      {shown.length === 0 ? (
        <EmptyState title={t('p19.empty.h')} text={t('p19.empty.p')}
          action={filtered ? <Button variant="secondary" onClick={clear}>{t('p19.clear')}</Button> : undefined} />
      ) : shown.map((p) => {
        const done = solved.has(p.id);
        return (
          <div className="panel rule" key={p.id} style={{ opacity: done ? 0.65 : 1 }}>
            <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <input type="checkbox" checked={done} onChange={(e) => tick(p, e.target.checked)}
                aria-label={t('p19.tick', { title: p.title })} style={{ width: '1.4rem', height: '1.4rem', marginTop: '.2rem', flexShrink: 0 }} />
              <div className="stack" style={{ minWidth: 0 }}>
                <a href={p.url} target="_blank" rel="noopener noreferrer" title={t('p19.open')}
                  style={{ fontWeight: 600, textDecoration: done ? 'line-through' : undefined }}>{p.title}</a>
                <div className="row" style={{ gap: '.4rem' }}>
                  <Badge tone="amber">{p.platform}</Badge>
                  {p.topics.map((x) => <Badge key={x}>{pretty(x)}</Badge>)}
                </div>
                {p.companies?.length > 0 && <small className="muted">{p.companies.join(', ')}</small>}
              </div>
            </div>
          </div>
        );
      })}

      {deviceOnly && <p className="muted" style={{ fontSize: '.85rem' }}>{t('p19.device')}</p>}
    </div>
  );
}