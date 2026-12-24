import raw from './quartz.json' with { type: 'json' };
export function largeDocument() {
  const p = structuredClone(raw);
  for (let i = 0; i < 700; i++)
    p.event.venue.edges.push({
      ...p.event.venue.edges[0]!,
      id: 'extra-' + i,
      stepFree: { status: 'confirmed', basis: '界'.repeat(990) },
    });
  return JSON.stringify(p);
}
