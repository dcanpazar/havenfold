import type {Wall,WallPiece} from './architecture';
import type {PlanSettings} from './planTypes';

export function wallPieces(wall:Wall,height:number,settings:PlanSettings):WallPiece[]{
  const thickness=wall.thickness??settings.wallThickness;
  let pieces:WallPiece[]=[];
  const add=(start:number,length:number,bottom:number,pieceHeight:number)=>{
    if(length>0&&pieceHeight>0)pieces.push({start,length,bottom,height:pieceHeight,thickness,offset:0});
  };
  let last=0;
  for(const opening of wall.openings??[]){
    add(last,opening.start-last,0,height);
    if(opening.kind==='window')add(opening.start,opening.width,0,Math.min(height,settings.windowSill));
    const head=opening.kind==='door'?settings.doorHeight:opening.head??settings.windowHead;
    if(opening.lintel!==false)add(opening.start,opening.width,head,height-head);
    last=opening.start+opening.width;
  }
  add(last,wall.length-last,0,height);
  for(const recess of wall.recesses??[]){
    pieces=pieces.flatMap(piece=>{
      const start=Math.max(piece.start,recess.start);
      const end=Math.min(piece.start+piece.length,recess.start+recess.width);
      const bottom=Math.max(piece.bottom,recess.bottom);
      const top=Math.min(piece.bottom+piece.height,recess.bottom+recess.height);
      if(start>=end||bottom>=top)return [piece];
      const parts:WallPiece[]=[];
      const part=(s:number,l:number,b:number,h:number,t=piece.thickness,offset=piece.offset)=>{
        if(l>0&&h>0)parts.push({start:s,length:l,bottom:b,height:h,thickness:t,offset});
      };
      part(piece.start,start-piece.start,piece.bottom,piece.height);
      part(end,piece.start+piece.length-end,piece.bottom,piece.height);
      part(start,end-start,piece.bottom,bottom-piece.bottom);
      part(start,end-start,top,piece.bottom+piece.height-top);
      part(start,end-start,bottom,top-bottom,piece.thickness-recess.depth,piece.offset-recess.depth/2);
      return parts;
    });
  }
  return pieces;
}
