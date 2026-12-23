import { readFileSync } from 'node:fs';
import type { ProjectDocument } from '../../src/contracts';
import { parseProject } from '../../src/core';

export const minimalProjectText = readFileSync(new URL('./minimal-project.json', import.meta.url), 'utf8');

/** A fresh copy each time. */
export function minimalProject(): ProjectDocument {
  const result = parseProject(minimalProjectText);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.document;
}

/** The fixture as loose JSON after an edit, for feeding malformed input to the parser. */
export function editedProjectText(edit: (project: any) => void): string {
  const project = JSON.parse(minimalProjectText);
  edit(project);
  return JSON.stringify(project);
}
