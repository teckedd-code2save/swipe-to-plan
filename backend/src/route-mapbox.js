import { RouteActionError, navigationUrl } from './route-contract.js';
import { routeMeasurement, validRouteGeometry, coordinatePair } from '../../shared/route-provider.js';

const DIRECTIONS_URL='https://api.mapbox.com/directions/v5/mapbox/';
const MAX_BODY_BYTES=1024*1024;
const MAX_STOPS=3;
const SNAP_RADIUS_METERS=1000;
// No credentials, provider response text, road names or instructions leave this adapter.
async function readPayload(response,signal){
  try {
    const length=response.headers?.get?.('content-length');
    if(length!==null&&length!==undefined&&Number(length)>MAX_BODY_BYTES)throw Error('body bound');
    if(response.body?.getReader){
      const reader=response.body.getReader();const chunks=[];let total=0;
      const cancel=()=>{reader.cancel().catch(()=>{});};signal.addEventListener('abort',cancel,{once:true});
      try{
        while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
          if(total>MAX_BODY_BYTES){await reader.cancel();throw Error('body bound');}chunks.push(value);}
      }finally{signal.removeEventListener('abort',cancel);reader.releaseLock();}
      const body=new Uint8Array(total);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
      return JSON.parse(new TextDecoder().decode(body));
    }
    return await response.json();
  } catch {throw new RouteActionError(signal.aborted?'routes_timeout':'routes_bad_response');}
}
const radians=value=>value*Math.PI/180;
function distanceToSegmentMeters(point,start,end){
  const lat0=radians(point[1]);
  const scaleX=Math.cos(lat0)*111320,scaleY=110574;
  const p=[point[0]*scaleX,point[1]*scaleY],a=[start[0]*scaleX,start[1]*scaleY],b=[end[0]*scaleX,end[1]*scaleY];
  const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
  const t=length?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length)):0;
  return Math.hypot(p[0]-(a[0]+t*dx),p[1]-(a[1]+t*dy));
}
function orderedGeometryCoversStops(geometry,points){
  const coords=geometry?.coordinates;
  if(geometry?.type!=='LineString'||!Array.isArray(coords)||coords.length<2||coords.length>5000||!coords.every(coordinatePair))return false;
  let progress=-1;
  for(const point of points){
    const target=[point.coordinates.lng,point.coordinates.lat];let match=null;
    for(let index=Math.max(0,Math.floor(progress));index<coords.length-1;index++){
      const start=coords[index],end=coords[index+1],lat0=radians(target[1]);
      const scaleX=Math.cos(lat0)*111320,scaleY=110574;
      const p=[target[0]*scaleX,target[1]*scaleY],a=[start[0]*scaleX,start[1]*scaleY],b=[end[0]*scaleX,end[1]*scaleY];
      const dx=b[0]-a[0],dy=b[1]-a[1],length=dx*dx+dy*dy;
      const t=length?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length)):0;
      const distance=distanceToSegmentMeters(target,start,end),candidate=index+t;
      if(distance<=SNAP_RADIUS_METERS+1&&candidate>progress+0.000001){match=candidate;break;}
    }
    if(match===null)return false;
    progress=match;
  }
  return true;
}
function closeEnough(a,b){return Math.abs(a-b)<=Math.max(1,Math.abs(a)*0.001);}
export function createMapboxRouteAdapter({token,fetchImpl=globalThis.fetch,now=Date.now,timeoutMs=12000}={}){
  function validate(brief){
    if(!['DRIVE','WALK'].includes(brief.mode))throw new RouteActionError('routes_unsupported_mode');
    if(!brief.origin.coordinates||brief.stops.some(stop=>!stop.coordinates))throw new RouteActionError('routes_coordinates_required');
    if(brief.stops.length<1||brief.stops.length>MAX_STOPS)throw new RouteActionError('routes_bad_response');
    if(brief.departureAt)throw new RouteActionError('routes_departure_unsupported');
  }
  return {validate,async estimate(brief){
    validate(brief);
    const profile=brief.mode==='DRIVE'?'driving-traffic':'walking';
    const points=[brief.origin,...brief.stops];
    const coords=points.map(point=>`${point.coordinates.lng},${point.coordinates.lat}`).join(';');
    const url=new URL(`${DIRECTIONS_URL}${profile}/${coords}`);
    for(const [name,value] of Object.entries({access_token:token,alternatives:'false',steps:'false',geometries:'geojson',overview:'full',radiuses:points.map(()=>String(SNAP_RADIUS_METERS)).join(';')}))url.searchParams.set(name,value);
    const controller=new AbortController();let timer;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new RouteActionError('routes_timeout'));},timeoutMs);});
    let payload,providerResponse;
    try{
      payload=await Promise.race([timeout,(async()=>{
        let response;
        try{response=await fetchImpl(url.toString(),{method:'GET',redirect:'error',signal:controller.signal,headers:{Accept:'application/json'}});}
        catch{throw new RouteActionError(controller.signal.aborted?'routes_timeout':'routes_unreachable');}
        providerResponse=response;
        if(controller.signal.aborted){
          try{response?.body?.cancel()?.catch(()=>{});}catch{/* A late transport must not retain a body. */}
          throw new RouteActionError('routes_timeout');
        }
        if(response?.status===429)throw new RouteActionError('routes_rate_limited');
        if(!response?.ok)throw new RouteActionError('routes_provider_error');
        return readPayload(response,controller.signal);
      })()]);
    }finally{
      clearTimeout(timer);controller.abort();
      try{providerResponse?.body?.cancel()?.catch(()=>{});}catch{/* Consumed/locked native bodies are closed by abort. */}
    }
    if(payload?.code==='NoRoute'||payload?.code==='NoSegment')throw new RouteActionError('route_not_found');
    if(payload?.code!=='Ok'||!Array.isArray(payload.routes))throw new RouteActionError('routes_bad_response');
    if(payload.routes.length===0)throw new RouteActionError('route_not_found');
    const route=payload.routes[0],legs=route?.legs;
    if(payload.routes.length!==1||!routeMeasurement(route?.distance)||!routeMeasurement(route?.duration)||
       !Array.isArray(legs)||legs.length!==brief.stops.length||!legs.every(leg=>routeMeasurement(leg?.distance)&&routeMeasurement(leg?.duration))||
       !validRouteGeometry(route.geometry,brief.origin.coordinates,brief.stops.at(-1).coordinates)||
       !orderedGeometryCoversStops(route.geometry,points)||!closeEnough(route.distance,legs.reduce((sum,leg)=>sum+leg.distance,0))||
       !closeEnough(route.duration,legs.reduce((sum,leg)=>sum+leg.duration,0)))throw new RouteActionError('routes_bad_response');
    const measuredAt=new Date(now()).toISOString();
    const routeLegs=legs.map((leg,index)=>({from:points[index],to:points[index+1],source:'mapbox',measuredAt,mode:brief.mode,departureAt:null,distanceMeters:leg.distance,durationSeconds:leg.duration}));
    return {
      source:'mapbox',measuredAt,mode:brief.mode,
      ...(brief.requestId!==undefined?{requestId:brief.requestId}:{}),
      ...(brief.itineraryRevision!==undefined?{itineraryRevision:brief.itineraryRevision}:{}),
      selectedStops:brief.stops,distanceMeters:route.distance,durationSeconds:route.duration,
      legs:routeLegs,
      geometry:{type:'LineString',coordinates:route.geometry.coordinates.map(point=>[point[0],point[1]])},
      scheduleFeasibility:'not_evaluated',includesVisitDurations:false,includesPlanningBuffers:false,
      trafficAware:brief.mode==='DRIVE',trafficBasis:brief.mode==='DRIVE'?'live_and_typical_where_available':'not_applicable',
      navigationUrl:navigationUrl(brief),
      warning:'Travel estimate only. Traffic availability varies by road and time. Not a guaranteed arrival or outing feasibility check.',
    };
  }};
}
