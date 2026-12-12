import {wallPieces as planWallPieces} from './planGeometry';
export type Room = {id:string; name:string; width:number; depth:number; x:number; z:number; area:number; finish:'oak'|'tile'|'stone'; note:string};
// Metres; x increases right, z towards the apartment entrance in the reference image.
export const settings = {wallHeight:2.6,wallThickness:0.40,kitchenWallThickness:0.18,hallWallThickness:0.40,doorHeight:2.1,doorFrameWidth:0.04,windowSill:0.9,windowHead:2.2};
// Video confirms facing doors; user clarifies bedroom doorway is near the wall midpoint.
// Facing east into the room, right is increasing z. Exact offsets remain provisional.
export const layout = {
  bedroomWallZ:2.42, bedroomWallLength:3.40, bedroomDoorPosition:0.50,
  livingDoorWidth:0.95, bedroomDoorWidth:0.90, mainFacadeZ:0,
  livingDepth:5.31, livingWidth:3.55, livingX:5.79,
  kitchenBedroomFacadeX:0, kitchenZ:6.14, kitchenWidth:2.99, kitchenDepth:2.23,
  kitchenRightReturn:.30, kitchenSideDoorWidth:0.90, kitchenWindowOffset:0.15,
  bathroomDoorWidth:0.85, bathroomZ:5.49, bathroomDepth:3.14,
};
const hallLeftWallX=4.14;
const hallRightWallX=layout.livingX-.09;
const hallFloorX=4.23;
const hallClearWidth=hallRightWallX-hallLeftWallX-settings.hallWallThickness;
const hallFloorWidth=hallRightWallX-settings.hallWallThickness/2-hallFloorX;
const longDoorWidth=.95;
const longDoorCentre=(hallLeftWallX+hallRightWallX)/2;
const longDoorStart=longDoorCentre-longDoorWidth/2;
const bathroomRight=hallRightWallX+2+settings.wallThickness;
// Position is a fraction of the bedroom wall length; 0.50 approximates the reported near-middle placement.
const sharedDoorCentre=layout.bedroomWallZ+layout.bedroomWallLength*layout.bedroomDoorPosition;
const bedroomDoorZ=sharedDoorCentre-layout.bedroomDoorWidth/2;
const livingDoorZ=sharedDoorCentre-layout.livingDoorWidth/2;
// The indoor rooms share the flat façade; only the balcony projects beyond it.
const livingTop=layout.mainFacadeZ;
const livingBottom=livingTop+layout.livingDepth;
const livingRightReturn=livingBottom-(livingDoorZ+layout.livingDoorWidth);
const livingRight=layout.livingX+layout.livingWidth;
// Both window openings share the flat exterior plane confirmed by the user.
const kitchenRight=layout.kitchenBedroomFacadeX+layout.kitchenWidth;
const kitchenDoorCentre=layout.kitchenZ+layout.kitchenRightReturn+layout.kitchenSideDoorWidth/2;
const kitchenSideDoorZ=kitchenDoorCentre-layout.kitchenSideDoorWidth/2;
const bathroomDoorZ=kitchenDoorCentre-layout.bathroomDoorWidth/2;
const balconyX=layout.livingX+(layout.livingWidth-2.94)/2;
const balconyZ=livingTop-0.18-1.40;
const livingWindowWidth=1.94;
const balconyDoorWidth=1.00;
const balconyDoorX=balconyX+livingWindowWidth;
const longRoomBeamX=4.35;
const longRoomBeamWidth=.25;
const longRoomWindowWidth=1.27;
const longRoomWindowStart=longRoomBeamX-longRoomBeamWidth/2-.05-longRoomWindowWidth;
const bedroomWindowCentre=3.85;
const bedroomWindowWidth=1.20;
export const rooms:Room[] = [
{id:'long',name:'Long room',x:0,z:layout.mainFacadeZ,width:hallRightWallX-.12,depth:2.24,area:10.26,finish:'oak',note:'Reference length is 4.58 m to the door frame; the full entrance zone and model envelope are approximate. The doorway is centered on the widened hallway. The window is near the ceiling beam, with a recessed radiator beneath it. The radiator and recess dimensions are provisional.'},
{id:'bedroom',name:'Bedroom',x:layout.kitchenBedroomFacadeX,z:layout.bedroomWallZ,width:4.05,depth:layout.bedroomWallLength,area:13.77,finish:'oak',note:'Doorway is near the midpoint of the hallway-facing wall, per your clarification, and faces the living-room doorway. Modelled at the midpoint provisionally: about 1.25 m of wall on each side of the 0.90 m opening. Room is 4.05 × 3.40 m. The 1.20 × 1.20 m window has a recessed radiator beneath it. Its exterior wall aligns with the kitchen along the flat façade. Exact door and radiator dimensions need measuring.'},
{id:'living',name:'Living room',x:layout.livingX,z:livingTop,width:layout.livingWidth,depth:layout.livingDepth,area:18.85,finish:'oak',note:`Outer wall aligns with the long-room façade; only the balcony projects beyond it. The radiator sits beneath the window, left of the balcony door as viewed from the room. Their sizes and offsets are estimated from the photo. The hallway doorway faces the near-centred bedroom doorway. With the retained room dimensions, the wall on your right as you enter is about ${livingRightReturn.toFixed(2)} m.`},
{id:'kitchen',name:'Kitchen',x:layout.kitchenBedroomFacadeX,z:layout.kitchenZ,width:layout.kitchenWidth,depth:layout.kitchenDepth,area:6.67,finish:'tile',note:'Window wall is aligned with the square-bedroom window wall along one continuous, flat exterior façade. The window is offset to the right as seen from the kitchen entrance; a radiator sits to its left. Window and radiator dimensions and offsets are estimated from photos. Kitchen remains 2.99 × 2.23 m. The doorway faces the bathroom, with a shorter wall on the right when viewed from the bathroom. That wall length is provisional.'},
{id:'hall',name:'Hallway',x:hallFloorX,z:2.42,width:hallFloorWidth,depth:6.13,area:6.40,finish:'oak',note:`Hallway clear width is provisionally ${hallClearWidth.toFixed(2)} m between 0.40 m walls. Its long-room doorway is centered; length, alcove and exact offsets remain approximate.`},
{id:'bath',name:'Bathroom',x:layout.livingX,z:layout.bathroomZ,width:bathroomRight-.09-layout.livingX,depth:layout.bathroomDepth,area:3.70,finish:'tile',note:'The bathroom remains against the living-room wall and extends toward the entrance so its doorway faces the kitchen doorway. The clear distance from the doorway wall to the toilet and sink wall is approximately 2 m. The door faces the toilet and sink, with the bathtub on the right. The extension and fixture dimensions are provisional; the displayed area is the original reference estimate.'},
{id:'balcony',name:'Balcony',x:balconyX,z:balconyZ,width:2.94,depth:1.40,area:4.12,finish:'stone',note:'The balcony is the only projection beyond the shared long-room/living-room façade. Clear dimensions 2.94 × 1.40 m; railing height assumed 1.05 m.'}
];
export type Heater = {x:number;z:number;width:number;depth:number;height:number;bottom:number;axis:'x'|'z'};
export const kitchenHeater:Heater = {
  x:layout.kitchenBedroomFacadeX+settings.kitchenWallThickness/2+.06,
  z:layout.kitchenZ+layout.kitchenDepth-.44,
  width:.64, depth:.12, height:.65, bottom:.10, axis:'z'
};
export const longRoomHeater:Heater = {
  x:longRoomWindowStart+longRoomWindowWidth/2,
  z:layout.mainFacadeZ-.09+settings.wallThickness/2-.06,
  width:1.07,depth:.12,height:.65,bottom:.10,axis:'x'
};
export const bedroomHeater:Heater = {
  x:layout.kitchenBedroomFacadeX+settings.wallThickness/2-.06,
  z:bedroomWindowCentre,
  width:1.04,depth:.12,height:.65,bottom:.10,axis:'z'
};
export const livingRoomHeater:Heater = {
  x:balconyX+livingWindowWidth/2,
  z:layout.mainFacadeZ-.09+settings.wallThickness/2+.06,
  width:1.55,depth:.12,height:.65,bottom:.10,axis:'x'
};
export type Opening = {start:number; width:number; kind:'door'|'window'; lintel?:boolean; head?:number};
export type WallRecess = {start:number;width:number;bottom:number;height:number;depth:number};
export type Wall = {x:number; z:number; length:number; axis:'x'|'z'; thickness?:number; openings?:Opening[]; recesses?:WallRecess[]};
export type WallPiece = {start:number;length:number;bottom:number;height:number;thickness:number;offset:number};
const heaterRecess=(heater:Heater,start:number):WallRecess=>({
  start:start-heater.width/2-.04,width:heater.width+.08,
  bottom:heater.bottom-.03,height:heater.height+.06,depth:heater.depth+.03
});

