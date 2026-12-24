import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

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
