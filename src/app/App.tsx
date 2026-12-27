import { SentinelApp } from '../connect/SentinelApp';
import { KitPage } from '../kit/KitPage';
import { LabPage } from '../lab/LabPage';

export function App() {
  if (import.meta.env.DEV && window.location.pathname === '/kit') {
    return <KitPage />;
  }
  if (import.meta.env.DEV && window.location.pathname === '/lab') {
    return <LabPage />;
  }
  return <SentinelApp />;
}
