/** WAYMARK Go. Entry point for WM-01U/WM-02U-R2; export name and props are fixed. */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LIMITS,
  asId,
  type CheckpointId,
  type DestinationCategory,
  type DestinationId,
  type EventId,
  type FloorId,
  type PublishedEventDocument,
  type RouteProfile,
  type TeamPass,
} from '../contracts';
import {
  buildVenueModel,
  explainRouteFailure,
  findRoute,
  parsePublishedEvent,
  parseTeamPass,
  type CheckpointTarget,
} from '../core';
import { createDataService } from '../services';
import { BrandMark, CategoryIcon, DirectionArrow, StepFreeIcon, ToolIcon, TransitionIcon } from '../components/Icons';
import { ModeNav } from '../components/ModeNav';
import { VenueCanvas } from '../components/VenueCanvas';
import { formatDateTimeShort, formatDistance, formatTimeShort } from '../components/format';
import { buildFloorViewOptions } from '../organizer/FloorElevation';

export interface GoAppProps {
  /** Set when the app was opened from a checkpoint QR code. Checked against the loaded event. */
  readonly scanned: CheckpointTarget | null;
  /** True when a #/go/... hash could not be parsed as a valid checkpoint link. */
  readonly malformedLink?: boolean;
}

type GoTab = 'explore' | 'route' | 'team' | 'info';
type PreviewWidth = '320' | '375' | '390' | 'full';

const DEFAULT_EVENT_ID = asId<EventId>('kinetica-2027');
const CATEGORIES: readonly { id: 'all' | DestinationCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'stage', label: 'Stage' },
  { id: 'workspace', label: 'Teams' },
  { id: 'workshop', label: 'Workshops' },
  { id: 'food', label: 'Food' },
  { id: 'help', label: 'Help' },
];

