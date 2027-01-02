import type { EvolutionId } from '../data/evolutions';
import type { DifficultyId, GamePhase } from '../data/gameConfig';
import type { PoiTypeId } from '../data/map';
import type { EliteTraitId, MonsterTypeId } from '../data/monsters';
import type {
  AutoWeaponId,
  ItemRarity,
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

export type VfxEventKind =
  | 'hit'
  | 'kill'
  | 'ram'
  | 'slam'
  | 'xp'
  | 'heal'
  | 'tree_break'
  | 'lightning'
  | 'explosion'
  | 'shockwave'
  | 'revive';

export interface VfxEvent {
  seq: number;
  kind: VfxEventKind;
  x: number;
  y: number;
  z: number;
  scale: number;
}

export type HazardKind = 'fire' | 'molotov' | 'net' | 'salt' | 'shock_net';

export interface HazardZoneState {
  active: boolean;
  kind: HazardKind;
  x: number;
  z: number;
  originX: number;
  originZ: number;
  radius: number;
  dps: number;
  slowFactor: number;
  ttl: number;
  maxTtl: number;
  tickTimer: number;
  canDestroyTrees: boolean;
}

export interface MineState {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  damage: number;
  vortex: boolean;
  ttl: number;
  armedTimer: number;
}

export type ShockwaveKind =
  | 'kentongan'
  | 'horn'
  | 'explosion'
  | 'whip'
  | 'revive'
  | 'shield_break';

export interface ShockwaveFx {
  active: boolean;
  kind: ShockwaveKind;
  x: number;
  z: number;
  radius: number;
  age: number;
  duration: number;
  colorHex: number;
  angle: number;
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
  isMeteor: boolean;
  damage: number;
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
  rarity: ItemRarity;
  name: string;
  currentLevel: number;
  nextLevel: number;
  description: string;
  comboLabel?: string;
}

export interface PlayerLevelUpState {
  vehicleId: string;
  choices: UpgradeChoice[];
  rerollsRemaining: number;
  picked: boolean;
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
  displayName?: string;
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
  invulnTimer: number;
  destroyed: boolean;
  disconnected: boolean;
  disconnectTimer: number;
  reviveProgress: number;
  beingRevived: boolean;
  rerollsRemaining: number;
  inMud: boolean;
  inRiver: boolean;
  width: number;
  height: number;
  length: number;
  weaponId: PrimaryWeaponId;
  weaponLevel: number;
  autoWeaponLevels: Record<AutoWeaponId, number>;
  passiveLevels: Record<PassiveModuleId, number>;
  evolutions: Record<EvolutionId, boolean>;
  sideSawTimer: number;
  roofTurretTimer: number;
  roofTurretAngle: number;
  roofTurretFlashTimer: number;
  rearMineTimer: number;
  orbitTorchAngle: number;
  orbitTorches: OrbitTorchPos[];
  teslaTimer: number;
  lampDroneAngle: number;
  lampDronePos: Vec2;
  lampDroneTickTimer: number;
  flameExhaustTimer: number;
  kentonganTimer: number;
  netTimer: number;
  molotovTimer: number;
  sonicHornTimer: number;
  chainWhipTimer: number;
  chainWhipSide: number;
  bambuTimer: number;
  saltTimer: number;
  shieldReady: boolean;
  shieldCooldown: number;
  shieldMaxCooldown: number;
  revivesUsed: number;
  electricFenceCooldown: number;
  moncongCooldown: number;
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

export type BulletVisualKind =
  | 'bullet'
  | 'flame'
  | 'spear'
  | 'arrow'
  | 'cracker'
  | 'water';

export interface BulletExtras {
  pierceLeft?: number;
  explosionRadius?: number;
  slowFactor?: number;
  slowDuration?: number;
  knockback?: number;
  colorHex?: number;
  scale?: number;
  healsOwner?: boolean;
  dragsEnemies?: boolean;
  clusterCount?: number;
  visualKind?: BulletVisualKind;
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
  pierceLeft: number;
  explosionRadius: number;
  slowFactor: number;
  slowDuration: number;
  knockback: number;
  colorHex: number;
  scale: number;
  healsOwner: boolean;
  dragsEnemies: boolean;
  clusterCount: number;
  visualKind: BulletVisualKind;
  lastHitEnemyUid: number;
}

export interface EnemyState {
  uid: number;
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
  slowFactor: number;
  slowTimer: number;
  animPhase: number;
  hopProgress: number;
  slamTimer: number;
  slamWindup: number;
  telegraphIndex: number;
  rangedTimer: number;
  enraged: boolean;
  eliteTrait: EliteTraitId;
  eliteShield: number;
  revivedOnce: boolean;
  specialTimer: number;
  chargeWindup: number;
  chargeActiveTimer: number;
  chargeDirX: number;
  chargeDirZ: number;
  stolenXp: number;
  isShadowClone: boolean;
}

export interface SimulationState {
  phase: GamePhase;
  selectedVehicleType: VehicleTypeId;
  selectedWeaponId: PrimaryWeaponId;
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
  hazardZones: HazardZoneState[];
  mines: MineState[];
  shockwaves: ShockwaveFx[];
  enemyProjectiles: EnemyProjectileState[];
  telegraphs: GroundTelegraph[];
  vfxEvents: VfxEvent[];
  vfxSeq: number;
  hitstopTimer: number;
  screenShake: number;
  bossSpawnedOnce: boolean;
  bossesSpawnedCount: number;
  eliteSpawnTimer: number;
  postBossCalmTimer: number;
  activeBossIndex: number;
  level: number;
  xp: number;
  xpToNext: number;
  pendingLevelUps: number;
  isPausedForLevelUp: boolean;
  levelUpTimer: number;
  playerLevelUps: Record<string, PlayerLevelUpState>;
  rerollsRemaining: number;
  levelUpChoices: UpgradeChoice[];
  nextLevelUpRareBoost: boolean;
  poiBannerText: string;
  poiBannerTimer: number;
  poiBannerKind: PoiTypeId | '';
}
