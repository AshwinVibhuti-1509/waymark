import { Suspense, lazy, useSyncExternalStore } from 'react';
import { GoApp } from '../attendee';
import { readCheckpointLink } from '../core';
import { AtlasHome } from './AtlasHome';

// Lazy-load Studio so ordinary QR event entry points and the Atlas homepage stay lightweight.
// Note: code splitting is a performance optimization, not access control.
const StudioApp = lazy(() => import('../organizer').then((m) => ({ default: m.StudioApp })));

/* Routes: #/studio, #/explore, #/go/synthetic-campus, #/go, #/go/{eventId}/at/{checkpointId}; default is AtlasHome. */
export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  if (hash === '#/studio') {
    return (
      <Suspense fallback={<div className="index-shell"><main className="index-main"><p role="status">Loading WAYMARK Studio…</p></main></div>}>
        <StudioApp />
      </Suspense>
    );
  }
  if (hash === '#/go/synthetic-campus' || hash.startsWith('#/go/synthetic-campus/')) {
    const scanned = readCheckpointLink(hash);
    return <GoApp scanned={scanned} syntheticMode />;
  }
  if (hash === '#/go' || hash.startsWith('#/go/')) {
    const scanned = readCheckpointLink(hash);
    const malformedLink = hash.startsWith('#/go/') && scanned === null;
    return <GoApp scanned={scanned} malformedLink={malformedLink} />;
  }

  return <AtlasHome />;
}

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}
