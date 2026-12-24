/**
 * The sign compiler for people who organize an event: generate, check, close, print. Everything
 * shown is computed on the spot by the same engine as in the advanced tools. Nothing is stored.
 */
import { useMemo, useState } from 'react';
import type { EdgeId, NavigationEdge, ProjectDocument, SignFace } from '../contracts';
import { applyVenueChanges, assessDisruption, buildVenueModel, checkCoverage, compileSignage, explainNavigationFailure, explainRouteFailure, findRoute, parseProject } from '../core';
import { SignFaceCard } from '../components/SignFaceCard';
import { formatDistance } from '../components/format';
import { demoProject } from '../demo';
import { PrintWorkbench, type PrintConfig } from '../organizer/PrintWorkbench';

type Step = 'start' | 'signs' | 'checked' | 'closed';

function loadVenue(): ProjectDocument | null {
  if (demoProject.status !== 'available') return null;
  const parsed = parseProject(demoProject.text);
  return parsed.ok ? parsed.document : null;
}

function work(project: ProjectDocument, closed: EdgeId | null) {
  const changed = closed ? applyVenueChanges(project.event, [{ kind: 'close-edge', edgeId: closed, reason: 'Closed in the toolkit' }]) : null;
  if (changed && !changed.ok) return null;
  const event = changed ? changed.value : project.event;
  const built = buildVenueModel(event);
  if (!built.ok) return null;
  const { plan } = project;
  const signs = compileSignage(built.value, plan);
  return { event, model: built.value, signs, coverage: checkCoverage(built.value, signs, plan) };
}

