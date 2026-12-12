import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source=await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)),'..','src','architecture.ts'),'utf8');
const geometry=ts.transpile(await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)),'..','src','planGeometry.ts'),'utf8'),{module:ts.ModuleKind.ESNext});
const geometryUrl=`data:text/javascript;base64,${Buffer.from(geometry).toString('base64')}`;
const js=ts.transpile(source,{module:ts.ModuleKind.ESNext}).replace("'./planGeometry'",JSON.stringify(geometryUrl));
const {walls,wallPieces,settings,bedroomHeater,longRoomHeater}=await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

function contains(pieces,along,y,normal){
  return pieces.some(p=>along>p.start&&along<p.start+p.length&&y>p.bottom&&y<p.bottom+p.height&&normal>p.offset-p.thickness/2&&normal<p.offset+p.thickness/2);
}

for(const [name,heater] of [['bedroom',bedroomHeater],['long room',longRoomHeater]]){
  test(`${name} radiator recess removes the inner surface but preserves the exterior wall`,()=>{
    const along=heater.axis==='x'?heater.x:heater.z;
    const wall=walls.find(w=>w.axis===heater.axis&&w.recesses?.some(r=>along>r.start&&along<r.start+r.width));
    assert.ok(wall);
    const recess=wall.recesses[0];
    const inner=(wall.thickness??settings.wallThickness)/2;
    for(const height of [settings.wallHeight,.48]){
      const pieces=wallPieces(wall,height);
      assert.equal(contains(pieces,along,.3,inner-.001),false);
      assert.equal(contains(pieces,along,.3,inner-recess.depth+.001),false);
      assert.equal(contains(pieces,along,.3,inner-recess.depth-.001),true);
      assert.equal(contains(pieces,recess.start-.01,.3,inner-.001),true);
    }
    const pieces=wallPieces(wall,settings.wallHeight);
    assert.equal(contains(pieces,along,.85,inner-.001),true);
    assert.equal(contains(pieces,along,1.2,0),false);
  });
}

test('bedroom window is 1.20 m wide and 1.20 m high',()=>{
  const wall=walls.find(w=>w.axis==='z'&&w.recesses?.length);
  assert.ok(wall);
  const window=wall.openings.find(o=>o.kind==='window');
  assert.ok(window);
  assert.ok(Math.abs(window.width-1.2)<1e-9);
  assert.ok(Math.abs(window.head-settings.windowSill-1.2)<1e-9);
  const pieces=wallPieces(wall,settings.wallHeight);
  const centre=window.start+window.width/2;
  assert.equal(contains(pieces,centre,2.09,0),false);
  assert.equal(contains(pieces,centre,2.11,0),true);
});

test('doors remain open in full and cutaway walls',()=>{
  for(const wall of walls){
    for(const door of (wall.openings??[]).filter(o=>o.kind==='door')){
      const centre=door.start+door.width/2;
      assert.equal(contains(wallPieces(wall,settings.wallHeight),centre,1,0),false);
      assert.equal(contains(wallPieces(wall,.48),centre,.24,0),false);
    }
  }
});
