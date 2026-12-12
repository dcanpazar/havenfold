import {useEffect,useMemo,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {PerspectiveCamera} from '@react-three/drei';
import * as THREE from 'three';
import type {ApartmentPlan} from './planTypes';
import {useFurniture} from './FurnitureContext';

const start={x:4.7,z:8.0};
const playerRadius=.16;
const walkSpeed=2;
type Bounds={left:number;right:number;near:number;far:number};

function makeBlockers({walls,settings,kitchenHeater,livingRoomHeater,bathroomFixtures}:ApartmentPlan):Bounds[]{
const blockers:Bounds[]=walls.flatMap(wall=>{
  const thickness=wall.thickness??settings.wallThickness;
  const doors=(wall.openings??[]).filter(opening=>opening.kind==='door').sort((a,b)=>a.start-b.start);
  const spans:[number,number][]=[];
  let start=0;
  for(const door of doors){
    const frame=door.lintel===false?0:settings.doorFrameWidth;
    const openingStart=Math.max(start,door.start+frame);
    if(openingStart>start)spans.push([start,openingStart]);
    start=Math.max(start,door.start+door.width-frame);
  }
  if(start<wall.length)spans.push([start,wall.length]);
  return spans.map(([from,to])=>wall.axis==='x'
    ?{left:wall.x+from-playerRadius,right:wall.x+to+playerRadius,near:wall.z-thickness/2-playerRadius,far:wall.z+thickness/2+playerRadius}
    :{left:wall.x-thickness/2-playerRadius,right:wall.x+thickness/2+playerRadius,near:wall.z+from-playerRadius,far:wall.z+to+playerRadius});
});
for(const heater of [kitchenHeater,livingRoomHeater]){
  if(!heater)continue;
  const xWidth=heater.axis==='x'?heater.width:heater.depth;
  const zWidth=heater.axis==='z'?heater.width:heater.depth;
  blockers.push({
    left:heater.x-xWidth/2-playerRadius,
    right:heater.x+xWidth/2+playerRadius,
    near:heater.z-zWidth/2-playerRadius,
    far:heater.z+zWidth/2+playerRadius
  });
}
for(const fixture of Object.values(bathroomFixtures??{}))blockers.push({
  left:fixture.x-fixture.depth/2-playerRadius,
  right:fixture.x+fixture.depth/2+playerRadius,
  near:fixture.z-fixture.width/2-playerRadius,
  far:fixture.z+fixture.width/2+playerRadius
});
return blockers;
}

function WalkMovement(){
  const {plan}=useFurniture();
  const {modelCenter}=plan;
  const blockers=useMemo(()=>makeBlockers(plan),[plan]);
  const camera=useThree(state=>state.camera);
  const canvas=useThree(state=>state.gl.domElement);
  const keys=useRef(new Set<string>());
  const lastPointer=useRef<{x:number;y:number}|null>(null);
  const yaw=useRef(0);
  const pitch=useRef(0);
  useEffect(()=>{
    const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
    camera.rotation.order='YXZ';
    yaw.current=camera.rotation.y;
    pitch.current=camera.rotation.x;
    canvas.tabIndex=0;
    canvas.focus({preventScroll:true});
    canvas.style.cursor='grab';
    const down=(event:KeyboardEvent)=>{
      if(event.target instanceof HTMLElement&&event.target.closest('button,select,input,textarea'))return;
      if(movementKeys.has(event.code)){event.preventDefault();keys.current.add(event.code)}
    };
    const up=(event:KeyboardEvent)=>keys.current.delete(event.code);
    const clear=()=>keys.current.clear();
    const pointerDown=(event:PointerEvent)=>{
      if(event.button!==0)return;
      canvas.focus({preventScroll:true});
      lastPointer.current={x:event.clientX,y:event.clientY};
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor='grabbing';
      event.preventDefault();
    };
    const pointerMove=(event:PointerEvent)=>{
      const previous=lastPointer.current;
      if(!previous)return;
      const dx=event.clientX-previous.x;
      const dy=event.clientY-previous.y;
      lastPointer.current={x:event.clientX,y:event.clientY};
      yaw.current-=dx*.003;
      pitch.current=THREE.MathUtils.clamp(pitch.current-dy*.003,-1.45,1.45);
      camera.rotation.set(pitch.current,yaw.current,0,'YXZ');
    };
    const pointerUp=(event:PointerEvent)=>{
      lastPointer.current=null;
      canvas.style.cursor='grab';
      if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
    };
    window.addEventListener('keydown',down);
    window.addEventListener('keyup',up);
    window.addEventListener('blur',clear);
    canvas.addEventListener('pointerdown',pointerDown);
    canvas.addEventListener('pointermove',pointerMove);
    canvas.addEventListener('pointerup',pointerUp);
    canvas.addEventListener('pointercancel',pointerUp);
    return ()=>{
      window.removeEventListener('keydown',down);
      window.removeEventListener('keyup',up);
      window.removeEventListener('blur',clear);
      canvas.removeEventListener('pointerdown',pointerDown);
      canvas.removeEventListener('pointermove',pointerMove);
      canvas.removeEventListener('pointerup',pointerUp);
      canvas.removeEventListener('pointercancel',pointerUp);
      canvas.style.cursor='';
    };
  },[camera,canvas]);
  useFrame((_,delta)=>{
    const pressed=keys.current;
    const forwardAmount=Number(pressed.has('KeyW')||pressed.has('ArrowUp'))-Number(pressed.has('KeyS')||pressed.has('ArrowDown'));
    const sideAmount=Number(pressed.has('KeyD')||pressed.has('ArrowRight'))-Number(pressed.has('KeyA')||pressed.has('ArrowLeft'));
    if(!forwardAmount&&!sideAmount)return;
    const forward=camera.getWorldDirection(new THREE.Vector3());
    forward.y=0;
    if(forward.lengthSq()<.0001)return;
    forward.normalize();
    const right=new THREE.Vector3().crossVectors(forward,new THREE.Vector3(0,1,0)).normalize();
    const movement=forward.multiplyScalar(forwardAmount).add(right.multiplyScalar(sideAmount));
    if(movement.lengthSq()>1)movement.normalize();
    movement.multiplyScalar(walkSpeed*Math.min(delta,.05));
    const canMove=(x:number,z:number)=>!blockers.some(box=>x>=box.left&&x<=box.right&&z>=box.near&&z<=box.far);
    const modelX=camera.position.x+modelCenter.x;
    const modelZ=camera.position.z+modelCenter.z;
    if(canMove(modelX+movement.x,modelZ))camera.position.x+=movement.x;
    if(canMove(camera.position.x+modelCenter.x,camera.position.z+modelCenter.z+movement.z))camera.position.z+=movement.z;
  });
  return null;
}

export function WalkthroughControls({reset}:{reset:number}){
  const {modelCenter,rooms,version}=useFurniture().plan;
  const firstRoom=rooms[0];
  const entry=version===2&&firstRoom?{x:firstRoom.x+firstRoom.width/2,z:firstRoom.z+firstRoom.depth/2}:start;
  return <>
    <PerspectiveCamera key={`walk-${reset}`} makeDefault position={[entry.x-modelCenter.x,1.65,entry.z-modelCenter.z]} fov={75} near={.1} far={100}/>
    <WalkMovement/>
  </>;
}
