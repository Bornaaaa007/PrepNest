import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from './ui';
import { useI18n } from '../i18n';

const API = import.meta.env.VITE_API_URL;
const log = (...a) => console.log('[prepquest]', ...a);
const pretty = (topic) => topic.replace(/-/g, ' ');

/**
 * "Practice next" card on the results page: up to 5 LeetCode/Codeforces problems picked from the report's
 * weak answers (GET /prepquest/recommend). Links open the original problem page in a new tab.
 * Shows nothing when the API is off or the call fails, so the report never breaks because of it.
 */
export default function PracticeNext({ reportId }) {
  const { t } = useI18n();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!API || !reportId) return undefined;
    let live = true;
    (async () => {
      try {
        const res = await fetch(`${API.replace(/\/$/, '')}/prepquest/recommend?report_id=${encodeURIComponent(reportId)}`);
        if (!res.ok) throw new Error(`recommend ${res.status}`);
        const body = await res.json();
        log('recommend ->', body.based_on, body.problems.map((p) => p.id));
        if (live) setData(body);
      } catch (e) {
        log('recommend failed, card hidden:', e.message);
      }
    })();
    return () => { live = false; };
  }, [reportId]);

  if (!data?.problems?.length) return null;
  return (
    <div className="panel">
      <div className="row between">
        <h2 style={{ fontSize: 'var(--step-2)', margin: 0 }}>{t('p19.next.title')}</h2>
        <Link to="/prepquest">{t('p19.next.all')}</Link>
      </div>
      <p className="muted" style={{ marginTop: '.25rem' }}>
        {data.based_on === 'weak_answers' ? t('p19.next.weak') : t('p19.next.role')}
      </p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.6rem' }}>
        {data.problems.map((p) => (
          <li key={p.id}>
            <div className="row" style={{ gap: '.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <a href={p.url} target="_blank" rel="noopener noreferrer"><b>{p.title}</b></a>
              <Badge tone="amber">{t(`p19.${p.difficulty}`)}</Badge>
              {p.topics.map((x) => <Badge key={x}>{pretty(x)}</Badge>)}
            </div>
            <div className="muted" style={{ fontSize: '.85rem' }}>{p.reason}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
