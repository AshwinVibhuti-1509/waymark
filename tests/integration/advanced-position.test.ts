import {expect, test} from 'vitest';
import { asId, type EdgeId, type RouteProgress } from '../../src/contracts';
import { buildGeoModel, checkpointLink, findRoute, findRouteFrom, guidance, importCampus, matchPosition,
  parseGeography, parsePublishedEvent, pointOnMap, projectionAt, readCheckpointLink, serializeDocument,
  startOptions, startProgress, updateProgress } from '../../src/core';
import { campus, connections, details, header, lane, located, node, places, point, query } from '../fixtures/bay';

const fix=(x:number,y:number,accuracy=6,takenAt=100000)=>({position:point(x,y),accuracy,takenAt});
function trip() {
  const data=located();
  const route=findRoute(data.model,query());
  if(route.status!=='found') throw Error('missing route');
  const step=(p:RouteProgress,x:number,y:number,t:number,a=6)=>updateProgress(data.geo,route,p,
    {kind:'position',fix:fix(x,y,a,t),now:t});
  return {...data,route,step};
}

test('spherical destinations and date line crossing',()=>{
  const projection=projectionAt(point(0,0));
  for(const x of [-1400,0,1700]) for(const y of [-1900,0,2400]) {
    const local=projection.toLocal(point(x,y));
    expect(local.east).toBeCloseTo(x,2);
    expect(local.north).toBeCloseTo(y,2);
    expect(projection.toGeo({east:x,north:y}).longitude).toBeCloseTo(point(x,y).longitude,6);
  }
  const p=projectionAt({latitude:60,longitude:179.999});
  expect(p.toLocal({latitude:60,longitude:-179.999}).east).toBeCloseTo(111.195,2);
  expect(p.toGeo({east:111.195,north:0}).longitude).toBeCloseTo(-179.999,6);
});

test('bounded synthetic noise never snaps to a different parallel path',()=>{
  const {geo,model}=located();
  for(const y of [0,24]) for(const x of [25,50,75]) for(const a of [5,9,14,25]) {
    for(let i=0;i<16;i++) {
      const angle=i*Math.PI/8;
      const m=matchPosition(geo,fix(x+a*Math.cos(angle),y+a*Math.sin(angle),a),100000);
      if(m.status==='rejected') expect(m.reason.code).toBe('ambiguous');
      else {
        const drawn=pointOnMap(model,m.place);
        expect(Math.abs(drawn.y-(200-y))).toBeLessThan(0.01);
        // A common junction need only be within reach of the reading, not the true point.
        if (m.place.kind==='node') {
          expect(['a','b']).toContain(m.place.nodeId);
          expect(Math.hypot(drawn.x-200-x-a*Math.cos(angle),drawn.y-200+y+a*Math.sin(angle)))
            .toBeLessThanOrEqual(a+5);
        } else {
          expect(m.place.edgeId).toBe(y===0?'ab':'ef');
          expect(Math.abs(drawn.x-(200+x))).toBeLessThan(a+0.01);
        }
      }
    }
  }
});

for(const [reading,code] of [
  [fix(50,12,14),'ambiguous'],[fix(50,0,31),'inaccurate'],[fix(50,0,5,84999),'stale'],
  [fix(50,0,5,110000),'invalid'],[fix(50,-60),'off-network'],[fix(NaN,0),'invalid'],
] as const) test('reject '+code+' '+reading.takenAt,()=>{
  expect(matchPosition(located().geo,reading,100000)).toMatchObject({status:'rejected',reason:{code}});
});

test('one-way midpoint cannot reverse, closed and unknown paths cannot supply a lead',()=>{
  const {model}=campus(connections.replace('110,,open,,confirmed,survey','110,,open,,,'));
  const start=(id:string)=>({kind:'edge' as const,edgeId:asId<EdgeId>(id),fraction:0.1});
  const q=query('b','a');
  expect(findRouteFrom(model,start('ab'),q.destinationId,q.constraints)).toMatchObject({lead:{toNodeId:'b'}});
  expect(findRouteFrom(model,start('gc'),q.destinationId,q.constraints)).toMatchObject({status:'failed'});
  expect(findRouteFrom(model,start('ad'),q.destinationId,{profile:'step-free'})).toMatchObject({status:'failed'});
});

