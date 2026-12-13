import { useEffect, useState } from 'react';

/** 'ok' | 'slow' | 'offline'. Slow detection needs navigator.connection (Chrome and Android). */
export default function useNetwork() {
  const state = () => {
    if (!navigator.onLine) return 'offline';
    const c = navigator.connection;
    return c && (/(^|-)(2g|3g)$/.test(c.effectiveType) || (c.downlink > 0 && c.downlink < 0.8)) ? 'slow' : 'ok';
  };
  const [net, setNet] = useState(state);
  useEffect(() => {
    const update = () => setNet(state());
    window.addEventListener('online', update); window.addEventListener('offline', update);
    navigator.connection?.addEventListener?.('change', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); navigator.connection?.removeEventListener?.('change', update); };
  }, []);
  return net;
}
