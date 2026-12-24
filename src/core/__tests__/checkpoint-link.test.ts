import { expect, it } from 'vitest';
import { asId, type CheckpointId, type EventId } from '../../contracts';
import { checkpointLink } from '../index';

it('a printed link keeps nothing from the address bar but the app address', () => {
  const link = checkpointLink('https://example.test/app/?debug=1#/studio', asId<EventId>('e'), asId<CheckpointId>('c'));
  expect(link).toBe('https://example.test/app/#/go/e/at/c');
});
