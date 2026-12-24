import { expect, it } from 'vitest';
import { LIMITS } from '../../contracts';
import { parseProject } from '../index';

// Each entry: a character and its size in UTF-8. Found by Codex (WM-01Q, finding Q2).
it.each([['a', 1], ['é', 2], ['अ', 3], ['🧭', 4]] as const)('counts bytes, not characters: %s', (character, size) => {
  const count = Math.floor(LIMITS.documentBytes / size);
  const code = (text: string) => parseProject(text).issues[0]!.code;
  expect(code(character.repeat(count))).toBe('malformed-json');
  expect(code(character.repeat(count + 1))).toBe('too-large');
});
