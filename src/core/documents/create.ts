import type {
  IsoDateTime,
  ProjectDocument,
  PublishedEventDocument,
  Result,
  TeamId,
  TeamPassDocument,
  WaymarkDocument,
} from '../../contracts';
import { validateProject } from '../validation/semantics';

export function serializeDocument(document: WaymarkDocument): string {
  return `${JSON.stringify(document, null, 2)}\n`;
}

export interface Publication {
  /** What attendees receive. */
  readonly document: PublishedEventDocument;
  /** The project with its publication state updated; save this. */
  readonly project: ProjectDocument;
}

/**
 * Fails if the project has any error. The published document is built field by field
 * from the event alone, so teams, the signage plan and drafts cannot leak into it.
 */
export function publishProject(project: ProjectDocument, publishedAt: IsoDateTime): Result<Publication> {
  const errors = validateProject(project).filter((issue) => issue.severity === 'error');
  if (errors.length > 0) return { ok: false, issues: errors };

  const revision = project.publication.status === 'published' ? project.publication.revision + 1 : 1;
  return {
    ok: true,
    value: {
      document: { format: 'waymark.event', schemaVersion: 1, revision, publishedAt, event: project.event },
      project: { ...project, publication: { status: 'published', revision, publishedAt } },
    },
  };
}

/** The pass for one team, or null if the project has no such team. */
export function createTeamPass(project: ProjectDocument, teamId: TeamId): TeamPassDocument | null {
  const team = project.teams.find((candidate) => candidate.id === teamId);
  return team
    ? { format: 'waymark.team-pass', schemaVersion: 1, pass: { eventId: project.event.id, team } }
    : null;
}
