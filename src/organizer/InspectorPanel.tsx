import { useRef, useState } from 'react';
import {
  LIMITS,
  asId,
  type Activity,
  type ActivityId,
  type Approach,
  type CheckpointId,
  type CoverageResult,
  type Destination,
  type DestinationCategory,
  type DestinationId,
  type DisruptionReport,
  type EdgeId,
  type EdgeKind,
  type NavigationEdge,
  type NavigationNode,
  type NavigationNodeKind,
  type NodeId,
  type ProjectDocument,
  type RouteProfile,
  type RouteResult,
  type ServiceCapabilities,
  type SignDifference,
  type SignFaceId,
  type SignageSpecification,
  type TeamId,
  type ValidationIssue,
  type VisitorWalk,
} from '../contracts';
import { explainRouteFailure, parseProject, signFaceId, type VenueModel } from '../core';
import type { SelectionTarget } from '../components/VenueCanvas';
import { SignFaceCard } from '../components/SignFaceCard';
import { DirectionArrow, StepFreeIcon, ToolIcon, TransitionIcon } from '../components/Icons';
import { downloadTextFile, formatDistance, formatTimeShort } from '../components/format';
import { LostVisitorPanel } from './LostVisitorPanel';

export type InspectorTab = 'inspect' | 'signs' | 'test' | 'venue' | 'data';

interface InspectorPanelProps {
  readonly open: boolean;
  readonly tab: InspectorTab;
  readonly onTabChange: (tab: InspectorTab) => void;
  readonly onCloseDrawer: () => void;
  readonly project: ProjectDocument;
  readonly capabilities: ServiceCapabilities;
  readonly model: VenueModel | null;
  readonly buildIssues: readonly ValidationIssue[];
  readonly projectIssues: readonly ValidationIssue[];
  readonly selection: SelectionTarget;
  readonly signageSpec: SignageSpecification | null;
  readonly diffByFace: ReadonlyMap<SignFaceId, SignDifference>;
  readonly disruption: DisruptionReport | null;
  readonly coverage: CoverageResult | null;
  readonly activeRoute: RouteResult | null;
  readonly routeCheckpointId: CheckpointId;
  readonly routeDestinationId: DestinationId;
  readonly routeProfile: RouteProfile;
  readonly activeWalk: VisitorWalk | null;
  readonly walkStepIndex: number;
  readonly onSetRouteCheckpoint: (id: CheckpointId) => void;
  readonly onSetRouteDestination: (id: DestinationId) => void;
  readonly onSetRouteProfile: (profile: RouteProfile) => void;
  readonly onReplayRoute: () => void;
  readonly onCompile: () => void;
  readonly onSelect: (target: SelectionTarget) => void;
  readonly onJumpToNode: (nodeId: NodeId) => void;
  readonly onUpdateNode: (nodeId: NodeId, patch: Partial<Pick<NavigationNode, 'name' | 'kind' | 'landmark'>>) => void;
  readonly onDeleteNode: (nodeId: NodeId) => void;
  readonly onUpdateEdge: (edgeId: EdgeId, patch: Partial<NavigationEdge>) => void;
  readonly onToggleClosure: (edgeId: EdgeId, reason?: string) => void;
  readonly onDeleteEdge: (edgeId: EdgeId) => void;
  readonly onSuppressFace: (nodeId: NodeId, approach: Approach) => void;
  readonly onRestoreSuppressed: (nodeId: NodeId, approach: Approach) => void;
  readonly onRemoveOverrideAt: (index: number) => void;
  readonly onUpsertDestination: (dest: Destination) => void;
  readonly onUpsertActivity: (act: Activity) => void;
  readonly onUpdateTeamWorkspace: (teamId: TeamId, workspaceId: DestinationId | null) => void;
  readonly onUpdateTeamMeetingPoint: (teamId: TeamId, destinationId: DestinationId | null, note?: string) => void;
  readonly onSelectWalk: (walk: VisitorWalk | null) => void;
  readonly onWalkStepChange: (idx: number) => void;
  readonly onOpenDiff: () => void;
  readonly onOpenPrint: (faceId?: SignFaceId) => void;
  readonly onSaveLocal: () => void;
  readonly onPublishLocal: () => void;
  readonly onExportProject: () => string | null;
  readonly onExportEvent: () => { ok: true; filename: string; text: string } | { ok: false; message: string };
  readonly onExportTeamPass: (teamId: TeamId) => string | null;
  readonly onImportProject: (doc: ProjectDocument) => void;
  readonly onResetDemo: () => void;
}

