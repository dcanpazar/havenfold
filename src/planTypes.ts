import type {Room,Wall,Heater} from './architecture';

export type PlanSettings = {wallHeight:number;wallThickness:number;kitchenWallThickness:number;hallWallThickness:number;doorHeight:number;doorFrameWidth:number;windowSill:number;windowHead:number};
export type ApartmentPlan = {
  version:1|2;
  settings:PlanSettings;
  rooms:Room[];
  walls:Wall[];
  thresholds:{x:number;z:number;width:number;depth:number}[];
  balconyRails:(number|'x'|'z')[][];
  modelCenter:{x:number;z:number};
  longRoomDetails?:{beam:{x:number;z:number;width:number;depth:number;drop:number};window:{start:number;width:number;z:number;frame:number;sillDepth:number;sillThickness:number}};
  kitchenAlcove?:{x:number;z:number;width:number;depth:number};
  kitchenHeater?:Heater;
  longRoomHeater?:Heater;
  bedroomHeater?:Heater;
  livingRoomHeater?:Heater;
  bathroomFixtures?:{
    toilet:{x:number;z:number;depth:number;width:number};
    sink:{x:number;z:number;depth:number;width:number};
    tub:{x:number;z:number;depth:number;width:number;height:number};
  };
};
