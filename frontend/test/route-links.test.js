import test from 'node:test';
import assert from 'node:assert/strict';
import {fullRouteLink,routeLegs,routeLink} from '../src/route-links.js';

const plan={stops:[
  {id:'first',item:{name:'First stop',coordinates:{lat:5.55,lng:-0.2}}},
  {id:'unfilled',item:null},
  {id:'repeat',item:{name:'Same place again',coordinates:{lat:5.55,lng:-0.2}}},
  {id:'last',item:{name:'Last stop',address:'Osu, Accra, Ghana'}},
]};

test('full outing handoff includes every selected stop in order and preserves repeat visits',()=>{
  const url=new URL(fullRouteLink(plan,'walking',{kind:'area',label:'Osu',coordinates:{lat:5.56,lng:-0.18}}));
  assert.equal(url.origin,'https://www.google.com');
  assert.equal(url.pathname,'/maps/dir/');
  assert.equal(url.searchParams.get('api'),'1');
  assert.equal(url.searchParams.get('origin'),'5.56,-0.18');
  assert.equal(url.searchParams.get('waypoints'),'5.55,-0.2|5.55,-0.2');
  assert.equal(url.searchParams.get('destination'),'Last stop, Osu, Accra, Ghana');
  assert.equal(url.searchParams.get('travelmode'),'walking');
});

test('without a selected origin Maps chooses the start and Unstressed sends no location',()=>{
  const url=new URL(fullRouteLink(plan,'driving'));
  assert.equal(url.searchParams.has('origin'),false);
  assert.equal(url.searchParams.get('waypoints'),'5.55,-0.2|5.55,-0.2');
  assert.equal(url.searchParams.get('destination'),'Last stop, Osu, Accra, Ghana');
  assert.equal(url.searchParams.get('travelmode'),'driving');
});

test('address-only selected starting point is handed off explicitly',()=>{
  const url=new URL(fullRouteLink(plan,'transit','Accra Mall, Ghana'));
  assert.equal(url.searchParams.get('origin'),'Accra Mall, Ghana');
  assert.equal(url.searchParams.get('travelmode'),'transit');
});

test('single selected stop has no waypoint and an empty outing has no link',()=>{
  const one={stops:[{id:'one',item:{name:'One',coordinates:{lat:5.5,lng:-0.2}}}]};
  const url=new URL(fullRouteLink(one));
  assert.equal(url.searchParams.get('destination'),'5.5,-0.2');
  assert.equal(url.searchParams.has('waypoints'),false);
  assert.equal(fullRouteLink({stops:[{id:'empty',item:null}]}),null);
});

test('compare mode omits a forced travel mode',()=>{
  const url=new URL(fullRouteLink(plan,''));
  assert.equal(url.searchParams.has('travelmode'),false);
});

test('existing per-leg handoff still targets the selected occurrence and preceding filled stop',()=>{
  const legs=routeLegs(plan);
  assert.deepEqual(legs.map(leg=>[leg.stop.id,leg.from?.id||null]),[['first',null],['repeat','first'],['last','repeat']]);
  const url=new URL(routeLink(legs[2],'driving'));
  assert.equal(url.searchParams.get('origin'),'5.55,-0.2');
  assert.equal(url.searchParams.get('destination'),'Last stop, Osu, Accra, Ghana');
});
