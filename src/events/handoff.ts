/**
 * What the Tasks screen tells the event guide to open with. Kept in memory only: checkpoint
 * addresses are printed on posters, so they must not gain a second form.
 */
export interface GuideRequest {
  readonly destinationId?: string;
  readonly tab?: 'route' | 'team';
}

let request: GuideRequest = {};

export function askGuide(next: GuideRequest): void {
  request = next;
}

export function guideRequest(): GuideRequest {
  return request;
}

export function clearGuideRequest(): void {
  request = {};
}
