import type { DifficultyId, GamePhase } from '../data/gameConfig';
import type { PoiTypeId } from '../data/map';
import type { EliteTraitId, MonsterTypeId } from '../data/monsters';
import type {
  BulletVisualKind,
  HazardKind,
  PlayerLevelUpState,
  ShockwaveKind,
  UpgradeChoice,
  VfxEventKind,
} from '../simulation/types';
import type { VehicleTypeId } from '../data/vehicles';
import type { PrimaryWeaponId } from '../data/weapons';

export const CONVOY_ROOM_NAME = 'convoy';
export const CONVOY_DEFAULT_PORT = 2567;
export const CONVOY_MAX_PLAYERS = 4;
export const CONVOY_MAX_ENEMIES = 200;
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export const CONVOY_MONSTER_TYPES: readonly MonsterTypeId[] = [
  'tuyul',
  'pocong',
  'suster_ngesot',
  'jerangkong',
  'leak',
  'babi_ngepet',
  'banaspati',
  'kuntilanak',
  'kuyang',
  'sundel_bolong',
  'genderuwo',
  'siluman_ular',
  'wewe_gombel',
  'jelangkung',
  'raja_genderuwo',
  'ratu_kuntilanak',
  'banaspati_agung',
  'ular_raksasa',
  'buto_ijo',
];

export const CONVOY_ELITE_TRAITS: readonly EliteTraitId[] = [
  'none',
  'swift',
  'shielded',
  'volatile',
  'splitter',
];

export const CONVOY_BULLET_VISUALS: readonly BulletVisualKind[] = [
  'bullet',
  'flame',
  'spear',
  'arrow',
  'cracker',
  'water',
];

export const CONVOY_HAZARD_KINDS: readonly HazardKind[] = [
  'fire',
  'molotov',
  'net',
  'salt',
  'shock_net',
];

export const CONVOY_SHOCKWAVE_KINDS: readonly ShockwaveKind[] = [
  'kentongan',
  'horn',
  'explosion',
  'whip',
  'revive',
  'shield_break',
];

export const CONVOY_VFX_KINDS: readonly VfxEventKind[] = [
  'hit',
  'kill',
  'ram',
  'slam',
  'xp',
  'heal',
  'tree_break',
  'lightning',
  'explosion',
  'shockwave',
  'revive',
];

export function q2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type LobbyPhase = 'lobby' | 'playing';

export interface LobbyPlayerInfo {
  sessionId: string;
  name: string;
  slot: number;
  vehicleType: VehicleTypeId;
  weaponId: PrimaryWeaponId;
  ready: boolean;
  isHost: boolean;
}

export interface LobbySettings {
  difficulty: DifficultyId;
  durationMinutes: number;
}

export interface LobbyStateSnapshot {
  roomCode: string;
  roomId: string;
  phase: LobbyPhase;
  hostSessionId: string;
  settings: LobbySettings;
  players: LobbyPlayerInfo[];
}

export interface LobbyUpdatePlayerPayload {
  name?: string;
  vehicleType?: VehicleTypeId;
  weaponId?: PrimaryWeaponId;
  ready?: boolean;
}

export interface LobbyUpdateSettingsPayload {
  difficulty?: DifficultyId;
  durationMinutes?: number;
}

export interface LobbyMatchStartedPayload {
  roomCode: string;
  difficulty: DifficultyId;
  durationMinutes: number;
}

export interface RoomLookupResponse {
  found: boolean;
  roomId?: string;
  roomCode?: string;
  players?: number;
  maxPlayers?: number;
  phase?: LobbyPhase;
  error?: string;
}

// Compact tuple formats keeping 200-mob 20 Hz snapshots small (~7-10 KB JSON)
// flags: 1=hitFlash, 2=enraged, 4=isShadowClone, (traitIdx&7)<<3, 64=hasShield, 128=charging
export type ConvoyEnemyTuple = [
  uid: number,
  typeIdx: number,
  x: number,
  z: number,
  heading: number,
  hp: number,
  maxHp: number,
  flags: number,
  hopProgress: number,
];

