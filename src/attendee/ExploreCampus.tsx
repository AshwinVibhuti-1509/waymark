/**
 * WAYMARK — RVCE Edition: Source-backed Campus Landmark Directory (Directory-Only Mode).
 * Consumes wm-02x/rvce-explore dataset verbatim. Never fabricates RVCE building coordinates,
 * pedestrian distances, or step-free routes while routingReady === false.
 */
import { useMemo, useState } from 'react';
import type { DestinationCategory } from '../contracts';
import { BrandMark, CategoryIcon, ToolIcon } from '../components/Icons';
import rawCampus from './rvce/rvce-campus-dataset.json';

interface Coordinates {
  readonly lat: number;
  readonly lng: number;
  readonly precision: string;
  readonly sourceId?: string;
  readonly attribution?: string;
}

interface RvceLandmark {
  readonly id: string;
  readonly name: string;
  readonly waymarkCategory: DestinationCategory;
  readonly exploreCategory: string;
  readonly description: string;
  readonly sourceIds: readonly string[];
  readonly verificationStatus: string;
  readonly coordinates: Coordinates | null;
  readonly visitorAccess: {
    readonly publiclyAccessible: boolean;
    readonly restrictions: string;
  };
  readonly defaultStopDurationSeconds: number | null;
}

interface RvceDataset {
  readonly waymarkContractCompat: {
    readonly routingReady: boolean;
    readonly reason: string;
  };
  readonly campus: {
    readonly id: string;
    readonly name: string;
    readonly address: string;
    readonly areaAcres: number;
    readonly lastVerifiedDate: string;
    readonly referenceCoordinates: Coordinates;
  };
  readonly verifiedLandmarks: readonly RvceLandmark[];
  readonly accessibilityMetadata: {
    readonly campusLevelInstitutionalStatement: string;
    readonly confirmedStepFreeEdgeCount: number;
    readonly policy: string;
  };
  readonly excludedNonPublicAreas: readonly {
    readonly category: string;
    readonly examples: string;
    readonly sourceIds: readonly string[];
  }[];
}

const dataset = rawCampus as unknown as RvceDataset;

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  'SRC-01': 'https://rvce.edu.in/',
  'SRC-02': 'https://rvce.edu.in/facilities/',
  'SRC-03': 'https://rvce.edu.in/facilities/food-court/',
  'SRC-04': 'https://rvce.edu.in/facilities/auditorium_and_seminar_halls/',
  'SRC-05': 'https://rvce.edu.in/wp-content/uploads/2025/11/5.1.2_list-and-circular_career-guidance.pdf',
  'SRC-06': 'https://rvce.edu.in/library/',
  'SRC-07': 'https://rvce.edu.in/library/facilities/',
  'SRC-08': 'https://rvce.edu.in/department-of-physical-education-sports/infrastructure-facility/',
  'SRC-09': 'http://oldback.rvce.edu.in/?q=infra',
  'SRC-10': 'https://rvce.edu.in/programmes/',
  'SRC-11': 'https://rvce.edu.in/research_consulting/centre-of-excellence/',
  'SRC-12': 'https://rvce.edu.in/innovative_teams/',
  'SRC-13': 'https://www.wikidata.org/wiki/Q7273419',
  'SRC-14': 'https://en.wikipedia.org/wiki/Pattanagere_metro_station',
};

const CATEGORY_OPTIONS: readonly { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'food', label: 'Food' },
  { id: 'event-venue', label: 'Events' },
  { id: 'academic-landmark', label: 'Academic' },
  { id: 'open-space', label: 'Open' },
  { id: 'sports', label: 'Sports' },
  { id: 'services', label: 'Services' },
  { id: 'medical-help', label: 'Health' },
  { id: 'transit', label: 'Transit' },
  { id: 'entrance', label: 'Entry' },
];

