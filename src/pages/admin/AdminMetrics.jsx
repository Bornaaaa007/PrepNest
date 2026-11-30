import { useEffect, useState } from 'react';
import { getMetrics } from '../../api/metrics';
import { Button, Loading } from '../../components/ui';
import { useI18n } from '../../i18n';
import { downloadCsv } from '../../utils/csv';

const UNIT = { ret7: '%', ret30: '%', reached: '%', conversion: '%', completion: '%', seats: '%', renewal: '%', reported: '%', revenue: 'Tk', perUser: 'Tk', perPayer: 'Tk' };
const show = (k, v) => (v == null ? '-' : UNIT[k] === '%' ? `${v}%` : UNIT[k] === 'Tk' ? `Tk ${v.toLocaleString()}` : v);

export default function AdminMetrics() {
  const { t } = useI18n();
  const [m, setM] = useState(null);
  useEffect(() => { getMetrics().then(setM); }, []);
  if (!m) return <Loading />;
  const rows = Object.entries(m).flatMap(([group, values]) => Object.entries(values).map(([k, v]) => [group, t(`p8.m.${k}`), show(k, v)]));
  return (
    <>
      <div className="row between"><h1>{t('p8.m.h')}</h1><Button variant="secondary" onClick={() => downloadCsv([['Group', 'Metric', 'Value'], ...rows], 'metrics.csv')}>{t('p6.csv')}</Button></div>
      <p className="muted">{t('p8.m.note')}</p>
      {Object.entries(m).map(([group, values]) => (
        <section key={group} className="stack">
          <h3 style={{ margin: 0 }}>{t(`p8.m.g.${group}`)}</h3>
          <div className="grid three">{Object.entries(values).map(([k, v]) => <div className="stat" key={k}><b>{show(k, v)}</b>{t(`p8.m.${k}`)}</div>)}</div>
        </section>
      ))}
    </>
  );
}
