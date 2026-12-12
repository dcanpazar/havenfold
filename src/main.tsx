import React,{Suspense,useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Home,Layers,PanelLeftClose,PanelLeftOpen,Sun,Moon,RotateCcw,Box,Scan,X,Info,Ruler,Eye,ChevronLeft,Grid3x3} from 'lucide-react';
import {Apartment} from './Apartment';
import {FurnitureProvider,useFurniture} from './FurnitureContext';
import {FurnitureStudio} from './FurnitureStudio';
import {HomeDashboard} from './HomeDashboard';
import {Logo} from './Logo';
import {PlanEditor} from './PlanEditor';
import {createHome,saveInitialHomePlan} from './sharedHome';
import type {ApartmentPlan} from './planTypes';
import {useStudio} from './store';
import './styles.css';

class RenderBoundary extends React.Component<{children:React.ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<div className="fallback"><h2>3D view unavailable</h2><p>Enable hardware acceleration or try another browser.</p><button onClick={()=>location.reload()}>Reload view</button></div>:this.props.children}
}

function Workspace({onDraw}:{onDraw:()=>void}){
  const s=useStudio();
  const {plan,planStatus,homeId,homes,setHomeId}=useFurniture();
  const [info,setInfo]=useState(false);
  const room=plan.rooms.find(entry=>entry.id===s.selected);
  const title=homes.find(home=>home.id===homeId)?.name??'Apartment';
  const leave=()=>{s.set({selected:null,walk:false});setHomeId('')};
  return <div className={'app '+(s.dark?'dark':'')}>
    <aside className={'sidebar '+(!s.sidebar?'collapsed':'')}>
      <div className="brand"><Logo/>{s.sidebar&&<div>Havenfold</div>}</div>
      <button className="nav" aria-label="All homes" onClick={leave}><Home size={18}/>{s.sidebar&&<span>All homes</span>}</button>
      <button className="nav active" aria-label="Apartment" onClick={()=>s.set({selected:null})}><Layers size={18}/>{s.sidebar&&<span>Apartment</span>}</button>
      {s.sidebar&&<><div className="section-label">ROOMS</div><div className="room-list">{plan.rooms.map(r=><button key={r.id} className={s.selected===r.id?'selected':''} onClick={()=>s.set({selected:r.id})}><span className={'swatch '+r.finish}/><span>{r.name}</span><small>{r.area.toFixed(1)} m²</small></button>)}</div></>}
      <button className="collapse" aria-label="Toggle sidebar" onClick={()=>s.set({sidebar:!s.sidebar})}>{s.sidebar?<PanelLeftClose size={18}/>:<PanelLeftOpen size={18}/>} {s.sidebar&&'Collapse'}</button>
    </aside>
    <main>
      <header>
        <div className="header-bar">
          <button className="icon-button mobile-only" aria-label="All homes" onClick={leave}><ChevronLeft size={22}/></button>
          <div className="header-title"><strong>{title}</strong><span>{planStatus==='ready'?'Saved apartment':homeId?'Apartment':'Preview'}</span></div>
          <div className="header-actions">
            <FurnitureStudio/>
            <button className="icon-button" aria-label="Toggle color theme" onClick={()=>s.set({dark:!s.dark})}>{s.dark?<Sun size={18}/>:<Moon size={18}/>}</button>
            <button className="icon-button" aria-label="Measurements and assumptions" onClick={()=>setInfo(true)}><Info size={18}/></button>
          </div>
        </div>
        {plan.rooms.length>0&&<nav className="room-strip mobile-only" aria-label="Rooms">{plan.rooms.map(r=><button key={r.id} aria-pressed={s.selected===r.id} className={s.selected===r.id?'selected':''} onClick={()=>s.set({selected:s.selected===r.id?null:r.id})}><span className={'swatch '+r.finish}/>{r.name}</button>)}</nav>}
      </header>
      <section className="workspace">
        <div className="view-tabs" aria-label="View mode">
          <button className={s.view==='3d'?'on':''} aria-pressed={s.view==='3d'} onClick={()=>s.set({view:'3d'})}><Box size={16}/>3D</button>
          <button className={s.view==='2d'?'on':''} aria-pressed={s.view==='2d'} onClick={()=>s.set({view:'2d'})}><Scan size={16}/>Floor plan</button>
        </div>
        <div className="canvas-wrap">
          <div className="scene" style={{visibility:planStatus==='preview'||planStatus==='ready'?'visible':'hidden'}}>
            <RenderBoundary><Suspense fallback={<div className="fallback">Loading apartment…</div>}><Apartment/></Suspense></RenderBoundary>
          </div>
          {planStatus==='loading'?<div className="fallback scene-status">Loading apartment…</div>
            :planStatus==='missing'?<div className="fallback scene-status"><p>This home has no plan yet.</p><button className="primary" onClick={onDraw}>Draw a plan</button></div>
            :planStatus==='error'?<div className="fallback scene-status">Could not load this apartment. Open Furniture & home for details.</div>:null}
        </div>
        <div className={'tools'+(s.walk&&s.view==='3d'?' walking':'')}>
          <label><Layers size={16}/><select aria-label="Wall visibility" value={s.walls} onChange={event=>s.set({walls:event.target.value as typeof s.walls})}><option value="cutaway">Cutaway walls</option><option value="full">Full walls</option><option value="hidden">Hide walls</option></select></label>
          <span className="tool-divider"/>
          <button aria-label="Labels" aria-pressed={s.labels} className={s.labels?'on':''} onClick={()=>s.set({labels:!s.labels})}><Eye size={16}/><span>Labels</span></button>
          <button aria-label="Dimensions" aria-pressed={s.dimensions} className={s.dimensions?'on':''} onClick={()=>s.set({dimensions:!s.dimensions})}><Ruler size={16}/><span>Dimensions</span></button>
          <button aria-label="Grid" aria-pressed={s.grid} className={s.grid?'on':''} onClick={()=>s.set({grid:!s.grid})}><Grid3x3 size={16}/><span>Grid</span></button>
          <button aria-label={s.perspective?'Perspective':'Orthographic'} disabled={s.view==='2d'} onClick={()=>s.set({perspective:!s.perspective})} title="Switch camera projection"><Box size={16}/><span>{s.perspective?'Perspective':'Orthographic'}</span></button>
          <span className="tool-divider"/><button aria-label="Reset camera" onClick={()=>s.set({reset:s.reset+1})}><RotateCcw size={17}/></button>
        </div>
        {room&&<aside className="detail">
          <span className="sheet-handle" aria-hidden="true"/>
          <div className="detail-top"><span className="eyebrow">ROOM DETAILS</span><button className="icon-button" aria-label="Close room details" onClick={()=>s.set({selected:null})}><X size={18}/></button></div>
          <h2>{room.name}</h2><div className="room-area">{room.area.toFixed(2)}<span>m²</span></div><span className="muted">{plan.version===1?'Reference area':'Area'}</span>
          <div className="measurements"><div><span>Width</span><strong>{room.width.toFixed(2)} m</strong></div><div><span>Depth</span><strong>{room.depth.toFixed(2)} m</strong></div><div><span>Floor</span><strong>{room.finish==='oak'?'Natural oak':room.finish==='tile'?'Warm ceramic':'Outdoor stone'}</strong></div></div>
          <div className="assumption"><Info size={17}/><p>{room.note}</p></div>
        </aside>}
      </section>
    </main>
    {info&&<div className="modal-backdrop" onClick={()=>setInfo(false)}><section className="modal" role="dialog" aria-modal="true" aria-label="Model assumptions" onClick={event=>event.stopPropagation()}>
      <button autoFocus className="icon-button close-modal" onClick={()=>setInfo(false)} aria-label="Close assumptions"><X/></button>
      <span className="eyebrow">REFERENCE</span><h2>Measurements & assumptions</h2>
      <p>{plan.version===1?'The plan is an approximation, not a measured survey. Displayed areas come from the reference and may differ from the model.':'Dimensions come from the drawing; the model is not a measured survey.'}</p>
      <ul><li>Ceiling: {plan.settings.wallHeight.toFixed(2)} m; wall thickness: {plan.settings.wallThickness.toFixed(2)} m.</li><li>Door height: {plan.settings.doorHeight.toFixed(2)} m. Window sill: {plan.settings.windowSill.toFixed(2)} m.</li>{plan.version===1&&<><li>Window, radiator and bathroom fixture dimensions are estimated.</li><li>Hallway, kitchen alcove, balcony doors and entrance offsets are approximate.</li></>}<li>Floor materials are illustrative. Furniture is represented by blocks.</li></ul>
      <p>Select a room for its specific assumptions.</p>
      <button className="primary" onClick={()=>setInfo(false)}>Done</button>
    </section></div>}
  </div>;
}
function App(){
  const {configured,authReady,session,homeId,setHomeId,refreshHomes,retryPlan}=useFurniture();
  const dark=useStudio(state=>state.dark);
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{setEditing(false)},[session?.user.id]);
  if(!configured||!authReady||!session)return <div className={'app '+(dark?'dark':'')}><HomeDashboard onCreate={()=>setEditing(true)}/></div>;
  if(editing)return <div className={'app '+(dark?'dark':'')}><PlanEditor busy={busy} onCancel={()=>setEditing(false)} onSave={async(name:string,plan:ApartmentPlan)=>{
    setBusy(true);
    try{
      if(homeId){await saveInitialHomePlan(homeId,plan);retryPlan()}
      else {const home=await createHome(name,plan);await refreshHomes();setHomeId(home.id)}
      setEditing(false);
    }finally{setBusy(false)}
  }}/></div>;
  if(!homeId)return <div className={'app '+(dark?'dark':'')}><HomeDashboard onCreate={()=>setEditing(true)}/></div>;
  return <Workspace onDraw={()=>setEditing(true)}/>;
}
createRoot(document.getElementById('root')!).render(<FurnitureProvider><App/></FurnitureProvider>);
