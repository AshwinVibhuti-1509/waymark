import { Suspense, lazy, useSyncExternalStore } from 'react';
import { GoApp } from '../attendee';
import { readCheckpointLink } from '../core';
import { AtlasHome } from './AtlasHome';
import { Landing } from './Landing';
import { Tasks } from '../participant/Tasks';
import type { HostPage } from '../host/HostApp';

// Lazy-load Studio so ordinary QR event entry points and the Atlas homepage stay lightweight.
// Note: code splitting is a performance optimization, not access control.
const StudioApp = lazy(() => import('../organizer').then((m) => ({ default: m.StudioApp })));

const HostApp = lazy(() => import('../host/HostApp').then((m) => ({ default: m.HostApp })));
const HOST_PAGES: Readonly<Record<string, HostPage>> = {
  '#/host': 'overview',
  '#/host/activities': 'activities',
  '#/host/progress': 'progress',
  '#/host/toolkit': 'toolkit',
};

/* Routes: #/ (start page), #/explore, #/explore/{placeId}, #/tasks, #/host and its pages, #/studio, #/explore, #/go/synthetic-campus, #/go, #/go/{eventId}/at/{checkpointId} as printed on posters. */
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

  if (hash === '#/tasks') return <Tasks />;
  const hostPage = HOST_PAGES[hash];
  if (hostPage) {
    return (
      <Suspense fallback={<div className="pr-page"><main className="pr-main pr-loading"><p role="status">Loading…</p></main></div>}>
        <HostApp page={hostPage} />
      </Suspense>
    );
  }
  if (hash === '#/explore' || hash.startsWith('#/explore/')) {
    const place = hash.slice('#/explore/'.length) || null;
    return <AtlasHome key={place ?? ''} openPlace={place} />;
  }
  return <Landing />;
}

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}
