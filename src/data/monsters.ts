export type MonsterTypeId =
  | 'tuyul'
  | 'pocong'
  | 'suster_ngesot'
  | 'jerangkong'
  | 'leak'
  | 'babi_ngepet'
  | 'banaspati'
  | 'kuntilanak'
  | 'kuyang'
  | 'sundel_bolong'
  | 'genderuwo'
  | 'siluman_ular'
  | 'wewe_gombel'
  | 'jelangkung'
  | 'raja_genderuwo'
  | 'ratu_kuntilanak'
  | 'banaspati_agung'
  | 'ular_raksasa'
  | 'buto_ijo';

export type MonsterBehavior =
  | 'chase'
  | 'hop'
  | 'crawl'
  | 'revive_once'
  | 'fly'
  | 'charge'
  | 'exploder'
  | 'ranged'
  | 'orb_thief'
  | 'teleport_ambush'
  | 'heavy'
  | 'mud_ambush'
  | 'summoner'
  | 'healer'
  | 'boss_slam'
  | 'boss_shriek'
  | 'boss_meteor'
  | 'boss_coil'
  | 'boss_buto_ijo';

export type EliteTraitId = 'none' | 'swift' | 'shielded' | 'volatile' | 'splitter';

export const ELITE_TRAIT_ORDER: readonly Exclude<EliteTraitId, 'none'>[] = [
  'swift',
  'shielded',
  'volatile',
  'splitter',
];

export const ELITE_CONFIG = {
  hpMul: 2.8,
  radiusMul: 1.25,
  visualScaleMul: 1.34,
  damageMul: 1.35,
  xpValue: 16,
  spawnStartSec: 25,
  spawnIntervalSec: 36,
  swiftSpeedMul: 1.45,
  shieldRatio: 0.65,
  volatileRadius: 4.8,
  volatileDamage: 20,
  traitColors: {
    none: 0xffffff,
    swift: 0x22d3ee,
    shielded: 0x60a5fa,
    volatile: 0xf97316,
    splitter: 0xc084fc,
  } as Record<EliteTraitId, number>,
} as const;

