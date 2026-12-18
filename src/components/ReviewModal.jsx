import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from './ui';
import { StarInput } from './Stars';
import { useI18n } from '../i18n';
import { REVIEW_MAX, REVIEW_MIN, shortName, submitReview } from '../api/reviews';
import '../styles/reviews.css';

/**
 * Shown once, right after a person's first mock interview. Posts a public review (rating + text) that
 * appears in the home page review section. onClose(review) gets the posted review, or null if it was skipped.
 */
export default function ReviewModal({ user, interviewId, onClose }) {
  const { t } = useI18n();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [showName, setShowName] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(null); // the posted review, once saved
  const box = useRef(null);

  // Latest values for the Escape key, without re-running the effect (which would steal focus on every render).
  const latest = useRef({ onClose, saved });
  latest.current = { onClose, saved };

  useEffect(() => {
    const prev = document.activeElement;
    box.current?.querySelector('button[role="radio"]')?.focus();
    const onKey = (e) => e.key === 'Escape' && latest.current.onClose(latest.current.saved);
    window.addEventListener('keydown', onKey);
    const lock = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = lock; prev?.focus?.(); };
  }, []);

  const trimmed = body.trim().length;
  const submit = async () => {
    setErr('');
    if (!rating) return setErr(t('p23.rv.err.rating'));
    if (trimmed < REVIEW_MIN) return setErr(t('p23.rv.err.short', { n: REVIEW_MIN }));
    setBusy(true);
    try {
      setSaved(await submitReview(user, { interviewId, rating, body, showName }));
    } catch (e) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <div className="backdrop rv-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose(saved)}>
      <div className="rv-modal" role="dialog" aria-modal="true" aria-label={t('p23.rv.title')} ref={box}>
        {saved ? (
          <div className="rv-done">
            <span className="rv-check" aria-hidden="true">
              <svg width="34" height="34" viewBox="0 0 24 24"><path d="M5 12.5l4.6 4.6L19 7.6" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <h3>{t('p23.rv.thanks.h')}</h3>
            <p className="muted">{t('p23.rv.thanks.p')}</p>
            <div className="rv-actions">
              <Link to="/#reviews" className="btn" onClick={() => onClose(saved)}>{t('p23.rv.thanks.cta')}</Link>
              <Button variant="secondary" onClick={() => onClose(saved)}>{t('p23.rv.close')}</Button>
            </div>
          </div>
        ) : (
          <>
            <h3 className="rv-title">{t('p23.rv.title')}</h3>
            <p className="muted rv-sub">{t('p23.rv.sub')}</p>

            <StarInput value={rating} onChange={setRating} label={t('p23.rv.rate.aria')} starLabel={(n) => t('p23.rv.star', { n })} />
            <p className="rv-mood" aria-live="polite">{rating ? t(`p23.rv.l${rating}`) : '\u00a0'}</p>

            <label className="rv-label" htmlFor="rv-body">{t('p23.rv.label')}</label>
            <textarea
              id="rv-body" className="rv-text" rows={4} maxLength={REVIEW_MAX} value={body}
              placeholder={t('p23.rv.ph')} onChange={(e) => setBody(e.target.value)}
            />
            <div className="rv-meta">
              <label className="check rv-name">
                <input type="checkbox" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
                <span>{t('p23.rv.show', { name: shortName(user.name, true) })}</span>
              </label>
              <span className="muted rv-count">{t('p23.rv.count', { n: body.length, max: REVIEW_MAX })}</span>
            </div>
            <p className="muted rv-public">{t('p23.rv.public')}</p>

            {err && <p className="rv-err" role="alert">{err}</p>}

            <div className="rv-actions">
              <Button variant="secondary" onClick={() => onClose(null)} disabled={busy}>{t('p23.rv.later')}</Button>
              <Button onClick={submit} loading={busy}>{busy ? t('p23.rv.posting') : t('p23.rv.submit')}</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
