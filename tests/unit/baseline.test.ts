import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asId, type CheckpointId, type DestinationId } from '../../src/contracts';
import * as core from '../../src/core';
import { minimalProject } from '../fixtures';

function importsIn(source: string): string[] {
  const statements = /^(?:import|export)\s(?:[^;']*?\sfrom\s)?'([^']+)'|\bimport\('([^']+)'\)/gm;
  return [...source.matchAll(statements)].map((match) => (match[1] ?? match[2])!);
}

/** Imports that would break the layering in docs/ARCHITECTURE.md. */
describe('module boundaries', () => {
  const rules: readonly [folder: string, allowed: RegExp][] = [
    ['src/contracts', /^\.\//],
    ['src/core', /^(zod$|\.\/|\.\.\/(?!\.\.\/)|\.\.\/\.\.\/contracts$)/],
    ['src/services', /^(\.\/|\.\.\/(contracts|core)$)/],
  ];
  it('finds every kind of import', () => {
    const source = "import a from 'a';\nimport 'b';\nexport * from 'c';\nimport {\n  d,\n} from 'd';\nawait import('e');";
    expect(importsIn(source)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it.each(rules)('%s', (folder, allowed) => {
    const offences = readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .flatMap((file) =>
        importsIn(readFileSync(join(folder, file), 'utf8'))
          .filter((source) => !allowed.test(source))
          .map((source) => `${file}: ${source}`),
      );
    expect(offences).toEqual([]);
  });
});

/** WM-01E deletes each case as it implements the function. */
describe('unimplemented engine functions throw instead of returning a result', () => {
  const project = minimalProject();
  const built = core.buildVenueModel(project.event);
  if (!built.ok) throw new Error('fixture must be valid');
  const model = built.value;
  const signage = { compilerVersion: '1', eventId: project.event.id, faces: [], conflicts: [], unsigned: [] };

  it.each<[string, () => unknown]>([
    ['findRoute', () => core.findRoute(model, {
      origin: { kind: 'checkpoint', checkpointId: asId<CheckpointId>('cp-gate') },
      destinationId: asId<DestinationId>('registration'),
      constraints: { profile: 'standard' },
    })],
    ['compileSignage', () => core.compileSignage(model, project.plan)],
    ['checkCoverage', () => core.checkCoverage(model, signage, project.plan)],
    ['applyVenueChanges', () => core.applyVenueChanges(project.event, [])],
    ['compareSignage', () => core.compareSignage(signage, signage)],
    ['assessDisruption', () => core.assessDisruption({ model, plan: project.plan }, { model, plan: project.plan })],
  ])('%s', (_name, call) => {
    expect(call).toThrow(core.NotImplementedError);
  });
});
