import type { WaymarkDataService } from '../contracts';
import { NotImplementedError } from '../core';

/** The data service for this deployment. The interface obtains storage only from here. */
export function createDataService(): WaymarkDataService {
  throw new NotImplementedError('Browser-local storage', 'WM-01E');
}
