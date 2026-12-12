import {useEffect,useMemo,useRef} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {OrbitControls,OrthographicCamera,PerspectiveCamera,ContactShadows} from '@react-three/drei';
import * as THREE from 'three';
import {Footprints,ArrowUp,ArrowDown,ArrowLeft,ArrowRight} from 'lucide-react';
import {wallPieces} from './planGeometry';
import type {Heater,Wall} from './architecture';
import {useStudio} from './store';
import {WalkthroughControls} from './Walkthrough';
import {FurnitureMeshes} from './FurnitureMeshes';
import {useFurniture} from './FurnitureContext';
import './walk.css';
const labelPosition=new THREE.Vector3();
// Labels keep a constant on-screen size so they stay legible on small screens.
function WorldLabel({position,lines,selected=false,onClick,visible=true,scale=1}:{position:[number,number,number];lines:string[];selected?:boolean;onClick?:()=>void;visible?:boolean;scale?:number}){
  const sprite=useRef<THREE.Sprite>(null);
  const {texture,aspect,pixels}=useMemo(()=>{
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d');
    if(!context)throw new Error('Could not render a room label.');
    context.font='600 56px sans-serif';
    const width=Math.max(192,...lines.map(line=>context.measureText(line).width+64));
    canvas.width=Math.ceil(width);canvas.height=lines.length>1?164:108;
    context.fillStyle=selected?'#688261':'#343e35';
    context.roundRect(0,0,canvas.width,canvas.height,20);context.fill();
    context.textAlign='center';context.textBaseline='middle';context.fillStyle='#f3f6f1';
    context.font='600 56px sans-serif';context.fillText(lines[0]??'',canvas.width/2,lines.length>1?50:54);
    if(lines[1]){context.font='40px sans-serif';context.fillStyle='#cbd9ce';context.fillText(lines[1],canvas.width/2,124)}
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
    return {texture,aspect:canvas.width/canvas.height,pixels:canvas.height*.22};
  },[lines.join('\n'),selected]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  useFrame(({camera,size})=>{
    const label=sprite.current;
    if(!label)return;
    let unitsPerPixel:number;
    if(camera instanceof THREE.PerspectiveCamera){
      const distance=label.getWorldPosition(labelPosition).distanceTo(camera.position);
      unitsPerPixel=2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov)/2)/size.height;
    }else if(camera instanceof THREE.OrthographicCamera){
      unitsPerPixel=(camera.top-camera.bottom)/camera.zoom/size.height;
    }else return;
    const height=pixels*scale*unitsPerPixel;
    label.scale.set(height*aspect,height,1);
  });
  return <sprite ref={sprite} position={position} visible={visible} renderOrder={100} onClick={onClick?event=>{event.stopPropagation();onClick()}:undefined}>
    <spriteMaterial map={texture} transparent depthTest={false}/>
  </sprite>;
}
function useFloorTexture(){return useMemo(()=>{const c=document.createElement('canvas');c.width=512;c.height=512;const ctx=c.getContext('2d')!;let seed=17;const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};for(let row=0;row<16;row++){ctx.fillStyle=['#c8af8d','#d5bd9e','#cbb291','#d9c4a6'][row%4];ctx.fillRect(0,row*32,512,32);for(let n=0;n<100;n++){ctx.strokeStyle='rgba(92,64,35,'+(random()*.12)+')';ctx.beginPath();const y=row*32+random()*30;const x=random()*512;ctx.moveTo(x,y);ctx.lineTo(x+random()*100,y+.5);ctx.stroke()}ctx.fillStyle='#ad9679';ctx.fillRect(0,row*32,512,1);ctx.fillRect((row%3)*170,row*32,1,32)}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2,2);t.colorSpace=THREE.SRGBColorSpace;return t},[])}
function WallGeometry({wall}:{wall:Wall}){
  const {settings}=useFurniture().plan;
  const mode=useStudio(s=>s.walls);
  const view=useStudio(s=>s.view);
  if(mode==='hidden')return null;
  const height=view==='2d'?.12:mode==='cutaway'?.48:settings.wallHeight;
  return <group>{wallPieces(wall,height,settings).map((p,i)=><mesh key={i} position={[wall.x+(wall.axis==='x'?p.start+p.length/2:p.offset),p.bottom+p.height/2,wall.z+(wall.axis==='z'?p.start+p.length/2:p.offset)]} castShadow receiveShadow><boxGeometry args={wall.axis==='x'?[p.length,p.height,p.thickness]:[p.thickness,p.height,p.length]}/><meshStandardMaterial color="#ece9e1" roughness={.85}/></mesh>)}
    {(wall.openings??[]).filter(o=>o.kind==='window').map((o,i)=>{
      const windowHeight=(o.head??settings.windowHead)-settings.windowSill;
      const full=mode==='full'&&view!=='2d';
      return <mesh key={i} position={[wall.x+(wall.axis==='x'?o.start+o.width/2:0),full?settings.windowSill+windowHeight/2:.36,wall.z+(wall.axis==='z'?o.start+o.width/2:0)]}><boxGeometry args={wall.axis==='x'?[o.width,full?windowHeight:.12,.05]:[.05,full?windowHeight:.12,o.width]}/><meshStandardMaterial color="#91b9bd" transparent opacity={.45} roughness={.15}/></mesh>;
    })}
  </group>;
}
function WallMesh({wall}:{wall:Wall}){
  const {settings}=useFurniture().plan;
  const mode=useStudio(s=>s.walls);
  const view=useStudio(s=>s.view);
  if(mode==='hidden')return null;
  const height=view==='2d'?.12:mode==='cutaway'?.48:settings.wallHeight;
  const frameHeight=Math.min(height,settings.doorHeight);
  const thickness=wall.thickness??settings.wallThickness;
  const width=settings.doorFrameWidth;
  return <group><WallGeometry wall={wall}/>{(wall.openings??[]).filter(o=>o.kind==='door'&&o.lintel!==false).map((opening,i)=>{
    const position=(offset:number,y:number):[number,number,number]=>[wall.x+(wall.axis==='x'?offset:0),y,wall.z+(wall.axis==='z'?offset:0)];
    const size=(along:number,tall:number):[number,number,number]=>wall.axis==='x'?[along,tall,thickness]:[thickness,tall,along];
    return <group key={i}>
      {[opening.start+width/2,opening.start+opening.width-width/2].map((offset,index)=><mesh key={index} position={position(offset,frameHeight/2)} castShadow receiveShadow><boxGeometry args={size(width,frameHeight)}/><meshStandardMaterial color="#c8c0b3" roughness={.65}/></mesh>)}
      {height>=settings.doorHeight&&<mesh position={position(opening.start+opening.width/2,settings.doorHeight-width/2)} castShadow receiveShadow><boxGeometry args={size(opening.width,width)}/><meshStandardMaterial color="#c8c0b3" roughness={.65}/></mesh>}
    </group>;
  })}</group>;
}
function LongRoomDetails(){
  const {settings,longRoomDetails}=useFurniture().plan;
  const mode=useStudio(s=>s.walls);const view=useStudio(s=>s.view);
  if(mode!=='full'||view==='2d'||!longRoomDetails)return null;
  const {beam,window:w}=longRoomDetails;const height=settings.windowHead-settings.windowSill;
  const bars:[number,number,number,number,number,number][]=[
    [w.start+w.frame/2,settings.windowSill+height/2,w.z,w.frame,height,.10],
    [w.start+w.width-w.frame/2,settings.windowSill+height/2,w.z,w.frame,height,.10],
    [w.start+w.width/2,settings.windowSill+w.frame/2,w.z,w.width,w.frame,.10],
    [w.start+w.width/2,settings.windowHead-w.frame/2,w.z,w.width,w.frame,.10],
    [w.start+w.width/2,settings.windowSill-w.sillThickness/2,w.z+.05,w.width+.12,w.sillThickness,w.sillDepth]
  ];
  return <group><mesh position={[beam.x,settings.wallHeight-beam.drop/2,beam.z]} castShadow receiveShadow><boxGeometry args={[beam.width,beam.drop,beam.depth]}/><meshStandardMaterial color="#ece9e1" roughness={.9}/></mesh>{bars.map(([x,y,z,width,height,depth],i)=><mesh key={i} position={[x,y,z]} castShadow receiveShadow><boxGeometry args={[width,height,depth]}/><meshStandardMaterial color="#f6f3eb" roughness={.6}/></mesh>)}</group>;
}
function Radiator({heater}:{heater:Heater}){
  const view=useStudio(s=>s.view);
  const {x,z,width,depth,height,bottom,axis}=heater;
  const rotation=axis==='x'?Math.PI/2:0;
  if(view==='2d')return <mesh position={[x,.16,z]} rotation={[0,rotation,0]} receiveShadow><boxGeometry args={[depth,.08,width]}/><meshStandardMaterial color="#c6c7bd" roughness={.7}/></mesh>;
  const count=10;
  return <group position={[x,bottom,z]} rotation={[0,rotation,0]}>
    {Array.from({length:count},(_,i)=><mesh key={i} position={[0,height/2,-width/2+(i+.5)*width/count]} castShadow receiveShadow><boxGeometry args={[depth,height-.06,.035]}/><meshStandardMaterial color="#e1e1d9" roughness={.65}/></mesh>)}
    {[.03,height-.03].map(y=><mesh key={y} position={[0,y,0]} castShadow receiveShadow><boxGeometry args={[depth*.75,.06,width]}/><meshStandardMaterial color="#deded6" roughness={.65}/></mesh>)}
  </group>;
}
function BathroomFixtures(){
  const {bathroomFixtures}=useFurniture().plan;
  if(!bathroomFixtures)return null;
  const {toilet,sink,tub}=bathroomFixtures;
  return <group>
    <group position={[toilet.x,0,toilet.z]}>
      <mesh position={[-.07,.20,0]} scale={[.29,.20,.20]} castShadow receiveShadow><sphereGeometry args={[1,24,16]}/><meshStandardMaterial color="#f4f3ed" roughness={.3}/></mesh>
      <mesh position={[-.07,.39,0]} scale={[.26,.025,.185]} castShadow receiveShadow><sphereGeometry args={[1,24,12]}/><meshStandardMaterial color="#eaeae5" roughness={.35}/></mesh>
      <mesh position={[.24,.75,0]} castShadow receiveShadow><boxGeometry args={[.15,.42,.39]}/><meshStandardMaterial color="#f4f3ed" roughness={.3}/></mesh>
    </group>
    <group position={[sink.x,0,sink.z]}>
      <mesh position={[0,.72,0]} castShadow receiveShadow><boxGeometry args={[sink.depth,.14,sink.width]}/><meshStandardMaterial color="#f4f3ed" roughness={.3}/></mesh>
      <mesh position={[0,.795,0]} receiveShadow><boxGeometry args={[sink.depth-.08,.012,sink.width-.08]}/><meshStandardMaterial color="#dcdedb" roughness={.4}/></mesh>
      <mesh position={[sink.depth/2-.06,.85,0]} castShadow><boxGeometry args={[.06,.12,.05]}/><meshStandardMaterial color="#9b9f9e" metalness={.7} roughness={.25}/></mesh>
    </group>
    <group position={[tub.x,0,tub.z]}>
      <mesh position={[0,tub.height/2-.04,0]} castShadow receiveShadow><boxGeometry args={[tub.depth,tub.height-.08,tub.width]}/><meshStandardMaterial color="#eeeee9" roughness={.4}/></mesh>
      <mesh position={[0,tub.height-.075,0]} receiveShadow><boxGeometry args={[tub.depth-.10,.01,tub.width-.10]}/><meshStandardMaterial color="#d8dcd9" roughness={.45}/></mesh>
      {[-1,1].map(side=><mesh key={`side${side}`} position={[0,tub.height-.04,side*(tub.width/2-.025)]} castShadow receiveShadow><boxGeometry args={[tub.depth,.08,.05]}/><meshStandardMaterial color="#f4f3ed" roughness={.3}/></mesh>)}
      {[-1,1].map(side=><mesh key={`end${side}`} position={[side*(tub.depth/2-.025),tub.height-.04,0]} castShadow receiveShadow><boxGeometry args={[.05,.08,tub.width]}/><meshStandardMaterial color="#f4f3ed" roughness={.3}/></mesh>)}
      <mesh position={[tub.depth/2-.25,1.35,tub.width/2-.025]} castShadow><boxGeometry args={[.035,1.10,.035]}/><meshStandardMaterial color="#9b9f9e" metalness={.7} roughness={.25}/></mesh>
    </group>
  </group>;
}
function CoordinateGrid(){
  const {modelCenter,version}=useFurniture().plan;
  const positions=useMemo(()=>{
    const points:number[]=[];
    const minX=version===2?0:-1,maxX=version===2?12:10,minZ=version===2?0:-2,maxZ=version===2?12:9;
    for(let x=minX;x<=maxX;x++)points.push(x,.025,minZ,x,.025,maxZ);
    for(let z=minZ;z<=maxZ;z++)points.push(minX,.025,z,maxX,.025,z);
    return new Float32Array(points);
  },[version]);
  return <group position={[-modelCenter.x,0,-modelCenter.z]}>
    <lineSegments>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]}/></bufferGeometry>
      <lineBasicMaterial color="#466d58" transparent opacity={.55} depthWrite={false}/>
    </lineSegments>
    {Array.from({length:version===2?13:12},(_,i)=>i+(version===2?0:-1)).map(x=><WorldLabel key={`x${x}`} position={[x,.03,version===2?12.3:9.25]} lines={[`X ${x}`]} scale={.6}/>)}
    {Array.from({length:version===2?13:12},(_,i)=>i+(version===2?0:-2)).map(z=><WorldLabel key={`z${z}`} position={[version===2?-.3:-1.25,.03,z]} lines={[`Z ${z}`]} scale={.6}/>)}
  </group>;
}
function Model(){
  const {rooms,walls,thresholds,balconyRails,modelCenter,kitchenAlcove}=useFurniture().plan;
  const texture=useFloorTexture();
  const {selected,set,labels,dimensions}=useStudio();
  return <group position={[-modelCenter.x,0,-modelCenter.z]}>
    {rooms.map(room=><group key={room.id}>
      <mesh position={[room.x+room.width/2,-.08,room.z+room.depth/2]} receiveShadow onClick={e=>{e.stopPropagation();set({selected:room.id})}} onPointerOver={()=>document.body.style.cursor='pointer'} onPointerOut={()=>document.body.style.cursor='auto'}>
        <boxGeometry args={[room.width,.16,room.depth]}/><meshStandardMaterial map={room.finish==='oak'?texture:null} color={selected===room.id?'#a6b29a':room.finish==='oak'?'#ffffff':room.finish==='stone'?'#bebcb1':'#d6d3c8'} roughness={.82}/>
      </mesh>
      <WorldLabel position={[room.x+room.width/2,.08,room.z+room.depth/2]} selected={selected===room.id} visible={labels||dimensions} lines={[...(labels?[room.name]:[]),...(dimensions?[`${room.width.toFixed(2)} × ${room.depth.toFixed(2)} m`]:[])]} onClick={()=>set({selected:room.id})}/>
    </group>)}
    {kitchenAlcove&&<mesh position={[kitchenAlcove.x,-.08,kitchenAlcove.z]} receiveShadow><boxGeometry args={[kitchenAlcove.width,.16,kitchenAlcove.depth]}/><meshStandardMaterial map={texture}/></mesh>}
    {thresholds.map((t,i)=><mesh key={i} position={[t.x,-.08,t.z]} receiveShadow><boxGeometry args={[t.width,.16,t.depth]}/><meshStandardMaterial map={texture}/></mesh>)}
    {walls.map((w,i)=><WallMesh wall={w} key={i}/>)}<LongRoomDetails/>
    {balconyRails.map(([x,z,l,axis],i)=><mesh key={i} position={[Number(x),.5,Number(z)]}><boxGeometry args={axis==='x'?[Number(l),1,.055]:[.055,1,Number(l)]}/><meshStandardMaterial color="#80928e" transparent opacity={.32}/></mesh>)}
  </group>;
}
function usePlanScale(){const {rooms}=useFurniture().plan;if(!rooms.length)return 1;const minX=Math.min(...rooms.map(room=>room.x)),maxX=Math.max(...rooms.map(room=>room.x+room.width)),minZ=Math.min(...rooms.map(room=>room.z)),maxZ=Math.max(...rooms.map(room=>room.z+room.depth));return Math.max(.5,Math.max(maxX-minX,maxZ-minZ)/10)}
function PlanCamera({top,reset}:{top:boolean;reset:number}){const size=useThree(s=>s.size);const planScale=usePlanScale();const aspect=size.width/size.height;const extent=7*planScale*Math.max(1,1.1/aspect);return <OrthographicCamera key={String(top)+reset} makeDefault manual left={-extent*aspect} right={extent*aspect} top={extent} bottom={-extent} position={top?[0,22,.001]:[11,14,15]} zoom={1} near={.1} far={100}/>}
function PerspectiveView({reset}:{reset:number}){const size=useThree(s=>s.size);const planScale=usePlanScale();const scale=planScale*Math.max(1,1/(size.width/size.height));return <PerspectiveCamera key={'p'+reset} makeDefault position={[11*scale,13*scale,14*scale]} fov={42}/>}
const walkKeys=[['ArrowUp','Walk forward',ArrowUp,'up'],['ArrowLeft','Step left',ArrowLeft,'left'],['ArrowDown','Walk back',ArrowDown,'down'],['ArrowRight','Step right',ArrowRight,'right']] as const;
// Touch controls reuse the keyboard movement handled by the walkthrough.
function WalkPad(){
  const press=(code:string,type:'keydown'|'keyup')=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
  useEffect(()=>()=>walkKeys.forEach(([code])=>press(code,'keyup')),[]);
  return <div className="walk-pad" role="group" aria-label="Walk controls">
    {walkKeys.map(([code,label,Icon,area])=><button key={code} className={'walk-key '+area} aria-label={label}
      onPointerDown={event=>{event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);press(code,'keydown')}}
      onPointerUp={()=>press(code,'keyup')} onPointerCancel={()=>press(code,'keyup')} onLostPointerCapture={()=>press(code,'keyup')}
      onContextMenu={event=>event.preventDefault()}><Icon size={20}/></button>)}
  </div>;
}
export function Apartment(){
  const {view,perspective,reset,dark,walk,grid,set}=useStudio();
  const {dragging,items,selectedId,plan}=useFurniture();
  const {modelCenter,kitchenHeater,longRoomHeater,bedroomHeater,livingRoomHeater}=plan;
  const top=view==='2d';
  return <div className="apartment-view">
    <Canvas shadows dpr={[1,1.75]} onPointerMissed={()=>{if(!walk)set({selected:null})}} gl={{antialias:true}}>
      <color attach="background" args={[dark?'#252a27':'#eaece6']}/>
      {walk&&!top?<WalkthroughControls reset={reset}/>:perspective&&!top?<PerspectiveView reset={reset}/>:<PlanCamera top={top} reset={reset}/>}
      <ambientLight intensity={1.4}/>
      <hemisphereLight args={['#fff8e9','#747e6d',1.8]}/>
      <directionalLight position={[-6,14,3]} intensity={3} castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-bias={-.001}/>
      <Model/>
      <FurnitureMeshes/>
      <group position={[-modelCenter.x,0,-modelCenter.z]}>{[kitchenHeater,longRoomHeater,bedroomHeater,livingRoomHeater].map((heater,index)=>heater&&<Radiator key={index} heater={heater}/>)}</group>
      <group position={[-modelCenter.x,0,-modelCenter.z]}><BathroomFixtures/></group>
      {grid&&<CoordinateGrid/>}
      <ContactShadows position={[0,-.19,0]} opacity={.3} scale={26} blur={2.5} far={5}/>
      {walk&&!top?null:<OrbitControls key={view+perspective+reset} makeDefault enabled={!dragging} enableRotate={!top} minPolarAngle={0} maxPolarAngle={Math.PI/2.1} minDistance={7} maxDistance={70} minZoom={.5} maxZoom={3} enableDamping dampingFactor={.08}/>}
    </Canvas>
    <button className="walk-toggle" aria-pressed={walk} aria-label={walk?'Exit walk-through':'Walk through'} onClick={()=>set(walk?{walk:false}:{walk:true,view:'3d',perspective:true})}><Footprints size={16}/><span>{walk?'Exit walk':'Walk through'}</span></button>
    {grid&&<div className="grid-help">1 square = 1 m</div>}
    {walk&&!top&&<><div className="walk-help"><span className="pointer-fine">WASD or arrows to walk · drag to look</span><span className="pointer-coarse">Drag to look around</span></div><WalkPad/></>}
    {!walk&&items.some(item=>item.id===selectedId)&&<div className="furniture-hint">Drag to move · edit or rotate under Furniture</div>}
  </div>;
}
