import { Suspense, lazy, useSyncExternalStore } from 'react';
import { GoApp } from '../attendee';
import { BrandMark } from '../components/Icons';
import { readCheckpointLink } from '../core';
import { createDataService } from '../services';
import { FileCheck } from './FileCheck';

// Lazy-load Studio & ExploreCampus so ordinary QR event entry points stay minimal.
// Note: code splitting is a performance optimization, not access control.
const StudioApp = lazy(() => import('../organizer').then((m) => ({ default: m.StudioApp })));
const ExploreCampus = lazy(() => import('../attendee/ExploreCampus').then((m) => ({ default: m.ExploreCampus })));

/* Routes: #/studio, #/explore, #/go, #/go/{eventId}/at/{checkpointId}; anything else is the index. */
export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  if (hash === '#/studio') {
    return (
      <Suspense fallback={<div className="index-shell"><main className="index-main"><p role="status">Loading WAYMARK Studio…</p></main></div>}>
        <StudioApp />
      </Suspense>
    );
  }
  if (hash === '#/explore') {
    return (
      <Suspense fallback={<div className="index-shell"><main className="index-main"><p role="status">Loading Explore RVCE Campus…</p></main></div>}>
        <ExploreCampus />
      </Suspense>
    );
  }
  if (hash === '#/go' || hash.startsWith('#/go/')) {
    const scanned = readCheckpointLink(hash);
    const malformedLink = hash.startsWith('#/go/') && scanned === null;
    return <GoApp scanned={scanned} malformedLink={malformedLink} />;
  }

  const capabilities = createDataService().capabilities;

  return (
    <div className="index-shell">
      <header className="wm-topbar">
        <a href="#/" className="wm-brand" aria-label="WAYMARK Home">
          <span className="wm-brand-mark"><BrandMark size={18} /></span>
          <span className="wm-brand-text">
            <span className="wm-brand-name">WAYMARK</span>
            <span className="wm-brand-sub">RVCE Edition</span>
          </span>
        </a>
        <span className="tag">{capabilities.mode} · {capabilities.storage}</span>
      </header>

      <main className="index-main">
        <section className="index-header">
          <span className="eyebrow">Independent Student Project · R. V. College of Engineering, Bengaluru</span>
          <h1 className="index-title">WAYMARK — RVCE Edition</h1>
          <p className="index-tagline">
            Make unfamiliar places familiar. Compiles venue graphs into physical directional signs, tests navigation coverage, flags signs outdated by closures, and guides attendees from QR checkpoints.
          </p>
          <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
            Not officially affiliated with or endorsed by RVCE. Live campus routing awaits field verification; <strong>KINETICA 2027</strong> is included separately as a fictional technical demonstration.
          </div>
        </section>

        <nav className="index-modes" aria-label="Operating modes">
          <a href="#/go" className="index-mode-card">
            <div className="index-mode-head">
              <span className="micro" style={{ color: 'var(--ink-3)' }}>Attendee Guide</span>
              <span className="tag">Go</span>
            </div>
            <span className="index-mode-title">Attend an Event</span>
            <span style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.45 }}>
              Open a published event (currently the fictional <strong>KINETICA 2027</strong> demonstration), scan or choose a QR checkpoint, follow step-free directions, and hold one team pass locally.
            </span>
            <span className="micro" style={{ color: 'var(--signal)' }}>Open Go →</span>
          </a>

          <a href="#/explore" className="index-mode-card">
            <div className="index-mode-head">
              <span className="micro" style={{ color: 'var(--ink-3)' }}>RVCE Directory</span>
              <span className="tag tag-amber">Directory-Only</span>
            </div>
            <span className="index-mode-title">Explore Campus</span>
            <span style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.45 }}>
              Source-backed directory of RVCE buildings, departments, landmarks, transit, and facilities. Routes stay disabled until surveyed pedestrian paths are verified.
            </span>
            <span className="micro" style={{ color: 'var(--signal)' }}>Explore RVCE →</span>
          </a>

          <a href="#/studio" className="index-mode-card">
            <div className="index-mode-head">
              <span className="micro" style={{ color: 'var(--ink-3)' }}>Organizer Workspace</span>
              <span className="tag tag-ink">Studio</span>
            </div>
            <span className="index-mode-title">Organizer Studio</span>
            <span style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.45 }}>
              Edit the venue graph, compile directional signs, run the Lost Visitor Test, simulate closures, compare installed vs. updated signs, and print paginated A4 PDF sign packages with QR codes.
            </span>
            <span className="micro" style={{ color: 'var(--signal)' }}>Open Studio →</span>
          </a>
        </nav>

        <div className="index-notice">
          <strong>Local demonstration mode:</strong> Events and edits are stored in this browser only ({capabilities.storage}). There are no accounts, no live GPS tracking, and no automatic synchronization across devices. Shared event links load from <code>public/events/{'{eventId}'}.json</code> when deployed.
        </div>

        <FileCheck />
      </main>
    </div>
  );
}

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}
