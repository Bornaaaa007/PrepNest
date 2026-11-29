import { Button, MazeArt } from '../components/ui';
import SampleQuestion from '../components/SampleQuestion';
import { useI18n } from '../i18n';
import { questions } from '../data/questions';

const demo = questions.find((q) => q.id === 'q03');
const targets = ['BCS', 'Bangladesh Bank', 'Sonali', 'Janata', 'Agrani', 'Rupali', 'Petro Bangla', 'BPDB', 'Software Engineer', 'IELTS'];

export default function Landing() {
  const { t } = useI18n();
  return (
    <>
      <section className="hero">
        <div className="container">
          <div>
            <h1>{t('landing.h1')}</h1>
            <p className="lead">{t('landing.lead')}</p>
            <div className="row">
              <Button to="/join">{t('landing.cta')}</Button>
              <Button to="/samples" variant="secondary">{t('landing.cta2')}</Button>
            </div>
            <p className="muted" style={{ marginTop: '1rem' }}>{t('landing.free')}</p>
          </div>
          <MazeArt />
        </div>
      </section>

      <section className="section">
        <div className="container grid two" style={{ alignItems: 'start' }}>
          <div>
            <h2>{t('landing.try.h')}</h2>
            <p className="muted">{t('landing.try.p')}</p>
          </div>
          <SampleQuestion q={demo} />
        </div>
      </section>

      <section className="section dark">
        <div className="container grid two" style={{ alignItems: 'start' }}>
          <div>
            <h2>{t('landing.path.h')}</h2>
            <p>{t('landing.path.p')}</p>
          </div>
          <div className="path">
            <div><h3>{t('landing.s1.h')}</h3><p>{t('landing.s1.p')}</p></div>
            <div><h3>{t('landing.s2.h')}</h3><p>{t('landing.s2.p')}</p></div>
            <div><h3>{t('landing.s3.h')}</h3><p>{t('landing.s3.p')}</p></div>
            <div><h3>{t('landing.s4.h')}</h3><p>{t('landing.s4.p')}</p></div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2>{t('landing.for.h')}</h2>
          <div className="chips" style={{ marginTop: '1rem' }}>
            {targets.map((x) => <span className="chip" key={x}>{x}</span>)}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid two">
          <div className="panel rule">
            <h3>{t('landing.org.h')}</h3>
            <p>{t('landing.org.p')}</p>
            <Button to="/signup/organization" variant="secondary">{t('landing.org.cta')}</Button>
          </div>
          <div className="panel rule">
            <h3>{t('landing.lang.h')}</h3>
            <p>{t('landing.lang.p')}</p>
          </div>
        </div>
      </section>
    </>
  );
}
