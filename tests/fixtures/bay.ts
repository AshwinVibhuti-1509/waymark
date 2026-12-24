import { asId, type EventId, type NodeId, type DestinationId, type RouteProfile, type RouteQuery } from '../../src/contracts';
import { buildGeoModel, buildVenueModel, importCampus, type CampusDetails } from '../../src/core';

export const details: CampusDetails = {
  id: asId<EventId>('qa-bay'), name: 'QA Bay', timeZone: 'UTC',
  startsAt: '2027-01-01T09:00:00Z', endsAt: '2027-01-01T18:00:00Z',
  origin: { kind: 'demonstration', notice: 'Fictional navigation test.' },
};

// Inverse great-circle destination from the equator. No production projection in the fixture.
export function point(x: number, y: number) {
  const angle = Math.hypot(x, y) / 6371000;
  const bearing = Math.atan2(x, y);
  return {
    latitude: Math.asin(Math.sin(angle) * Math.cos(bearing)) * 180 / Math.PI,
    longitude: -145 + Math.atan2(Math.sin(bearing) * Math.sin(angle), Math.cos(angle)) * 180 / Math.PI,
  };
}
const xy = [[0,0],[100,0],[100,100],[0,100],[0,24],[100,24],[50,50]];
export const places = ['id,kind,name,building,visitor_access,category,map_x,map_y,latitude,longitude,accuracy_m,coordinates_basis,landmark,qr,qr_facing,notes',
  ...xy.map(([x=0,y=0],i) => {
    const p = point(x,y);
    return ['abcdefg'[i],'entrance','Door', ['Gate','Pier','Coral Hall','Shell','East','West','Pool'][i],
      'yes','other',200+x,200-y,p.latitude.toFixed(9),p.longitude.toFixed(9),2,'fixture','','yes',0,''].join(',');
  })].join('\n');
export const header = 'id,from,to,kind,direction,verified_basis,distance_m,rough_length_m,status,status_reason,step_free,step_free_basis,bends,notes';
export function lane(pair: string, cost=100, direction='both', basis='survey', status='open', accessible=true) {
  return [pair,pair[0],pair[1],'outdoor-path',direction,basis,cost,'',status,status==='closed'?'works':'',
    accessible?'confirmed':'',accessible?'survey':'','',''].join(',');
}
export const connections = [header,lane('ab',100,'forward'),lane('bc'),lane('ad',110),lane('dc',110),
  lane('ef'),lane('ag',80,'both','   '),lane('gc',80,'both','survey','closed')].join('\n');
export function campus(rows=connections) {
  const imported = importCampus({ places, connections: rows }, details);
  if (!imported.ok || !imported.geography) throw Error(JSON.stringify(imported));
  const built = buildVenueModel(imported.event);
  if (!built.ok) throw Error(JSON.stringify(built.issues));
  return { ...imported, geography: imported.geography, model: built.value };
}
export function located() {
  const data = campus();
  const geo = buildGeoModel(data.model, data.geography);
  if (!geo.ok) throw Error(JSON.stringify(geo.issues));
  return { ...data, geo: geo.value };
}
export const node = (id:string) => asId<NodeId>(id);
export function query(from='a', to='c', profile: RouteProfile='standard'): RouteQuery {
  return {origin:{kind:'node',nodeId:node(from)}, destinationId:asId<DestinationId>('to-'+to),constraints:{profile}};
}
