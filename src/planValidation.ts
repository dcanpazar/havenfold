import type {ApartmentPlan} from './planTypes';

const object=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const numbers=(value:unknown,keys:string[])=>object(value)&&keys.every(key=>typeof value[key]==='number'&&Number.isFinite(value[key]));
const positive=(value:unknown,keys:string[])=>numbers(value,keys)&&object(value)&&keys.every(key=>Number(value[key])>0);
const array=(value:unknown,check:(entry:unknown)=>boolean)=>Array.isArray(value)&&value.every(check);
const heater=(value:unknown)=>numbers(value,['x','z','width','depth','height','bottom'])&&positive(value,['width','depth','height'])&&object(value)&&(value.axis==='x'||value.axis==='z');
const fixture=(value:unknown)=>numbers(value,['x','z','width','depth'])&&positive(value,['width','depth']);

export function isApartmentPlan(value:unknown):value is ApartmentPlan{
  if(!object(value)||(value.version!==1&&value.version!==2))return false;
  if(!numbers(value.settings,['wallHeight','wallThickness','kitchenWallThickness','hallWallThickness','doorHeight','doorFrameWidth','windowSill','windowHead']))return false;
  if(!positive(value.settings,['wallHeight','wallThickness','kitchenWallThickness','hallWallThickness','doorHeight','doorFrameWidth','windowSill','windowHead']))return false;
  if(!Array.isArray(value.rooms)||!value.rooms.length||!array(value.rooms,room=>numbers(room,['x','z','width','depth','area'])&&positive(room,['width','depth','area'])&&object(room)&&typeof room.id==='string'&&typeof room.name==='string'&&typeof room.note==='string'&&['oak','tile','stone'].includes(String(room.finish))))return false;
  if(!Array.isArray(value.walls)||!value.walls.length||!array(value.walls,wall=>numbers(wall,['x','z','length'])&&positive(wall,['length'])&&object(wall)&&(wall.axis==='x'||wall.axis==='z')
    &&(wall.thickness===undefined||typeof wall.thickness==='number'&&Number.isFinite(wall.thickness))
    &&(wall.openings===undefined||array(wall.openings,opening=>numbers(opening,['start','width'])&&object(opening)&&(opening.kind==='door'||opening.kind==='window')&&(opening.lintel===undefined||typeof opening.lintel==='boolean')&&(opening.head===undefined||typeof opening.head==='number'&&Number.isFinite(opening.head))))
    &&(wall.recesses===undefined||array(wall.recesses,recess=>numbers(recess,['start','width','bottom','height','depth'])))))return false;
  if(!array(value.thresholds,entry=>numbers(entry,['x','z','width','depth'])))return false;
  if(!array(value.balconyRails,entry=>Array.isArray(entry)&&entry.length===4&&entry.slice(0,3).every(n=>typeof n==='number'&&Number.isFinite(n))&&(entry[3]==='x'||entry[3]==='z')))return false;
  if(!numbers(value.modelCenter,['x','z']))return false;
  if(value.version===2)return ['longRoomDetails','kitchenAlcove','kitchenHeater','longRoomHeater','bedroomHeater','livingRoomHeater','bathroomFixtures'].every(key=>value[key]===undefined);
  if(!numbers(value.kitchenAlcove,['x','z','width','depth']))return false;
  if(!object(value.longRoomDetails)||!numbers(value.longRoomDetails.beam,['x','z','width','depth','drop'])||!numbers(value.longRoomDetails.window,['start','width','z','frame','sillDepth','sillThickness']))return false;
  if(![value.kitchenHeater,value.longRoomHeater,value.bedroomHeater,value.livingRoomHeater].every(heater))return false;
  return object(value.bathroomFixtures)&&fixture(value.bathroomFixtures.toilet)&&fixture(value.bathroomFixtures.sink)&&fixture(value.bathroomFixtures.tub)&&numbers(value.bathroomFixtures.tub,['height']);
}
