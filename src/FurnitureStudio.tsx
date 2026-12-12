import {useEffect,useState,type FormEvent} from 'react';
import {Box,Plus,X,Share2,Sofa} from 'lucide-react';
import {errorMessage,useFurniture} from './FurnitureContext';
import {createInvite} from './sharedHome';
import {positiveMetres,productUrl} from './furnitureValidation';
import type {Furniture} from './furnitureTypes';
import {useStudio} from './store';
import './furniture.css';

type ProductDetails={sourceUrl:string;name:string|null;widthCm:number|null;heightCm:number|null;depthCm:number|null};
const emptyDetails={name:'',sourceUrl:'',width:'',height:'',depth:''};
const centimetres=(metres:number)=>String(Number((metres*100).toFixed(3)));

function FurnitureEditor({item}:{item:Furniture}){
  const {save,remove,setError}=useFurniture();
  let link:string|null=null;
  let invalidLink=false;
  try{link=productUrl(item.sourceUrl??'')}catch{invalidLink=true}
  const [values,setValues]=useState({
    name:item.name,width:centimetres(item.width),height:centimetres(item.height),depth:centimetres(item.depth),
    x:String(item.x),z:String(item.z),rotation:String(Math.round(item.rotation*180/Math.PI))
  });
  const [busy,setBusy]=useState(false);
  const [confirmDelete,setConfirmDelete]=useState(false);
  const change=(key:keyof typeof values,value:string)=>setValues(previous=>({...previous,[key]:value}));
  const submit=async(event:FormEvent)=>{
    event.preventDefault();
    try{
      const x=Number(values.x),z=Number(values.z),rotation=Number(values.rotation);
      if(!values.name.trim())throw new Error('Enter an object name.');
      if(!values.x.trim()||!values.z.trim()||!values.rotation.trim()||![x,z,rotation].every(Number.isFinite))throw new Error('Enter valid coordinates and rotation.');
      const updated={...item,name:values.name.trim(),width:positiveMetres(values.width,'Width'),height:positiveMetres(values.height,'Height'),depth:positiveMetres(values.depth,'Depth'),x,z,rotation:rotation*Math.PI/180};
      setBusy(true);setError('');await save(updated);
    }catch(error){setError(errorMessage(error))}finally{setBusy(false)}
  };
  const removeItem=async()=>{
    try{setBusy(true);setError('');await remove(item)}catch(error){setError(errorMessage(error))}finally{setBusy(false)}
  };
  return <form className="furniture-form" onSubmit={event=>void submit(event)}>
    <h3>Edit {item.name}</h3>
    <label>Name<input value={values.name} onChange={event=>change('name',event.target.value)} required maxLength={200}/></label>
    <div className="furniture-fields">
      {(['width','depth','height'] as const).map(key=><label key={key}>{key[0].toUpperCase()+key.slice(1)} (cm)<input type="number" inputMode="decimal" step="any" min=".01" max="10000" value={values[key]} onChange={event=>change(key,event.target.value)} required/></label>)}
    </div>
    <div className="furniture-fields">
      <label>X (m)<input type="number" step=".01" value={values.x} onChange={event=>change('x',event.target.value)} required/></label>
      <label>Z (m)<input type="number" step=".01" value={values.z} onChange={event=>change('z',event.target.value)} required/></label>
      <label>Rotation (°)<input type="number" step="any" value={values.rotation} onChange={event=>change('rotation',event.target.value)} required/></label>
    </div>
    {link&&<a href={link} target="_blank" rel="noopener noreferrer">Open product page</a>}
    {invalidLink&&<p className="furniture-error">The stored product link is invalid.</p>}
    <div className="furniture-actions"><button className="primary" disabled={busy}>Save changes</button>
      {confirmDelete?<><button type="button" className="danger-button" disabled={busy} onClick={()=>void removeItem()}>Confirm delete</button><button type="button" onClick={()=>setConfirmDelete(false)}>Cancel</button></>:<button type="button" onClick={()=>setConfirmDelete(true)}>Delete</button>}
    </div>
  </form>;
}

