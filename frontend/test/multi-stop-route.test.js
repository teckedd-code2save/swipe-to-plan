import test from 'node:test';
import assert from 'node:assert/strict';
import {routeLegEstimateRequest,validRouteEstimate} from '../src/route-estimates.js';
import {journeyPoints,journeyRouteGeometry} from '../src/journey-map.js';

const origin={kind:'current',label:'Current location',coordinates:{lat:0,lng:0}};
const stops=[
  {id:'visit-1',item:{id:'item-a',entityId:'venue-a',name:'Cafe',coordinates:{lat:0.01,lng:0.01}}},
  {id:'visit-2',item:{id:'item-b',entityId:'venue-b',name:'Gallery',coordinates:{lat:0.02,lng:0.02}}},
  {id:'visit-3',item:{id:'item-c',entityId:'venue-a',name:'Cafe again',coordinates:{lat:0.03,lng:0.03}}},
];
const legs=stops.map((stop)=>({stop}));
const capability={coordinatesRequired:true};
const request=()=>({...routeLegEstimateRequest(legs,'driving',origin,capability),requestId:'request-1',itineraryRevision:4});
const response=()=>({
  source:'mapbox',requestId:'request-1',itineraryRevision:4,mode:'DRIVE',measuredAt:'2026-12-06T12:00:00.000Z',
  trafficAware:true,trafficBasis:'live_and_typical_where_available',distanceMeters:6000,durationSeconds:600,
  selectedStops:legs.map(item=>({id:item.stop.id,entityId:item.stop.item.entityId,name:item.stop.item.name,coordinates:item.stop.item.coordinates})),
  legs:[
    {from:{id:'origin',coordinates:origin.coordinates},to:{id:'visit-1',entityId:'venue-a',name:'Cafe',coordinates:stops[0].item.coordinates},source:'mapbox',mode:'DRIVE',measuredAt:'2026-12-06T12:00:00.000Z',departureAt:null,distanceMeters:1000,durationSeconds:100},
    {from:{id:'visit-1',entityId:'venue-a',name:'Cafe',coordinates:stops[0].item.coordinates},to:{id:'visit-2',entityId:'venue-b',name:'Gallery',coordinates:stops[1].item.coordinates},source:'mapbox',mode:'DRIVE',measuredAt:'2026-12-06T12:00:00.000Z',departureAt:null,distanceMeters:2000,durationSeconds:200},
    {from:{id:'visit-2',entityId:'venue-b',name:'Gallery',coordinates:stops[1].item.coordinates},to:{id:'visit-3',entityId:'venue-a',name:'Cafe again',coordinates:stops[2].item.coordinates},source:'mapbox',mode:'DRIVE',measuredAt:'2026-12-06T12:00:00.000Z',departureAt:null,distanceMeters:3000,durationSeconds:300},
  ],
  geometry:{type:'LineString',coordinates:[[0,0],[0.01,0.01],[0.02,0.02],[0.03,0.03]]},
  departureAt:null,scheduleFeasibility:'not_evaluated',includesVisitDurations:false,includesPlanningBuffers:false,
});

test('full route request preserves ordered visit identities and duplicate venues',()=>{
  const payload=request();
  assert.deepEqual(payload.stops.map(stop=>stop.id),['visit-1','visit-2','visit-3']);
  assert.equal(payload.stops[0].entityId,payload.stops[2].entityId);
  assert.equal(payload.origin.coordinates.lat,0);
  assert.equal(payload.mode,'DRIVE');
});
test('full route request requires explicit coordinate origin and all selected pins',()=>{
  assert.throws(()=>routeLegEstimateRequest(legs,'driving','',capability),/starting point/);
  const missing=[...legs,{stop:{id:'visit-4',item:{name:'Unpinned'}}}];
  assert.throws(()=>routeLegEstimateRequest(missing,'driving',origin,capability),/verified address or coordinates/);
  assert.throws(()=>routeLegEstimateRequest(legs,'transit',origin,capability),/Choose Drive or Walk/);
  assert.throws(()=>routeLegEstimateRequest([...legs,...legs.slice(0,1)],'driving',origin,capability),/one to three/);
});
test('full route response validates every leg, stop order, and total measurement',()=>{
  const payload=request(),result=response();
  assert.equal(validRouteEstimate(result,payload,'mapbox'),true);
  const reversed=structuredClone(result);reversed.selectedStops.reverse();
  assert.equal(validRouteEstimate(reversed,payload,'mapbox'),false);
  const brokenLeg=structuredClone(result);brokenLeg.legs[1].to.id='visit-3';
  assert.equal(validRouteEstimate(brokenLeg,payload,'mapbox'),false);
  const wrongTotal=structuredClone(result);wrongTotal.durationSeconds++;
  assert.equal(validRouteEstimate(wrongTotal,payload,'mapbox'),false);
});
test('map only renders full geometry when ordered occurrence IDs and coordinates match current pins',()=>{
  const points=journeyPoints({stops},origin),result=response();
  assert.deepEqual(journeyRouteGeometry(result,points,'visit-2'),result.geometry);
  const edited=journeyPoints({stops:stops.slice(0,2)},origin);
  assert.equal(journeyRouteGeometry(result,edited,'visit-2'),null);
  const wrongOrder=journeyPoints({stops:[stops[1],stops[0],stops[2]]},origin);
  assert.equal(journeyRouteGeometry(result,wrongOrder,'visit-2'),null);
});