export function wallPieces(wall:Wall,height:number,planSettings=settings):WallPiece[]{
  return planWallPieces(wall,height,planSettings);
}
export const walls:Wall[] = [
// A single straight façade contains the long-room window and living-room balcony access.
{x:0,z:layout.mainFacadeZ-.09,length:livingRight+.09,axis:'x',openings:[{start:longRoomWindowStart,width:longRoomWindowWidth,kind:'window'},{start:balconyX,width:livingWindowWidth,kind:'window'},{start:balconyDoorX,width:balconyDoorWidth,kind:'door'}],recesses:[heaterRecess(longRoomHeater,longRoomHeater.x)]},
// Continuous façade: no invented step or exterior gap between bedroom and kitchen.
{x:layout.kitchenBedroomFacadeX,z:0,length:6.05,axis:'z',openings:[{start:bedroomWindowCentre-bedroomWindowWidth/2,width:bedroomWindowWidth,kind:'window',head:settings.windowSill+1.20}],recesses:[heaterRecess(bedroomHeater,bedroomHeater.z)]},
{x:layout.kitchenBedroomFacadeX,z:6.05,length:8.46-6.05,axis:'z',thickness:settings.kitchenWallThickness,openings:[{start:layout.kitchenZ+layout.kitchenWindowOffset-6.05,width:1.2,kind:'window'}]},
{x:hallRightWallX,z:0,length:2.42,axis:'z'},
{x:0,z:2.33,length:hallRightWallX,axis:'x',thickness:settings.hallWallThickness,openings:[{start:longDoorStart,width:longDoorWidth,kind:'door'}]},
{x:4.14,z:layout.bedroomWallZ,length:layout.bedroomWallLength,axis:'z',thickness:settings.hallWallThickness,openings:[{start:bedroomDoorZ-layout.bedroomWallZ,width:layout.bedroomDoorWidth,kind:'door'}]},
{x:0,z:5.91,length:kitchenRight+.09,axis:'x',thickness:settings.kitchenWallThickness},
{x:kitchenRight+.09,z:5.91,length:4.14+settings.hallWallThickness/2-kitchenRight-.09,axis:'x'},
{x:layout.kitchenBedroomFacadeX,z:6.05,length:layout.kitchenWidth+.09+settings.kitchenWallThickness/2,axis:'x',thickness:settings.kitchenWallThickness},
{x:layout.kitchenBedroomFacadeX,z:8.46,length:4.23-layout.kitchenBedroomFacadeX,axis:'x',thickness:settings.kitchenWallThickness},
{x:hallFloorX,z:8.46,length:hallRightWallX-hallFloorX,axis:'x',thickness:settings.hallWallThickness,openings:[{start:longDoorStart-hallFloorX,width:longDoorWidth,kind:'door'}]},
{x:kitchenRight+.09,z:layout.kitchenZ,length:layout.kitchenDepth,axis:'z',thickness:settings.kitchenWallThickness,openings:[{start:kitchenSideDoorZ-6.14,width:layout.kitchenSideDoorWidth,kind:'door'}]},
{x:4.14,z:layout.kitchenZ,length:layout.kitchenDepth,axis:'z',thickness:settings.hallWallThickness,openings:[{start:0,width:kitchenSideDoorZ+layout.kitchenSideDoorWidth-layout.kitchenZ,kind:'door',lintel:false}]},
// One continuous hall-side boundary, with correctly placed room openings.
{x:hallRightWallX,z:layout.bedroomWallZ,length:8.55-layout.bedroomWallZ,axis:'z',thickness:settings.hallWallThickness,openings:[{start:livingDoorZ-layout.bedroomWallZ,width:layout.livingDoorWidth,kind:'door'},{start:bathroomDoorZ-layout.bedroomWallZ,width:layout.bathroomDoorWidth,kind:'door'}]},
{x:livingRight+.09,z:livingTop-.09,length:layout.livingDepth+.18,axis:'z'},
{x:hallRightWallX,z:livingBottom+.09,length:livingRight+.18-hallRightWallX,axis:'x'},
{x:hallRightWallX,z:layout.bathroomZ+layout.bathroomDepth+.09,length:bathroomRight-hallRightWallX,axis:'x'},
{x:bathroomRight,z:layout.bathroomZ-.09,length:layout.bathroomDepth+.18,axis:'z'}
];
export const thresholds = [
{x:longDoorCentre,z:2.33,width:longDoorWidth,depth:settings.hallWallThickness},
{x:4.14,z:bedroomDoorZ+layout.bedroomDoorWidth/2,width:settings.hallWallThickness,depth:layout.bedroomDoorWidth},
{x:hallRightWallX,z:livingDoorZ+layout.livingDoorWidth/2,width:settings.hallWallThickness,depth:layout.livingDoorWidth},
{x:hallRightWallX,z:bathroomDoorZ+layout.bathroomDoorWidth/2,width:settings.hallWallThickness,depth:layout.bathroomDoorWidth},
{x:balconyDoorX+balconyDoorWidth/2,z:livingTop-.09,width:balconyDoorWidth,depth:settings.wallThickness}
];
export const balconyRails:(number|'x'|'z')[][] = [
[balconyX+1.47,balconyZ,2.94,'x'],[balconyX,balconyZ+.7,1.4,'z'],[balconyX+2.94,balconyZ+.7,1.4,'z']
];
export const modelCenter = {x:livingRight/2,z:(balconyZ+8.55)/2};

