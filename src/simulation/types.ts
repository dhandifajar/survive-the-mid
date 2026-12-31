import type { VehicleTypeId } from '../data/vehicles';
import type { PrimaryWeaponId } from '../data/weapons';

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
  weaponId: PrimaryWeaponId;
  aimAngle: number;
  aimDir: Vec2;
  ammo: number;
  maxAmmo: number;
  reloadRemaining: number;
  fireCooldown: number;
  autoMode: boolean;
  muzzleFlashTimer: number;
}

export interface BulletState {
  active: boolean;
  ownerVehicleId: string;
  position: Vec2;
  velocity: Vec2;
  heading: number;
  radius: number;
  damage: number;
  remainingRange: number;
}

export interface EnemyState {
  id: string;
  active: boolean;
  position: Vec2;
  radius: number;
  hp: number;
  maxHp: number;
}

export interface SimulationState {
  elapsedTime: number;
  rngState: number;
  vehicles: VehicleState[];
  bullets: BulletState[];
  activeBulletCount: number;
  enemies: EnemyState[];
}