export function Toolkit() {
  const project = useMemo(loadVenue, []);
  const [step, setStep] = useState<Step>('start');
  const [corridor, setCorridor] = useState<string>('e-link-corridor');
  const [closedId, setClosedId] = useState<EdgeId | null>(null);
  const [print, setPrint] = useState<PrintConfig | null>(null);

  const before = useMemo(() => (project && step !== 'start' ? work(project, null) : null), [project, step]);
  const after = useMemo(() => (project && closedId ? work(project, closedId) : null), [closedId, project]);
  const report = useMemo(
    () => (project && before && after ? assessDisruption({ model: before.model, plan: project.plan }, { model: after.model, plan: project.plan }) : null),
    [after, before, project],
  );
  if (!project) return <p role="alert">The example venue could not be read.</p>;

  const { venue, checkpoints } = project.event;
  const floors = new Map(venue.floors.map((floor) => [floor.id, floor]));
  const names = new Map(venue.nodes.map((node) => [node.id, node.name]));
  const corridors = venue.edges.filter((edge): edge is NavigationEdge & { landmark: string } => edge.landmark !== undefined && edge.availability.status === 'open');
  const card = (face: SignFace, status: 'valid' | 'modified', label: string) => <SignFaceCard face={face} nodeName={names.get(face.nodeId)} floors={floors} status={status} statusLabel={label} />;

  const shown = after ?? before;
  const failed = shown ? shown.coverage.walks.flatMap((walk) => (walk.outcome.status === 'failed' ? [{ ...walk, failure: walk.outcome.failure }] : [])) : [];
  const groups = new Map<string, typeof failed>();
  for (const walk of failed) {
    const key = `${walk.destinationId}|${walk.profile}`;
    groups.set(key, [...(groups.get(key) ?? []), walk]);
  }
  /** If no such route exists, say so: the missing arrow is then only the consequence. */
  const whyOf = (walk: (typeof failed)[number]) => {
    if (!shown) return '';
    const none = shown.signs.unsigned.find((each) => each.checkpointId === walk.checkpointId && each.destinationId === walk.destinationId && each.profile === walk.profile);
    return none ? explainRouteFailure(shown.model, none.reason) : explainNavigationFailure(shown.model, walk.failure);
  };
  const example = before?.signs.faces.find((face) => face.checkpointId === 'cp-registration') ?? before?.signs.faces[0];
  const signs = report?.signage.faces ?? [];
  const reprint = signs.flatMap((sign) => (sign.status === 'modified' ? [sign] : []));
  const added = signs.flatMap((sign) => (sign.status === 'required' ? [sign] : []));
  const removed = signs.flatMap((sign) => (sign.status === 'obsolete' ? [sign] : []));
  const kept = signs.filter((sign) => sign.status === 'unchanged').length;
  const closedName = corridors.find((edge) => edge.id === closedId)?.landmark;
  const longer = report?.journeys.find((journey) => journey.effect === 'rerouted' && journey.profile === 'standard' && journey.before.status === 'found' && journey.after.status === 'found' && journey.after.totalCost > journey.before.totalCost);
  const walkOf = (route: ReturnType<typeof findRoute>) => (route.status === 'found' && route.distance.status === 'measured' ? formatDistance(route.distance.value) : null);
  const [was, now] = longer ? [walkOf(longer.before), walkOf(longer.after)] : [null, null];
  const destination = (id: string) => project.event.destinations.find((each) => each.id === id)?.name ?? id;

  return (
    <>
      <div className="kit">
        <div className="pr-title">
          <h1>Event toolkit</h1>
          <p>Signs that guide every visitor, and a list of what to change when a corridor closes.</p>
        </div>
        <p className="pr-demo" role="note"><strong>Made-up venue.</strong> The toolkit works on the example {project.event.name}. There are no signs for RVCE yet.</p>

        <section className="kit-step" data-step="01" data-state={step === 'start' ? 'now' : 'done'}>
          <h2>1. Generate direction signs</h2>
          {!before ? (
            <>
              <p>WAYMARK works out which arrow each sign needs, from {checkpoints.length} starting points to {project.plan.destinationIds.length} places.</p>
              <button type="button" className="btn btn-signal" onClick={() => setStep('signs')}>Generate signs</button>
            </>
          ) : (
            <div className="kit-result">
              <div>
                <p role="status"><strong>{before.signs.faces.length} signs</strong> are ready to print. Each shows the arrows for people who come from one direction.</p>
                <div className="hs-bar">
                  <button type="button" className="btn btn-primary" onClick={() => setPrint({ mode: 'signs' })}>Print signs</button>
                  <button type="button" className="btn" onClick={() => setPrint({ mode: 'qr' })}>Print QR codes</button>
                </div>
              </div>
              {example && <div className="kit-card">{card(example, 'valid', 'Example')}</div>}
            </div>
          )}
        </section>

        {before && (
          <section className="kit-step" data-step="02" data-state={step === 'signs' ? 'now' : 'done'}>
            <h2>2. Lost Visitor Test</h2>
            <p>Follows only the signs, from every start to every place, and reports where someone would be lost.</p>
            {step === 'signs' ? <button type="button" className="btn btn-signal" onClick={() => setStep('checked')}>Check visitor journeys</button> : shown && (
              <>
                <p role="status" data-testid="kit-journeys"><strong>{shown.coverage.arrivedCount} of {shown.coverage.walks.length} journeys</strong> arrive{closedId ? ' with the corridor closed and the new signs' : ''}.</p>
                {[...groups.values()].map((walks) => (
                  <p key={`${walks[0]!.destinationId}-${walks[0]!.profile}`} className="kit-gap">
                    <strong>{destination(walks[0]!.destinationId)}{walks[0]!.profile === 'step-free' ? ' without steps' : ''}:</strong> {walks.length} {walks.length === 1 ? 'journey does' : 'journeys do'} not arrive. {whyOf(walks[0]!)}
                  </p>
                ))}
              </>
            )}
          </section>
        )}

        {before && step !== 'signs' && (
          <section className="kit-step" data-step="03" data-state={step === 'checked' ? 'now' : 'done'}>
            <h2>3. A corridor closes</h2>
            <div className="kit-close">
              <div className="field">
                <label htmlFor="kit-corridor">Which one?</label>
                <select id="kit-corridor" className="select" value={corridor} onChange={(e) => { setCorridor(e.target.value); setClosedId(null); setStep('checked'); }}>
                  {corridors.map((edge) => <option key={edge.id} value={edge.id}>{edge.landmark}</option>)}
                </select>
              </div>
              {closedId ? (
                <button type="button" className="btn" onClick={() => { setClosedId(null); setStep('checked'); }}>Open it again</button>
              ) : (
                <button type="button" className="btn btn-signal" onClick={() => { const edge = corridors.find(({ id }) => id === corridor); if (edge) { setClosedId(edge.id); setStep('closed'); } }}>Close it</button>
              )}
            </div>
            {report && (
              <div className="kit-changes">
                <h3 role="status">Sign changes{closedName ? `: ${closedName} closed` : ''}</h3>
                <p className="hs-facts kit-delta-strip" data-testid="kit-changes">
                  <span className="kit-delta" data-tone="reprint"><strong>{reprint.length}</strong> to reprint</span>
                  <span className="kit-delta" data-tone="remove"><strong>{removed.length}</strong> to take down</span>
                  {added.length > 0 && <span className="kit-delta" data-tone="new"><strong>{added.length}</strong> new</span>}
                  <span className="kit-delta" data-tone="keep"><strong>{kept}</strong> to keep</span>
                </p>
                {longer && was && now && <p>For example, {names.get(checkpoints.find(({ id }) => id === longer.checkpointId)!.nodeId)} to {destination(longer.destinationId)}: {was} becomes {now}.</p>}
                {report.unreachableDestinationIds.length > 0 && <p className="kit-gap"><strong>No longer reachable:</strong> {report.unreachableDestinationIds.map(destination).join(', ')}.</p>}
                {reprint[0] && (
                  <div className="kit-pair">
                    <div>{card(reprint[0].before, 'valid', 'Before')}</div>
                    <div>{card(reprint[0].after, 'modified', 'Reprint')}</div>
                  </div>
                )}
                {reprint.length + removed.length + added.length > 0 && <button type="button" className="btn btn-primary" onClick={() => setPrint({ mode: 'changed' })}>Print only the changes</button>}
              </div>
            )}
          </section>
        )}
        <p className="pr-note">Need more? <a href="#/studio">Open the advanced tools</a> <a href="#/explore/tools">Check files or import a campus survey</a></p>
      </div>
      {print && before && (
        <PrintWorkbench
          config={print}
          event={shown?.event ?? project.event}
          spec={print.mode === 'changed' ? after?.signs ?? before.signs : (shown ?? before).signs}
          disruption={report}
          onChangeMode={(mode) => setPrint({ mode })}
          onClose={() => setPrint(null)}
        />
      )}
    </>
  );
}
