import { findDesignation, findEmployer } from '../data/catalog';
import { useI18n } from '../i18n';

export default function CertificateCard({ cert }) {
  const { t, tr } = useI18n();
  const target = cert.kind === 'interview' ? [tr(findEmployer(cert.employer)), tr(findDesignation(cert.employer, cert.designation))].filter(Boolean).join(' · ') : '';
  return (
    <article className="certificate">
      <p className="cert-brand">PrepNest</p>
      <h2>{t('p8.cert.title')}</h2>
      <p>{t('p8.cert.awarded')}</p>
      <p className="cert-name">{cert.name}</p>
      <p>{cert.kind === 'mcq' ? t('p8.cert.mcq', { s: cert.score, n: cert.questions }) : t('p8.cert.interview', { s: cert.score })}</p>
      {target && <p><strong>{target}</strong></p>}
      <p className="muted">{new Date(cert.at).toLocaleDateString()} · {t('p8.cert.id')}: <strong>{cert.id}</strong></p>
      <p className="cert-note">{t('p8.cert.note')}</p>
    </article>
  );
}