export type ConvoyBulletTuple = [
  x: number,
  z: number,
  heading: number,
  speed: number,
  visualIdx: number,
  colorHex: number,
  scale: number,
];

export type ConvoyXpOrbTuple = [x: number, z: number, isLarge: 0 | 1];

export type ConvoyEnemyProjTuple = [
  x: number,
  z: number,
  vx: number,
  vz: number,
  radius: number,
  isBoss: 0 | 1,
];

export type ConvoyTelegraphTuple = [
  x: number,
  z: number,
  radius: number,
  progress: number,
  burstTimer: number,
  isMeteor: 0 | 1,
];

export type ConvoyHazardTuple = [
  kindIdx: number,
  x: number,
  z: number,
  originX: number,
  originZ: number,
  radius: number,
  ttl: number,
  maxTtl: number,
];

export type ConvoyMineTuple = [
  x: number,
  z: number,
  radius: number,
  armedTimer: number,
  vortex: 0 | 1,
];

export type ConvoyLightningTuple = [
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  ttl: number,
  maxTtl: number,
  level: number,
  hopIndex: number,
];

export type ConvoyShockwaveTuple = [
  kindIdx: number,
  x: number,
  z: number,
  radius: number,
  age: number,
  duration: number,
  colorHex: number,
  angle: number,
];

export type ConvoyVfxTuple = [
  seq: number,
  kindIdx: number,
  x: number,
  y: number,
  z: number,
  scale: number,
];

export interface ConvoyVehicleSnapshot {
  id: string;
  name?: string;
  slot: number;
  typeId: VehicleTypeId;
  weaponId: PrimaryWeaponId;
  weaponLevel: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  steerAngle: number;
  aimAngle: number;
  aimX: number;
  aimZ: number;
  auxTurretAngle: number;
  auxTurretFlashTimer: number;
  isBoosting: boolean;
  boostRemaining: number;
  boostCooldown: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  disconnected: boolean;
  disconnectTimer: number;
  reviveProgress: number;
  beingRevived: boolean;
  hitFlashTimer: number;
  healFlashTimer: number;
  invulnTimer: number;
  shieldReady: boolean;
  ammo: number;
  maxAmmo: number;
  reloadRemaining: number;
  muzzleFlashTimer: number;
  autoMode: boolean;
  inMud: boolean;
  inRiver: boolean;
  autoLevels: number[];
  lampDroneX: number;
  lampDroneZ: number;
  orbitTorchAngle: number;
  orbitTorches: Array<[number, number]>;
  spikeBumper: boolean;
  cincinApi: boolean;
}

export interface ConvoyWorldSnapshot {
  seq: number;
  seed: number;
  phase: GamePhase;
  difficulty: DifficultyId;
  isEndless: boolean;
  endlessWave: number;
  targetDurationSec: number;
  elapsedTime: number;
  killCount: number;
  level: number;
  xp: number;
  xpToNext: number;
  pendingLevelUps: number;
  isPausedForLevelUp: boolean;
  levelUpTimer: number;
  playerLevelUps?: Record<string, PlayerLevelUpState>;
  rerollsRemaining: number;
  levelUpChoices?: UpgradeChoice[];
  screenShake: number;
  activeBossUid: number;
  poiBannerText: string;
  poiBannerTimer: number;
  poiBannerKind: PoiTypeId | '';
  vehicles: ConvoyVehicleSnapshot[];
  enemies: ConvoyEnemyTuple[];
  bullets: ConvoyBulletTuple[];
  xpOrbs: ConvoyXpOrbTuple[];
  enemyProjectiles: ConvoyEnemyProjTuple[];
  telegraphs: ConvoyTelegraphTuple[];
  hazards: ConvoyHazardTuple[];
  mines: ConvoyMineTuple[];
  lightning: ConvoyLightningTuple[];
  shockwaves: ConvoyShockwaveTuple[];
  vfx: ConvoyVfxTuple[];
  destroyedPropIds?: number[];
  claimedPoiIds?: number[];
  collectedPickupIds?: number[];
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : fallback;
}
