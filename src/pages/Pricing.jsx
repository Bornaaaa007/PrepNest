import { PLANS, audienceOf } from '../api/part2';
import { ORG_PLANS } from '../api/part4';
import PriceCards from '../components/PriceCards';
import { Badge, Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

export default function Pricing() {
  const { t, tr } = useI18n();
  const { user } = useAuth();
  return (
    <div className="page container">
      <h1>{t('pricing.h1')}</h1>
      <p className="muted">{t('pricing.sub')}</p>
      {!user && <div className="panel lift"><Badge>{t('pricing.free')}</Badge><h3>{t('pricing.free.h')}</h3><p>{t('pricing.free.p')}</p><Button to="/join">{t('landing.cta')}</Button></div>}
      {['student', 'candidate', 'org'].filter((a) => !user || user.role === 'admin' || a === (user.role === 'org' ? 'org' : audienceOf(user))).map((a) => (
        <section key={a}>
          <h2>{a === 'student' ? tr({ en: 'For students', bn: 'শিক্ষার্থীদের জন্য' }) : a === 'candidate' ? tr({ en: 'For interview candidates', bn: 'ইন্টারভিউ প্রার্থীদের জন্য' }) : tr({ en: 'For organizations', bn: 'প্রতিষ্ঠানের জন্য' })}</h2>
          <PriceCards
            plans={(a === 'org' ? ORG_PLANS : PLANS.filter((p) => p.aud === a)).filter((p) => p.active !== false)}
            action={(p) => <Button to={a === 'org' ? (user?.role === 'org' ? '/org' : '/signup/organization') : user?.role === 'personal' ? `/checkout/${p.id}` : '/join'} block>{t('p2.buy')}</Button>}
          />
        </section>
      ))}
    </div>
  );
}