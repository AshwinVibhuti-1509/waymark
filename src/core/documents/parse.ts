import type { z } from 'zod';
import {
  LIMITS,
  type DocumentFormat,
  type GeographyDocument,
  type ParseResult,
  type ProjectDocument,
  type PublishedEventDocument,
  type TeamPassDocument,
  type ValidationCode,
  type ValidationIssue,
  type WaymarkDocument,
} from '../../contracts';
import { geographySchema, projectSchema, publishedEventSchema, shapeIssues, teamPassSchema } from '../validation/schema';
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

/** References to the event are checked by `buildGeoModel`, which has the event at hand. */
export function parseGeography(text: string): ParseResult<GeographyDocument> {
  return parse(text, 'waymark.geography', geographySchema, () => []);
}

function parse<D extends WaymarkDocument>(
  text: string,
  format: DocumentFormat,
  schema: z.ZodType<D>,
  validate: (document: D) => readonly ValidationIssue[],
): ParseResult<D> {
  if (exceedsUtf8(text, LIMITS.documentBytes)) return failure('too-large', [], 'The file is larger than 2 MB.');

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

/** Whether the text takes more than `limit` bytes as UTF-8. Core has no TextEncoder. */
function exceedsUtf8(text: string, limit: number): boolean {
  if (text.length > limit) return true;
  if (text.length * 3 <= limit) return false;
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes > limit;
}

function failure(code: ValidationCode, path: readonly string[], message: string) {
  return { ok: false, issues: [{ code, severity: 'error', path, message }] } as const;
}
