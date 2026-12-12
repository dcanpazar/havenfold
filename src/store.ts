import {create} from 'zustand';
type State={selected:string|null; view:'3d'|'2d'; perspective:boolean; walk:boolean; walls:'cutaway'|'full'|'hidden'; labels:boolean; dimensions:boolean; grid:boolean; dark:boolean; sidebar:boolean; reset:number; set:(value:Partial<Omit<State,'set'>>)=>void};
export const useStudio=create<State>(set=>({selected:null,view:'3d',perspective:true,walk:false,walls:'full',labels:true,dimensions:false,grid:false,dark:true,sidebar:true,reset:0,set:value=>set(value)}));
