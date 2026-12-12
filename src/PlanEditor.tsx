import {useRef,useState,type PointerEvent} from 'react';
import {ArrowLeft,Plus,Trash2} from 'lucide-react';
import {draftToPlan,GRID_SIZE,type DraftRoom,type Side} from './planDraft';
import type {ApartmentPlan} from './planTypes';
import {errorMessage} from './FurnitureContext';
import './planEditor.css';

type Point={x:number;z:number};
type Drag={kind:'draw';start:Point}|{kind:'move';start:Point;room:DraftRoom};
const snap=(n:number)=>Math.round(n*10)/10;
const round=(n:number)=>Math.round(n*100)/100;
const numberValue=(value:number)=>Number.isFinite(value)?value:'';

export function PlanEditor({onCancel,onSave,busy}:{onCancel:()=>void;onSave:(name:string,plan:ApartmentPlan)=>Promise<void>;busy:boolean}){
  const [name,setName]=useState('My home');
  const [rooms,setRooms]=useState<DraftRoom[]>([]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [wall,setWall]=useState(.15);
  const [ceiling,setCeiling]=useState(2.6);
  const [side,setSide]=useState<Side>('top');
  const [kind,setKind]=useState<'door'|'window'>('door');
  const [start,setStart]=useState(0);
  const [width,setWidth]=useState(.9);
  const [error,setError]=useState('');
  const [preview,setPreview]=useState<DraftRoom|null>(null);
  const drag=useRef<Drag|null>(null);
  const room=rooms.find(entry=>entry.id===selectedId);
  const svgFor=(event:PointerEvent<SVGElement>)=>{
    const svg=event.currentTarget instanceof SVGSVGElement?event.currentTarget:event.currentTarget.ownerSVGElement;
    if(!svg)throw new Error('Drawing surface is unavailable.');
    return svg;
  };
  const point=(event:PointerEvent<SVGElement>):Point=>{
    const rect=svgFor(event).getBoundingClientRect();
    return {x:snap(Math.max(0,Math.min(GRID_SIZE,(event.clientX-rect.left)/rect.width*GRID_SIZE))),z:snap(Math.max(0,Math.min(GRID_SIZE,(event.clientY-rect.top)/rect.height*GRID_SIZE)))};
  };
  const begin=(event:PointerEvent<SVGElement>,selected?:DraftRoom)=>{
    if(event.button!==0)return;
    event.preventDefault();
    const start=point(event);
    drag.current=selected?{kind:'move',start,room:selected}:{kind:'draw',start};
    setSelectedId(selected?.id??null);
    setError('');
    svgFor(event).setPointerCapture(event.pointerId);
  };
  const next=(current:Point):DraftRoom|null=>{
    const value=drag.current;
    if(!value)return null;
    if(value.kind==='move')return {...value.room,x:round(value.room.x+current.x-value.start.x),z:round(value.room.z+current.z-value.start.z)};
    return {id:crypto.randomUUID(),name:`Room ${rooms.length+1}`,x:Math.min(value.start.x,current.x),z:Math.min(value.start.z,current.z),width:round(Math.abs(current.x-value.start.x)),depth:round(Math.abs(current.z-value.start.z)),openings:[]};
  };
  const move=(event:PointerEvent<SVGSVGElement>)=>{if(drag.current)setPreview(next(point(event)))};
  const finish=(event:PointerEvent<SVGSVGElement>)=>{
    if(!drag.current)return;
    const value=drag.current;
    const result=next(point(event));
    drag.current=null;setPreview(null);
    event.currentTarget.releasePointerCapture(event.pointerId);
    if(!result)return;
    if(value.kind==='draw'&&(result.width<.3||result.depth<.3))return;
    const candidate=value.kind==='move'?rooms.map(entry=>entry.id===result.id?result:entry):[...rooms,result];
    try{draftToPlan(candidate,wall,ceiling);setRooms(candidate);setSelectedId(result.id)}
    catch(e){setError(e instanceof Error?e.message:'Could not place room.')}
  };
  const changeRoom=(changes:Partial<DraftRoom>)=>setRooms(previous=>previous.map(entry=>entry.id===selectedId?{...entry,...changes}:entry));
  const addOpening=()=>{
    if(!room)return;
    const candidate=rooms.map(entry=>entry.id===room.id?{...entry,openings:[...entry.openings,{id:crypto.randomUUID(),side,kind,start,width}]}:entry);
    try{draftToPlan(candidate,wall,ceiling);setRooms(candidate);setError('')}
    catch(e){setError(e instanceof Error?e.message:'Could not add opening.')}
  };
  const save=async()=>{
    try{
      if(!name.trim())throw new Error('Enter a home name.');
      const plan=draftToPlan(rooms,wall,ceiling);
      setError('');
      await onSave(name.trim(),plan);
    }catch(e){setError(errorMessage(e))}
  };
  const shown=preview?(drag.current?.kind==='move'?rooms.map(entry=>entry.id===preview.id?preview:entry):[...rooms,preview]):rooms;
  return <div className="plan-editor">
    <header className="plan-editor-header"><button className="editor-back" onClick={onCancel}><ArrowLeft size={17}/> Homes</button><strong>Draw a home</strong><button className="primary" disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save home'}</button></header>
    <div className="plan-editor-body">
      <div className="editor-canvas">
        <div className="editor-canvas-top"><strong>Floor plan</strong><span>Drag to draw · drag a room to move · 0.1 m grid</span></div>
        <svg viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`} className="editor-grid" aria-label="Floor plan drawing area" onPointerDown={event=>begin(event)} onPointerMove={move} onPointerUp={finish} onPointerCancel={()=>{drag.current=null;setPreview(null)}}>
          <defs><pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M 1 0 L 0 0 0 1" fill="none" stroke="currentColor" strokeWidth=".015"/></pattern></defs>
          <rect width={GRID_SIZE} height={GRID_SIZE} fill="url(#grid)"/>
          {shown.filter(entry=>[entry.x,entry.z,entry.width,entry.depth].every(Number.isFinite)&&entry.width>=0&&entry.depth>=0).map(entry=><g key={entry.id}>
            <rect x={entry.x} y={entry.z} width={entry.width} height={entry.depth} className={entry.id===selectedId?'editor-room selected':'editor-room'} onPointerDown={event=>{event.stopPropagation();begin(event,entry)}}/>
            <text x={entry.x+entry.width/2} y={entry.z+entry.depth/2} textAnchor="middle" dominantBaseline="middle" pointerEvents="none">{entry.name}</text>
            {entry.openings.map(opening=>{
              const horizontal=opening.side==='top'||opening.side==='bottom';
              const x=horizontal?entry.x+opening.start:entry.x+(opening.side==='right'?entry.width:0);
              const y=horizontal?entry.z+(opening.side==='bottom'?entry.depth:0):entry.z+opening.start;
              return <line key={opening.id} x1={x} y1={y} x2={x+(horizontal?opening.width:0)} y2={y+(horizontal?0:opening.width)} className={'editor-opening '+opening.kind} pointerEvents="none"/>;
            })}
          </g>)}
        </svg>
        <span className="editor-grid-caption">12 × 12 m</span>
      </div>
      <aside className="editor-panel">
        <label>Home name<input maxLength={100} value={name} onChange={event=>setName(event.target.value)}/></label>
        <div className="editor-fields"><label>Wall thickness (m)<input type="number" inputMode="decimal" step=".01" min=".05" max="1" value={numberValue(wall)} onChange={event=>setWall(event.target.valueAsNumber)}/></label><label>Ceiling (m)<input type="number" inputMode="decimal" step=".1" min="2.3" max="6" value={numberValue(ceiling)} onChange={event=>setCeiling(event.target.valueAsNumber)}/></label></div>
        {error&&<p className="furniture-error" role="alert">{error}</p>}
        {room?<div className="editor-room-settings">
          <div className="editor-section-heading"><h3>Selected room</h3><button aria-label="Delete room" onClick={()=>{setRooms(previous=>previous.filter(entry=>entry.id!==room.id));setSelectedId(null)}}><Trash2 size={16}/></button></div>
          <label>Room name<input maxLength={100} value={room.name} onChange={event=>changeRoom({name:event.target.value})}/></label>
          <div className="editor-fields">{(['x','z','width','depth'] as const).map(key=><label key={key}>{key==='x'?'X':key==='z'?'Z':key==='width'?'Width':'Depth'} (m)<input type="number" inputMode="decimal" step=".01" value={numberValue(room[key])} onChange={event=>changeRoom({[key]:event.target.valueAsNumber})}/></label>)}</div>
          <div className="editor-section-heading"><h3>Doors & windows</h3></div>
          <div className="editor-fields"><label>Type<select value={kind} onChange={event=>{const type=event.target.value as 'door'|'window';setKind(type);setWidth(type==='door'?.9:1.2)}}><option value="door">Door</option><option value="window">Window</option></select></label><label>Wall<select value={side} onChange={event=>setSide(event.target.value as Side)}><option value="top">Top</option><option value="right">Right</option><option value="bottom">Bottom</option><option value="left">Left</option></select></label><label>Offset (m)<input type="number" inputMode="decimal" min="0" step=".01" value={numberValue(start)} onChange={event=>setStart(event.target.valueAsNumber)}/></label><label>Width (m)<input type="number" inputMode="decimal" min=".3" step=".01" value={numberValue(width)} onChange={event=>setWidth(event.target.valueAsNumber)}/></label></div>
          <button className="editor-add" onClick={addOpening}><Plus size={16}/> Add {kind}</button>
          {room.openings.map(opening=><div className="editor-opening-row" key={opening.id}><span>{opening.kind} · {opening.side} · {opening.width} m</span><button aria-label={`Remove ${opening.kind}`} onClick={()=>changeRoom({openings:room.openings.filter(entry=>entry.id!==opening.id)})}><Trash2 size={15}/></button></div>)}
        </div>:<p className="editor-empty">Draw a room or select one to edit it.</p>}
      </aside>
    </div>
  </div>;
}
