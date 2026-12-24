/** WAYMARK Studio. Entry point for WM-01U/WM-02U; export name is fixed. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { asId, type Approach, type EdgeId, type FloorId, type NodeId, type SignDifference, type SignFaceId, type VisitorWalk } from '../contracts';
import { CommandPalette, type CommandAction } from '../components/CommandPalette';
import { BrandMark, ToolIcon } from '../components/Icons';
import { ModeNav } from '../components/ModeNav';
import { VenueCanvas, type LayerState, type SelectionTarget, type StudioTool } from '../components/VenueCanvas';
import { DisruptionCompare } from './DisruptionCompare';
import { buildFloorViewOptions, FloorElevation, type FloorViewOption } from './FloorElevation';
import { InspectorPanel, type InspectorTab } from './InspectorPanel';
import { LayerBar } from './LayerBar';
import { PrintWorkbench, type PrintConfig } from './PrintWorkbench';
import { ToolPalette } from './ToolPalette';
import { DEFAULT_LAYERS, useStudioState } from './useStudioState';

const LINK_CORRIDOR_ID = asId<EdgeId>('e-link-corridor');

export function StudioApp() {
  const state = useStudioState();
  const { project, model, signageSpec, coverage, disruption, activeRoute, previousRoute } = state;

  const floorOptions = useMemo(() => (project ? buildFloorViewOptions(project.event) : []), [project]);
  const [activeViewKey, setActiveViewKey] = useState<string>('level:0');
  const [floorAnimDir, setFloorAnimDir] = useState<'up' | 'down' | null>(null);
  const [tool, setTool] = useState<StudioTool>('select');
  const [layers, setLayers] = useState<LayerState>(DEFAULT_LAYERS);
  const [selection, setSelection] = useState<SelectionTarget>({ kind: 'none' });
  const [tab, setTab] = useState<InspectorTab>('inspect');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [printConfig, setPrintConfig] = useState<PrintConfig | null>(null);
  const [activeWalk, setActiveWalk] = useState<VisitorWalk | null>(null);
  const [walkStepIndex, setWalkStepIndex] = useState(0);

  const activeView = useMemo<FloorViewOption | null>(() => {
    if (floorOptions.length === 0) return null;
    return floorOptions.find((o) => o.key === activeViewKey) ?? floorOptions[0]!;
  }, [activeViewKey, floorOptions]);

  const selectFloorView = useCallback(
    (next: FloorViewOption) => {
      if (activeView && next.key === activeView.key) return;
      if (activeView) {
        setFloorAnimDir(next.level > activeView.level ? 'up' : next.level < activeView.level ? 'down' : 'up');
      }
      setActiveViewKey(next.key);
    },
    [activeView],
  );

  const selectFloorById = useCallback(
    (floorId: FloorId) => {
      const f = model?.floors.get(floorId);
      if (!f) return;
      const lvlOpt = floorOptions.find((o) => o.key === `level:${f.level}`);
      if (lvlOpt) selectFloorView(lvlOpt);
      else {
        const single = floorOptions.find((o) => o.key === `floor:${floorId}`);
        if (single) selectFloorView(single);
      }
    },
    [floorOptions, model, selectFloorView],
  );

  const jumpToNode = useCallback(
    (nodeId: NodeId) => {
      const n = model?.nodes.get(nodeId);
      if (n) selectFloorById(n.floorId);
    },
    [model, selectFloorById],
  );

  const diffByFace = useMemo(() => {
    const map = new Map<SignFaceId, SignDifference>();
    if (!disruption) return map;
    for (const f of disruption.signage.faces) map.set(f.faceId, f);
    return map;
  }, [disruption]);

  const suppressedFaces = useMemo<{ nodeId: NodeId; approach: Approach }[]>(
    () =>
      project
        ? project.plan.overrides
            .filter((ov): ov is Extract<typeof ov, { kind: 'suppress-face' }> => ov.kind === 'suppress-face')
            .map((ov) => ({ nodeId: ov.nodeId, approach: ov.approach }))
        : [],
    [project],
  );

  const suppressedFloorIds = useMemo(() => {
    const set = new Set<FloorId>();
    if (!model) return set;
    for (const s of suppressedFaces) {
      const n = model.nodes.get(s.nodeId);
      if (n) set.add(n.floorId);
    }
    return set;
  }, [model, suppressedFaces]);

  const closedFloorIds = useMemo(() => {
    const set = new Set<FloorId>();
    if (!model || !project) return set;
    for (const e of project.event.venue.edges) {
      if (e.availability.status !== 'closed') continue;
      const n = model.nodes.get(e.from);
      if (n) set.add(n.floorId);
    }
    return set;
  }, [model, project]);

  const hasLinkCorridor = Boolean(model?.edges.has(LINK_CORRIDOR_ID));
  const linkClosed = model?.edges.get(LINK_CORRIDOR_ID)?.availability.status === 'closed';
  const diffCount = disruption?.signage.faces.filter((f) => f.status !== 'unchanged').length ?? 0;
  const closedCount = project?.event.venue.edges.filter((e) => e.availability.status === 'closed').length ?? 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (e.key === 'Escape') {
        setCmdOpen(false);
        setDiffOpen(false);
        setPrintConfig(null);
        setTool('select');
        return;
      }
      if (inInput) return;
      const k = e.key.toLowerCase();
      if (k === 'v') setTool('select');
      else if (k === 'h') setTool('pan');
      else if (k === 'n') setTool('node');
      else if (k === 'e') setTool('edge');
      else if (k === 'c') setTool('close');
      else if (k === 's') setTool('sign');
      else if (k === 'r') setTool('route');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state]);

  const commandActions = useMemo<CommandAction[]>(() => {
    if (!project) return [];
    const actions: CommandAction[] = [
      {
        id: 'compile',
        label: 'Compile Signage',
        detail: 'Run compileSignage on the current event & plan',
        group: 'Compiler',
        run: () => {
          state.triggerCompile();
          setTab('signs');
          setDrawerOpen(true);
        },
      },
      {
        id: 'record-installed',
        label: 'Record current signs as installed',
        detail: 'Snapshot current event & plan for Before/After comparison',
        group: 'Disruption',
        run: () => state.recordInstalledSnapshot(),
      },
      {
        id: 'diff',
        label: 'Open Before & After Signage Diff',
        detail: 'Compare installed wall signs against live compilation',
        group: 'Disruption',
        run: () => setDiffOpen(true),
      },
      {
        id: 'coverage',
        label: 'Open Lost Visitor Test',
        detail: coverage ? `${coverage.failedCount} failed / ${coverage.walks.length} walks` : 'Unavailable',
        group: 'Coverage',
        run: () => {
          setTab('test');
          setDrawerOpen(true);
        },
      },
      {
        id: 'print-all',
        label: 'Print All Compiled Sign Faces',
        detail: `${signageSpec?.faces.length ?? 0} faces, unclipped`,
        group: 'Print',
        run: () => setPrintConfig({ mode: 'signs' }),
      },
      {
        id: 'print-qr',
        label: 'Print QR Checkpoint Posters',
        detail: `${project.event.checkpoints.length} checkpoints`,
        group: 'Print',
        run: () => setPrintConfig({ mode: 'qr' }),
      },
      ...floorOptions.map((opt) => ({
        id: `view-${opt.key}`,
        label: `View ${opt.label}`,
        detail: `Level ${opt.level}`,
        group: 'Floors',
        run: () => selectFloorView(opt),
      })),
      ...project.event.destinations.map((d) => ({
        id: `dest-${d.id}`,
        label: `Route to ${d.name}`,
        detail: d.category,
        group: 'Destinations',
        run: () => {
          state.setRouteDestinationId(d.id);
          setTab('inspect');
          setDrawerOpen(true);
        },
      })),
    ];
    if (hasLinkCorridor) {
      actions.splice(1, 0, {
        id: 'toggle-link',
        label: linkClosed ? 'Reopen Covered Link Corridor' : 'Close Covered Link Corridor',
        detail: 'Apply VenueChange close-edge/reopen-edge on e-link-corridor',
        group: 'Disruption',
        run: () => {
          if (!project.installed && !linkClosed) state.recordInstalledSnapshot();
          state.toggleEdgeClosure(LINK_CORRIDOR_ID, 'Temporary cable safety inspection');
        },
      });
    }
    return actions;
  }, [coverage, floorOptions, hasLinkCorridor, linkClosed, project, selectFloorView, signageSpec, state]);

  if (!project || !model || !activeView) {
    return (
      <div className="index-shell">
        <header className="wm-topbar">
          <a href="#/" className="wm-brand">
            <span className="wm-brand-mark"><BrandMark size={18} /></span>
            <span className="wm-brand-text">
              <span className="wm-brand-name">WAYMARK</span>
              <span className="wm-brand-sub">Studio</span>
            </span>
          </a>
          <ModeNav current="studio" />
        </header>
        <main className="index-main">
          <div className="insp-card" data-alert="signal" role="alert">
            <strong>Cannot open Studio</strong>
            <div>{state.loadError ?? 'No valid venue model could be built.'}</div>
            <button type="button" className="btn btn-primary" onClick={() => void state.resetDemo()}>
              Reset to KINETICA 2027 Demo
            </button>
          </div>
        </main>
      </div>
    );
  }

  const toolHints: Partial<Record<StudioTool, { text: string; tone?: 'signal' }>> = {
    node: { text: 'Click sheet to add a junction node' },
    edge: { text: 'Click two nodes to link them' },
    close: { text: 'Click any edge to close or reopen it', tone: 'signal' },
    sign: { text: 'Click any sign blade [S] to suppress it', tone: 'signal' },
    route: { text: 'Click a destination node to trace route' },
  };
  const activeHint = toolHints[tool];

  return (
    <div className="studio-shell">
      <header className="wm-topbar">
        <a href="#/" className="wm-brand" aria-label="WAYMARK Home">
          <span className="wm-brand-mark"><BrandMark size={18} /></span>
          <span className="wm-brand-text">
            <span className="wm-brand-name">WAYMARK</span>
            <span className="wm-brand-sub">{project.event.name}</span>
          </span>
        </a>

        <div className="studio-topbar-actions">
          <button type="button" className="studio-cmd-trigger" onClick={() => setCmdOpen(true)} aria-label="Open command bar">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ToolIcon name="search" size={14} />
              <span>Commands…</span>
            </span>
            <span className="studio-kbd">⌘K</span>
          </button>

          {hasLinkCorridor && (
            <button
              type="button"
              className={linkClosed ? 'btn btn-compact' : 'btn btn-signal btn-compact'}
              onClick={() => {
                if (!project.installed && !linkClosed) state.recordInstalledSnapshot();
                state.toggleEdgeClosure(LINK_CORRIDOR_ID, 'Temporary cable safety inspection');
                const l0 = floorOptions.find((o) => o.key === 'level:0');
                if (l0) selectFloorView(l0);
              }}
            >
              {linkClosed ? 'Reopen Link' : 'Close Link'}
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary btn-compact"
            onClick={() => {
              state.triggerCompile();
              setTab('signs');
              setDrawerOpen(true);
            }}
          >
            Compile
          </button>

          <button type="button" className="btn btn-compact studio-drawer-toggle" onClick={() => setDrawerOpen((v) => !v)}>
            Panel
          </button>

          <ModeNav current="studio" />
        </div>
      </header>

      {project.event.origin.kind === 'demonstration' && (
        <div className="studio-demo-banner">
          <strong>Demonstration event:</strong> {project.event.origin.notice}
        </div>
      )}

      {state.loadError && (
        <div className="studio-demo-banner" style={{ background: 'var(--signal-soft)', borderColor: 'var(--signal-border)', color: 'var(--signal-dark)' }} role="alert">
          {state.loadError}
          <button type="button" className="btn-link" onClick={() => state.setLoadError(null)}>Dismiss</button>
        </div>
      )}

      <div className="studio-status-strip">
        <div className="studio-status-metrics">
          <span className="studio-metric">NODES <strong>{project.event.venue.nodes.length}</strong></span>
          <span className="studio-metric">EDGES <strong>{project.event.venue.edges.length}</strong></span>
          <span className="studio-metric">FACES <strong>{signageSpec?.faces.length ?? 0}</strong></span>
          <span className="studio-metric" data-warn={diffCount > 0 ? 'true' : undefined}>
            DIFF <strong>{project.installed ? diffCount : '—'}</strong>
          </span>
          <span className="studio-metric" data-alert={coverage && coverage.failedCount > 0 ? 'true' : undefined}>
            LOST <strong>{coverage ? coverage.failedCount : '—'}</strong>/{coverage?.walks.length ?? 0}
          </span>
          <span className="studio-metric" data-alert={closedCount > 0 ? 'true' : undefined}>
            CLOSED <strong>{closedCount}</strong>
          </span>
        </div>
        <span className="tag">
          {state.capabilities.mode} · {state.capabilities.storage}
        </span>
      </div>

      <div className="studio-body">
        <ToolPalette
          tool={tool}
          onTool={setTool}
          canUndo={state.canUndo}
          canRedo={state.canRedo}
          onUndo={state.undo}
          onRedo={state.redo}
          onOpenDiff={() => setDiffOpen(true)}
          onOpenPrint={() => setPrintConfig({ mode: 'signs' })}
          onOpenQr={() => setPrintConfig({ mode: 'qr' })}
        />

        <main className="canvas-stage">
          <FloorElevation
            event={project.event}
            model={model}
            options={floorOptions}
            activeKey={activeView.key}
            activeRoute={activeRoute}
            suppressedFloorIds={suppressedFloorIds}
            closedFloorIds={closedFloorIds}
            onSelect={selectFloorView}
          />
          <div className="canvas-svg-wrap">
            <VenueCanvas
              event={project.event}
              model={model}
              activeFloorIds={activeView.floorIds}
              activeViewLabel={activeView.label}
              floorAnimDir={floorAnimDir}
              layers={layers}
              tool={tool}
              selection={selection}
              signageSpec={signageSpec}
              diffByFace={diffByFace}
              suppressedFaces={suppressedFaces}
              activeRoute={activeRoute}
              previousRoute={previousRoute}
              routePulse={state.routePulse}
              compilePulse={state.compilePulse}
              teams={project.teams}
              activeWalk={activeWalk}
              walkStepIndex={walkStepIndex}
              onSelect={(target) => {
                setSelection(target);
                if (target.kind !== 'none') {
                  setTab('inspect');
                  setDrawerOpen(true);
                }
              }}
              onFloorSelect={selectFloorById}
              onAddNode={(fid, x, y) => {
                const id = state.addNode(fid, x, y);
                setSelection({ kind: 'node', id });
                setTab('inspect');
              }}
              onMoveNode={state.moveNode}
              onAddEdge={(from, to) => {
                const id = state.addEdge(from, to);
                if (id) {
                  setSelection({ kind: 'edge', id });
                  setTab('inspect');
                }
              }}
              onToggleClosure={(eid) => {
                if (!project.installed) state.recordInstalledSnapshot();
                state.toggleEdgeClosure(eid);
                setSelection({ kind: 'edge', id: eid });
              }}
              onSuppressFace={(nodeId, approach) => {
                state.addOverride({ kind: 'suppress-face', nodeId, approach });
                setSelection({ kind: 'missing-sign', nodeId, approach });
                setTab('test');
                setDrawerOpen(true);
              }}
              onSetRouteDest={(destId) => {
                state.setRouteDestinationId(destId);
                setSelection({ kind: 'none' });
                setTab('inspect');
                setDrawerOpen(true);
              }}
            />

            {activeHint && (
              <div className="canvas-tool-hint" data-tone={activeHint.tone}>
                {activeHint.text}
              </div>
            )}

            {activeWalk && (
              <div className="visitor-bar" data-failed={activeWalk.outcome.status === 'failed'}>
                <span className="micro" style={{ color: activeWalk.outcome.status === 'failed' ? 'var(--signal)' : 'var(--valid)' }}>
                  Walk {Math.min(walkStepIndex, activeWalk.steps.length)}/{activeWalk.steps.length}
                </span>
                <button
                  type="button"
                  className="btn btn-compact"
                  onClick={() => {
                    const next = Math.min(activeWalk.steps.length, walkStepIndex + 1);
                    setWalkStepIndex(next);
                    if (next < activeWalk.steps.length) jumpToNode(activeWalk.steps[next]!.nodeId);
                  }}
                >
                  Step
                </button>
                <button type="button" className="btn btn-ghost btn-compact" onClick={() => setActiveWalk(null)} aria-label="Clear visitor walk">
                  <ToolIcon name="close-x" size={14} />
                </button>
              </div>
            )}
          </div>

          <LayerBar
            layers={layers}
            onToggle={(key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))}
            statusMessage={state.statusMessage}
          />
        </main>

        <InspectorPanel
          open={drawerOpen}
          tab={tab}
          onTabChange={setTab}
          onCloseDrawer={() => setDrawerOpen(false)}
          project={project}
          capabilities={state.capabilities}
          model={model}
          buildIssues={state.buildIssues}
          projectIssues={state.projectIssues}
          selection={selection}
          signageSpec={signageSpec}
          diffByFace={diffByFace}
          disruption={disruption}
          coverage={coverage}
          activeRoute={activeRoute}
          routeCheckpointId={state.routeCheckpointId}
          routeDestinationId={state.routeDestinationId}
          routeProfile={state.routeProfile}
          activeWalk={activeWalk}
          walkStepIndex={walkStepIndex}
          onSetRouteCheckpoint={state.setRouteCheckpointId}
          onSetRouteDestination={state.setRouteDestinationId}
          onSetRouteProfile={state.setRouteProfile}
          onReplayRoute={state.replayRoute}
          onCompile={state.triggerCompile}
          onSelect={setSelection}
          onJumpToNode={jumpToNode}
          onUpdateNode={state.updateNode}
          onDeleteNode={state.deleteNode}
          onUpdateEdge={state.updateEdge}
          onToggleClosure={(eid, reason) => {
            if (!project.installed) state.recordInstalledSnapshot();
            state.toggleEdgeClosure(eid, reason);
          }}
          onDeleteEdge={state.deleteEdge}
          onSuppressFace={(nodeId, approach) => state.addOverride({ kind: 'suppress-face', nodeId, approach })}
          onRestoreSuppressed={state.removeFaceSuppression}
          onRemoveOverrideAt={state.removeOverrideAt}
          onUpsertDestination={state.upsertDestination}
          onUpsertActivity={state.upsertActivity}
          onUpdateTeamWorkspace={state.updateTeamWorkspace}
          onUpdateTeamMeetingPoint={state.updateTeamMeetingPoint}
          onSelectWalk={setActiveWalk}
          onWalkStepChange={setWalkStepIndex}
          onOpenDiff={() => setDiffOpen(true)}
          onOpenPrint={(faceId) => setPrintConfig({ mode: 'signs', faceId })}
          onSaveLocal={state.saveLocal}
          onPublishLocal={state.publishLocal}
          onExportProject={state.exportProjectText}
          onExportEvent={state.exportEventText}
          onExportTeamPass={state.exportTeamPassText}
          onImportProject={state.importProjectDocument}
          onResetDemo={state.resetDemo}
        />
      </div>

      <DisruptionCompare
        open={diffOpen}
        event={project.event}
        hasInstalled={Boolean(project.installed)}
        compilerVersionMismatch={state.compilerVersionMismatch}
        disruption={disruption}
        linkClosed={linkClosed}
        onToggleLinkClosure={() => {
          if (!project.installed && !linkClosed) state.recordInstalledSnapshot();
          state.toggleEdgeClosure(LINK_CORRIDOR_ID, 'Temporary cable safety inspection');
        }}
        onRecordInstalled={state.recordInstalledSnapshot}
        onPrintChanged={() => {
          setDiffOpen(false);
          setPrintConfig({ mode: 'changed' });
        }}
        onClose={() => setDiffOpen(false)}
      />

      <PrintWorkbench
        config={printConfig}
        event={project.event}
        spec={signageSpec}
        disruption={disruption}
        onChangeMode={(m) => setPrintConfig({ mode: m })}
        onClose={() => setPrintConfig(null)}
      />

      <CommandPalette open={cmdOpen} actions={commandActions} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
