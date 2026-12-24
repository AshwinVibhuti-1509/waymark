import type { WaymarkDataService } from '../contracts';
import { createLocalDataService } from './local';

/** The data service for this deployment. The interface obtains storage only from here. */
export function createDataService(): WaymarkDataService {
  return createLocalDataService({
    storage: () => window.localStorage,
    fetch: (url) => window.fetch(url),
    now: () => new Date(),
    eventsUrl: `${import.meta.env.BASE_URL}events/`,
  });
}