export function FurnitureStudio(){
  const {homes,homeId,plan,planStatus,retryPlan,items,selectedId,setSelectedId,loading,error,setError,save}=useFurniture();
  const {rooms}=plan;
  const selectedRoom=useStudio(s=>s.selected);
  const setStudio=useStudio(s=>s.set);
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [generatedInvite,setGeneratedInvite]=useState('');
  const [adding,setAdding]=useState(false);
  const [roomId,setRoomId]=useState('living');
  const [values,setValues]=useState(emptyDetails);
  const selected=items.find(item=>item.id===selectedId);
  const change=(key:keyof typeof values,value:string)=>setValues(previous=>({...previous,[key]:value}));
  useEffect(()=>{
    if(!open)return;
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false)};
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[open]);

  const run=async(action:()=>Promise<void>)=>{
    setBusy(true);setError('');setNotice('');
    try{await action()}catch(error){setError(errorMessage(error))}finally{setBusy(false)}
  };
  const importProduct=()=>void run(async()=>{
    const url=productUrl(values.sourceUrl);
    if(!url)throw new Error('Enter a product link to import.');
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),20000);
    let response:Response;
    try{
      response=await fetch('/api/product-import',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url}),signal:controller.signal
      });
    }catch(error){
      throw new Error(error instanceof DOMException&&error.name==='AbortError'?'Product import timed out. Enter the details manually.':'Product import service is unavailable. Enter the details manually.');
    }finally{window.clearTimeout(timer)}
    let result:unknown;
    try{result=await response.json()}catch{throw new Error('Product import returned an invalid response. Enter the details manually.')}
    if(!response.ok){
      const detail=typeof result==='object'&&result!==null&&'error' in result?result.error:null;
      const message=typeof detail==='string'?detail:typeof detail==='object'&&detail!==null&&'message' in detail&&typeof detail.message==='string'?detail.message:'The product page could not be imported.';
      throw new Error(`${message} Enter the details manually.`);
    }
    if(typeof result!=='object'||result===null)throw new Error('Product import returned an invalid response. Enter the details manually.');
    const data=result as Partial<ProductDetails>;
    setValues(previous=>({
      sourceUrl:typeof data.sourceUrl==='string'?data.sourceUrl:previous.sourceUrl,
      name:typeof data.name==='string'&&data.name.trim()?data.name:previous.name,
      width:typeof data.widthCm==='number'&&Number.isFinite(data.widthCm)&&data.widthCm>0?String(data.widthCm):previous.width,
      height:typeof data.heightCm==='number'&&Number.isFinite(data.heightCm)&&data.heightCm>0?String(data.heightCm):previous.height,
      depth:typeof data.depthCm==='number'&&Number.isFinite(data.depthCm)&&data.depthCm>0?String(data.depthCm):previous.depth
    }));
    setNotice('Review and complete the dimensions before adding the object.');
  });
  const addItem=(event:FormEvent)=>{
    event.preventDefault();
    void run(async()=>{
      const room=rooms.find(entry=>entry.id===roomId);
      if(!room)throw new Error('Select a room.');
      if(!values.name.trim())throw new Error('Enter an object name.');
      const item:Furniture={
        id:crypto.randomUUID(),homeId,name:values.name.trim(),sourceUrl:productUrl(values.sourceUrl),
        width:positiveMetres(values.width,'Width'),height:positiveMetres(values.height,'Height'),depth:positiveMetres(values.depth,'Depth'),
        x:room.x+room.width/2,z:room.z+room.depth/2,rotation:0
      };
      await save(item);setSelectedId(item.id);setValues(emptyDetails);setAdding(false);setOpen(false);
      setStudio({view:'2d',walk:false,labels:false,dimensions:false,selected:null});
    });
  };
  return <>
    <button className="furniture-open" aria-label="Furniture & home" onClick={()=>{setOpen(true);setNotice('')}}><Sofa size={17}/><span>Furniture & home</span></button>
    {!open&&error&&<div className="furniture-floating-error" role="alert">{error}<button type="button" onClick={()=>setError('')} aria-label="Dismiss error"><X size={14}/></button></div>}
    {open&&<div className="modal-backdrop" onClick={()=>setOpen(false)}>
      <section className="modal furniture-modal" role="dialog" aria-modal="true" aria-labelledby="furniture-title" onClick={event=>event.stopPropagation()}>
        <button autoFocus className="icon-button close-modal" aria-label="Close furniture" onClick={()=>setOpen(false)}><X/></button>
        <span className="eyebrow">YOUR APARTMENT</span><h2 id="furniture-title">{homeId?homes.find(home=>home.id===homeId)?.name??'Home':'Make it yours'}</h2>
        {error&&<p className="furniture-error" role="alert">{error}</p>}
        {notice&&<p className="furniture-notice" role="status">{notice}</p>}
        <>
          {homeId&&planStatus==='error'&&<button type="button" className="primary" onClick={()=>{setError('');retryPlan()}}>Retry loading apartment</button>}
          {homeId&&planStatus==='ready'&&<>
            {loading?<p>Loading furniture…</p>:<>
              <div className="furniture-list-heading"><h3>Furniture</h3><button type="button" className="primary" disabled={busy} onClick={()=>{setAdding(true);setRoomId(selectedRoom&&rooms.some(room=>room.id===selectedRoom)?selectedRoom:rooms[0]?.id??'');setError('');setNotice('')}}><Plus size={15}/> Add furniture</button></div>
              {items.length===0&&!adding&&<div className="furniture-empty"><Box size={22}/><p>No furniture yet</p></div>}
              {items.length>0&&<div className="furniture-list">{items.map(item=><button type="button" className={selectedId===item.id?'selected':''} key={item.id} onClick={()=>{setSelectedId(item.id);setAdding(false);setError('')}}>{item.name}<span>{centimetres(item.width)} × {centimetres(item.depth)} × {centimetres(item.height)} cm</span></button>)}</div>}
              {!adding&&selected&&<FurnitureEditor key={selected.id} item={selected}/>}
              {adding&&<form className="furniture-form" onSubmit={addItem}>
                <h3>Add an object</h3>
                <label>Product link (optional)<input type="url" value={values.sourceUrl} onChange={event=>change('sourceUrl',event.target.value)} placeholder="https://…"/></label>
                <button type="button" className="furniture-link" disabled={busy||!values.sourceUrl.trim()} onClick={importProduct}>Import product details</button>
                <label>Name<input value={values.name} onChange={event=>change('name',event.target.value)} required maxLength={200}/></label>
                <div className="furniture-fields">
                  {(['width','depth','height'] as const).map(key=><label key={key}>{key[0].toUpperCase()+key.slice(1)} (cm)<input type="number" inputMode="decimal" step="any" min=".01" max="10000" value={values[key]} onChange={event=>change(key,event.target.value)} required/></label>)}
                </div>
                <label>Place in<select value={roomId} onChange={event=>setRoomId(event.target.value)}>{rooms.filter(room=>room.id!=='balcony').map(room=><option value={room.id} key={room.id}>{room.name}</option>)}</select></label>
                <div className="furniture-actions"><button className="primary" disabled={busy}>Add to home</button><button type="button" onClick={()=>setAdding(false)}>Cancel</button></div>
              </form>}
            </>}
            <details className="home-settings">
              <summary><Share2 size={16}/> Home & account</summary>
              {homeId&&<><button type="button" className="furniture-link" disabled={busy} onClick={()=>void run(async()=>{setGeneratedInvite(await createInvite(homeId))})}>Create invitation</button>
                {generatedInvite&&<label className="furniture-label">Single-use code · expires in 7 days<input readOnly value={generatedInvite} onFocus={event=>event.currentTarget.select()}/></label>}</>}
            </details>
          </>}
        </>
      </section>
    </div>}
  </>;
}
