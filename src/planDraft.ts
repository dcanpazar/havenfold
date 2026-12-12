import type {ApartmentPlan} from './planTypes';
import type {Opening,Wall} from './architecture';

export type Side='top'|'right'|'bottom'|'left';
export type DraftOpening={id:string;side:Side;kind:'door'|'window';start:number;width:number};
export type DraftRoom={id:string;name:string;x:number;z:number;width:number;depth:number;openings:DraftOpening[]};
export const GRID_SIZE=12;

export function validateDraft(rooms:DraftRoom[],wallThickness:number,ceilingHeight:number):string|null{
  if(!rooms.length)return 'Draw at least one room.';
  if(!Number.isFinite(wallThickness)||wallThickness<.05||wallThickness>1)return 'Wall thickness must be between 0.05 and 1 m.';
  if(!Number.isFinite(ceilingHeight)||ceilingHeight<2.3||ceilingHeight>6)return 'Ceiling height must be between 2.3 and 6 m.';
  for(const [index,room] of rooms.entries()){
    if(!room.name.trim())return 'Give every room a name.';
    if(![room.x,room.z,room.width,room.depth].every(Number.isFinite)||room.x<0||room.z<0||room.width<.3||room.depth<.3||room.x+room.width>GRID_SIZE||room.z+room.depth>GRID_SIZE)return `${room.name}: room must fit within the grid and be at least 0.3 m wide and deep.`;
    for(const other of rooms.slice(index+1)){
      if(room.x<other.x+other.width-1e-8&&room.x+room.width>other.x+1e-8&&room.z<other.z+other.depth-1e-8&&room.z+room.depth>other.z+1e-8)return `${room.name} overlaps ${other.name}.`;
    }
    for(const opening of room.openings){
      const length=opening.side==='top'||opening.side==='bottom'?room.width:room.depth;
      if(!Number.isFinite(opening.start)||!Number.isFinite(opening.width)||opening.start<0||opening.width<.3||opening.start+opening.width>length+1e-8)return `${room.name}: an opening does not fit its wall.`;
    }
  }
  return null;
}

export function draftToPlan(rooms:DraftRoom[],wallThickness:number,ceilingHeight:number):ApartmentPlan{
  const problem=validateDraft(rooms,wallThickness,ceilingHeight);
  if(problem)throw new Error(problem);
  type Segment={axis:'x'|'z';constant:number;start:number;end:number;openings:Opening[]};
  const segments:Segment[]=[];
  for(const room of rooms){
    const sides:Record<Side,Segment>={
      top:{axis:'x',constant:room.z,start:room.x,end:room.x+room.width,openings:[]},
      bottom:{axis:'x',constant:room.z+room.depth,start:room.x,end:room.x+room.width,openings:[]},
      left:{axis:'z',constant:room.x,start:room.z,end:room.z+room.depth,openings:[]},
      right:{axis:'z',constant:room.x+room.width,start:room.z,end:room.z+room.depth,openings:[]}
    };
    for(const opening of room.openings){
      const side=sides[opening.side];
      side.openings.push({kind:opening.kind,start:side.start+opening.start,width:opening.width});
    }
    segments.push(...Object.values(sides));
  }
  const walls:Wall[]=[];
  for(const axis of ['x','z'] as const){
    const sorted=segments.filter(segment=>segment.axis===axis).sort((a,b)=>a.constant-b.constant||a.start-b.start);
    while(sorted.length){
      const first=sorted.shift()!;
      let end=first.end;
      const openings=[...first.openings];
      while(sorted.length&&Math.abs(sorted[0].constant-first.constant)<1e-8&&sorted[0].start<=end+1e-8){
        const next=sorted.shift()!;
        end=Math.max(end,next.end);
        openings.push(...next.openings);
      }
      const distinct:Opening[]=[];
      for(const opening of openings.sort((a,b)=>a.start-b.start)){
        const previous=distinct[distinct.length-1];
        if(previous&&Math.abs(previous.start-opening.start)<1e-8&&Math.abs(previous.width-opening.width)<1e-8&&previous.kind===opening.kind)continue;
        if(previous&&opening.start<previous.start+previous.width-1e-8)throw new Error('Openings on a shared wall overlap.');
        distinct.push(opening);
      }
      walls.push({axis,x:axis==='x'?first.start:first.constant,z:axis==='z'?first.start:first.constant,length:end-first.start,openings:distinct.map(opening=>({...opening,start:opening.start-first.start}))});
    }
  }
  const minX=Math.min(...rooms.map(room=>room.x)),maxX=Math.max(...rooms.map(room=>room.x+room.width));
  const minZ=Math.min(...rooms.map(room=>room.z)),maxZ=Math.max(...rooms.map(room=>room.z+room.depth));
  return {
    version:2,
    settings:{wallHeight:ceilingHeight,wallThickness,kitchenWallThickness:wallThickness,hallWallThickness:wallThickness,doorHeight:2.1,doorFrameWidth:.04,windowSill:.9,windowHead:2.2},
    rooms:rooms.map(room=>({id:room.id,name:room.name.trim(),x:room.x,z:room.z,width:room.width,depth:room.depth,area:room.width*room.depth,finish:'oak',note:'Dimensions were entered in the plan editor.'})),
    walls,thresholds:[],balconyRails:[],modelCenter:{x:(minX+maxX)/2,z:(minZ+maxZ)/2}
  };
}
