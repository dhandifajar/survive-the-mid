import type { VehicleTypeId } from '../data/vehicles';

export interface Vec2 {
  x: number;
  z: number;
}

export interface VehicleCommand {
  vehicleId: string;
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  firing: boolean;
  boost: boolean;
  reload: boolean;
  autoMode: boolean;
}

export interface VehicleState {
  id: string;
  typeId: VehicleTypeId;
  position: Vec2;
  velocity: Vec2;
  heading: number;
  speed: number;
  steerAngle: number;
  isBoosting: boolean;
  boostRemaining: number;
  boostCooldown: number;
  hp: number;
  maxHp: number;
  width: number;
  height: number;
  length: number;
}

export interface SimulationState {
  elapsedTime: number;
  vehicles: VehicleState[];
}
