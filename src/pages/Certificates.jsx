import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CERT_RULES, listCertificates, verifyCertificate } from '../api/certificates';
import CertificateCard from '../components/CertificateCard';
import { Badge, Button, EmptyState, Loading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

export default function Certificates() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  useEffect(() => { listCertificates(user).then(setList); }, [user]);
  if (!list) return <Loading />;
  return (
    <div className="page container stack">
      <div className="no-print">
        <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p8.cert.h')}</h1>
        <p className="muted">{t('p8.cert.rules', { n: CERT_RULES.mcqQuestions, p: CERT_RULES.mcqPercent, s: CERT_RULES.interviewScore })}</p>
      </div>
      {open ? (
        <>
          <div className="row no-print">
            <Button onClick={() => window.print()}>{t('p8.cert.print')}</Button>
            <Button variant="secondary" onClick={() => setOpen(null)}>{t('auth.back')}</Button>
            <Link to={`/verify/${open.id}`}>{t('p8.cert.verifylink')}</Link>
          </div>
          <CertificateCard cert={open} />
        </>
      ) : !list.length ? (
        <EmptyState title={t('p8.cert.empty')} text={t('p8.cert.empty.p')} action={<Button to="/practice/setup">{t('dash.start')}</Button>} />
      ) : (
        <div className="grid three">
          {list.map((c) => (
            <div className="panel stack" key={c.id}>
              <Badge>{t(`p6.type.${c.kind}`)}</Badge>
              <strong>{c.score}% · {new Date(c.at).toLocaleDateString()}</strong>
              <small className="muted">{c.id}</small>
              <Button variant="secondary" size="small" onClick={() => setOpen(c)}>{t('res.view')}</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Verify() {
  const { id } = useParams();
  const { t } = useI18n();
  const [cert, setCert] = useState(undefined);
  useEffect(() => { verifyCertificate(id).then(setCert); }, [id]);
  if (cert === undefined) return <Loading />;
  return (
    <div className="page container stack">
      <h1 style={{ fontSize: 'var(--step-3)' }}>{t('p8.verify.h')}</h1>
      {cert ? <><p><Badge>{t('p8.verify.ok')}</Badge></p><CertificateCard cert={cert} /></> : <EmptyState title={t('p8.verify.no', { id })} text={t('p8.verify.demo')} />}
    </div>
  );
}
