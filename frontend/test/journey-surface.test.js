import test from 'node:test';
import assert from 'node:assert/strict';
import {buildJourneySurface,validateJourneySurface} from '../src/journey-surface.js';

test('journey surface preserves matched and unfilled ordered stops',()=>{
  const surface=buildJourneySurface({stops:[{id:'a',intent:'coffee',item:{name:'Cafe A'}},{id:'b',intent:'dinner',item:null}]});
  assert.equal(validateJourneySurface(surface),true);
  assert.deepEqual(surface.components[0].children,['stop-0','stop-1']);
  assert.equal(surface.components[2].status,'unfilled');
});

test('journey surface rejects arbitrary components and actions',()=>{
  const surface=buildJourneySurface({stops:[{id:'a',intent:'coffee',item:{name:'Cafe A'}}]});
  surface.components[1].component='script';
  assert.equal(validateJourneySurface(surface),false);
  const another=buildJourneySurface({stops:[]});
  another.actions[0].action='fetch-url';
  assert.equal(validateJourneySurface(another),false);
});

test('journey surface is bounded to six stops',()=>{
  const surface=buildJourneySurface({stops:Array.from({length:8},(_,i)=>({id:String(i),intent:'activity'}))});
  assert.equal(surface.components.length,7);
  assert.equal(validateJourneySurface(surface),true);
});
