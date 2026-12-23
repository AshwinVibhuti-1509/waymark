import { useSyncExternalStore } from 'react';
import { GoApp } from '../attendee';
import { readCheckpointLink } from '../core';
import { StudioApp } from '../organizer';
import { FileCheck } from './FileCheck';

/* Routes: #/studio, #/go, #/go/{eventId}/at/{checkpointId}; anything else is the index. */
export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  if (hash === '#/studio') return <main><h1>WAYMARK Studio</h1><StudioApp /></main>;
  if (hash === '#/go' || hash.startsWith('#/go/')) {
    return <main><h1>WAYMARK Go</h1><GoApp scanned={readCheckpointLink(hash)} /></main>;
  }
  return (
    <main>
      <h1>WAYMARK</h1>
      <p>
        Engineering baseline. It can check a project file. Routing, signage and the two
        interfaces are not implemented yet.
      </p>
      <nav>
        <a href="#/studio">Studio</a> <a href="#/go">Go</a>
      </nav>
      <FileCheck />
    </main>
  );
}

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}
