import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import type {Session} from '@supabase/supabase-js';
import {supabaseConfigured,getSession,onAuthChange,listHomes,listFurniture,saveFurniture,deleteFurniture,getHomePlan,type Home} from './sharedHome';
import type {Furniture} from './furnitureTypes';
import type {ApartmentPlan} from './planTypes';

const emptyPlan:ApartmentPlan={version:2,settings:{wallHeight:2.6,wallThickness:.15,kitchenWallThickness:.15,hallWallThickness:.15,doorHeight:2.1,doorFrameWidth:.04,windowSill:.9,windowHead:2.2},rooms:[],walls:[],thresholds:[],balconyRails:[],modelCenter:{x:0,z:0}};

type FurnitureContextValue={
  configured:boolean;
  session:Session|null;
  authReady:boolean;
  homesLoading:boolean;
  homes:Home[];
  homeId:string;
  setHomeId:(id:string)=>void;
  refreshHomes:()=>Promise<void>;
  plan:ApartmentPlan;
  planStatus:'preview'|'loading'|'ready'|'missing'|'error';
  retryPlan:()=>void;
  items:Furniture[];
  selectedId:string|null;
  setSelectedId:(id:string|null)=>void;
  dragging:boolean;
  setDragging:(dragging:boolean)=>void;
  loading:boolean;
  error:string;
  setError:(error:string)=>void;
  save:(item:Furniture)=>Promise<void>;
  remove:(item:Furniture)=>Promise<void>;
};

const FurnitureContext=createContext<FurnitureContextValue|null>(null);
export const errorMessage=(error:unknown)=>{
  if(error instanceof Error)return error.message;
  if(typeof error==='object'&&error!==null&&'message' in error&&typeof error.message==='string')return error.message;
  return 'An unexpected error occurred.';
};

export function FurnitureProvider({children}:{children:ReactNode}){
  const [session,setSession]=useState<Session|null>(null);
  const [authReady,setAuthReady]=useState(!supabaseConfigured);
  const [homesLoading,setHomesLoading]=useState(false);
  const [homes,setHomes]=useState<Home[]>([]);
  const [homeId,setHomeIdState]=useState('');
  const [items,setItems]=useState<Furniture[]>([]);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [dragging,setDragging]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [loadedPlan,setLoadedPlan]=useState<{homeId:string;plan:ApartmentPlan|null;status:'ready'|'missing'|'error'}|null>(null);
  const [planRevision,setPlanRevision]=useState(0);
  const homeRef=useRef('');
  const setHomeId=useCallback((id:string)=>{
    homeRef.current=id;
    setHomeIdState(id);
    setItems([]);
    setSelectedId(null);
  },[]);

  useEffect(()=>{
    if(!supabaseConfigured)return;
    let active=true;
    let authChanged=false;
    let unsubscribe:()=>void;
    try{
      unsubscribe=onAuthChange(next=>{
        authChanged=true;
        if(active){setSession(next);setAuthReady(true)}
      });
    }catch(e){setError(errorMessage(e));setAuthReady(true);return}
    void getSession().then(next=>{if(active&&!authChanged){setSession(next);setAuthReady(true)}}).catch(e=>{if(active){setError(errorMessage(e));setAuthReady(true)}});
    return ()=>{active=false;unsubscribe()};
  },[]);

  const refreshHomes=useCallback(async()=>{
    const next=await listHomes();
    setHomes(next);
    const selected=next.find(home=>home.id===homeRef.current);
    if(homeRef.current&&!selected)setHomeId('');
  },[setHomeId]);

  useEffect(()=>{
    if(!session){setHomes([]);setHomeId('');return}
    let active=true;
    setHomesLoading(true);
    void listHomes().then(next=>{
      if(!active)return;
      setHomes(next);
      if(homeRef.current&&!next.some(home=>home.id===homeRef.current))setHomeId('');
    }).catch(e=>{if(active)setError(errorMessage(e))}).finally(()=>{if(active)setHomesLoading(false)});
    return ()=>{active=false};
  },[session?.user.id,setHomeId]);

  useEffect(()=>{
    if(!session||!homeId)return;
    let active=true;
    setLoading(true);
    setLoadedPlan(null);
    void getHomePlan(homeId).then(async plan=>{
      if(!active)return;
      if(!plan){setLoadedPlan({homeId,plan:null,status:'missing'});return}
      const next=await listFurniture(homeId);
      if(active){setItems(next);setLoadedPlan({homeId,plan,status:'ready'})}
    }).catch(e=>{if(active){setLoadedPlan({homeId,plan:null,status:'error'});setError(errorMessage(e))}})
      .finally(()=>{if(active)setLoading(false)});
    return ()=>{active=false};
  },[session?.user.id,homeId,planRevision]);

  const save=useCallback(async(item:Furniture)=>{
    if(!session||!homeRef.current||item.homeId!==homeRef.current)throw new Error('Choose a shared home before saving furniture.');
    await saveFurniture(item);
    if(homeRef.current===item.homeId)setItems(previous=>{
      const exists=previous.some(entry=>entry.id===item.id);
      return exists?previous.map(entry=>entry.id===item.id?item:entry):[...previous,item];
    });
  },[session]);
  const remove=useCallback(async(item:Furniture)=>{
    if(!session||item.homeId!==homeRef.current)throw new Error('Choose a shared home before removing furniture.');
    await deleteFurniture(item.homeId,item.id);
    if(homeRef.current===item.homeId){
      setItems(previous=>previous.filter(entry=>entry.id!==item.id));
      setSelectedId(previous=>previous===item.id?null:previous);
    }
  },[session]);

  const currentPlan=loadedPlan?.homeId===homeId?loadedPlan:null;
  const planStatus=!homeId?'preview':currentPlan?.status??'loading';
  return <FurnitureContext.Provider value={{configured:supabaseConfigured,session,authReady,homesLoading,homes,homeId,setHomeId,refreshHomes,plan:currentPlan?.plan??emptyPlan,planStatus,retryPlan:()=>setPlanRevision(revision=>revision+1),items,selectedId,setSelectedId,dragging,setDragging,loading,error,setError,save,remove}}>{children}</FurnitureContext.Provider>;
}

export function useFurniture(){
  const context=useContext(FurnitureContext);
  if(!context)throw new Error('FurnitureProvider is missing.');
  return context;
}
