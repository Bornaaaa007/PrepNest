import { Component, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Button, Loading } from './ui';
import { useI18n } from '../i18n';

// A page file that could not be downloaded (dropped connection, or a new deploy removed the old file).
const isNetworkError = (e) => !navigator.onLine || e?.name === 'ChunkLoadError'
  || /dynamically imported module|importing a module script|Loading chunk|Failed to fetch/i.test(String(e?.message || ''));

function LoadError({ network }) {
  const { t } = useI18n();
  return (
    <div className="page narrow"><div className="empty" role="alert"><p>{t(network ? 'p7.load.fail' : 'p7.load.crash')}</p><Button onClick={() => window.location.reload()}>{t('p7.load.retry')}</Button></div></div>
  );
}
/**
 * Catches errors while a page loads or renders.
 * "Check your connection" is shown only for real download failures; any other crash (a bug) shows a different message
 * and is written to the browser console, so it can be found instead of being hidden behind a network message.
 */
class Boundary extends Component {
  state = { failed: false, network: false };
  static getDerivedStateFromError(error) { return { failed: true, network: isNetworkError(error) }; }
  componentDidCatch(error, info) { console.error('[PrepNest] page error:', error, info?.componentStack); }
  render() { return this.state.failed ? <LoadError network={this.state.network} /> : this.props.children; }
}
export default function PageOutlet() {
  const { pathname } = useLocation();
  return <Boundary key={pathname}><Suspense fallback={<Loading />}><Outlet /></Suspense></Boundary>;
}
