import PageOutlet from './PageOutlet';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';
import { Button, LangToggle, Logo, MazeArt, Modal } from './ui';
import NotificationBell from './NotificationBell';

function Navbar() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const close = () => setOpen(false);
  const home = user?.role === 'org' ? '/org' : '/dashboard';
  return (
    <header className="nav">
      <div className="container">
        <Logo />
        <button className="btn ghost small burger" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t('p7.ui.menu')}>☰</button>
        <nav className={`nav-links ${open ? 'open' : ''}`} onClick={close}>
          <NavLink to="/pricing">{t('nav.pricing')}</NavLink>
          <NavLink to="/samples">{t('nav.samples')}</NavLink>
          {user && <NavLink to={home}>{t('nav.dashboard')}</NavLink>}
          {user?.role === 'personal' && <NavLink to="/ielts">{t('p4.nav.ielts')}</NavLink>}
          {user?.role === 'personal' && <NavLink to="/analytics">{t('p4.nav.analytics')}</NavLink>}
          {user?.role === 'personal' && <NavLink to="/rewards">{t('p3.nav.rewards')}</NavLink>}
          {user?.role === 'personal' && <NavLink to="/practice/mistakes">{t('nav.mistakes')}</NavLink>}
          {user?.role === 'personal' && <NavLink to="/certificates">{t('p8.nav.cert')}</NavLink>}
          {user?.role === 'personal' && <NavLink to="/billing">{t('p4.nav.billing')}</NavLink>}
          {user?.role === 'personal' && <NavLink to="/profile">{t('nav.profile')}</NavLink>}
          <NotificationBell />
          <LangToggle />
          {user ? (
            <Button variant="secondary" size="small" onClick={() => { signOut(); nav('/'); }}>{t('nav.logout')}</Button>
          ) : (
            <>
              <Button to="/login" variant="ghost" size="small">{t('nav.login')}</Button>
              <Button to="/join" size="small">{t('nav.signup')}</Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="container">
        <div><strong style={{ fontFamily: 'var(--font-head)', fontSize: '1.2rem', color: '#fff' }}>VivaMaze</strong><p>{t('footer.tag')}</p></div>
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
    <>
      <Navbar />
      <TimeoutNotice />
      <main><PageOutlet /></main>
      <Footer />
    </>
  );
}

export function AuthLayout() {
  const { t } = useI18n();
  return (
    <>
      <Navbar />
      <TimeoutNotice />
      <main className="auth">
        <aside className="auth-side">
          <h2>{t('auth.side.title')}</h2>
          <p>{t('auth.side.text')}</p>
          <div className="hide-sm" style={{ maxWidth: 220, marginTop: '1rem' }}><MazeArt /></div>
        </aside>
        <section className="auth-main"><div className="auth-card"><PageOutlet /></div></section>
      </main>
    </>
  );
}

/** Distraction-free layout for tests */
export function FocusLayout() {
  return <main><PageOutlet /></main>;
}
