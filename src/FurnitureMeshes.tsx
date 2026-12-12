import {useEffect,useRef,useState} from 'react';
import type {ThreeEvent} from '@react-three/fiber';
import * as THREE from 'three';
import {errorMessage,useFurniture} from './FurnitureContext';
import type {Furniture} from './furnitureTypes';
import {useStudio} from './store';

const floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);

function FurnitureMesh({item}:{item:Furniture}){
  const {selectedId,setSelectedId,setDragging,save,setError,plan}=useFurniture();
  const {modelCenter}=plan;
  const walk=useStudio(s=>s.walk);
  const [position,setPosition]=useState({x:item.x,z:item.z});
  const [saving,setSaving]=useState(false);
  const drag=useRef<{pointer:number;offsetX:number;offsetZ:number;x:number;z:number}|null>(null);
  useEffect(()=>{if(!drag.current)setPosition({x:item.x,z:item.z})},[item.x,item.z]);

  const down=(event:ThreeEvent<PointerEvent>)=>{
    if(walk||saving||event.button!==0)return;
    event.stopPropagation();
    const point=event.ray.intersectPlane(floor,new THREE.Vector3());
    if(!point){setError('Cannot drag from this camera angle. Try the floor plan view.');return}
    drag.current={pointer:event.pointerId,offsetX:item.x-(point.x+modelCenter.x),offsetZ:item.z-(point.z+modelCenter.z),x:item.x,z:item.z};
    setSelectedId(item.id);
    setDragging(true);
    (event.target as Element).setPointerCapture(event.pointerId);
  };
  const move=(event:ThreeEvent<PointerEvent>)=>{
    const current=drag.current;
    if(!current||current.pointer!==event.pointerId)return;
    event.stopPropagation();
    const point=event.ray.intersectPlane(floor,new THREE.Vector3());
    if(!point)return;
    current.x=Math.round((point.x+modelCenter.x+current.offsetX)*100)/100;
    current.z=Math.round((point.z+modelCenter.z+current.offsetZ)*100)/100;
    setPosition({x:current.x,z:current.z});
  };
  const finish=(event:ThreeEvent<PointerEvent>,cancelled=false)=>{
    const current=drag.current;
    if(!current||current.pointer!==event.pointerId)return;
    event.stopPropagation();
    drag.current=null;
    setDragging(false);
    (event.target as Element).releasePointerCapture(event.pointerId);
    if(cancelled){setPosition({x:item.x,z:item.z});return}
    if(current.x===item.x&&current.z===item.z)return;
    setSaving(true);
    void save({...item,x:current.x,z:current.z}).catch(error=>{
      setPosition({x:item.x,z:item.z});
      setError(`Could not save furniture position: ${errorMessage(error)}`);
    }).finally(()=>setSaving(false));
  };
  return <mesh position={[position.x,item.height/2,position.z]} rotation={[0,item.rotation,0]}
    onPointerDown={down} onPointerMove={move} onPointerUp={event=>finish(event)}
    onPointerCancel={event=>finish(event,true)} onClick={event=>{if(!walk)event.stopPropagation()}} castShadow receiveShadow>
    <boxGeometry args={[item.width,item.height,item.depth]}/>
    <meshStandardMaterial color={selectedId===item.id?'#a0b894':'#b29679'} roughness={.75}/>
  </mesh>;
}

export function FurnitureMeshes(){
  const {items,plan}=useFurniture();
  const {modelCenter}=plan;
  return <group position={[-modelCenter.x,0,-modelCenter.z]}>{items.map(item=><FurnitureMesh key={item.id} item={item}/>)}</group>;
}
