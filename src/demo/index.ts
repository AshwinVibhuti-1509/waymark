/**
 * The bundled demonstration project. `text` is a waymark.project document and goes
 * through parseProject like any imported file, so it gets no special treatment.
 */
export type DemoProject =
  | { readonly status: 'available'; readonly text: string }
  | { readonly status: 'not-available' };

/* WM-01D: import the dataset with `import text from './event.json?raw'`. */
export const demoProject: DemoProject = { status: 'not-available' };
