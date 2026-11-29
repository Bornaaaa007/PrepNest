import { Button, Badge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

// Screens handed over to Part 2 (see README → Handoff).
export function ComingSoon({ what }) {
  const { t } = useI18n();
  return (
    <div className="page narrow">
      <div className="empty">
        <Badge tone="amber">{t('soon.badge')}</Badge>
        <h2 style={{ marginTop: '.6rem' }}>{t(`soon.${what}.h`)}</h2>
        <p className="muted">{t(`soon.${what}.p`)}</p>
        <Button to="/practice/setup">{t('soon.cta')}</Button>
      </div>
    </div>
  );
}


  
