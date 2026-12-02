import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as api from '../api';
import { Badge, Button, EmptyState, Loading } from '../components/ui';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import RichText from '../components/RichText';

export default function MistakeNotebook() {
  const { t } = useI18n();
  const { user } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [open, setOpen] = useState({});
  useEffect(() => { api.getMistakes(user.id).then(setList); }, [user.id]);
  if (!list) return <Loading />;

  const retry = async () => {
    try {
      const { session } = await api.createRetrySession(user, list.map((q) => q.id));
      nav(`/practice/session/${session.id}`);
    } catch (e) { toast(e.message, 'error'); }
  };

  return (
    <div className="page narrow stack">
      <div className="row between">
        <div><h1 style={{ fontSize: 'var(--step-3)', marginBottom: '.2rem' }}>{t('nav.mistakes')}</h1><p className="muted" style={{ margin: 0 }}>{t('mn.p')}</p></div>
        {list.length > 0 && <Button onClick={retry}>{t('mn.retry', { n: Math.min(list.length, 15) })}</Button>}
      </div>
      {list.length === 0 ? (
        <EmptyState title={t('mn.empty.h')} text={t('mn.empty.p')} action={<Button to="/practice/setup">{t('dash.start')}</Button>} />
      ) : list.map((q) => (
        <div className="panel rule" key={q.id}>
          <Badge>{q.subject}</Badge>
          <div className={`qtext ${q.lang}`} style={{ fontSize: '1.1rem', margin: '.5rem 0' }}><RichText>{q.text}</RichText></div>
          <div className="row">
            <Button size="small" variant="secondary" onClick={() => setOpen({ ...open, [q.id]: !open[q.id] })}>{open[q.id] ? t('mn.hide') : t('mn.show')}</Button>
            <Button size="small" variant="ghost" onClick={async () => { await api.removeMistake(user.id, q.id); setList(list.filter((x) => x.id !== q.id)); }}>{t('mn.remove')}</Button>
          </div>
          {open[q.id] && (
            <div className="explain">{q.type === 'short' || q.type === 'open'
                ? <><strong>{t('p17.mn.model')}</strong><br /><RichText>{q.reference}</RichText></>
                : <><strong><RichText>{q.options[q.answer]}</RichText></strong><br /><RichText>{q.explanation}</RichText></>}</div>
          )}
        </div>
      ))}
    </div>
  );
}