export function ExploreCampus() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedId, setSelectedId] = useState<string>(dataset.verifiedLandmarks[0]?.id ?? '');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.verifiedLandmarks.filter((lm) => {
      if (category !== 'all' && lm.exploreCategory !== category) return false;
      if (!q) return true;
      return (
        lm.name.toLowerCase().includes(q) ||
        lm.description.toLowerCase().includes(q) ||
        lm.exploreCategory.toLowerCase().includes(q) ||
        lm.visitorAccess.restrictions.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const selected = dataset.verifiedLandmarks.find((l) => l.id === selectedId) ?? null;

  // Map frame plots ONLY verified public reference coordinates (never fabricated campus buildings).
  const refPoints = dataset.verifiedLandmarks.filter((l) => l.coordinates !== null);

  return (
    <div className="explore-shell">
      <header className="wm-topbar">
        <a href="#/" className="wm-brand" aria-label="WAYMARK Home">
          <span className="wm-brand-mark"><BrandMark size={18} /></span>
          <span className="wm-brand-text">
            <span className="wm-brand-name">WAYMARK</span>
            <span className="wm-brand-sub">RVCE Edition · Explore</span>
          </span>
        </a>
        <nav className="mode-nav" aria-label="Quick navigation">
          <a href="#/go">Event Go</a>
          <a href="#/studio">Studio</a>
        </nav>
      </header>

      <main className="explore-main">
        <section className="explore-hero">
          <span className="eyebrow">Independent Student Project · Not Officially Affiliated With RVCE</span>
          <h1 className="explore-title">Explore RVCE Campus</h1>
          <div style={{ fontSize: 13.5, color: 'var(--ink-2)' }}>
            {dataset.campus.name} · {dataset.campus.address} · {dataset.campus.areaAcres} acres (checked {dataset.campus.lastVerifiedDate})
          </div>
        </section>

        <div className="explore-banner" role="status">
          <strong>Directory-Only Mode · Routes Unverified:</strong> {dataset.waymarkContractCompat.reason}
        </div>

        <div className="explore-grid">
          <div className="explore-controls">
            <div className="go-search-box">
              <ToolIcon name="search" size={16} />
              <input
                type="search"
                aria-label="Search RVCE landmarks and facilities"
                placeholder="Search Cafe Mingos, Library, IEM Auditorium, Metro…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button type="button" className="btn btn-ghost btn-compact" onClick={() => setSearch('')} aria-label="Clear search">
                  <ToolIcon name="close-x" size={14} />
                </button>
              )}
            </div>

            <div className="explore-chips" role="group" aria-label="Landmark categories">
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="layer-pill"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="explore-cards">
              {filtered.length === 0 ? (
                <div className="insp-card" style={{ color: 'var(--ink-3)', padding: 18 }}>
                  No verified landmarks match “{search}”.
                </div>
              ) : (
                filtered.map((lm) => (
                  <article
                    key={lm.id}
                    className="landmark-card"
                    data-selected={lm.id === selectedId}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <span className="go-dest-icon"><CategoryIcon category={lm.waymarkCategory} size={16} /></span>
                      <span className={`tag ${lm.coordinates ? 'tag-valid' : 'tag-amber'}`}>
                        {lm.coordinates ? `Coords: ${lm.coordinates.precision}` : 'Coords unverified'}
                      </span>
                    </div>
                    <h3>{lm.name}</h3>
                    <p className="landmark-desc">{lm.description}</p>
                    <div className="landmark-meta">
                      <span className="tag">{lm.exploreCategory}</span>
                      <span className={`tag ${lm.visitorAccess.publiclyAccessible ? '' : 'tag-signal'}`}>
                        {lm.visitorAccess.publiclyAccessible ? 'Public/Event access' : 'Restricted access'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
                      {lm.visitorAccess.restrictions}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {lm.sourceIds.map((sid) => {
                          const url = SOURCE_LABELS[sid];
                          return url ? (
                            <a
                              key={sid}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-compact"
                              style={{ padding: '0 8px' }}
                            >
                              {sid} ↗
                            </a>
                          ) : (
                            <span key={sid} className="tag">{sid}</span>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className={lm.id === selectedId ? 'btn btn-primary btn-compact' : 'btn btn-compact'}
                        onClick={() => setSelectedId(lm.id)}
                      >
                        Details
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>

          {/* Reusable Campus Map Interface Slot — accepts forthcoming surveyed waymark.project graph */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section className="explore-map-slot" aria-label="RVCE reference map frame">
              <div className="explore-map-head">
                <span className="micro">Campus Map Slot · Survey Pending</span>
                <span className="tag tag-amber">Routing Ready: No</span>
              </div>
              <svg viewBox="0 0 420 260" role="img" aria-label="Reference coordinate frame for Pattanagere Metro Exit A and RVCE campus centroid (not a walkable map)" style={{ width: '100%', background: '#F7F4EC', display: 'block' }}>
                <defs>
                  <pattern id="rvce-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                    <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#E0DACB" strokeWidth="0.8" />
                  </pattern>
                </defs>
                <rect width="420" height="260" fill="url(#rvce-grid)" />
                <rect x="14" y="14" width="392" height="232" fill="none" stroke="#24231F" strokeWidth="1.2" strokeDasharray="5 4" />
                <text x="24" y="34" fontSize="9.5" fontFamily="monospace" fontWeight="700" fill="#5F5A50">
                  VERIFIED REFERENCE POINTS ONLY · NO BUILDING FOOTPRINTS YET
                </text>
                {refPoints.map((pt) => {
                  const isMetro = pt.id === 'rvce-pattanagere-metro-a';
                  const cx = isMetro ? 108 : 292;
                  const cy = isMetro ? 128 : 162;
                  return (
                    <g key={pt.id}>
                      <circle cx={cx} cy={cy} r={isMetro ? 10 : 18} fill={isMetro ? '#24231F' : 'rgba(184, 60, 41, 0.14)'} stroke={isMetro ? '#24231F' : '#B83C29'} strokeWidth="2" />
                      {!isMetro && <circle cx={cx} cy={cy} r="5" fill="#B83C29" />}
                      <text x={cx} y={cy + (isMetro ? 25 : 35)} textAnchor="middle" fontSize="10" fontWeight="700" fill="#24231F">
                        {isMetro ? 'Pattanagere Metro (Exit A)' : 'RVCE Campus Centroid'}
                      </text>
                      <text x={cx} y={cy + (isMetro ? 38 : 48)} textAnchor="middle" fontSize="8.5" fontFamily="monospace" fill="#5F5A50">
                        {pt.coordinates!.lat.toFixed(5)}°N, {pt.coordinates!.lng.toFixed(5)}°E
                      </text>
                    </g>
                  );
                })}
                <line x1="118" y1="130" x2="274" y2="158" stroke="#8A560C" strokeWidth="1.5" strokeDasharray="4 4" />
                <rect x="148" y="96" width="118" height="16" fill="#F3E6CE" stroke="#8A560C" strokeWidth="1" rx="2" />
                <text x="207" y="107" textAnchor="middle" fontSize="7.5" fontFamily="monospace" fontWeight="700" fill="#6F4407">
                  NOT A VERIFIED ROUTE
                </text>
              </svg>
              <div className="explore-map-foot">
                Schematic positions show only public reference anchors (not to scale). Once the owner supplies the surveyed pedestrian graph (`waymark.project`), this slot mounts `VenueCanvas` directly with zero engine changes. {dataset.campus.referenceCoordinates.attribution}.
              </div>
            </section>

            {selected && (
              <section className="insp-card" aria-label="Selected landmark details">
                <span className="micro" style={{ color: 'var(--ink-3)' }}>Selected Landmark</span>
                <strong style={{ fontSize: 16 }}>{selected.name}</strong>
                <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>{selected.description}</div>
                <div style={{ fontSize: 12 }}>
                  <strong>Access:</strong> {selected.visitorAccess.restrictions}
                </div>
                <div style={{ fontSize: 12 }}>
                  <strong>Route status:</strong>{' '}
                  <span style={{ color: 'var(--amber)', fontWeight: 600 }}>Unavailable (survey required)</span>
                </div>
              </section>
            )}

            <section className="explore-exclusions">
              <span className="insp-title">Accessibility Policy</span>
              <div style={{ fontSize: 12.5, color: 'var(--ink-2)' }}>
                {dataset.accessibilityMetadata.campusLevelInstitutionalStatement}
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--amber)' }}>
                Confirmed step-free edges: {dataset.accessibilityMetadata.confirmedStepFreeEdgeCount}. {dataset.accessibilityMetadata.policy}
              </div>
            </section>

            <section className="explore-exclusions">
              <span className="insp-title">Excluded Non-Public Areas</span>
              <ul>
                {dataset.excludedNonPublicAreas.map((area) => (
                  <li key={area.category}>
                    <strong>{area.category.replace(/-/g, ' ')}:</strong> {area.examples}
                  </li>
                ))}
              </ul>
            </section>

            <div className="insp-card">
              <span className="insp-title">Try Full Routing &amp; Signage Demo</span>
              <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>
                <strong>KINETICA 2027</strong> is a separate fictional exhibition venue demonstrating compiled signage, coverage tests, corridor closures, and step-free routing. It is not RVCE geography.
              </div>
              <div className="grid-2">
                <a href="#/go/kinetica-2027/at/cp-registration" className="btn btn-primary btn-compact">Open Fictional Go Demo</a>
                <a href="#/studio" className="btn btn-compact">Open Studio Compiler</a>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
