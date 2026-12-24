import type { EventConfig, ProjectDocument, ValidationIssue } from '../../contracts';
import { eventSchema, projectSchema, shapeIssues } from './schema';
import { checkEvent, checkProject } from './semantics';

/*
 * Values edited in memory can hold what the types cannot rule out, such as a cost of
 * NaN, so these check the shape as well as the consistency.
 */

export function validateEvent(event: EventConfig): readonly ValidationIssue[] {
  const malformed = shapeIssues(eventSchema, event, ['event']);
  return malformed.length > 0 ? malformed : checkEvent(event);
}

export function validateProject(project: ProjectDocument): readonly ValidationIssue[] {
  const malformed = shapeIssues(projectSchema, project);
  return malformed.length > 0 ? malformed : checkProject(project);
}
