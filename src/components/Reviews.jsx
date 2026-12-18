import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from './ui';
import { Stars } from './Stars';
import { useI18n } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { loadPublicReviews } from '../api/reviews';
import '../styles/reviews.css';

const MARQUEE_FROM = 6; // with fewer reviews a calm grid looks better than a scrolling strip
const initial = (name) => (String(name).trim()[0] || 'P').toUpperCase();

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" opacity=".22" /><path d="M7 12.5l3.2 3.2L17 8.8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

function Card({ r, t, hidden }) {
  return (
    <figure className="rvh-card" aria-hidden={hidden || undefined}>
      <Stars value={r.rating} size={17} label={t('p23.rv.star', { n: r.rating })} />
      <blockquote>{r.body}</blockquote>
      <figcaption>
        <span className="rvh-avatar" aria-hidden="true">{initial(r.name)}</span>
        <span className="rvh-who">
          <strong>{r.name}</strong>
          <span className="rvh-role">{r.role || t('p23.home.verified')}</span>
        </span>
        <span className="rvh-ok" title={t('p23.home.verified')}><Check /><span className="sr-only">{t('p23.home.verified')}</span></span>
      </figcaption>
    </figure>
  );
}

/** Home page review section: the score, then what real learners wrote after their first mock interview. */
export default function Reviews() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [data, setData] = useState(null);

  useEffect(() => {
    let live = true;
    loadPublicReviews().then((d) => live && setData(d)).catch(() => live && setData({ reviews: [], summary: { count: 0, avg: 0 } }));
    return () => { live = false; };
  }, []);

  const reviews = data?.reviews || [];
  const marquee = reviews.length >= MARQUEE_FROM;
  const loop = useMemo(() => (marquee ? [...reviews, ...reviews] : reviews), [marquee, reviews]);
  const cta = user ? '/interview/setup' : '/join';

  return (
    <section className="rvh" id="reviews" aria-labelledby="rvh-h">
      <div className="container">
        <div className="rvh-head">
          <div>
            <span className="rvh-pill">{t('p23.home.pill')}</span>
            <h2 id="rvh-h">{t('p23.home.h')}</h2>
            <p className="rvh-sub">{t('p23.home.sub')}</p>
          </div>
          {data && data.summary.count > 0 && (
            <div className="rvh-score" aria-label={`${data.summary.avg} ${t('p23.home.outof')}`}>
              <span className="rvh-num">{data.summary.avg.toFixed(1)}</span>
              <span className="rvh-score-side">
                <Stars value={data.summary.avg} size={20} label={t('p23.rv.star', { n: data.summary.avg })} />
                <span>{data.summary.count === 1 ? t('p23.home.count.one') : t('p23.home.count', { n: data.summary.count })}</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {!data && <div className="container"><div className="rvh-skel" role="status" aria-busy="true" aria-label={t('p23.home.loading')} /></div>}

      {data && reviews.length === 0 && (
        <div className="container">
          <div className="rvh-empty">
            <Stars value={0} size={26} label="" />
            <h3>{t('p23.home.empty.h')}</h3>
            <p>{t('p23.home.empty.p')}</p>
            <Button to={cta}>{t('p23.home.cta')}</Button>
          </div>
        </div>
      )}

      {data && reviews.length > 0 && marquee && (
        <div className="rvh-marquee" role="list" aria-label={t('p23.home.list')}>
          <div className="rvh-track" style={{ '--rvh-s': `${Math.max(40, reviews.length * 8)}s` }}>
            {loop.map((r, i) => <div className={`rvh-item ${i >= reviews.length ? 'dup' : ''}`} role={i >= reviews.length ? undefined : 'listitem'} key={`${r.id}-${i}`}><Card r={r} t={t} hidden={i >= reviews.length} /></div>)}
          </div>
        </div>
      )}

      {data && reviews.length > 0 && !marquee && (
        <div className="container">
          <div className="rvh-grid" role="list" aria-label={t('p23.home.list')}>
            {reviews.map((r, i) => <div role="listitem" className="rvh-item" style={{ '--i': i }} key={r.id}><Card r={r} t={t} /></div>)}
          </div>
        </div>
      )}

      {data && reviews.length > 0 && (
        <div className="container rvh-foot"><Link to={cta} className="btn rvh-btn">{t('p23.home.cta')}</Link></div>
      )}
    </section>
  );
}
