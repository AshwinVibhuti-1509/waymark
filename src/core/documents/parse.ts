import type { z } from 'zod';
import {
  LIMITS,
  type DocumentFormat,
  type ParseResult,
  type ProjectDocument,
  type PublishedEventDocument,
  type TeamPassDocument,
  type ValidationCode,
  type ValidationIssue,
  type WaymarkDocument,
} from '../../contracts';
import { projectSchema, publishedEventSchema, shapeIssues, teamPassSchema } from '../validation/schema';
import { checkEvent, checkProject, checkTeamPass } from '../validation/semantics';

/** The only ways to turn outside text into a document. */
export function parseProject(text: string): ParseResult<ProjectDocument> {
  return parse(text, 'waymark.project', projectSchema, checkProject);
}

export function parsePublishedEvent(text: string): ParseResult<PublishedEventDocument> {
  return parse(text, 'waymark.event', publishedEventSchema, (document) => checkEvent(document.event));
}

export function parseTeamPass(text: string): ParseResult<TeamPassDocument> {
  return parse(text, 'waymark.team-pass', teamPassSchema, checkTeamPass);
}

function parse<D extends WaymarkDocument>(
  text: string,
  format: DocumentFormat,
  schema: z.ZodType<D>,
  validate: (document: D) => readonly ValidationIssue[],
): ParseResult<D> {
  if (text.length > LIMITS.documentBytes) return failure('too-large', [], 'The file is larger than 2 MB.');

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return failure('malformed-json', [], 'The file is not valid JSON.');
  }
  if (typeof data !== 'object' || data === null || !('format' in data) || data.format !== format) {
    return failure('wrong-format', ['format'], `This is not a ${format} file.`);
  }
  if (!('schemaVersion' in data) || data.schemaVersion !== 1) {
    return failure('unsupported-version', ['schemaVersion'], 'This file was made by an unsupported version of WAYMARK.');
  }

  const malformed = shapeIssues(schema, data);
  if (malformed.length > 0) return { ok: false, issues: malformed };
  const document = data as D;
  return { ok: true, document, issues: validate(document) };
}

function failure(code: ValidationCode, path: readonly string[], message: string) {
  return { ok: false, issues: [{ code, severity: 'error', path, message }] } as const;
}
