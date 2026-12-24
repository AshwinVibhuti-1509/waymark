import type { RouteProfile, Venue } from '../../src/contracts';
import { paths } from '../fixtures/oracle';

type Walk = { ids: string[]; nodes: string[]; cost: number };

// Exhaustive enumeration over the input rows, including losing paths. No planner or shared search.
export function options(venue: Venue, from: string, to: string, profile: RouteProfile) {
  const costs = new Map<string, number>(venue.edges.map(e => [e.id,e.cost]));
  const sum = (ids:string[]) => ids.reduce((v,id)=>v+costs.get(id)!,0);
  const pending: Walk[] = [{ids:[], nodes:[from],cost:0}];
  const all: Walk[] = [];
  while (pending.length) {
    const walk = pending.pop()!;
    const here = walk.nodes.at(-1);
    if (here===to) { all.push(walk); continue; }
    for (const e of venue.edges) {
      if (e.availability.status!=='open'||(profile==='step-free'&&e.stepFree.status!=='confirmed')) continue;
      const next=e.from===here?e.to:e.direction==='both'&&e.to===here?e.from:null;
      if (next && !walk.nodes.includes(next)) pending.push({
        nodes:[...walk.nodes,next], ids:[...walk.ids,e.id], cost:walk.cost+e.cost,
      });
    }
  }
  all.sort((a,b)=>a.cost-b.cost||a.ids.length-b.ids.length||(a.ids.join('/')<b.ids.join('/')?-1:1));
  const best = all[0];
  const result: Walk[] = [];
  if (!best) return result;
  for (const w of all) {
    if (2*w.cost>3*best.cost || result.length===3) break;
    if (result.some(r=>10*sum(r.ids.filter(id=>w.ids.includes(id)))>7*r.cost)) continue;
    // Split stretches on shared edges, pricing each independently with the WM-01Q oracle.
    const boundaries=[-1,...w.ids.flatMap((id,i)=>best.ids.includes(id)?[i]:[]),w.ids.length];
    if (boundaries.slice(1).some((end,i)=>{
      const start=boundaries[i]!+1;
      return end>start && 2*sum(w.ids.slice(start,end))>
        3*paths(venue,w.nodes[start]!,w.nodes[end]!,profile)[0]!.totalCost;
    })) continue;
    result.push(w);
  }
  return result;
}
