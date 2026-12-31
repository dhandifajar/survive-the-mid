export type VehicleTypeId = 'van';

export interface VehicleConfig {
  id: VehicleTypeId;
  name: string;
  maxHp: number;
  width: number;
  height: number;
  length: number;
  color: number;
}

export const VEHICLES: Record<VehicleTypeId, VehicleConfig> = {
  van: {
    id: 'van',
    name: 'Van',
    maxHp: 100,
    width: 1.9,
    height: 1.5,
    length: 3.6,
    color: 0xd99b43,
  },
};
