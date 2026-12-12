/** Dimensions and x/z are in metres; rotation is in radians. IDs are UUIDs. */
export type Furniture = {
  id: string;
  homeId: string;
  name: string;
  sourceUrl: string | null;
  width: number;
  height: number;
  depth: number;
  x: number;
  z: number;
  rotation: number;
};
