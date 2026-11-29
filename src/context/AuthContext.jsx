import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as api from '../api';

const Ctx = createContext(null);
const IDLE_MS = 30 * 60 * 1000; // session timeout: 30 minutes without activity

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const timer = useRef();

  useEffect(() => {
    (async () => {
      const id = localStorage.getItem('vm_auth');
      if (id) setUser(await api.getUser(id));
      setReady(true);
    })();
  }, []);

  const signIn = useCallback((u) => { localStorage.setItem('vm_auth', u.id); setUser(u); setTimedOut(false); }, []);
  const signOut = useCallback(() => { localStorage.removeItem('vm_auth'); setUser(null); }, []);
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
      timer.current = setTimeout(() => { setTimedOut(true); signOut(); }, IDLE_MS);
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