export interface MonsterConfig {
  id: MonsterTypeId;
  name: string;
  isBoss: boolean;
  behavior: MonsterBehavior;
  unlockMinute: number;
  spawnWeight: number;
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
export const ENEMY_PROJECTILE_POOL_SIZE = 80;
export const TELEGRAPH_POOL_SIZE = 14;
export const VFX_EVENT_POOL_SIZE = 64;

export const REGULAR_MONSTER_IDS: readonly MonsterTypeId[] = [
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
];

export const BOSS_PROGRESSION_ORDER: readonly MonsterTypeId[] = [
  'raja_genderuwo',
  'ratu_kuntilanak',
  'banaspati_agung',
  'ular_raksasa',
  'buto_ijo',
];

export const BOSS_SCHEDULE_FRACTIONS = [0.18, 0.36, 0.54, 0.72, 0.86] as const;

export const MONSTERS: Record<MonsterTypeId, MonsterConfig> = {
  // ---- GELOMBANG 1 ----
  tuyul: {
    id: 'tuyul',
    name: 'Tuyul',
    isBoss: false,
    behavior: 'chase',
    unlockMinute: 0,
    spawnWeight: 10,
    maxHp: 28,
    speed: 5.4,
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
    unlockMinute: 2,
    spawnWeight: 7,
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
  // ---- GELOMBANG 2 ----
  suster_ngesot: {
    id: 'suster_ngesot',
    name: 'Suster Ngesot',
    isBoss: false,
    behavior: 'crawl',
    unlockMinute: 3,
    spawnWeight: 6,
    maxHp: 58,
    speed: 5.2,
    radius: 0.56,
    mass: 1.3,
    contactDamage: 13,
    knockbackResist: 0.35,
    xpValue: 4,
    visualScale: 1.02,
    shadowRadius: 0.66,
    color: 0xcbd5e1,
    eyeColor: 0xef4444,
    rimColor: 0x94a3b8,
    rimStrength: 0.38,
  },
  jerangkong: {
    id: 'jerangkong',
    name: 'Jerangkong',
    isBoss: false,
    behavior: 'revive_once',
    unlockMinute: 4,
    spawnWeight: 5.5,
    maxHp: 54,
    speed: 5.3,
    radius: 0.55,
    mass: 1.3,
    contactDamage: 12,
    knockbackResist: 0.25,
    xpValue: 5,
    visualScale: 1.06,
    shadowRadius: 0.6,
    color: 0xe7e5e4,
    eyeColor: 0xfacc15,
    rimColor: 0xfde68a,
    rimStrength: 0.48,
  },
  leak: {
    id: 'leak',
    name: 'Leak',
    isBoss: false,
    behavior: 'fly',
    unlockMinute: 5,
    spawnWeight: 5.5,
    maxHp: 48,
    speed: 6.2,
    radius: 0.56,
    mass: 1.0,
    contactDamage: 14,
    knockbackResist: 0.25,
    xpValue: 6,
    visualScale: 1.08,
    shadowRadius: 0.56,
    color: 0x991b1b,
    eyeColor: 0xfb923c,
    rimColor: 0xf97316,
    rimStrength: 0.62,
  },
  babi_ngepet: {
    id: 'babi_ngepet',
    name: 'Babi Ngepet',
    isBoss: false,
    behavior: 'charge',
    unlockMinute: 6,
    spawnWeight: 5,
    maxHp: 88,
    speed: 4.8,
    radius: 0.68,
    mass: 2.6,
    contactDamage: 16,
    knockbackResist: 0.55,
    xpValue: 7,
    visualScale: 1.06,
    shadowRadius: 0.8,
    color: 0x44403c,
    eyeColor: 0xef4444,
    rimColor: 0xf87171,
    rimStrength: 0.48,
  },
  banaspati: {
    id: 'banaspati',
    name: 'Banaspati',
    isBoss: false,
    behavior: 'exploder',
    unlockMinute: 7,
    spawnWeight: 5,
    maxHp: 42,
    speed: 6.8,
    radius: 0.56,
    mass: 1.1,
    contactDamage: 22,
    knockbackResist: 0.2,
    xpValue: 6,
    visualScale: 1.05,
    shadowRadius: 0.58,
    color: 0xf97316,
    eyeColor: 0xfef08a,
    rimColor: 0xff5a1f,
    rimStrength: 0.88,
  },
  kuntilanak: {
    id: 'kuntilanak',
    name: 'Kuntilanak',
    isBoss: false,
    behavior: 'ranged',
    unlockMinute: 8,
    spawnWeight: 5.5,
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
  // ---- GELOMBANG 3 ----
  kuyang: {
    id: 'kuyang',
    name: 'Kuyang',
    isBoss: false,
    behavior: 'orb_thief',
    unlockMinute: 9,
    spawnWeight: 4,
    maxHp: 44,
    speed: 6.5,
    radius: 0.52,
    mass: 0.9,
    contactDamage: 10,
    knockbackResist: 0.15,
    xpValue: 8,
    visualScale: 1.04,
    shadowRadius: 0.52,
    color: 0xbe123c,
    eyeColor: 0xfde047,
    rimColor: 0xfb7185,
    rimStrength: 0.64,
  },
  sundel_bolong: {
    id: 'sundel_bolong',
    name: 'Sundel Bolong',
    isBoss: false,
    behavior: 'teleport_ambush',
    unlockMinute: 10,
    spawnWeight: 4,
    maxHp: 74,
    speed: 5.4,
    radius: 0.58,
    mass: 1.3,
    contactDamage: 15,
    knockbackResist: 0.38,
    xpValue: 8,
    visualScale: 1.05,
    shadowRadius: 0.64,
    color: 0xd1d5db,
    eyeColor: 0xc084fc,
    rimColor: 0xc084fc,
    rimStrength: 0.62,
  },
  genderuwo: {
    id: 'genderuwo',
    name: 'Genderuwo',
    isBoss: false,
    behavior: 'heavy',
    unlockMinute: 11,
    spawnWeight: 5,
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
  siluman_ular: {
    id: 'siluman_ular',
    name: 'Siluman Ular',
    isBoss: false,
    behavior: 'mud_ambush',
    unlockMinute: 12,
    spawnWeight: 4.5,
    maxHp: 82,
    speed: 5.6,
    radius: 0.62,
    mass: 1.9,
    contactDamage: 14,
    knockbackResist: 0.45,
    xpValue: 8,
    visualScale: 1.08,
    shadowRadius: 0.72,
    color: 0x15803d,
    eyeColor: 0xa3e635,
    rimColor: 0x4ade80,
    rimStrength: 0.56,
  },
  wewe_gombel: {
    id: 'wewe_gombel',
    name: 'Wewe Gombel',
    isBoss: false,
    behavior: 'summoner',
    unlockMinute: 14,
    spawnWeight: 3.5,
    maxHp: 115,
    speed: 4.4,
    radius: 0.72,
    mass: 2.2,
    contactDamage: 15,
    knockbackResist: 0.55,
    xpValue: 11,
    visualScale: 1.08,
    shadowRadius: 0.85,
    color: 0x713f12,
    eyeColor: 0xfbbf24,
    rimColor: 0xfacc15,
    rimStrength: 0.62,
    preferredRange: 12.0,
  },
  jelangkung: {
    id: 'jelangkung',
    name: 'Jelangkung',
    isBoss: false,
    behavior: 'healer',
    unlockMinute: 16,
    spawnWeight: 3.5,
    maxHp: 96,
    speed: 4.6,
    radius: 0.6,
    mass: 1.5,
    contactDamage: 12,
    knockbackResist: 0.4,
    xpValue: 12,
    visualScale: 1.05,
    shadowRadius: 0.66,
    color: 0x84a98c,
    eyeColor: 0x34d399,
    rimColor: 0x34d399,
    rimStrength: 0.68,
    preferredRange: 10.5,
  },
  // ---- 5 BOSS ----
  raja_genderuwo: {
    id: 'raja_genderuwo',
    name: 'Raja Genderuwo',
    isBoss: true,
    behavior: 'boss_slam',
    unlockMinute: 99,
    spawnWeight: 0,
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
  ratu_kuntilanak: {
    id: 'ratu_kuntilanak',
    name: 'Ratu Kuntilanak',
    isBoss: true,
    behavior: 'boss_shriek',
    unlockMinute: 99,
    spawnWeight: 0,
    maxHp: 2800,
    speed: 5.0,
    radius: 1.4,
    mass: 9.0,
    contactDamage: 26,
    knockbackResist: 0.88,
    xpValue: 110,
    visualScale: 1.32,
    shadowRadius: 1.65,
    color: 0xf1f5f9,
    eyeColor: 0xe879f9,
    rimColor: 0xd946ef,
    rimStrength: 1.05,
    preferredRange: 12.0,
    rangedCooldown: 3.2,
    projectileSpeed: 14.5,
    projectileDamage: 17,
    projectileRadius: 0.54,
    enrageHpRatio: 0.5,
  },
  banaspati_agung: {
    id: 'banaspati_agung',
    name: 'Banaspati Agung',
    isBoss: true,
    behavior: 'boss_meteor',
    unlockMinute: 99,
    spawnWeight: 0,
    maxHp: 3400,
    speed: 4.7,
    radius: 1.6,
    mass: 11.0,
    contactDamage: 30,
    knockbackResist: 0.9,
    xpValue: 125,
    visualScale: 1.38,
    shadowRadius: 1.95,
    color: 0xea580c,
    eyeColor: 0xfef08a,
    rimColor: 0xff6b00,
    rimStrength: 1.15,
    rangedCooldown: 3.8,
    projectileSpeed: 13.0,
    projectileDamage: 19,
    projectileRadius: 0.62,
    slamRadius: 3.3,
    slamDamage: 26,
    slamTelegraphDuration: 1.15,
    enrageHpRatio: 0.5,
  },
  ular_raksasa: {
    id: 'ular_raksasa',
    name: 'Ular Raksasa',
    isBoss: true,
    behavior: 'boss_coil',
    unlockMinute: 99,
    spawnWeight: 0,
    maxHp: 4200,
    speed: 6.1,
    radius: 1.7,
    mass: 13.0,
    contactDamage: 32,
    knockbackResist: 0.93,
    xpValue: 145,
    visualScale: 1.28,
    shadowRadius: 2.2,
    color: 0x059669,
    eyeColor: 0xfacc15,
    rimColor: 0x34d399,
    rimStrength: 1.0,
    rangedCooldown: 3.0,
    projectileSpeed: 14.0,
    projectileDamage: 18,
    projectileRadius: 0.56,
    enrageHpRatio: 0.5,
  },
  buto_ijo: {
    id: 'buto_ijo',
    name: 'Buto Ijo',
    isBoss: true,
    behavior: 'boss_buto_ijo',
    unlockMinute: 99,
    spawnWeight: 0,
    maxHp: 6200,
    speed: 4.8,
    radius: 2.05,
    mass: 16.0,
    contactDamage: 40,
    knockbackResist: 0.96,
    xpValue: 220,
    visualScale: 1.28,
    shadowRadius: 2.45,
    color: 0x166534,
    eyeColor: 0xef4444,
    rimColor: 0x84cc16,
    rimStrength: 1.12,
    slamRadius: 8.8,
    slamDamage: 46,
    slamTelegraphDuration: 1.15,
    slamCooldown: 4.4,
    rangedCooldown: 3.4,
    projectileSpeed: 14.5,
    projectileDamage: 22,
    projectileRadius: 0.85,
    enrageHpRatio: 0.5,
  },
};

export const WAVE1_CONFIG = {
  bossSpawnTime: 90,
  bossSlamTriggerRange: 10.5,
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
