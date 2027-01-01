import type { DifficultyId, GamePhase } from '../data/gameConfig';
import type { MonsterTypeId } from '../data/monsters';
import type {
  AutoWeaponId,
  PassiveModuleId,
  UpgradeCategory,
  UpgradeId,
} from '../data/upgrades';
import type { VehicleTypeId } from '../data/vehicles';
import type { PrimaryWeaponId } from '../data/weapons';
import type { ChunkMapState } from './chunkMap';
import type { SpatialGrid } from './spatialGrid';

export interface Vec2 {
  x: number;
  z: number;
}

export type VfxEventKind = 'hit' | 'kill' | 'ram' | 'slam' | 'xp' | 'heal' | 'tree_break' | 'lightning';

export interface VfxEvent {
  seq: number;
  kind: VfxEventKind;
  x: number;
  y: number;
  z: number;
  scale: number;
}

export interface GroundTelegraph {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  progress: number;
  elapsed: number;
  duration: number;
  burstTimer: number;
}

export interface OrbitTorchPos {
  active: boolean;
  x: number;
  z: number;
}

export interface LightningBoltFx {
  active: boolean;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  ttl: number;
  maxTtl: number;
  level: number;
  hopIndex: number;
}

export interface EnemyProjectileState {
  active: boolean;
  position: Vec2;
  velocity: Vec2;
  radius: number;
  damage: number;
  ttl: number;
  isBossShot: boolean;
}

export interface XpOrbState {
  active: boolean;
  position: Vec2;
  value: number;
  isLarge: boolean;
  magnetizedBy: string;
}

export interface UpgradeChoice {
  id: UpgradeId;
  category: UpgradeCategory;
  name: string;
  currentLevel: number;
  nextLevel: number;
  description: string;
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
  bonusMaxHp: number;
  healFlashTimer: number;
  collisionRadius: number;
  damageCooldown: number;
  hitFlashTimer: number;
  destroyed: boolean;
  inMud: boolean;
  inRiver: boolean;
  width: number;
  height: number;
  length: number;
  weaponId: PrimaryWeaponId;
  weaponLevel: number;
  autoWeaponLevels: Record<AutoWeaponId, number>;
  passiveLevels: Record<PassiveModuleId, number>;
  sideSawTimer: number;
  orbitTorchAngle: number;
  orbitTorches: OrbitTorchPos[];
  teslaTimer: number;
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
  auxTurretAngle: number;
  auxTurretCooldown: number;
  auxTurretFlashTimer: number;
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
  canDestroyTrees: boolean;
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
  torchHitCooldown: number;
  animPhase: number;
  hopProgress: number;
  slamTimer: number;
  slamWindup: number;
  telegraphIndex: number;
  rangedTimer: number;
  enraged: boolean;
}

export interface SimulationState {
  phase: GamePhase;
  selectedVehicleType: VehicleTypeId;
  difficulty: DifficultyId;
  isEndless: boolean;
  endlessWave: number;
  nextBossTime: number;
  targetDurationSec: number;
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
  chunkMap: ChunkMapState;
  xpOrbs: XpOrbState[];
  activeXpOrbCount: number;
  lightningBolts: LightningBoltFx[];
  enemyProjectiles: EnemyProjectileState[];
  telegraphs: GroundTelegraph[];
  vfxEvents: VfxEvent[];
  vfxSeq: number;
  hitstopTimer: number;
  screenShake: number;
  bossSpawnedOnce: boolean;
  activeBossIndex: number;
  level: number;
  xp: number;
  xpToNext: number;
  pendingLevelUps: number;
  isPausedForLevelUp: boolean;
  rerollsRemaining: number;
  levelUpChoices: UpgradeChoice[];
}
