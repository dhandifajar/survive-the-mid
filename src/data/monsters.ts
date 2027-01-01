export type MonsterTypeId =
  | 'tuyul'
  | 'pocong'
  | 'genderuwo'
  | 'kuntilanak'
  | 'raja_genderuwo';
export type MonsterBehavior = 'chase' | 'hop' | 'heavy' | 'ranged' | 'boss_slam';

export interface MonsterConfig {
  id: MonsterTypeId;
  name: string;
  isBoss: boolean;
  behavior: MonsterBehavior;
  maxHp: number;
  speed: number;
  radius: number;
  mass: number;
  contactDamage: number;
  knockbackResist: number;
  xpValue: number;
  visualScale: number;
  shadowRadius: number;
  color: number;
  eyeColor: number;
  rimColor: number;
  rimStrength: number;
  hopCycle?: number;
  preferredRange?: number;
  rangedCooldown?: number;
  projectileSpeed?: number;
  projectileDamage?: number;
  projectileRadius?: number;
  slamRadius?: number;
  slamDamage?: number;
  slamTelegraphDuration?: number;
  slamCooldown?: number;
  enrageHpRatio?: number;
}

export const ENEMY_POOL_SIZE = 400;
export const ENEMY_PROJECTILE_POOL_SIZE = 64;
export const TELEGRAPH_POOL_SIZE = 8;
export const VFX_EVENT_POOL_SIZE = 64;

export const MONSTERS: Record<MonsterTypeId, MonsterConfig> = {
  tuyul: {
    id: 'tuyul',
    name: 'Tuyul',
    isBoss: false,
    behavior: 'chase',
    maxHp: 28,
    speed: 6.4,
    radius: 0.5,
    mass: 1.0,
    contactDamage: 8,
    knockbackResist: 0.15,
    xpValue: 2,
    visualScale: 1.15,
    shadowRadius: 0.58,
    color: 0x6b8e5a,
    eyeColor: 0xd9f99d,
    rimColor: 0x67e8f9,
    rimStrength: 0.42,
  },
  pocong: {
    id: 'pocong',
    name: 'Pocong',
    isBoss: false,
    behavior: 'hop',
    maxHp: 46,
    speed: 5.8,
    radius: 0.52,
    mass: 1.4,
    contactDamage: 12,
    knockbackResist: 0.3,
    xpValue: 4,
    visualScale: 1.05,
    shadowRadius: 0.62,
    color: 0xd4d4c8,
    eyeColor: 0xef4444,
    rimColor: 0xbae6fd,
    rimStrength: 0.52,
    hopCycle: 0.95,
  },
  kuntilanak: {
    id: 'kuntilanak',
    name: 'Kuntilanak',
    isBoss: false,
    behavior: 'ranged',
    maxHp: 52,
    speed: 4.9,
    radius: 0.55,
    mass: 1.2,
    contactDamage: 12,
    knockbackResist: 0.35,
    xpValue: 6,
    visualScale: 1.05,
    shadowRadius: 0.62,
    color: 0xe2e8f0,
    eyeColor: 0xe879f9,
    rimColor: 0xe879f9,
    rimStrength: 0.65,
    preferredRange: 11.5,
    rangedCooldown: 2.8,
    projectileSpeed: 12.5,
    projectileDamage: 11,
    projectileRadius: 0.42,
  },
  genderuwo: {
    id: 'genderuwo',
    name: 'Genderuwo',
    isBoss: false,
    behavior: 'heavy',
    maxHp: 140,
    speed: 3.9,
    radius: 0.95,
    mass: 4.5,
    contactDamage: 18,
    knockbackResist: 0.72,
    xpValue: 10,
    visualScale: 1.05,
    shadowRadius: 1.15,
    color: 0x3b2f2f,
    eyeColor: 0xf97316,
    rimColor: 0xfbbf24,
    rimStrength: 0.45,
  },
  raja_genderuwo: {
    id: 'raja_genderuwo',
    name: 'Raja Genderuwo',
    isBoss: true,
    behavior: 'boss_slam',
    maxHp: 2400,
    speed: 4.5,
    radius: 1.55,
    mass: 12.0,
    contactDamage: 28,
    knockbackResist: 0.92,
    xpValue: 90,
    visualScale: 1.12,
    shadowRadius: 1.9,
    color: 0x451a03,
    eyeColor: 0xff3b30,
    rimColor: 0xff5a1f,
    rimStrength: 0.98,
    slamRadius: 7.0,
    slamDamage: 34,
    slamTelegraphDuration: 1.1,
    slamCooldown: 4.8,
    rangedCooldown: 4.2,
    projectileSpeed: 13.5,
    projectileDamage: 16,
    projectileRadius: 0.55,
    enrageHpRatio: 0.5,
  },
};

export const WAVE1_CONFIG = {
  bossSpawnTime: 90,
  bossSlamTriggerRange: 10.0,
  bossDropOrbCount: 5,
  bossDropOrbValue: 12,
  phases: [
    { until: 15, tuyul: 0.7, pocong: 0.2, kuntilanak: 0.1, genderuwo: 0.0 },
    { until: 45, tuyul: 0.46, pocong: 0.26, kuntilanak: 0.16, genderuwo: 0.12 },
    { until: Infinity, tuyul: 0.4, pocong: 0.24, kuntilanak: 0.18, genderuwo: 0.18 },
  ],
} as const;

export const SPAWN_CONFIG = {
  defaultTargetCount: 16,
  stressPresets: [16, 200, 400] as const,
  spawnMinDistance: 20,
  spawnMaxDistance: 30,
  relocateDistance: 44,
  normalSpawnInterval: 0.42,
  stressBatchPerTick: 24,
  spatialCellSize: 4,
  enemySeparationStrength: 6.5,
  ramCooldown: 0.25,
} as const;