test('progress, delayed reading, uncertainty, conservative arrival and terminal state',()=>{
  const {model,route,step}=trip();
  expect(route.edgeIds).toEqual(['ab','bc']);
  const p=step(startProgress(),40,3,100);
  const g=guidance(model,route,p);
  expect(g.distanceToNext).toBeCloseTo(60,2);
  expect(g.remaining).toMatchObject({status:'measured',value:expect.closeTo(160,2)});
  expect(step(p,10,0,99)).toEqual(p);
  expect(step(p,100,100,101,40)).toMatchObject({status:'uncertain',fraction:p.fraction});
  const near=step(p,100,85,102,8);
  expect(near.status).toBe('arriving');
  expect(guidance(model,route,near).distanceToNext).toBeCloseTo(15,2);
  const done=step(near,100,90,103,8);
  expect(done.status).toBe('arrived');
  expect(guidance(model,route,done).remaining).toEqual({status:'measured',value:0});
  expect(step(done,0,0,104)).toEqual(done);
});

test('three separate far fixes required, recovery resets the counter',()=>{
  const {step}=trip();
  const first=step(startProgress(),50,-40,1);
  expect(first.status).toBe('uncertain');
  expect(step(first,50,-40,1)).toEqual(first);
  const second=step(first,50,-40,2);
  expect(second.status).toBe('uncertain');
  expect(step(second,50,-40,3).status).toBe('off-route');
  expect(step(step(second,50,0,3),50,-40,4).deviations).toBe(1);
});

test('manual and parsed checkpoint confirmation without geography',()=>{
  const {model,route}=trip();
  const cp=model.checkpoints.get([...model.checkpoints.keys()].find(k=>k==='at-b')!)!;
  const link=readCheckpointLink(checkpointLink('https://qa.invalid/',details.id,cp.id));
  expect(link?.eventId).toBe(details.id);
  const confirmed=model.checkpoints.get(link!.checkpointId)!;
  expect(startOptions(model,[confirmed.nodeId])[0]?.nodeId).toBe('b');
  const tap=(id:string)=>updateProgress(null,route,startProgress(),{kind:'confirmed-at',nodeId:node(id)});
  expect(tap(confirmed.nodeId)).toMatchObject({leg:1,status:'on-route'});
  expect(tap('d')).toMatchObject({status:'off-route',offRouteNodeId:'d'});
  expect(tap('c').status).toBe('arrived');
});

test('whitespace survey evidence cannot create a shortcut, missing coordinate evidence disables GPS',()=>{
  const {model,omitted,geography}=located();
  expect(omitted).toContainEqual({table:'connections',id:'ag',reason:'not-verified'});
  expect(findRoute(model,query('a','g')).status).toBe('failed');
  expect(buildGeoModel(model,{...geography,nodes:geography.nodes.map(n=>n.nodeId==='c'?
    {...n,verification:{status:'unverified'}}:n)}).ok).toBe(false);
});

for(const [name,row] of [['dangling',lane('az')],['duplicate',lane('ab')],['bad direction',lane('af',90,'back')],
  ['missing evidence',lane('af').replace('confirmed,survey','confirmed,')],['negative measured',lane('af',-12)]] as const)
  test('reject campus row '+name,()=>{
    expect(importCampus({places,connections:[header,lane('ab'),row].join('\n')},details).ok).toBe(false);
  });

