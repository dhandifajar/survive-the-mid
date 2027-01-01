export type MonsterTypeId = 'tuyul' | 'pocong' | 'genderuwo' | 'raja_genderuwo';
export type MonsterBehavior = 'chase' | 'hop' | 'heavy' | 'boss_slam';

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
  slamRadius?: number;
  slamDamage?: number;
  slamTelegraphDuration?: number;
  slamCooldown?: number;
}

export const ENEMY_POOL_SIZE = 400;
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
    maxHp: 1100,
    speed: 4.2,
    radius: 1.55,
    mass: 12.0,
    contactDamage: 26,
    knockbackResist: 0.92,
    xpValue: 60,
    visualScale: 1.08,
    shadowRadius: 1.85,
    color: 0x451a03,
    eyeColor: 0xff3b30,
    rimColor: 0xff5a1f,
    rimStrength: 0.95,
    slamRadius: 6.5,
    slamDamage: 28,
    slamTelegraphDuration: 1.15,
    slamCooldown: 5.5,
  },
};

export const WAVE1_CONFIG = {
  bossSpawnTime: 90,
  bossSlamTriggerRange: 9.5,
  bossDropOrbCount: 5,
  bossDropOrbValue: 12,
  phases: [
    { until: 20, tuyul: 0.78, pocong: 0.22, genderuwo: 0.0 },
    { until: 50, tuyul: 0.55, pocong: 0.32, genderuwo: 0.13 },
    { until: Infinity, tuyul: 0.48, pocong: 0.32, genderuwo: 0.2 },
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
