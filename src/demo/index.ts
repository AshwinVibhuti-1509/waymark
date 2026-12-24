/**
 * The bundled demonstration project. `text` is a waymark.project document and goes
 * through parseProject like any imported file, so it gets no special treatment.
 */
export type DemoProject =
  | { readonly status: 'available'; readonly text: string }
  | { readonly status: 'not-available' };

import text from './waymark-demo-project.json?raw';

export const demoProject: DemoProject = { status: 'available', text };
