import type { MonsterTypeId } from '../data/monsters';
import type { VehicleTypeId } from '../data/vehicles';
import type { PrimaryWeaponId } from '../data/weapons';
import type { SpatialGrid } from './spatialGrid';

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
  collisionRadius: number;
  damageCooldown: number;
  hitFlashTimer: number;
  destroyed: boolean;
  width: number;
  height: number;
  length: number;
  weaponId: PrimaryWeaponId;
  aimAngle: number;
  aimDir: Vec2;
  autoTargetActive: boolean;
  autoTargetPos: Vec2;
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
  typeId: MonsterTypeId;
  active: boolean;
  position: Vec2;
  heading: number;
  radius: number;
  hp: number;
  maxHp: number;
  knockbackVx: number;
  knockbackVz: number;
  hitFlashTimer: number;
  ramCooldown: number;
  animPhase: number;
}

export interface SimulationState {
  elapsedTime: number;
  rngState: number;
  vehicles: VehicleState[];
  bullets: BulletState[];
  activeBulletCount: number;
  enemies: EnemyState[];
  activeEnemyCount: number;
  targetEnemyCount: number;
  spawnTimer: number;
  killCount: number;
  nextEnemyUid: number;
  spatialGrid: SpatialGrid;
}
