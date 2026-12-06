import {startingLocation} from './route-start.js';
const point=place=>place.coordinates?(`${place.coordinates.lat},${place.coordinates.lng}`):`${place.name}, ${place.address||''}`;
export function routeLegs(plan) {
  const stops=(plan?.stops||[]).filter(stop=>stop.item);
  return stops.map((stop,index)=>({stop,from:index?stops[index-1]:null,label:index?`${stops[index-1].item.name} → ${stop.item.name}`:`Your starting point → ${stop.item.name}`}));
}
// Open one leg at a time so transit never depends on multi-stop routing.
export function routeLink(leg,mode='',startingPoint='') {
  if(!leg?.stop?.item)return null;
  const url=new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api','1');url.searchParams.set('destination',point(leg.stop.item));
  if(leg.from)url.searchParams.set('origin',point(leg.from.item));
  else {const origin=startingLocation(startingPoint);if(origin)url.searchParams.set('origin',origin.coordinates?`${origin.coordinates.lat},${origin.coordinates.lng}`:origin.address);}
  if(['walking','driving','transit'].includes(mode))url.searchParams.set('travelmode',mode);
  return url.href;
}

// A single external handoff lets Maps calculate the complete sequence. Unfilled
// slots are deliberately omitted; callers disclose that rather than implying
// every requested visit has a selected destination.
export function fullRouteLink(plan,mode='',startingPoint='') {
  const stops=(plan?.stops||[]).filter(stop=>stop?.item);
  if(!stops.length)return null;
  const url=new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api','1');
  const origin=startingLocation(startingPoint);
  if(origin)url.searchParams.set('origin',origin.coordinates?`${origin.coordinates.lat},${origin.coordinates.lng}`:origin.address);
  url.searchParams.set('destination',point(stops.at(-1).item));
  const waypoints=stops.slice(0,-1).map(stop=>point(stop.item));
  if(waypoints.length)url.searchParams.set('waypoints',waypoints.join('|'));
  if(['walking','driving','transit'].includes(mode))url.searchParams.set('travelmode',mode);
  return url.href;
}
