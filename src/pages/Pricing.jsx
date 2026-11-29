import { Link } from 'react-router-dom';
import { PLANS } from '../api/part2';
import { Badge, Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

export default function Pricing() {
  const { t, tr } = useI18n();
  const { user } = useAuth();
  const buyLink = (id) => (user?.role === 'personal' ? `/checkout/${id}` : '/join');
  return (
    <div className="page container">
      <h1>{t('pricing.h1')}</h1>
      <p className="muted">{t('pricing.sub')}</p>
      <div className="grid three" style={{ marginTop: '1.5rem' }}>
        <div className="panel lift">
          <Badge>{t('pricing.free')}</Badge>
          <h3 style={{ marginTop: '.6rem' }}>{t('pricing.free.h')}</h3>
          <p>{t('pricing.free.p')}</p>
          <Button to="/join" block>{t('landing.cta')}</Button>
        </div>
        {PLANS.filter((p) => p.active !== false).map((p) => (
          <div className="panel" key={p.id}>
            <h3>{tr(p)}</h3>
            <p style={{ font: '800 2rem var(--font-head)', margin: '0 0 .4rem' }}>Tk {p.price}</p>
            <p className="muted">{p.ielts ? t('p4.plan.ielts', { n: p.ielts }) : t('p2.plan.includes', { m: p.mcq, i: p.interview })}</p>
            <Button to={buyLink(p.id)} variant="secondary" block>{t('p2.buy')}</Button>
          </div>
        ))}
      </div>
      <div className="panel rule" style={{ marginTop: '1.5rem' }}>
        <h3>{t('pricing.org.h')}</h3>
        <p>{t('pricing.org.p')}</p>
        <Link to="/signup/organization">{t('landing.org.cta')}</Link>
      </div>
    </div>
  );
}