export function GoApp({ scanned, malformedLink = false }: GoAppProps) {
  const service = useMemo(() => createDataService(), []);
  const targetEventId = scanned?.eventId ?? DEFAULT_EVENT_ID;

  const [eventDoc, setEventDoc] = useState<PublishedEventDocument | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [loadMessage, setLoadMessage] = useState<string>('');
  const [checkpointError, setCheckpointError] = useState<string | null>(null);

  const [tab, setTab] = useState<GoTab>(() => (scanned || malformedLink ? 'route' : 'explore'));
  const [previewWidth, setPreviewWidth] = useState<PreviewWidth>('390');
  const [checkpointId, setCheckpointId] = useState<CheckpointId | null>(null);
  const [destinationId, setDestinationId] = useState<DestinationId | null>(null);
  const [profile, setProfile] = useState<RouteProfile>('standard');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | DestinationCategory>('all');
  const [exploreSub, setExploreSub] = useState<'places' | 'schedule'>('places');
  const [activeViewKey, setActiveViewKey] = useState<string>('level:0');
  const [routePulse, setRoutePulse] = useState(0);
  const [navActive, setNavActive] = useState(false);
  const [navStepIdx, setNavStepIdx] = useState(0);

  const [teamPass, setTeamPass] = useState<TeamPass | null>(null);
  const [teamNotice, setTeamNotice] = useState<string | null>(null);
  const [meetingDraftNote, setMeetingDraftNote] = useState('');

  const eventFileRef = useRef<HTMLInputElement>(null);
  const passFileRef = useRef<HTMLInputElement>(null);

  // Load published event strictly via service.events.load (browser storage, then /events/{eventId}.json).
  // Never silently falls back to an unrelated event or an unconfirmed starting checkpoint.
  useEffect(() => {
    let active = true;
    setLoadState('loading');
    setCheckpointError(null);
    service.events.load(targetEventId).then((res) => {
      if (!active) return;
      if (!res.ok) {
        setEventDoc(null);
        setCheckpointId(null);
        setLoadState(res.error.code === 'not-found' ? 'missing' : 'error');
        setLoadMessage(
          res.error.code === 'not-found'
            ? scanned
              ? `The event "${targetEventId}" from this QR link is not published in this browser or deployed at public/events/${targetEventId}.json.`
              : `No published event found for "${targetEventId}".`
            : `Could not load "${targetEventId}" (${res.error.code}).`,
        );
        return;
      }
      const doc = res.value;
      setEventDoc(doc);
      setLoadState('ready');

      if (malformedLink) {
        setCheckpointId(null);
        setCheckpointError('This checkpoint link is incomplete or invalid. Please choose where you are below before viewing directions.');
      } else if (scanned) {
        const found = doc.event.checkpoints.find((c) => c.id === scanned.checkpointId);
        if (found) {
          setCheckpointId(found.id);
          setCheckpointError(null);
          setTab('route');
        } else {
          // Do NOT calculate or display directions from a guessed checkpoint.
          setCheckpointId(null);
          setCheckpointError(`The checkpoint "${scanned.checkpointId}" does not exist in "${doc.event.name}". Please choose where you are below before viewing directions.`);
        }
      } else {
        setCheckpointId((prev) =>
          prev && doc.event.checkpoints.some((c) => c.id === prev) ? prev : doc.event.checkpoints[0]?.id ?? null,
        );
      }

      setDestinationId((prev) =>
        prev && doc.event.destinations.some((d) => d.id === prev)
          ? prev
          : doc.event.destinations.find((d) => d.id === 'dest-hack-arena')?.id ?? doc.event.destinations[0]?.id ?? null,
      );
    });
    return () => {
      active = false;
    };
  }, [malformedLink, scanned, service, targetEventId]);

  useEffect(() => {
    let active = true;
    if (!eventDoc) {
      setTeamPass(null);
      return;
    }
    service.teamPass.current(eventDoc.event.id).then((res) => {
      if (!active) return;
      setTeamPass(res.ok ? res.value : null);
    });
    return () => {
      active = false;
    };
  }, [eventDoc, service]);

  const built = useMemo(() => (eventDoc ? buildVenueModel(eventDoc.event) : null), [eventDoc]);
  const model = built && built.ok ? built.value : null;
  const floorOptions = useMemo(() => (eventDoc ? buildFloorViewOptions(eventDoc.event) : []), [eventDoc]);
  const activeView = useMemo(
    () => floorOptions.find((o) => o.key === activeViewKey) ?? floorOptions[0] ?? null,
    [activeViewKey, floorOptions],
  );

  // Only compute a route when a valid starting checkpoint is explicitly confirmed.
  const route = useMemo(() => {
    if (!model || !checkpointId || !destinationId) return null;
    if (!model.checkpoints.has(checkpointId)) return null;
    return findRoute(model, {
      origin: { kind: 'checkpoint', checkpointId },
      destinationId,
      constraints: { profile },
    });
  }, [checkpointId, destinationId, model, profile]);

  useEffect(() => {
    setRoutePulse((p) => p + 1);
    setNavActive(false);
    setNavStepIdx(0);
  }, [checkpointId, destinationId, profile]);

  const remainingMeasuredMetres = useMemo<number | null>(() => {
    if (!model || !route || route.status !== 'found') return null;
    let total = 0;
    for (let i = navStepIdx; i < route.steps.length; i += 1) {
      const s = route.steps[i];
      if (!s || s.kind !== 'move') continue;
      const edge = model.edges.get(s.edgeId);
      if (!edge || edge.distance === undefined) return null;
      total += edge.distance;
    }
    return total;
  }, [model, navStepIdx, route]);

  const selectFloorById = (floorId: FloorId) => {
    const f = model?.floors.get(floorId);
    if (!f) return;
    const lvl = floorOptions.find((o) => o.key === `level:${f.level}`);
    if (lvl) setActiveViewKey(lvl.key);
    else {
      const single = floorOptions.find((o) => o.key === `floor:${floorId}`);
      if (single) setActiveViewKey(single.key);
    }
  };

  async function importEventFile(file: File) {
    if (file.size > LIMITS.documentBytes) {
      setLoadMessage('File exceeds the 2 MB limit.');
      setLoadState('error');
      return;
    }
    const parsed = parsePublishedEvent(await file.text());
    if (!parsed.ok) {
      setLoadMessage(`Invalid published event file: ${parsed.issues.map((i) => i.message).join('; ')}`);
      setLoadState('error');
      return;
    }
    setEventDoc(parsed.document);
    setLoadState('ready');
    setCheckpointError(null);
    setCheckpointId(null);
    setDestinationId(parsed.document.event.destinations[0]?.id ?? null);
  }

  async function applyTeamPassText(raw: string, label: string) {
    if (!eventDoc) return;
    const parsed = parseTeamPass(raw);
    if (!parsed.ok) {
      setTeamNotice(`Invalid team pass: ${parsed.issues.map((i) => i.message).join('; ')}`);
      return;
    }
    if (parsed.document.pass.eventId !== eventDoc.event.id) {
      setTeamNotice(`This team pass is for "${parsed.document.pass.eventId}", not "${eventDoc.event.id}".`);
      return;
    }
    const saved = await service.teamPass.hold(parsed.document.pass);
    if (saved.ok) {
      setTeamPass(parsed.document.pass);
      setTeamNotice(`Loaded ${label} (stored in this browser only).`);
    } else {
      setTeamNotice(`Could not store pass in this browser (${saved.error.code}).`);
    }
  }

  async function loadDemoPass(which: 'solaris' | 'kestrel') {
    if (which === 'solaris') {
      const { default: text } = await import('../demo/waymark-demo-team-pass-solaris.json?raw');
      await applyTeamPassText(text, 'Solaris Grid (fictional)');
    } else {
      const { default: text } = await import('../demo/waymark-demo-team-pass-kestrel.json?raw');
      await applyTeamPassText(text, 'Kestrel Labs (fictional)');
    }
  }

  async function handlePassFile(file: File) {
    if (file.size > LIMITS.documentBytes) {
      setTeamNotice('Team pass file exceeds 2 MB limit.');
      return;
    }
    await applyTeamPassText(await file.text(), file.name);
  }

  async function updateMeetingPoint(destId: DestinationId | null) {
    if (!teamPass || !eventDoc) return;
    const updated: TeamPass = {
      ...teamPass,
      team: {
        ...teamPass.team,
        meetingPoint: destId
          ? { destinationId: destId, setAt: new Date().toISOString(), note: meetingDraftNote.trim() || undefined }
          : null,
      },
    };
    const res = await service.teamPass.hold(updated);
    if (res.ok) {
      setTeamPass(updated);
      setTeamNotice('Updated voluntary meeting point in this browser only (not synced).');
    }
  }

  const event = eventDoc?.event ?? null;
  const activeCheckpoint = event && checkpointId ? event.checkpoints.find((c) => c.id === checkpointId) ?? null : null;
  const activeDest = event?.destinations.find((d) => d.id === destinationId) ?? null;

  // Derive route summary heading strictly from actual computed route outcome.
  const routeSummaryHeading = (() => {
    if (!checkpointId || !activeCheckpoint) return 'Starting Checkpoint Required';
    if (!route) return 'Choose a Destination';
    if (route.status === 'already-there') return 'Already at Destination';
    if (route.status === 'failed') {
      return profile === 'step-free' ? 'Step-Free Route Unavailable' : 'Route Unavailable';
    }
    return profile === 'step-free' ? 'Confirmed Step-Free Route' : 'Standard Route';
  })();

  const filteredDests = useMemo(() => {
    if (!event) return [];
    const q = search.trim().toLowerCase();
    return event.destinations.filter((d) => {
      if (!d.enabled) return false;
      if (category !== 'all' && d.category !== category) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.description ?? '').toLowerCase().includes(q) ||
        d.keywords?.some((k) => k.toLowerCase().includes(q)) ||
        d.category.toLowerCase().includes(q)
      );
    });
  }, [category, event, search]);

  const filteredActivities = useMemo(() => {
    if (!event) return [];
    const q = search.trim().toLowerCase();
    return event.activities.filter((a) => {
      if (!q) return true;
      const dn = event.destinations.find((d) => d.id === a.destinationId)?.name ?? '';
      return a.title.toLowerCase().includes(q) || dn.toLowerCase().includes(q) || (a.host ?? '').toLowerCase().includes(q);
    });
  }, [event, search]);

  const routeToDestination = (destId: DestinationId) => {
    setDestinationId(destId);
    setTab('route');
  };

  return (
    <div className="go-shell" data-revision={eventDoc?.revision ?? undefined} data-checkpoint={checkpointId ?? undefined}>
      <header className="wm-topbar">
        <a href="#/" className="wm-brand" aria-label="WAYMARK Home">
          <span className="wm-brand-mark"><BrandMark size={18} /></span>
          <span className="wm-brand-text">
            <span className="wm-brand-name">WAYMARK</span>
            <span className="wm-brand-sub">Attendee Guide</span>
          </span>
        </a>
        <ModeNav current="go" />
      </header>

      <div className="go-preview-bar" role="group" aria-label="Preview viewport width">
        <span className="micro" style={{ color: 'var(--ink-3)' }}>Viewport</span>
        {(['320', '375', '390', 'full'] as const).map((w) => (
          <button key={w} type="button" aria-pressed={previewWidth === w} onClick={() => setPreviewWidth(w)}>
            {w === 'full' ? 'Wide' : `${w}px`}
          </button>
        ))}
      </div>

      <main className="go-stage">
        <div className="go-device" data-width={previewWidth}>
          {loadState === 'loading' && (
            <div className="go-section" role="status">
              <div className="insp-card">Loading published event “{targetEventId}”…</div>
            </div>
          )}

          {(loadState === 'missing' || loadState === 'error') && (
            <div className="go-section">
              <div className="insp-card" data-alert="signal" role="alert" data-testid="failure-detail">
                <strong>Event unavailable</strong>
                <div style={{ fontSize: 12.5 }}>{loadMessage}</div>
                <input
                  ref={eventFileRef}
                  type="file"
                  accept="application/json,.json"
                  aria-label="Published event file"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importEventFile(f);
                    e.target.value = '';
                  }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                  <button type="button" className="btn btn-primary" onClick={() => eventFileRef.current?.click()}>
                    Import published event JSON…
                  </button>
                  {targetEventId !== DEFAULT_EVENT_ID && (
                    <a href={`#/go/${DEFAULT_EVENT_ID}/at/cp-registration`} className="btn">
                      Open bundled KINETICA 2027 demo
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {loadState === 'ready' && event && model && activeView && (
            <>
              <div className="go-head">
                <div className="go-head-row">
                  <span className="micro" style={{ color: '#D8D2C6', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    WAYMARK GO
                  </span>
                  <span className="micro" style={{ color: '#F2DDD8', border: '1px solid #B83C29', padding: '1px 5px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    No GPS · QR Start
                  </span>
                </div>
                <h1 className="go-event-title">{event.name}</h1>
              </div>

              {event.origin.kind === 'demonstration' && (
                <div className="go-demo-banner">
                  <strong>Demo:</strong> {event.origin.notice}
                </div>
              )}

              {checkpointError && (
                <div className="insp-card" data-alert="signal" role="alert" data-testid="failure-detail" style={{ margin: 8, fontSize: 12 }}>
                  {checkpointError}
                </div>
              )}

              <div className="go-checkpoint-bar">
                <div className="insp-row">
                  <label htmlFor="go-cp" className="micro" style={{ color: 'var(--ink-3)' }}>
                    You are at (QR Checkpoint)
                  </label>
                  <button
                    type="button"
                    className="btn btn-compact"
                    style={{
                      background: profile === 'step-free' ? 'var(--valid)' : 'var(--white)',
                      borderColor: profile === 'step-free' ? 'var(--valid)' : 'var(--concrete-strong)',
                      color: profile === 'step-free' ? '#FFFFFF' : 'var(--ink)',
                    }}
                    aria-pressed={profile === 'step-free'}
                    onClick={() => setProfile((p) => (p === 'standard' ? 'step-free' : 'standard'))}
                  >
                    <StepFreeIcon size={14} />
                    {profile === 'step-free' ? 'Step-Free ON' : 'Step-Free'}
                  </button>
                </div>
                <select
                  id="go-cp"
                  className="select"
                  value={checkpointId ?? ''}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (!next) {
                      setCheckpointId(null);
                      return;
                    }
                    setCheckpointId(asId<CheckpointId>(next));
                    setCheckpointError(null);
                  }}
                >
                  <option value="" disabled>
                    Choose where you are
                  </option>
                  {event.checkpoints.map((cp) => (
                    <option key={cp.id} value={cp.id}>{cp.name}</option>
                  ))}
                </select>
                {activeCheckpoint && activeCheckpoint.facing === null && (
                  <div style={{ fontSize: 11, color: 'var(--amber)' }}>
                    Facing direction at this checkpoint is unrecorded; the first step omits left/right turns.
                  </div>
                )}
              </div>

              <div className="go-body">
                {tab === 'explore' && (
                  <div className="go-section">
                    <div className="go-search-box">
                      <ToolIcon name="search" size={16} />
                      <input
                        type="search"
                        aria-label="Search destinations or activities"
                        placeholder="Find rooms, talks, food, workshops…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      {search && (
                        <button type="button" className="btn btn-ghost btn-compact" onClick={() => setSearch('')} aria-label="Clear search">
                          <ToolIcon name="close-x" size={14} />
                        </button>
                      )}
                    </div>

                    <div className="grid-2">
                      <button type="button" className={exploreSub === 'places' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => setExploreSub('places')}>
                        Destinations ({filteredDests.length})
                      </button>
                      <button type="button" className={exploreSub === 'schedule' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => setExploreSub('schedule')}>
                        Activities ({filteredActivities.length})
                      </button>
                    </div>

                    {exploreSub === 'places' && (
                      <>
                        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 2 }}>
                          {CATEGORIES.map((c) => (
                            <button key={c.id} type="button" className="layer-pill" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                              {c.label}
                            </button>
                          ))}
                        </div>
                        {filteredDests.length === 0 ? (
                          <div className="insp-card" style={{ textAlign: 'center', color: 'var(--ink-3)', padding: 18 }}>
                            No destinations match “{search}”.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {filteredDests.map((d) => {
                              const node = model.nodes.get(d.nodeId);
                              const fl = node ? model.floors.get(node.floorId) : null;
                              return (
                                <button key={d.id} type="button" className="go-dest-item" data-active={d.id === destinationId} onClick={() => routeToDestination(d.id)}>
                                  <span className="go-dest-icon"><CategoryIcon category={d.category} size={16} /></span>
                                  <span style={{ minWidth: 0 }}>
                                    <span className="go-dest-name" style={{ display: 'block' }}>{d.name}</span>
                                    <span className="go-dest-sub" style={{ display: 'block' }}>
                                      {fl?.label ?? ''}{d.description ? ` · ${d.description}` : ''}
                                    </span>
                                  </span>
                                  <span className="micro" style={{ color: 'var(--signal)' }}>Go →</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}

                    {exploreSub === 'schedule' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {filteredActivities.map((a) => {
                          const dest = event.destinations.find((d) => d.id === a.destinationId);
                          const cancelled = a.status === 'cancelled';
                          return (
                            <div key={a.id} className="insp-card" data-alert={cancelled ? 'signal' : undefined}>
                              <div className="insp-row">
                                <span className="mono" style={{ fontSize: 11, color: 'var(--ink-3)' }}>
                                  {formatTimeShort(a.startsAt, event.timeZone)}–{formatTimeShort(a.endsAt, event.timeZone)}
                                </span>
                                <span className={`tag ${cancelled ? 'tag-signal' : 'tag-valid'}`}>{a.status}</span>
                              </div>
                              <div style={{ fontSize: 13.5, fontWeight: 700, textDecoration: cancelled ? 'line-through' : 'none' }}>{a.title}</div>
                              {a.description && <div style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>{a.description}</div>}
                              <div className="insp-row">
                                <span style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>{dest?.name ?? a.destinationId}</span>
                                {dest && dest.enabled && !cancelled && (
                                  <button type="button" className="btn btn-primary btn-compact" onClick={() => routeToDestination(dest.id)}>
                                    Route →
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'route' && (
                  <>
                    <div className="go-map-frame" style={navActive ? { height: 150 } : undefined}>
                      <VenueCanvas
                        event={event}
                        model={model}
                        activeFloorIds={activeView.floorIds}
                        activeViewLabel={activeView.label}
                        floorAnimDir={null}
                        layers={{
                          spaces: true,
                          graph: true,
                          signs: false,
                          coverage: false,
                          stepFree: profile === 'step-free',
                          teams: Boolean(teamPass),
                          grid: false,
                        }}
                        tool="pan"
                        selection={{ kind: 'none' }}
                        signageSpec={null}
                        suppressedFaces={[]}
                        activeRoute={route}
                        routePulse={routePulse}
                        compilePulse={0}
                        teams={teamPass ? [teamPass.team] : []}
                        compact
                        onSelect={() => {}}
                        onFloorSelect={selectFloorById}
                      />
                    </div>

                    <div className="go-floor-strip" role="group" aria-label="Floor view">
                      {floorOptions.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          className="layer-pill"
                          aria-pressed={activeView.key === opt.key}
                          onClick={() => setActiveViewKey(opt.key)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="go-route-summary" data-failed={route?.status === 'failed' || !checkpointId} data-status={route?.status ?? 'no-origin'}>
                      <div className="insp-row">
                        <span className="micro" style={{ color: '#D8D2C6' }}>{routeSummaryHeading}</span>
                        <button type="button" className="btn btn-ghost btn-compact" style={{ color: '#FFFFFF', textDecoration: 'underline' }} onClick={() => setTab('explore')}>
                          Change
                        </button>
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.15 }}>
                        {activeDest?.name ?? destinationId ?? 'Pick destination'}
                      </div>
                      {route?.status === 'found' && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <div className="mono" style={{ fontSize: 11.5, color: '#EAE4D6' }}>
                            {route.distance.status === 'measured' ? formatDistance(route.distance.value) : 'Distance unmeasured'} ·{' '}
                            {route.duration.status === 'measured' ? `~${Math.ceil(route.duration.value / 60)} min (${route.duration.value} s)` : `${route.steps.length - 1} segments`}
                          </div>
                          {!navActive ? (
                            <button
                              type="button"
                              className="btn btn-signal btn-compact"
                              onClick={() => {
                                setNavStepIdx(0);
                                setNavActive(true);
                                const first = route.steps[0];
                                if (first) selectFloorById(model.nodes.get(first.nodeId)?.floorId ?? activeView.floorIds[0]!);
                              }}
                            >
                              Start Navigation
                            </button>
                          ) : (
                            <button type="button" className="btn btn-compact" onClick={() => setNavActive(false)}>
                              Exit Navigation
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="go-section" data-testid="route-steps">
                      {!checkpointId && (
                        <div className="insp-card" data-alert="amber">
                          <span>
                            <strong>Select a valid starting checkpoint</strong> in “You are at” above to calculate directions.
                          </span>
                        </div>
                      )}
                      {route?.status === 'already-there' && (
                        <div className="insp-card" style={{ borderColor: 'var(--valid)', background: 'var(--valid-soft)' }}>
                          <strong>You are already at {activeDest?.name}.</strong>
                        </div>
                      )}
                      {route?.status === 'failed' && (
                        <div className="insp-card" data-alert="signal" role="alert" data-testid="failure-detail">
                          <strong style={{ color: 'var(--signal-dark)' }}>
                            {route.reason.code === 'no-confirmed-step-free-route'
                              ? 'No confirmed step-free route'
                              : route.reason.code === 'unreachable'
                                ? 'Currently unreachable'
                                : route.reason.code.replace(/-/g, ' ')}
                          </strong>
                          <div style={{ fontSize: 12.5 }}>{explainRouteFailure(model, route.reason)}</div>
                        </div>
                      )}

                      {route?.status === 'found' && navActive && (() => {
                        const clamped = Math.max(0, Math.min(route.steps.length - 1, navStepIdx));
                        const cur = route.steps[clamped]!;
                        const isArrive = cur.kind === 'arrive';
                        return (
                          <section
                            className="insp-card"
                            aria-label="Active manual navigation"
                            style={{
                              borderColor: isArrive ? 'var(--valid)' : 'var(--ink)',
                              borderWidth: 2,
                              background: isArrive ? 'var(--valid-soft)' : 'var(--white)',
                              gap: 10,
                            }}
                          >
                            <div className="insp-row">
                              <span className="tag tag-amber">Manual Step-Through · No Live GPS</span>
                              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-3)' }}>
                                {clamped + 1} / {route.steps.length}
                              </span>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '48px minmax(0, 1fr)', gap: 12, alignItems: 'center' }}>
                              <div className="go-step-icon" style={{ width: 48, height: 48, background: isArrive ? 'var(--valid)' : 'var(--ink)', color: '#FFFFFF', border: 'none' }}>
                                {cur.kind === 'move' ? (
                                  cur.transition ? <TransitionIcon kind={cur.transition.by} size={24} /> : <DirectionArrow turn={cur.turn} heading={cur.heading} size={24} />
                                ) : (
                                  <ToolIcon name="check" size={24} />
                                )}
                              </div>
                              <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3 }}>
                                {cur.text}
                              </div>
                            </div>

                            <div className="insp-row" style={{ borderTop: '1px solid var(--concrete)', paddingTop: 8 }}>
                              <span className="mono" style={{ fontSize: 11.5, color: 'var(--ink-2)' }}>
                                {isArrive
                                  ? 'Arrived at destination'
                                  : remainingMeasuredMetres !== null
                                    ? `Remaining: ${formatDistance(remainingMeasuredMetres)}`
                                    : 'Remaining distance: Unmeasured'}
                              </span>
                              {cur.kind === 'move' && cur.transition && (
                                <button type="button" className="btn btn-compact" onClick={() => selectFloorById(cur.transition!.toFloorId)}>
                                  View floor →
                                </button>
                              )}
                            </div>

                            <div className="grid-2">
                              <button
                                type="button"
                                className="btn"
                                disabled={clamped === 0}
                                onClick={() => {
                                  const prev = Math.max(0, clamped - 1);
                                  setNavStepIdx(prev);
                                  const s = route.steps[prev];
                                  if (s) {
                                    const fl = model.nodes.get(s.nodeId)?.floorId;
                                    if (fl) selectFloorById(fl);
                                  }
                                }}
                              >
                                ← Previous
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={clamped >= route.steps.length - 1}
                                onClick={() => {
                                  const next = Math.min(route.steps.length - 1, clamped + 1);
                                  setNavStepIdx(next);
                                  const s = route.steps[next];
                                  if (s) {
                                    const fl = model.nodes.get(s.nodeId)?.floorId;
                                    if (fl) selectFloorById(fl);
                                  }
                                }}
                              >
                                Next Step →
                              </button>
                            </div>
                          </section>
                        );
                      })()}

                      {route?.status === 'found' && !navActive && (
                        <>
                          <div style={{ fontSize: 11, color: 'var(--ink-3)', padding: '2px 2px 4px' }}>
                            Recommended shortest route shown. Alternative routes require a routing-engine contract addition and are not shown here.
                          </div>
                          {route.steps.map((step, i) => {
                            const isTrans = step.kind === 'move' && step.transition !== null;
                            const isArrive = step.kind === 'arrive';
                            return (
                              <div key={i} className="go-step-card" data-kind={isArrive ? 'arrive' : isTrans ? 'transition' : 'move'}>
                                <div className="go-step-icon">
                                  {step.kind === 'move' ? (
                                    step.transition ? <TransitionIcon kind={step.transition.by} size={20} /> : <DirectionArrow turn={step.turn} heading={step.heading} size={20} />
                                  ) : (
                                    <ToolIcon name="check" size={20} />
                                  )}
                                </div>
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.32 }}>{step.text}</div>
                                  {isTrans && step.kind === 'move' && step.transition && (
                                    <button type="button" className="btn btn-compact" style={{ marginTop: 6 }} onClick={() => selectFloorById(step.transition!.toFloorId)}>
                                      Show {model.floors.get(step.transition.toFloorId)?.label ?? 'floor'} →
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </>
                      )}
                    </div>
                  </>
                )}

                {tab === 'team' && (
                  <div className="go-section" data-testid="team">
                    <div className="insp-card" data-alert="amber" style={{ fontSize: 11.5 }}>
                      <span>
                        Browser-local demonstration team filtering is <strong>not</strong> real access control. No team data is inside the public event file or QR codes.
                      </span>
                    </div>

                    {teamNotice && (
                      <div className="insp-card" role="status" style={{ fontSize: 12 }}>
                        {teamNotice}
                      </div>
                    )}

                    <input
                      ref={passFileRef}
                      type="file"
                      accept="application/json,.json"
                      aria-label="Team pass"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handlePassFile(f);
                        e.target.value = '';
                      }}
                    />

                    {!teamPass ? (
                      <div className="insp-card">
                        <strong>No team pass loaded on this browser.</strong>
                        <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>
                          Import a <code>waymark.team-pass</code> JSON file, or load one fictional demonstration pass on demand:
                        </div>
                        <button type="button" className="btn btn-primary" onClick={() => passFileRef.current?.click()}>
                          <ToolIcon name="import" size={14} /> Import team pass JSON…
                        </button>
                        {event.id === 'kinetica-2027' && (
                          <div className="grid-2">
                            <button type="button" className="btn btn-compact" onClick={() => void loadDemoPass('solaris')}>
                              Demo: Solaris Grid
                            </button>
                            <button type="button" className="btn btn-compact" onClick={() => void loadDemoPass('kestrel')}>
                              Demo: Kestrel Labs
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="go-team-card">
                          <div className="insp-row">
                            <span className="tag tag-team">Held Team Pass</span>
                            <button
                              type="button"
                              className="btn btn-compact"
                              onClick={async () => {
                                await service.teamPass.discard(event.id);
                                setTeamPass(null);
                                setTeamNotice('Removed team pass from this browser.');
                              }}
                            >
                              Remove
                            </button>
                          </div>
                          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{teamPass.team.name}</h2>
                          {teamPass.team.workspaceId && (
                            <div className="insp-card" style={{ background: 'var(--team-soft)', borderColor: 'var(--team)' }}>
                              <div className="micro" style={{ color: 'var(--team-dark)' }}>Assigned Workspace</div>
                              <div className="insp-row">
                                <strong>{event.destinations.find((d) => d.id === teamPass.team.workspaceId)?.name ?? teamPass.team.workspaceId}</strong>
                                <button type="button" className="btn btn-primary btn-compact" onClick={() => routeToDestination(teamPass.team.workspaceId!)}>
                                  Route →
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="insp-card">
                          <div className="insp-row">
                            <span className="insp-title">Voluntary Meeting Point</span>
                            <span className="micro" style={{ color: 'var(--ink-3)' }}>Static · Not live</span>
                          </div>
                          {teamPass.team.meetingPoint ? (
                            <div style={{ fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <div className="insp-row">
                                <strong>{event.destinations.find((d) => d.id === teamPass.team.meetingPoint!.destinationId)?.name ?? teamPass.team.meetingPoint.destinationId}</strong>
                                <button type="button" className="btn btn-compact" onClick={() => routeToDestination(teamPass.team.meetingPoint!.destinationId)}>
                                  Route →
                                </button>
                              </div>
                              {teamPass.team.meetingPoint.note && <div>{teamPass.team.meetingPoint.note}</div>}
                              <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-3)' }}>
                                Set at {formatDateTimeShort(teamPass.team.meetingPoint.setAt, event.timeZone)}
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>No meeting point set.</div>
                          )}
                          <div className="field">
                            <label htmlFor="go-meet-dest">Change meeting point (stored in this browser)</label>
                            <select id="go-meet-dest" className="select" value={teamPass.team.meetingPoint?.destinationId ?? ''} onChange={(e) => void updateMeetingPoint(e.target.value ? asId<DestinationId>(e.target.value) : null)}>
                              <option value="">Clear meeting point</option>
                              {event.destinations.filter((d) => d.enabled).map((d) => (
                                <option key={d.id} value={d.id}>{d.name}</option>
                              ))}
                            </select>
                          </div>
                          <input className="input" placeholder="Optional note" value={meetingDraftNote} onChange={(e) => setMeetingDraftNote(e.target.value)} />
                        </div>

                        <div className="insp-card">
                          <span className="insp-title">Roster ({teamPass.team.members.length})</span>
                          {teamPass.team.members.map((m) => (
                            <div key={m.id} className="go-member-row">
                              <span style={{ fontWeight: 600 }}>
                                {m.displayName} {m.fictional ? <span className="micro" style={{ color: 'var(--ink-3)' }}>(fictional)</span> : null}
                              </span>
                              <span style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>{m.role ?? 'Member'}</span>
                            </div>
                          ))}
                        </div>

                        <button type="button" className="btn btn-compact" onClick={() => passFileRef.current?.click()}>
                          Switch pass file…
                        </button>
                      </>
                    )}
                  </div>
                )}

                {tab === 'info' && (
                  <div className="go-section">
                    <span className="insp-title">Venue Notices ({event.notices.length})</span>
                    {event.notices.length === 0 ? (
                      <div className="insp-card" style={{ fontSize: 12, color: 'var(--ink-3)' }}>No active venue notices.</div>
                    ) : (
                      event.notices.map((n) => (
                        <div key={n.id} className="go-notice-card">
                          <div className="mono" style={{ fontSize: 10, marginBottom: 4 }}>{formatDateTimeShort(n.postedAt, event.timeZone)}</div>
                          <div>{n.message}</div>
                        </div>
                      ))
                    )}
                    <div className="insp-card">
                      <span className="insp-title">Service Capabilities</span>
                      <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--ink-2)' }}>
                        Published revision: <strong>{eventDoc?.revision ?? '—'}</strong><br />
                        Mode: <strong>{service.capabilities.mode}</strong> ({service.capabilities.storage})<br />
                        Shared across devices: <strong>{service.capabilities.sharedAcrossDevices ? 'Yes' : 'No'}</strong><br />
                        Server authorization: <strong>{service.capabilities.serverAuthorization ? 'Yes' : 'No'}</strong><br />
                        Live GPS: <strong>Not used</strong>. Routes start from a physical QR checkpoint.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <nav className="go-tabbar" role="tablist" aria-label="Attendee navigation">
                {(
                  [
                    ['explore', 'Explore', 'search'],
                    ['route', 'Route', 'route'],
                    ['team', 'Team', 'visitor'],
                    ['info', 'Notices', 'warning'],
                  ] as readonly [GoTab, string, string][]
                ).map(([key, label, icon]) => (
                  <button key={key} type="button" role="tab" className="go-tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                    <ToolIcon name={icon} size={17} />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
