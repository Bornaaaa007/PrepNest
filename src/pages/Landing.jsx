import { Button, MazeArt } from '../components/ui';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import Roadmap from '../components/Roadmap';
import Reviews from '../components/Reviews';
import SampleQuestion from '../components/SampleQuestion';
import { useI18n } from '../i18n';
import { questions } from '../data/questions';

const demo = questions.find((q) => q.id === 'q22');
const targets = ['Software Engineer', 'Data / ML Engineer', 'Networking / IT Engineer'];
const L = (en, bn) => ({ en, bn });
const Tick = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(--green-100)" /><path d="M7 12.500l3.200 3.200L17 8.800" fill="none" stroke="var(--green-700)" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const trust = [L('Expert-written questions', 'বিশেষজ্ঞদের লেখা প্রশ্ন'), L('Instant explanations', 'সাথে সাথে ব্যাখ্যা'), L('Mock interviews with Maze', 'মেজের সাথে মক ইন্টারভিউ')];
const perks = [
  L('Pick an answer and see why it is right or wrong.', 'উত্তর বেছে নিন, কেন ঠিক বা ভুল তা দেখুন।'),
  L('Questions in both Bangla and English.', 'বাংলা ও ইংরেজি দুই ভাষাতেই প্রশ্ন।'),
  L('No sign-up needed to try it.', 'চেষ্টা করতে সাইন-আপ লাগবে না।'),
];

export default function Landing() {
  const { t, tr } = useI18n();
  const { hash } = useLocation();
  // /#reviews (the link in the review pop-up) scrolls to the review section once it has rendered
  useEffect(() => {
    if (hash !== '#reviews') return undefined;
    const timer = setTimeout(() => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    return () => clearTimeout(timer);
  }, [hash]);
  return (
    <>
      <section className="hero hero-pro">
        <div className="container">
          <div className="hero-copy">
            <span className="lp-pill">{tr(L('Bangla & English · Free to start', 'বাংলা ও ইংরেজি · শুরু বিনামূল্যে'))}</span>
            <h1>{t('landing.h1')}</h1>
            <p className="lead">{t('landing.lead')}</p>
            <div className="row">
              <Button to="/join">{t('landing.cta')}</Button>
              <Button to="/samples" variant="secondary">{t('landing.cta2')}</Button>
            </div>
            <p className="muted" style={{ marginTop: '1rem' }}>{t('landing.free')}</p>
            <ul className="lp-trust">{trust.map((x) => <li key={x.en}><Tick />{tr(x)}</li>)}</ul>
          </div>
          <MazeArt />
        </div>
      </section>

      <Roadmap />

      <Reviews />

      <section className="section lp-for">
        <div className="container">
          <h2>{t('landing.for.h')}</h2>
          <div className="chips" style={{ marginTop: '1rem' }}>
            {targets.map((x) => <span className="chip" key={x}>{x}</span>)}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container grid two">
          <div className="panel rule lp-card">
            <h3>{t('landing.org.h')}</h3>
            <p>{t('landing.org.p')}</p>
            <Button to="/signup/organization" variant="secondary">{t('landing.org.cta')}</Button>
          </div>
          <div className="panel rule lp-card">
            <h3>{t('landing.lang.h')}</h3>
            <p>{t('landing.lang.p')}</p>
          </div>
        </div>
      </section>

      <section className="section section-try">
        <div className="container grid two" style={{ alignItems: 'center' }}>
          <div>
            <span className="lp-pill">{tr(L('Try it now', 'এখনই চেষ্টা করুন'))}</span>
            <h2 style={{ marginTop: '.8rem' }}>{t('landing.try.h')}</h2>
            <p className="muted">{t('landing.try.p')}</p>
            <ul className="lp-perks">{perks.map((x) => <li key={x.en}><Tick />{tr(x)}</li>)}</ul>
          </div>
          <SampleQuestion q={demo} />
        </div>
      </section>
    </>
  );
}
