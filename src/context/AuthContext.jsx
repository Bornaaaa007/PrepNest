import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as api from '../api';
import { useI18n } from '../i18n';

const Ctx = createContext(null);
const IDLE_MS = 30 * 60 * 1000; // session timeout: 30 minutes without activity
// An interview, viva or practice session is mostly speaking and listening, with no clicks for long stretches,
// so the idle timer must not log the user out while one is running.
const inActiveSession = () => /^\/(interview\/room|practice\/session)\//.test(window.location.pathname);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const timer = useRef();
  const { setViva } = useI18n();
  useEffect(() => { setViva(user?.role === 'personal' && user?.kind === 'student'); }, [user, setViva]); // students see "viva" instead of "interview"

  useEffect(() => {
    (async () => {
      try {
        const cloudUser = await api.restoreCloudSession(); // real (Supabase) session, if one exists
        if (cloudUser) { setUser(cloudUser); setReady(true); return; }
      } catch { /* offline: fall back to the demo session below */ }
      const id = localStorage.getItem('vm_auth');
      if (id) setUser(await api.getUser(id));
      setReady(true);
    })();
    // the Supabase session ended somewhere else (expired, or logged out in another tab)
    return api.onCloudSignedOut(() => setUser((u) => (u && /^[0-9a-f-]{36}$/i.test(u.id) ? null : u)));
  }, []);

  const isCloud = (u) => /^[0-9a-f-]{36}$/i.test(u?.id || '');
  const signIn = useCallback((u) => { if (isCloud(u)) localStorage.removeItem('vm_auth'); else localStorage.setItem('vm_auth', u.id); setUser(u); setTimedOut(false); }, []);
  const signOut = useCallback(() => { localStorage.removeItem('vm_auth'); api.cloudSignOut(); setUser(null); }, []);
  const update = useCallback(async (patch) => {
    const u = await api.updateUser(user.id, patch);
    setUser(u);
    return u;
  }, [user]);

  // idle timeout
  useEffect(() => {
    if (!user) return undefined;
    const reset = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (inActiveSession()) { reset(); return; } // still in a session: check again after another idle period
        setTimedOut(true); signOut();
      }, IDLE_MS);
    };
    const events = ['click', 'keydown', 'mousemove', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, reset));
    reset();
    return () => { clearTimeout(timer.current); events.forEach((e) => window.removeEventListener(e, reset)); };
  }, [user, signOut]);

  return (
    <Ctx.Provider value={{ user, ready, signIn, signOut, setUser, update, timedOut, clearTimedOut: () => setTimedOut(false) }}>
      {children}
    </Ctx.Provider>
  );
}
export const useAuth = () => useContext(Ctx);
