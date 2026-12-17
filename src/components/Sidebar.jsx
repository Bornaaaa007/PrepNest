import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n';
import { LangToggle, Logo } from './ui';
import NavIcon from './NavIcon';
import NotificationBell from './NotificationBell';

const DESKTOP = '(min-width: 961px)';

function useDesktop() {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  useEffect(() => {
    const query = window.matchMedia(DESKTOP);
    const update = () => setDesktop(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return desktop;
}

/**
 * Page frame with a left sidebar. On narrow screens the sidebar is a drawer opened from a slim top bar.
 * links: [{ to, label, icon, end }]  actions: buttons at the bottom  account: text block above them
 */
export default function SidebarShell({ links, actions, account, home = '/', bell = true, children }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const desktop = useDesktop();
  const [open, setOpen] = useState(false);
  const body = useRef(null);
  const burger = useRef(null);
  const closer = useRef(null);
  const drawer = open && !desktop;

  useEffect(() => setOpen(false), [pathname, desktop]);
  useEffect(() => {
    if (!drawer) return undefined;
    const content = body.current; const opener = burger.current;
    content.inert = true; // keyboard and screen readers stay inside the drawer
    document.body.style.overflow = 'hidden';
    closer.current?.focus();
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => { content.inert = false; document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); opener?.focus(); };
  }, [drawer]);

  return (
    <div className="shell">
      <aside id="sidebar" className={`side ${drawer ? 'open' : ''}`}>
        <div className="side-head">
          <Logo to={home} />
          <button ref={closer} className="side-close" onClick={() => setOpen(false)} aria-label={t('p9.close')}>✕</button>
        </div>
        {/* tapping the current page also closes the drawer */}
        <nav className="side-nav" aria-label={t('p7.ui.menu')} onClick={(e) => e.target.closest('a') && setOpen(false)}>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="side-link">{l.icon && <NavIcon name={l.icon} />}<span>{l.label}</span></NavLink>
          ))}
          {bell && desktop && <NotificationBell withLabel />}
        </nav>
        <div className="side-foot">
          {account}
          <LangToggle />
          {actions}
        </div>
      </aside>
      {drawer && <div className="side-shade" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className="shell-body" ref={body}>
        <header className="topbar">
          <button ref={burger} className="top-burger" onClick={() => setOpen(true)} aria-expanded={drawer} aria-controls="sidebar" aria-label={t('p7.ui.menu')}>☰</button>
          <Logo to={home} />
          <span className="top-end">{bell && !desktop && <NotificationBell />}</span>
        </header>
        {children}
      </div>
    </div>
  );
}
