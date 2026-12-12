import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source=await readFile(new URL('../src/planDraft.ts',import.meta.url),'utf8');
const js=ts.transpile(source,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022});
const {draftToPlan}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
const room=(id,x,z,width,depth,openings=[])=>({id,name:id,x,z,width,depth,openings});

test('shared walls are merged and doors cut through the single shared wall',()=>{
  const plan=draftToPlan([
    room('A',0,0,4,3,[{id:'door',side:'right',kind:'door',start:1,width:.9}]),
    room('B',4,0,3,3)
  ],.2,2.6);
  const shared=plan.walls.filter(wall=>wall.axis==='z'&&wall.x===4);
  assert.equal(shared.length,1);
  assert.deepEqual(shared[0].openings,[{kind:'door',start:1,width:.9}]);
  assert.equal(plan.rooms[0].area,12);
  assert.equal(plan.settings.wallThickness,.2);
});

test('invalid layouts and overlapping shared-wall openings are rejected',()=>{
  assert.throws(()=>draftToPlan([room('A',0,0,4,3),room('B',3,0,3,3)],.15,2.6),/overlaps/);
  assert.throws(()=>draftToPlan([room('A',0,0,3,3,[{id:'w',side:'top',kind:'window',start:2,width:2}])],.15,2.6),/does not fit/);
  assert.throws(()=>draftToPlan([room('A',0,0,3,3)],.15,2),/Ceiling height/);
  assert.throws(()=>draftToPlan([
    room('A',0,0,3,3,[{id:'d',side:'right',kind:'door',start:1,width:1}]),
    room('B',3,0,3,3,[{id:'w',side:'left',kind:'window',start:1.5,width:1}])
  ],.15,2.6),/overlap/);
});