// Photo references: first and last photos only. Dimensions below are provisional.
export const longRoomDetails = {
  beam: {x:longRoomBeamX,z:1.12,width:longRoomBeamWidth,depth:2.24,drop:0.28},
  window: {start:longRoomWindowStart,width:longRoomWindowWidth,z:layout.mainFacadeZ-.09,frame:0.055,sillDepth:0.28,sillThickness:0.04}
};

const bathroomInnerFarX=bathroomRight-settings.wallThickness/2;
const bathroomInnerRightZ=layout.bathroomZ+layout.bathroomDepth+.09-settings.wallThickness/2;
export const bathroomFixtures = {
  toilet:{x:bathroomInnerFarX-.33,z:kitchenDoorCentre-.39,depth:.66,width:.42},
  sink:{x:bathroomInnerFarX-.24,z:kitchenDoorCentre+.39,depth:.48,width:.60},
  tub:{x:bathroomInnerFarX-1,z:bathroomInnerRightZ-.38,depth:2,width:.76,height:.52}
};

// Extend the floor to the adjoining wall so the alcove has no gap at the junction.
const kitchenAlcoveStart=5.91+settings.wallThickness/2;
export const kitchenAlcove = {x:(kitchenRight+4.23)/2,z:(kitchenAlcoveStart+layout.kitchenZ+layout.kitchenDepth)/2,width:4.23-kitchenRight,depth:layout.kitchenZ+layout.kitchenDepth-kitchenAlcoveStart};

export const apartmentPlan = {
  version: 1 as const, settings, rooms, walls, thresholds, balconyRails, modelCenter,
  longRoomDetails, kitchenAlcove, kitchenHeater, longRoomHeater, bedroomHeater,
  livingRoomHeater, bathroomFixtures
};