export function InspectorPanel(props: InspectorPanelProps) {
  const {
    open,
    tab,
    onTabChange,
    onCloseDrawer,
    project,
    capabilities,
    model,
    buildIssues,
    projectIssues,
    selection,
    signageSpec,
    diffByFace,
    disruption,
    coverage,
    activeRoute,
    routeCheckpointId,
    routeDestinationId,
    routeProfile,
    activeWalk,
    walkStepIndex,
  } = props;

  const [newDestName, setNewDestName] = useState('');
  const [newDestCat, setNewDestCat] = useState<DestinationCategory>('workshop');
  const [newActTitle, setNewActTitle] = useState('');
  const [dataNotice, setDataNotice] = useState<{ tone: 'signal' | 'valid' | 'amber'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedNode = selection.kind === 'node' && model ? model.nodes.get(selection.id) ?? null : null;
  const selectedEdge = selection.kind === 'edge' && model ? model.edges.get(selection.id) ?? null : null;
  const selectedFace = selection.kind === 'sign' && signageSpec ? signageSpec.faces.find((f) => f.id === selection.id) ?? null : null;

  const changedCount =
    disruption?.signage.faces.filter((f) => f.status !== 'unchanged').length ?? 0;

  async function handleImportFile(file: File) {
    if (file.size > LIMITS.documentBytes) {
      setDataNotice({ tone: 'signal', text: 'File exceeds the 2 MB document limit. Current project unchanged.' });
      return;
    }
    const text = await file.text();
    const res = parseProject(text);
    if (!res.ok) {
      setDataNotice({
        tone: 'signal',
        text: `Import rejected (current project kept): ${res.issues.map((i) => `${i.code}: ${i.message}`).join(' · ')}`,
      });
      return;
    }
    const errCount = res.issues.filter((i) => i.severity === 'error').length;
    setDataNotice({
      tone: errCount > 0 ? 'amber' : 'valid',
      text: errCount > 0 ? `Imported with ${errCount} error(s) to fix before compiling.` : `Imported "${res.document.event.name}" successfully.`,
    });
    props.onImportProject(res.document);
  }

  return (
    <aside className="inspector" data-open={open} aria-label="Contextual inspector">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 8px 0 12px', background: 'var(--paper-sunk)', borderBottom: 'var(--rule)' }}>
        <span className="micro" style={{ color: 'var(--ink-3)' }}>Inspector · {tab}</span>
        <button type="button" className="btn btn-ghost btn-compact studio-drawer-toggle" onClick={onCloseDrawer}>
          Hide
        </button>
      </div>

      <div className="inspector-tabs" role="tablist" aria-label="Inspector sections">
        {(
          [
            ['inspect', 'Inspect'],
            ['signs', changedCount > 0 ? `Signs(${changedCount})` : 'Signs'],
            ['test', coverage && coverage.failedCount > 0 ? `Test(${coverage.failedCount})` : 'Test'],
            ['venue', 'Venue'],
            ['data', 'Data'],
          ] as readonly [InspectorTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            className="inspector-tab"
            aria-selected={tab === key}
            onClick={() => onTabChange(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="inspector-scroll">
        {buildIssues.length > 0 && (
          <div className="insp-card" data-alert="signal">
            <div className="micro" style={{ color: 'var(--signal-dark)' }}>
              Venue validation errors ({buildIssues.length})
            </div>
            {buildIssues.slice(0, 4).map((iss, idx) => (
              <div key={idx} style={{ fontSize: 11.5 }}>
                <strong>{iss.code}</strong> at <code>{iss.path.join('.')}</code>: {iss.message}
              </div>
            ))}
          </div>
        )}

        {/* INSPECT TAB */}
        {tab === 'inspect' && (
          <>
            {selectedNode && (
              <div className="insp-section">
                <div className="insp-head">
                  <span className="insp-title">Selected Node</span>
                  <span className="mono" style={{ fontSize: 10, color: 'var(--ink-3)' }}>{selectedNode.id}</span>
                </div>
                <div className="field">
                  <label htmlFor="node-name">Name</label>
                  <input id="node-name" className="input" value={selectedNode.name} onChange={(e) => props.onUpdateNode(selectedNode.id, { name: e.target.value })} />
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="node-kind">Kind</label>
                    <select id="node-kind" className="select" value={selectedNode.kind} onChange={(e) => props.onUpdateNode(selectedNode.id, { kind: e.target.value as NavigationNodeKind })}>
                      <option value="entrance">Entrance</option>
                      <option value="junction">Junction</option>
                      <option value="room">Room</option>
                      <option value="landing">Landing</option>
                      <option value="waypoint">Waypoint</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Diagram Pos</label>
                    <div className="input mono" style={{ background: 'var(--paper)', display: 'flex', alignItems: 'center' }}>
                      {selectedNode.position.x}, {selectedNode.position.y}
                    </div>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="node-landmark">Landmark</label>
                  <input id="node-landmark" className="input" placeholder="Visible cue" value={selectedNode.landmark ?? ''} onChange={(e) => props.onUpdateNode(selectedNode.id, { landmark: e.target.value || undefined })} />
                </div>
                <div className="grid-2">
                  <button type="button" className="btn btn-compact" onClick={() => props.onSelect({ kind: 'none' })}>Deselect</button>
                  <button type="button" className="btn btn-compact" style={{ color: 'var(--signal-dark)', borderColor: 'var(--signal-border)' }} onClick={() => { props.onDeleteNode(selectedNode.id); props.onSelect({ kind: 'none' }); }}>
                    Delete Node
                  </button>
                </div>
              </div>
            )}

            {selectedEdge && (
              <div className="insp-section" data-testid="connection-details">
                <div className="insp-head">
                  <span className="insp-title">Selected Connection</span>
                  <span className={`tag ${selectedEdge.availability.status === 'closed' ? 'tag-signal' : 'tag-valid'}`}>{selectedEdge.availability.status}</span>
                </div>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-3)' }}>
                  {selectedEdge.id}: {selectedEdge.from} ↔ {selectedEdge.to}
                </div>
                <button
                  type="button"
                  className={selectedEdge.availability.status === 'open' ? 'btn btn-signal' : 'btn btn-primary'}
                  onClick={() => props.onToggleClosure(selectedEdge.id, 'Temporary organizer closure')}
                >
                  {selectedEdge.availability.status === 'open' ? 'Close Corridor' : 'Reopen Corridor'}
                </button>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="edge-kind">Kind</label>
                    <select id="edge-kind" className="select" value={selectedEdge.kind} onChange={(e) => props.onUpdateEdge(selectedEdge.id, { kind: e.target.value as EdgeKind })}>
                      <option value="corridor">Corridor</option>
                      <option value="doorway">Doorway</option>
                      <option value="outdoor-path">Outdoor Path</option>
                      <option value="ramp">Ramp</option>
                      <option value="lift">Lift</option>
                      <option value="stairs">Stairs</option>
                      <option value="escalator">Escalator</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="edge-cost">Cost (unitless)</label>
                    <input
                      id="edge-cost"
                      type="number"
                      min={1}
                      max={LIMITS.edgeCost}
                      className="input mono"
                      value={selectedEdge.cost}
                      onChange={(e) => props.onUpdateEdge(selectedEdge.id, { cost: Math.max(1, Math.min(LIMITS.edgeCost, Math.round(Number(e.target.value) || 1))) })}
                    />
                  </div>
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="edge-dir">Direction</label>
                    <select id="edge-dir" className="select" value={selectedEdge.direction} onChange={(e) => props.onUpdateEdge(selectedEdge.id, { direction: e.target.value as 'both' | 'forward' })}>
                      <option value="both">Two-way</option>
                      <option value="forward">One-way (from→to)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="edge-sf">Step-Free</label>
                    <select
                      id="edge-sf"
                      className="select"
                      value={selectedEdge.stepFree.status}
                      onChange={(e) => {
                        const v = e.target.value;
                        props.onUpdateEdge(selectedEdge.id, {
                          stepFree:
                            v === 'confirmed'
                              ? { status: 'confirmed', basis: 'Organizer confirmed in Studio' }
                              : v === 'not-step-free'
                                ? { status: 'not-step-free', reason: 'Contains steps' }
                                : { status: 'unknown' },
                        });
                      }}
                    >
                      <option value="confirmed">Confirmed</option>
                      <option value="unknown">Unknown (unverified)</option>
                      <option value="not-step-free">Not step-free</option>
                    </select>
                  </div>
                </div>
                {selectedEdge.stepFree.status === 'unknown' && (
                  <div className="insp-card" data-alert="amber" style={{ fontSize: 11.5 }}>
                    <strong>Unverified step-free status.</strong> Step-free routing strictly excludes this connection.
                  </div>
                )}
                <div className="insp-row">
                  <span className="mono" style={{ fontSize: 11, color: 'var(--ink-3)' }}>
                    {selectedEdge.distance !== undefined ? `${selectedEdge.distance} m` : 'Distance not measured'} · {selectedEdge.duration !== undefined ? `${selectedEdge.duration} s` : 'Duration not measured'}
                  </span>
                  <button type="button" className="btn btn-compact" style={{ color: 'var(--signal-dark)' }} onClick={() => { props.onDeleteEdge(selectedEdge.id); props.onSelect({ kind: 'none' }); }}>
                    Remove
                  </button>
                </div>
              </div>
            )}

            {selectedFace && model && (
              <div className="insp-section">
                <div className="insp-head">
                  <span className="insp-title">Physical Sign Face</span>
                  <button type="button" className="btn btn-compact" onClick={() => props.onSelect({ kind: 'none' })}>Close</button>
                </div>
                <SignFaceCard
                  face={selectedFace}
                  nodeName={model.nodes.get(selectedFace.nodeId)?.name}
                  floors={model.floors}
                  status={
                    signageSpec?.conflicts.some((c) => c.faceId === selectedFace.id)
                      ? 'conflict'
                      : diffByFace.get(selectedFace.id)?.status === 'modified'
                        ? 'modified'
                        : diffByFace.get(selectedFace.id)?.status === 'required'
                          ? 'required'
                          : 'valid'
                  }
                  changedDestIds={
                    diffByFace.get(selectedFace.id)?.status === 'modified'
                      ? new Set((diffByFace.get(selectedFace.id) as Extract<SignDifference, { status: 'modified' }>).destinationIds)
                      : undefined
                  }
                />
                <div className="grid-2">
                  <button type="button" className="btn btn-primary btn-compact" onClick={() => props.onOpenPrint(selectedFace.id)}>
                    <ToolIcon name="print" size={14} /> Print Face
                  </button>
                  <button
                    type="button"
                    className="btn btn-compact"
                    style={{ color: 'var(--signal-dark)', borderColor: 'var(--signal-border)' }}
                    onClick={() => {
                      props.onSuppressFace(selectedFace.nodeId, selectedFace.approach);
                      props.onSelect({ kind: 'missing-sign', nodeId: selectedFace.nodeId, approach: selectedFace.approach });
                    }}
                  >
                    Suppress Face
                  </button>
                </div>
              </div>
            )}

            {selection.kind === 'missing-sign' && model && (
              <div className="insp-section">
                <div className="insp-card" data-alert="signal">
                  <div className="micro" style={{ color: 'var(--signal-dark)' }}>Missing / Suppressed Sign Face</div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{model.nodes.get(selection.nodeId)?.name ?? selection.nodeId}</div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-3)' }}>{signFaceId(selection.nodeId, selection.approach)}</div>
                  <button
                    type="button"
                    className="btn btn-signal"
                    onClick={() => {
                      props.onRestoreSuppressed(selection.nodeId, selection.approach);
                      props.onSelect({ kind: 'none' });
                    }}
                  >
                    Restore Sign Face
                  </button>
                </div>
              </div>
            )}

            {/* Route Inspector */}
            <div className="insp-section">
              <div className="insp-head">
                <span className="insp-title">Route Inspector</span>
                <button type="button" className="btn btn-compact" onClick={props.onReplayRoute}>Replay Trace</button>
              </div>
              <div className="field">
                <label htmlFor="rt-cp">Start Checkpoint</label>
                <select id="rt-cp" className="select" value={routeCheckpointId} onChange={(e) => props.onSetRouteCheckpoint(asId<CheckpointId>(e.target.value))}>
                  {project.event.checkpoints.map((cp) => (
                    <option key={cp.id} value={cp.id}>{cp.name}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="rt-dest">Destination</label>
                <select id="rt-dest" className="select" value={routeDestinationId} onChange={(e) => props.onSetRouteDestination(asId<DestinationId>(e.target.value))}>
                  {project.event.destinations.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}{!d.enabled ? ' (disabled)' : ''}</option>
                  ))}
                </select>
              </div>
              <div className="grid-2">
                <button type="button" className={routeProfile === 'standard' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => props.onSetRouteProfile('standard')}>
                  Standard
                </button>
                <button type="button" className={routeProfile === 'step-free' ? 'btn btn-primary btn-compact' : 'btn btn-compact'} onClick={() => props.onSetRouteProfile('step-free')}>
                  <StepFreeIcon size={14} /> Step-Free
                </button>
              </div>

              {activeRoute?.status === 'found' && (
                <>
                  <div className="kpi-pair">
                    <div className="kpi-box">
                      <div className="kpi-val">{activeRoute.distance.status === 'measured' ? formatDistance(activeRoute.distance.value) : 'Unmeasured'}</div>
                      <div className="kpi-lbl">Distance</div>
                    </div>
                    <div className="kpi-box">
                      <div className="kpi-val">{activeRoute.duration.status === 'measured' ? `${activeRoute.duration.value} s` : `Cost ${activeRoute.totalCost}`}</div>
                      <div className="kpi-lbl">{activeRoute.duration.status === 'measured' ? 'Duration' : 'Graph Cost'}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {activeRoute.steps.map((step, i) => (
                      <div
                        key={i}
                        className="insp-card"
                        style={{
                          padding: '8px 10px',
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 8,
                          borderLeft: step.kind === 'move' && step.transition ? '3px solid var(--signal)' : step.kind === 'arrive' ? '3px solid var(--valid)' : undefined,
                        }}
                      >
                        <div style={{ flexShrink: 0 }}>
                          {step.kind === 'move' ? (
                            step.transition ? <TransitionIcon kind={step.transition.by} size={18} /> : <DirectionArrow turn={step.turn} heading={step.heading} size={18} />
                          ) : (
                            <ToolIcon name="check" size={18} />
                          )}
                        </div>
                        <div style={{ fontSize: 12, lineHeight: 1.32, flex: 1, minWidth: 0 }}>
                          {step.text}
                          {step.kind === 'move' && step.transition && (
                            <button type="button" className="btn btn-compact" style={{ marginTop: 6 }} onClick={() => props.onJumpToNode(step.toNodeId)}>
                              Jump to floor →
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeRoute?.status === 'already-there' && (
                <div className="insp-card" style={{ borderColor: 'var(--valid)', background: 'var(--valid-soft)', fontSize: 12 }}>
                  Checkpoint and destination share this node.
                </div>
              )}

              {activeRoute?.status === 'failed' && model && (
                <div className="insp-card" data-alert="signal" style={{ fontSize: 12 }}>
                  <strong style={{ color: 'var(--signal-dark)' }}>{activeRoute.reason.code.replace(/-/g, ' ')}</strong>
                  <div>{explainRouteFailure(model, activeRoute.reason)}</div>
                </div>
              )}
            </div>
          </>
        )}

        {/* SIGNS TAB */}
        {tab === 'signs' && signageSpec && model && (
          <>
            <div className="kpi-pair">
              <div className="kpi-box">
                <div className="kpi-val">{signageSpec.faces.length}</div>
                <div className="kpi-lbl">Compiled Faces</div>
              </div>
              <div className="kpi-box">
                <div className="kpi-val" data-tone={changedCount > 0 ? 'amber' : 'valid'}>{changedCount}</div>
                <div className="kpi-lbl">Diff vs Wall</div>
              </div>
            </div>
            <div className="grid-2">
              <button type="button" className="btn btn-primary btn-compact" onClick={props.onCompile}>Compile</button>
              <button type="button" className="btn btn-compact" onClick={props.onOpenDiff}><ToolIcon name="diff" size={14} /> Diff</button>
            </div>
            {signageSpec.conflicts.length > 0 && (
              <div className="insp-card" data-alert="signal">
                <div className="micro" style={{ color: 'var(--signal-dark)' }}>{signageSpec.conflicts.length} Conflict(s)</div>
                {signageSpec.conflicts.map((c, i) => (
                  <div key={i} className="mono" style={{ fontSize: 10.5 }}>
                    {c.faceId} → {c.destinationId} ({c.outgoingEdgeIds.join(' vs ')})
                  </div>
                ))}
              </div>
            )}
            {signageSpec.unsigned.length > 0 && (
              <div className="insp-card" data-alert="amber">
                <div className="micro" style={{ color: 'var(--amber)' }}>{signageSpec.unsigned.length} Unsigned Journey(s)</div>
                <div style={{ fontSize: 11.5 }}>
                  {signageSpec.unsigned.slice(0, 6).map((u, i) => (
                    <div key={i}>
                      {model.destinations.get(u.destinationId)?.name ?? u.destinationId} ({u.profile}): {explainRouteFailure(model, u.reason)}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {project.plan.overrides.length > 0 && (
              <div className="insp-section">
                <span className="insp-title">Active Overrides ({project.plan.overrides.length})</span>
                {project.plan.overrides.map((ov, i) => (
                  <div className="insp-card" data-alert="amber" key={i}>
                    <div className="insp-row">
                      <span className="tag tag-amber">{ov.kind}</span>
                      <button type="button" className="btn btn-compact" style={{ color: 'var(--signal-dark)' }} onClick={() => props.onRemoveOverrideAt(i)}>
                        Remove
                      </button>
                    </div>
                    <div className="mono" style={{ fontSize: 10.5 }}>{signFaceId(ov.nodeId, ov.approach)}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="insp-section">
              <div className="insp-head">
                <span className="insp-title">All Sign Faces ({signageSpec.faces.length})</span>
                <button type="button" className="btn btn-compact" onClick={() => props.onOpenPrint()}>Print All</button>
              </div>
              {signageSpec.faces.map((face) => {
                const diff = diffByFace.get(face.id);
                const status = diff?.status === 'modified' ? 'modified' : diff?.status === 'required' ? 'required' : 'valid';
                return (
                  <div key={face.id} className="insp-card" data-alert={status === 'modified' ? 'amber' : undefined}>
                    <div className="insp-row">
                      <button
                        type="button"
                        className="btn-link"
                        style={{ textAlign: 'left', padding: 0, textDecoration: 'none', flex: 1 }}
                        onClick={() => {
                          props.onSelect({ kind: 'sign', id: face.id });
                          props.onJumpToNode(face.nodeId);
                          props.onTabChange('inspect');
                        }}
                      >
                        {model.nodes.get(face.nodeId)?.name ?? face.nodeId}
                      </button>
                      <span className={`tag ${status === 'modified' ? 'tag-amber' : status === 'required' ? 'tag-valid' : ''}`}>
                        {status === 'modified' ? 'outdated' : status === 'required' ? 'new' : 'valid'}
                      </span>
                    </div>
                    <div className="insp-row">
                      <span className="mono" style={{ fontSize: 10, color: 'var(--ink-3)' }}>
                        {face.directions.length} arrows · {face.directions.reduce((s, d) => s + d.items.length, 0)} labels
                      </span>
                      <button type="button" className="btn btn-compact" onClick={() => props.onOpenPrint(face.id)}>
                        Print →
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* TEST TAB */}
        {tab === 'test' && model && (
          <LostVisitorPanel
            event={project.event}
            model={model}
            coverage={coverage}
            activeWalk={activeWalk}
            walkStepIndex={walkStepIndex}
            onSelectWalk={props.onSelectWalk}
            onStepChange={props.onWalkStepChange}
            onJumpToNode={props.onJumpToNode}
            onRestoreSuppressed={props.onRestoreSuppressed}
          />
        )}

        {/* VENUE TAB */}
        {tab === 'venue' && (
          <>
            <div className="insp-section">
              <span className="insp-title">Destinations ({project.event.destinations.length})</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <input className="input" placeholder="New destination name…" value={newDestName} onChange={(e) => setNewDestName(e.target.value)} />
                <div className="grid-2">
                  <select className="select" value={newDestCat} onChange={(e) => setNewDestCat(e.target.value as DestinationCategory)}>
                    <option value="workshop">Workshop</option>
                    <option value="stage">Stage</option>
                    <option value="workspace">Workspace</option>
                    <option value="food">Food</option>
                    <option value="help">Help</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!newDestName.trim() || !project.event.venue.nodes[0]}
                    onClick={() => {
                      const anchor = selectedNode?.id ?? project.event.venue.nodes[0]!.id;
                      props.onUpsertDestination({
                        id: asId<DestinationId>(`dest-added-${Date.now().toString(36).slice(-4)}`),
                        nodeId: anchor,
                        name: newDestName.trim(),
                        category: newDestCat,
                        enabled: true,
                      });
                      setNewDestName('');
                    }}
                  >
                    Add Destination
                  </button>
                </div>
              </div>
              {project.event.destinations.map((d) => (
                <div key={d.id} className="insp-card" style={{ padding: '6px 10px' }}>
                  <div className="insp-row">
                    <button
                      type="button"
                      className="btn-link"
                      style={{ textDecoration: d.enabled ? 'none' : 'line-through', flex: 1, justifyContent: 'flex-start', padding: 0 }}
                      onClick={() => {
                        props.onJumpToNode(d.nodeId);
                        props.onSetRouteDestination(d.id);
                      }}
                    >
                      {d.name}
                    </button>
                    <button type="button" className="btn btn-compact" onClick={() => props.onUpsertDestination({ ...d, enabled: !d.enabled })}>
                      {d.enabled ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="insp-section">
              <span className="insp-title">Activities ({project.event.activities.length})</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <input className="input" placeholder="Activity title…" value={newActTitle} onChange={(e) => setNewActTitle(e.target.value)} />
                <button
                  type="button"
                  className="btn btn-primary btn-compact"
                  disabled={!newActTitle.trim()}
                  onClick={() => {
                    props.onUpsertActivity({
                      id: asId<ActivityId>(`act-added-${Date.now().toString(36).slice(-4)}`),
                      title: newActTitle.trim(),
                      destinationId: routeDestinationId,
                      startsAt: project.event.startsAt,
                      endsAt: project.event.endsAt,
                      status: 'scheduled',
                    });
                    setNewActTitle('');
                  }}
                >
                  Add
                </button>
              </div>
              {project.event.activities.map((a) => (
                <div key={a.id} className="insp-card" style={{ padding: '8px 10px' }}>
                  <div className="insp-row">
                    <strong style={{ fontSize: 12, flex: 1 }}>{a.title}</strong>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => props.onUpsertActivity({ ...a, status: a.status === 'scheduled' ? 'cancelled' : 'scheduled' })}
                    >
                      {a.status === 'scheduled' ? 'Cancel' : 'Restore'}
                    </button>
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--ink-3)' }}>
                    {formatTimeShort(a.startsAt, project.event.timeZone)}–{formatTimeShort(a.endsAt, project.event.timeZone)} ·{' '}
                    {project.event.destinations.find((d) => d.id === a.destinationId)?.name ?? a.destinationId}
                  </div>
                </div>
              ))}
            </div>

            <div className="insp-section">
              <div className="insp-head">
                <span className="insp-title">Teams ({project.teams.length})</span>
                <span className="tag tag-team">Organizer Only</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-3)' }}>
                Stored only in the project document. Public event exports omit all teams.
              </div>
              {project.teams.map((t) => (
                <div key={t.id} className="insp-card" style={{ borderColor: 'var(--team)' }}>
                  <div className="insp-row">
                    <strong style={{ fontSize: 13 }}>{t.name}</strong>
                    <span className="micro" style={{ color: 'var(--team-dark)' }}>{t.members.length} members</span>
                  </div>
                  <div className="field">
                    <label>Assigned Workspace</label>
                    <select className="select" value={t.workspaceId ?? ''} onChange={(e) => props.onUpdateTeamWorkspace(t.id, e.target.value ? asId<DestinationId>(e.target.value) : null)}>
                      <option value="">Unassigned</option>
                      {project.event.destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Voluntary Meeting Point</label>
                    <select className="select" value={t.meetingPoint?.destinationId ?? ''} onChange={(e) => props.onUpdateTeamMeetingPoint(t.id, e.target.value ? asId<DestinationId>(e.target.value) : null, 'Updated in Studio')}>
                      <option value="">None set</option>
                      {project.event.destinations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn btn-compact"
                    onClick={() => {
                      const json = props.onExportTeamPass(t.id);
                      if (json) downloadTextFile(`${t.id}.team-pass.json`, json);
                    }}
                  >
                    <ToolIcon name="export" size={13} /> Export {t.name} Pass
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {/* DATA TAB */}
        {tab === 'data' && (
          <>
            <div className="insp-card">
              <div className="micro" style={{ color: 'var(--ink-3)' }}>Active Storage Capabilities</div>
              <div style={{ fontSize: 12, lineHeight: 1.45 }}>
                Mode: <strong>{capabilities.mode}</strong> · Storage: <strong>{capabilities.storage}</strong><br />
                Shared across devices: <strong>{capabilities.sharedAcrossDevices ? 'Yes' : 'No'}</strong><br />
                Server authorization: <strong>{capabilities.serverAuthorization ? 'Yes' : 'No'}</strong>
              </div>
            </div>

            {dataNotice && (
              <div className="insp-card" data-alert={dataNotice.tone === 'valid' ? undefined : dataNotice.tone} role="status" style={{ fontSize: 12 }}>
                {dataNotice.text}
              </div>
            )}

            <div className="grid-2">
              <button type="button" className="btn btn-primary btn-compact" onClick={props.onSaveLocal}>Save in browser</button>
              <button type="button" className="btn btn-compact" onClick={props.onPublishLocal}>Publish locally</button>
            </div>

            <div className="insp-section">
              <span className="insp-title">Import &amp; Export</span>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => {
                  const text = props.onExportProject();
                  if (text) downloadTextFile(`${project.event.id}.project.json`, text);
                }}
              >
                <ToolIcon name="export" size={14} /> Export Project JSON (all teams)
              </button>
              <button
                type="button"
                className="btn btn-compact"
                onClick={() => {
                  const res = props.onExportEvent();
                  if (res.ok) {
                    downloadTextFile(res.filename, res.text);
                    setDataNotice({ tone: 'valid', text: `Exported public event "${res.filename}" (no team records).` });
                  } else {
                    setDataNotice({ tone: 'signal', text: res.message });
                  }
                }}
              >
                <ToolIcon name="export" size={14} /> Export Public Event JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Project file"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                  e.target.value = '';
                }}
              />
              <button type="button" className="btn btn-compact" onClick={() => fileInputRef.current?.click()}>
                <ToolIcon name="import" size={14} /> Import Project JSON…
              </button>
              <button type="button" className="btn btn-compact" onClick={props.onResetDemo}>
                Reset to KINETICA 2027 Demo
              </button>
            </div>

            <div className="insp-section">
              <span className="insp-title">Validation Issues ({projectIssues.length})</span>
              {projectIssues.length === 0 ? (
                <div className="insp-card" style={{ borderColor: 'var(--valid)', background: 'var(--valid-soft)', fontSize: 12 }}>
                  Zero validation issues.
                </div>
              ) : (
                projectIssues.slice(0, 12).map((iss, i) => (
                  <div key={i} className="insp-card" data-alert={iss.severity === 'error' ? 'signal' : 'amber'} style={{ fontSize: 11.5 }}>
                    <strong>{iss.code}</strong> · {iss.message}
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
