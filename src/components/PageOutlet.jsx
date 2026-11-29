import { Component, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Button, Loading } from './ui';
import { useI18n } from '../i18n';

function LoadError() {
  const { t } = useI18n();
  return (
    <div className="page narrow"><div className="empty" role="alert"><p>{t('p7.load.fail')}</p><Button onClick={() => window.location.reload()}>{t('p7.load.retry')}</Button></div></div>
  );
}
/** Shows a retry message if a page file cannot be downloaded (dropped connection). */
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <LoadError /> : this.props.children; }
}
export default function PageOutlet() {
  const { pathname } = useLocation();
  return <Boundary key={pathname}><Suspense fallback={<Loading />}><Outlet /></Suspense></Boundary>;
}
