import { Suspense, lazy, useSyncExternalStore } from 'react';
import { GoApp } from '../attendee';
import { BrandMark } from '../components/Icons';
import { readCheckpointLink } from '../core';
import { createDataService } from '../services';
import { FileCheck } from './FileCheck';

// Lazy-load Studio so ordinary attendee/public entry points do not download organizer
// workflows or the bundled demonstration project (note: code splitting is not access control).
const StudioApp = lazy(() => import('../organizer').then((m) => ({ default: m.StudioApp })));

/* Routes: #/studio, #/go, #/go/{eventId}/at/{checkpointId}; anything else is the index. */
export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  if (hash === '#/studio') {
    return (
      <Suspense fallback={<div className="index-shell"><main className="index-main"><p role="status">Loading WAYMARK Studio…</p></main></div>}>
        <StudioApp />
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
            <span className="wm-brand-sub">Event Navigation Compiler</span>
          </span>
        </a>
        <span className="tag">{capabilities.mode} · {capabilities.storage}</span>
      </header>

      <main className="index-main">
        <section className="index-header">
          <span className="eyebrow">DORACODE Final Gadget Innovation Challenge</span>
          <h1 className="index-title">WAYMARK</h1>
          <p className="index-tagline">
            Make unfamiliar places familiar. Compiles an architectural venue graph into physical directional signs, checks navigation coverage, identifies signs outdated by venue changes, and serves QR-anchored directions to attendees.
          </p>
        </section>

        <nav className="index-modes" aria-label="Operating modes">
          <a href="#/studio" className="index-mode-card">
            <div className="index-mode-head">
              <span className="micro" style={{ color: 'var(--ink-3)' }}>Organizer Workspace</span>
              <span className="tag tag-ink">Desktop-first</span>
            </div>
            <span className="index-mode-title">Studio</span>
            <span style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.45 }}>
              Edit the venue graph, compile directional signs, run the Lost Visitor Test, simulate corridor closures, inspect Before &amp; After signage diffs, and print full sign packages with QR codes.
            </span>
            <span className="micro" style={{ color: 'var(--signal)' }}>Open Studio →</span>
          </a>

          <a href="#/go" className="index-mode-card">
            <div className="index-mode-head">
              <span className="micro" style={{ color: 'var(--ink-3)' }}>Attendee Guide</span>
              <span className="tag">Mobile-first</span>
            </div>
            <span className="index-mode-title">Go</span>
            <span style={{ fontSize: 13.5, color: 'var(--ink-2)', lineHeight: 1.45 }}>
              Loads the published event without organizer state, routes from physical QR checkpoints, respects confirmed step-free paths, and displays at most one local team pass.
            </span>
            <span className="micro" style={{ color: 'var(--signal)' }}>Open Go →</span>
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
