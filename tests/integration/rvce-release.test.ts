import { test, expect } from 'vitest';
import { findRoute, findAlternatives } from '../../src/core';
import type { DiagramPoint, RouteQuery } from '../../src/contracts';
import { RVCE_CONFIRMED_MODEL as model, RVCE_PUBLIC_PLACES, RVCE_OSM_GEOMETRY as g } from '../../src/attendee/rvce/rvce-osm-campus';
import { options } from '../fixtures/options';
import source from '../../examples/campus/rvce-confirmed/osm-extract.json';

const { venue, destinations, checkpoints } = model.event;

test('RVCE surveyed inventory and exclusions', () => {
  expect(venue.nodes).toHaveLength(45);
  expect(venue.edges).toHaveLength(48);
  expect(destinations).toHaveLength(23);
  expect(checkpoints).toHaveLength(6);
  expect(checkpoints.every(cp => cp.facing === null)).toBe(true);
  expect(new Set(venue.edges.map(e => e.id.split('-')[1])).size).toBe(20);
  expect(venue.edges.filter(e => e.stepFree.status === 'not-step-free')).toHaveLength(2);
  expect(venue.edges.every(e => e.stepFree.status !== 'confirmed' && e.distance === undefined && e.duration === undefined)).toBe(true);
  expect(RVCE_PUBLIC_PLACES.map(p=>p.id).sort()).toEqual(destinations.map(d=>d.nodeId).sort());
  expect(destinations.filter(d=>/library/i.test(d.name)).map(d=>d.nodeId)).toEqual(['new-library']);
  expect(venue.nodes.map(n=>n.name).join('|')).not.toMatch(/hostel|security cabin|kotak|rv university|green house|central library/i);
  expect(g.drawnByHand).toEqual(['path-08-2']);
  expect(g.buildings.every(b=>source.elements.some(e=>e.id===b.osm))).toBe(true);
});

test('RVCE all 506 ordered journeys agree with exhaustive filtered walks', { timeout: 120000 }, () => {
  let journeys=0, alternatives=0;
  for (const a of destinations) for (const b of destinations) {
    if(a.id===b.id) continue;
    const q:RouteQuery={origin:{kind:'node',nodeId:a.nodeId},destinationId:b.id,constraints:{profile:'standard'}};
    const expected=options(venue,a.nodeId,b.nodeId,'standard');
    const found=findAlternatives(model,q);
    if(found.status!=='found') throw Error(a.name+' to '+b.name);
    expect(found.routes.map(r=>({ids:r.edgeIds,nodes:r.nodeIds,cost:r.totalCost})),a.name+' to '+b.name).toEqual(expected);
    expect(found.routes[0]).toEqual(findRoute(model,q));
    expect(found.routes.every(r=>r.distance.status==='not-measured')).toBe(true);
    if(b.nodeId==='new-library') expect(found.routes.every(r=>r.edgeIds.at(-1)==='path-20-1')).toBe(true);
    expect(findAlternatives(model,{...q,constraints:{profile:'step-free'}}).status).toBe('failed');
    journeys++;
    alternatives+=found.routes.length-1;
  }
  console.log({journeys,alternatives});
  expect(journeys).toBe(506);
  expect(alternatives).toBeGreaterThan(0);
});

// Split at every polygon-boundary crossing. Test interval interiors, including segments wholly inside.
function enters(a:DiagramPoint,b:DiagramPoint,ring:readonly DiagramPoint[]) {
  const dx=b.x-a.x,dy=b.y-a.y;
  const cuts=[0,1];
  const pairs=ring.map((p,i)=>[p,ring[(i+1)%ring.length]!] as const);
  for(const [p,q] of pairs){
    const u=q.x-p.x,v=q.y-p.y,det=dx*v-dy*u;
    if(!det) continue;
    const t=((p.x-a.x)*v-(p.y-a.y)*u)/det;
    const s=((p.x-a.x)*dy-(p.y-a.y)*dx)/det;
    if(t>0&&t<1&&s>=0&&s<=1) cuts.push(t);
  }
  cuts.sort((m,n)=>m-n);
  return cuts.slice(1).some((end,i)=>{
    if(end-cuts[i]!<1e-8) return false;
    const t=(end+cuts[i]!)/2,x=a.x+t*dx,y=a.y+t*dy;
    return pairs.filter(([p,q])=>(p.y>y)!==(q.y>y)&&x<p.x+(q.x-p.x)*(y-p.y)/(q.y-p.y)).length%2===1;
  });
}
test('course interiors never enter building polygons except the entrance gate',()=>{
  const hits=new Set<string>();
  for(const e of venue.edges){
    expect(e.bends??[]).toEqual(g.courses[e.id]??[]);
    const points=[model.nodes.get(e.from)!.position,...(e.bends??[]),model.nodes.get(e.to)!.position];
    for(const b of g.buildings) if(points.slice(1).some((p,i)=>enters(points[i]!,p,b.outline))) hits.add(e.id+' '+b.osm);
  }
  console.log('Footprint intersections', [...hits]);
  expect([...hits].filter(x=>!x.startsWith('path-01-1 '))).toEqual([]);
});
