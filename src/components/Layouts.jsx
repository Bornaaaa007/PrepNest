import { useEffect } from 'react';
import PageOutlet from './PageOutlet';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isStudent } from '../api/viva';
import { useI18n } from '../i18n';
import { Button, MazeArt, Modal } from './ui';
import SidebarShell from './Sidebar';
import { OrgLogo } from './OrgLogo';
import NavIcon from './NavIcon';

/** Left sidebar for visitors, learners and organizations. */
function Shell({ children }) {
  const { t, tr } = useI18n();
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const role = user?.role;
  const signedIn = !!user;
  // Button effects for signed-in users: pop and hover in global.css, click lines here.
  useEffect(() => {
    if (!signedIn) return undefined;
    const click = (e) => {
      const b = e.target.closest('button, .btn, .side-link');
      if (!b || b.disabled) return;
      b.animate([
        { opacity: 0, transform: 'scaleX(.1)' },
        { opacity: 1, transform: 'scaleX(1)', offset: 0.5 },
        { opacity: 0, transform: 'scaleX(1)' },
      ], { duration: 600, pseudoElement: '::before' });
      b.animate([{ scale: 1 }, { scale: 0.95 }, { scale: 1 }], 250);
    };
    document.body.classList.add('fx');
    document.addEventListener('click', click, true);
    return () => { document.body.classList.remove('fx'); document.removeEventListener('click', click, true); };
  }, [signedIn]);
  const home = role === 'org' ? '/org' : '/dashboard';
  const learner = [
    { to: '/practice/mistakes', label: t('nav.mistakes'), icon: 'book' },
    ...(isStudent(user) ? [] : [{ to: '/prepquest', label: <><span className="pq-star" aria-hidden="true">★</span> {t('p19.nav.prepquest')}</> }]), // job candidates only
    { to: '/analytics', label: t('p4.nav.analytics'), icon: 'chart' },
    { to: '/rewards', label: t('p3.nav.rewards'), icon: 'coin' },
    { to: '/certificates', label: t('p8.nav.cert'), icon: 'award' },
    { to: '/billing', label: t('p4.nav.billing'), icon: 'card' },
    { to: '/profile', label: t('nav.profile'), icon: 'user' },
  ];
  const links = [
    user ? { to: home, label: t('nav.dashboard'), icon: 'home' } : { to: '/', label: t('p9.home'), icon: 'home', end: true },
    ...(role === 'personal' ? learner : []),
    { to: '/pricing', label: t('nav.pricing'), icon: 'price' },
    { to: '/samples', label: t('nav.samples'), icon: 'question' },
  ];
  return (
    <SidebarShell
      links={links}
      account={user && <p className="side-user"><OrgLogo src={user.orgInfo?.logo} size={32} /> {user.name}</p>}
      actions={user ? (
        <button className="btn side-btn" onClick={() => { signOut(); nav('/'); }}><NavIcon name="logout" />{t('nav.logout')}</button>
      ) : (
        <>
          <Button to="/join" className="side-cta">{t('nav.signup')}</Button>
          <Link to="/login" className="btn side-btn"><NavIcon name="login" />{t('nav.login')}</Link>
        </>
      )}
    >
      {children}
    </SidebarShell>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="container">
        <div><strong style={{ fontFamily: 'var(--font-head)', fontSize: '1.2rem', color: '#fff' }}>PrepNest</strong><p>{t('footer.tag')}</p></div>
        <div className="stack"><Link to="/pricing">{t('nav.pricing')}</Link><br /><Link to="/samples">{t('nav.samples')}</Link></div>
        <div className="stack"><Link to="/privacy">{t('footer.privacy')}</Link><br /><Link to="/terms">{t('footer.terms')}</Link></div>
      </div>
    </footer>
  );
}

function TimeoutNotice() {
  const { timedOut, clearTimedOut } = useAuth();
  const { t } = useI18n();
  const nav = useNavigate();
  if (!timedOut) return null;
  return (
    <Modal title={t('auth.timeout.title')} onClose={clearTimedOut}
      actions={<Button onClick={() => { clearTimedOut(); nav('/login'); }}>{t('nav.login')}</Button>}>
      <p>{t('auth.timeout.text')}</p>
    </Modal>
  );
}

export function AppLayout() {
  return (
    <Shell>
      <TimeoutNotice />
      <main><PageOutlet /></main>
      <Footer />
    </Shell>
  );
}

export function AuthLayout() {
  const { t } = useI18n();
  return (
    <Shell>
      <TimeoutNotice />
      <main className="auth">
        <aside className="auth-side">
          <h2>{t('auth.side.title')}</h2>
          <p>{t('auth.side.text')}</p>
          <div className="hide-sm" style={{ maxWidth: 220, marginTop: '1rem' }}><MazeArt /></div>
        </aside>
        <section className="auth-main"><div className="auth-card"><PageOutlet /></div></section>
      </main>
    </Shell>
  );
}

/** Distraction-free layout for tests */
export function FocusLayout() {
  return <main><PageOutlet /></main>;
}