test('matching and progress do not mutate public exports, schemas reject movement data',()=>{
  const {event,geography,step,geo}=trip();
  const doc={format:'waymark.event' as const,schemaVersion:1 as const,event,publishedAt:event.startsAt,revision:1};
  const before=[serializeDocument(doc),serializeDocument(geography)];
  expect(parsePublishedEvent(before[0]!).ok).toBe(true);
  expect(parseGeography(before[1]!).ok).toBe(true);
  const reading=fix(47.314,1.235);
  expect(matchPosition(geo,reading,100000).status).toBe('matched');
  const progress=step(startProgress(),47.314,1.235,100000);
  expect([serializeDocument(doc),serializeDocument(geography)]).toEqual(before);
  expect(parsePublishedEvent(JSON.stringify({...doc,event:{...event,progress}})).ok).toBe(false);
  expect(parseGeography(JSON.stringify({...geography,history:[reading]})).ok).toBe(false);
});

test('negative estimate must not create a false cheapest connection',()=>{
  const shortcut=lane('ac').replace('100,,open',',-12,open');
  const rows=[connections,shortcut].join('\n');
  const data=importCampus({places,connections:rows},details);
  if(data.ok) {
    const result=findRoute(campus(rows).model,query());
    throw Error('Accepted -12 m, route '+JSON.stringify(result.status==='found'?
      [result.edgeIds,result.totalCost]:result.status));
  }
  expect(data.issues.some(issue=>issue.severity==='error')).toBe(true);
});

test('rejected reading neither increments nor replaces the last reliable evidence',()=>{
  const {step}=trip();
  const two=step(step(startProgress(),50,-40,1),50,-40,2);
  const gap=step(two,50,0,3,80);
  expect(gap.reason).toBe('inaccurate');
  expect(gap.deviations).toBe(2);
  expect(step(gap,50,-40,4).status).toBe('off-route');
  expect(step(step(gap,50,0,4),50,-40,5).status).toBe('uncertain');
});

test('no GPS arrival is possible outside 20 metres even with favorable error',()=>{
  const {step}=trip();
  for (const a of [5,8,14,19,25]) for(const distance of [20.2,23,28,35]) {
    expect(step(startProgress(),100,100-distance+a,123,a).status).not.toBe('arrived');
  }
});

test('a reverse walk on the longer alternative measures remaining distance in walking order',()=>{
  const {model,geo}=located();
  const reverse=findRoute(model,query('c','a'));
  if(reverse.status!=='found') throw Error('no reverse route');
  expect(reverse.edgeIds).toEqual(['dc','ad']);
  const progress=updateProgress(geo,reverse,startProgress(),{
    kind:'position',fix:fix(75,100),now:100000,
  });
  expect(progress.fraction).toBeCloseTo(0.25,4);
  expect(guidance(model,reverse,progress).remaining).toMatchObject({
    status:'measured',value:expect.closeTo(192.5,2),
  });
});

test('unmeasured estimates guide selection without claiming metres',()=>{
  const data=campus([header,lane('ab').replace('100,,open',',115,open'),lane('bc')].join('\n'));
  const route=findRoute(data.model,query());
  if(route.status!=='found') throw Error('no estimated route');
  expect(route.totalCost).toBe(215);
  expect(guidance(data.model,route,startProgress())).toMatchObject({
    distanceToNext:null, remaining:{status:'not-measured',unmeasuredEdgeIds:['ab']},
  });
});

test('a visitor restriction excludes all incident connections',()=>{
  const result=importCampus({places:places.replace('Door,Pier,yes','Door,Pier,no'),connections},details);
  if(!result.ok) throw Error(JSON.stringify(result.issues));
  expect(result.event.venue.nodes.some(n=>n.id==='b')).toBe(false);
  expect(result.event.venue.edges.some(e=>e.from==='b'||e.to==='b')).toBe(false);
  expect(result.event.checkpoints.some(c=>c.nodeId==='b')).toBe(false);
  expect(result.omitted.filter(r=>r.reason==='place-omitted').map(r=>r.id).sort()).toEqual(['ab','bc']);
});
