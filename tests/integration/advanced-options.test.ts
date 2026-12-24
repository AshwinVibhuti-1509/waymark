import { expect, test } from 'vitest';
import { findAlternatives, findRoute } from '../../src/core';
import type { RouteProfile } from '../../src/contracts';
import { campus, header, lane, query } from '../fixtures/bay';
import { options } from '../fixtures/options';

for (const profile of ['standard','step-free'] satisfies RouteProfile[]) {
  test('all simple paths, policy filters and input permutations / '+profile,()=>{
    let multiple=0, empty=0;
    for (let seed=0; seed<36; seed++) {
      const pairs=['ab','bc','ad','dc','ag','gc','be','ef','fc','dg','gb','df','ae'];
      const rows=pairs.map((pair,i)=>{
        const k=(seed*37+i*17+seed*i)%101;
        return lane(pair, 5+k%6, k%3?'both':'forward','survey', k%11?'open':'closed', k%5!==0);
      });
      const {event,model}=campus([header,...rows].join('\n'));
      const shuffled=campus([header,...rows.reverse()].join('\n')).model;
      for (const [s,t] of [['a','c'],['c','a'],['f','a'],['e','d']] as const) {
        const q=query(s,t,profile);
        const expected=options(event.venue,s,t,profile);
        const actual=findAlternatives(model,q);
        expect(actual).toEqual(findAlternatives(shuffled,q));
        if (!expected.length) {
          empty++;
          expect(actual.status).toBe('failed');
          expect(findRoute(model,q).status).toBe('failed');
          continue;
        }
        if (expected.length>1) multiple++;
        if (actual.status!=='found') throw Error('lost path '+seed);
        expect(actual.complete).toBe(true);
        expect(actual.routes[0]).toEqual(findRoute(model,q));
        expect(actual.routes.map(r=>({ids:r.edgeIds,nodes:r.nodeIds,cost:r.totalCost})),
          seed+' '+s+t).toEqual(expected);
      }
    }
    expect(multiple).toBeGreaterThan(10);
    expect(empty).toBeGreaterThan(0);
  });
}
