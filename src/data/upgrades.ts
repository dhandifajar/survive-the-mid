import { EVOLUTIONS, EVOLUTION_ORDER, type EvolutionId } from './evolutions';
import { PRIMARY_WEAPONS, type PrimaryWeaponId } from './weapons';

export interface UpgradeStatDelta {
  label: string;
  before?: string;
  after: string;
}

export type AutoWeaponId =
  | 'side_saw'
  | 'roof_turret'
  | 'rear_mine'
  | 'tesla_coil'
  | 'lamp_drone'
  | 'flame_exhaust'
  | 'orbit_torch'
  | 'kentongan'
  | 'net_launcher'
  | 'molotov'
  | 'sonic_horn'
  | 'chain_whip'
  | 'bambu_runcing'
  | 'salt_ring';

export const AUTO_WEAPON_ORDER: readonly AutoWeaponId[] = [
  'side_saw',
  'roof_turret',
  'rear_mine',
  'tesla_coil',
  'lamp_drone',
  'flame_exhaust',
  'orbit_torch',
  'kentongan',
  'net_launcher',
  'molotov',
  'sonic_horn',
  'chain_whip',
  'bambu_runcing',
  'salt_ring',
];

export type PassiveModuleId =
  | 'armor_plate'
  | 'spike_bumper'
  | 'energy_shield'
  | 'field_repair'
  | 'armored_glass'
  | 'electric_fence'
  | 'guardian_amulet'
  | 'turbo_engine'
  | 'mud_tires'
  | 'nitro'
  | 'radiator'
  | 'suspension'
  | 'magnet'
  | 'extended_mag'
  | 'quick_loader'
  | 'heavy_battery'
  | 'scope'
  | 'lucky_charm';

export const PASSIVE_MODULE_ORDER: readonly PassiveModuleId[] = [
  'armor_plate',
  'spike_bumper',
  'energy_shield',
  'field_repair',
  'armored_glass',
  'electric_fence',
  'guardian_amulet',
  'turbo_engine',
  'mud_tires',
  'nitro',
  'radiator',
  'suspension',
  'magnet',
  'extended_mag',
  'quick_loader',
  'heavy_battery',
  'scope',
  'lucky_charm',
];

export type UpgradeId =
  | PrimaryWeaponId
  | AutoWeaponId
  | PassiveModuleId
  | EvolutionId;

export type UpgradeCategory = 'primary' | 'auto' | 'passive' | 'evolution';
export type ItemRarity = 'biasa' | 'langka' | 'pusaka';

export const MAX_ITEM_LEVEL = 5;
export const MAX_WEAPON_LEVEL = 8;
export const MAX_PASSIVE_LEVEL = 5;
export const EVOLUTION_UNLOCK_LEVEL = 5;
export const TREE_BREAK_LEVEL = 5;
export const MAX_AUTO_WEAPONS = 4;
export const MAX_PASSIVE_MODULES = 4;
export const INITIAL_REROLLS = 2;
export const XP_ORB_POOL_SIZE = 320;
export const LIGHTNING_POOL_SIZE = 48;
export const MAX_ORBIT_TORCHES = 8;

export function getMaxUpgradeLevel(category: UpgradeCategory): number {
  if (category === 'evolution') return 1;
  if (category === 'passive') return MAX_PASSIVE_LEVEL;
  return MAX_WEAPON_LEVEL;
}
export const HAZARD_POOL_SIZE = 64;
export const MINE_POOL_SIZE = 24;
export const SHOCKWAVE_POOL_SIZE = 24;

export const XP_CONFIG = {
  baseMagnetRadius: 5.0,
  pickupRadius: 1.45,
  pullSpeed: 18.0,
  mergeRadius: 2.3,
  largeOrbThreshold: 10,
} as const;

export function getXpToNextLevel(level: number): number {
  return 10 + 5 * (level - 1);
}

export type Lv5Numbers = readonly [number, number, number, number, number];
export type Lv8Numbers = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface PrimaryLevelStats {
  damageMul: Lv8Numbers;
  fireRateMul: Lv8Numbers;
  magazineBonus: Lv8Numbers;
}

const DEFAULT_PRIMARY_CURVE: PrimaryLevelStats = {
  damageMul: [1, 1.22, 1.46, 1.74, 2.1, 2.52, 3.0, 3.58],
  fireRateMul: [1, 1.1, 1.2, 1.32, 1.48, 1.62, 1.76, 1.92],
  magazineBonus: [0, 4, 8, 12, 18, 24, 30, 38],
};

export const PRIMARY_LEVEL_STATS: Record<PrimaryWeaponId, PrimaryLevelStats> = {
  machine_gun: {
    damageMul: [1, 1.22, 1.46, 1.74, 2.1, 2.52, 3.02, 3.6],
    fireRateMul: [1, 1.1, 1.2, 1.32, 1.48, 1.62, 1.78, 1.94],
    magazineBonus: [0, 6, 12, 18, 30, 42, 54, 70],
  },
  shotgun: {
    damageMul: [1, 1.2, 1.44, 1.72, 2.08, 2.5, 3.0, 3.58],
    fireRateMul: [1, 1.08, 1.18, 1.28, 1.42, 1.56, 1.7, 1.86],
    magazineBonus: [0, 2, 4, 6, 8, 11, 14, 18],
  },
  flamethrower: {
    damageMul: [1, 1.24, 1.5, 1.8, 2.15, 2.58, 3.08, 3.68],
    fireRateMul: [1, 1.08, 1.16, 1.26, 1.38, 1.52, 1.66, 1.82],
    magazineBonus: [0, 8, 16, 24, 40, 56, 72, 92],
  },
  harpoon: {
    damageMul: [1, 1.25, 1.52, 1.82, 2.2, 2.65, 3.18, 3.78],
    fireRateMul: [1, 1.1, 1.2, 1.32, 1.45, 1.58, 1.72, 1.88],
    magazineBonus: [0, 1, 2, 4, 6, 8, 11, 14],
  },
  bamboo_bow: DEFAULT_PRIMARY_CURVE,
  firecracker_cannon: {
    damageMul: [1, 1.24, 1.5, 1.8, 2.18, 2.62, 3.14, 3.74],
    fireRateMul: [1, 1.08, 1.18, 1.28, 1.42, 1.56, 1.7, 1.86],
    magazineBonus: [0, 1, 2, 3, 5, 7, 9, 12],
  },
  nail_gun: {
    damageMul: [1, 1.2, 1.44, 1.7, 2.05, 2.48, 2.98, 3.55],
    fireRateMul: [1, 1.12, 1.24, 1.36, 1.52, 1.66, 1.82, 1.98],
    magazineBonus: [0, 5, 10, 16, 24, 34, 44, 58],
  },
  flower_sprayer: {
    damageMul: [1, 1.22, 1.48, 1.76, 2.12, 2.55, 3.05, 3.64],
    fireRateMul: [1, 1.1, 1.22, 1.34, 1.48, 1.62, 1.76, 1.92],
    magazineBonus: [0, 2, 4, 6, 10, 14, 18, 24],
  },
};

export const AUTO_WEAPON_STATS = {
  side_saw: {
    glbNode: 'Auto_SideSaw',
    damage: [10, 14, 19, 25, 34, 44, 56, 70] as Lv8Numbers,
    radius: [2.3, 2.55, 2.8, 3.05, 3.4, 3.7, 4.0, 4.35] as Lv8Numbers,
    tickInterval: [0.35, 0.3, 0.26, 0.22, 0.18, 0.16, 0.145, 0.13] as Lv8Numbers,
    knockback: [6, 6.5, 7, 7.5, 9, 10.5, 12, 14] as Lv8Numbers,
  },
  roof_turret: {
    glbNode: 'Auto_RoofTurret',
    damage: [11, 15, 20, 26, 35, 45, 56, 70] as Lv8Numbers,
    cooldown: [0.62, 0.52, 0.44, 0.36, 0.28, 0.24, 0.2, 0.17] as Lv8Numbers,
    range: [14, 16, 18, 20, 23, 25, 27, 29] as Lv8Numbers,
  },
  rear_mine: {
    glbNode: 'Auto_RearMine',
    damage: [32, 44, 58, 76, 100, 130, 162, 200] as Lv8Numbers,
    cooldown: [3.2, 2.8, 2.4, 2.0, 1.6, 1.4, 1.2, 1.02] as Lv8Numbers,
    blastRadius: [3.2, 3.6, 4.0, 4.5, 5.2, 5.7, 6.2, 6.8] as Lv8Numbers,
  },
  tesla_coil: {
    glbNode: 'Auto_TeslaCoil',
    damage: [16, 22, 28, 36, 48, 61, 76, 94] as Lv8Numbers,
    cooldown: [1.8, 1.55, 1.3, 1.1, 0.85, 0.72, 0.62, 0.52] as Lv8Numbers,
    range: [11, 12.5, 14, 15.5, 17.5, 19, 20.5, 22] as Lv8Numbers,
    chainCount: [2, 3, 4, 5, 7, 8, 9, 11] as Lv8Numbers,
    chainRange: [6.0, 6.5, 7.0, 7.5, 8.5, 9.2, 10.0, 10.8] as Lv8Numbers,
  },
  lamp_drone: {
    glbNode: 'Auto_LampDrone',
    damage: [7, 10, 14, 19, 26, 34, 44, 56] as Lv8Numbers,
    radius: [3.0, 3.4, 3.8, 4.3, 4.9, 5.3, 5.8, 6.3] as Lv8Numbers,
    slowFactor: [0.7, 0.64, 0.58, 0.52, 0.44, 0.39, 0.34, 0.29] as Lv8Numbers,
    tickInterval: [0.42, 0.38, 0.34, 0.3, 0.25, 0.22, 0.195, 0.17] as Lv8Numbers,
  },
  flame_exhaust: {
    glbNode: 'Auto_FlameExhaust',
    dps: [14, 20, 27, 36, 48, 62, 78, 98] as Lv8Numbers,
    cooldown: [0.55, 0.48, 0.42, 0.35, 0.28, 0.24, 0.21, 0.18] as Lv8Numbers,
    radius: [1.55, 1.75, 2.0, 2.25, 2.6, 2.95, 3.3, 3.65] as Lv8Numbers,
    duration: [2.4, 2.7, 3.0, 3.4, 4.0, 4.4, 4.8, 5.3] as Lv8Numbers,
  },
  orbit_torch: {
    glbNode: 'Auto_Torch',
    count: [2, 2, 3, 4, 5, 6, 6, 7] as Lv8Numbers,
    damage: [14, 18, 22, 28, 36, 46, 57, 70] as Lv8Numbers,
    orbitRadius: [2.75, 2.9, 3.05, 3.25, 3.45, 3.65, 3.85, 4.05] as Lv8Numbers,
    angularSpeed: [2.6, 2.9, 3.2, 3.6, 4.2, 4.6, 5.0, 5.5] as Lv8Numbers,
    hitRadius: [0.9, 0.95, 1.0, 1.05, 1.15, 1.22, 1.28, 1.35] as Lv8Numbers,
    hitCooldown: 0.32,
  },
  kentongan: {
    glbNode: 'Auto_Kentongan',
    damage: [14, 20, 28, 38, 52, 68, 86, 108] as Lv8Numbers,
    cooldown: [5.6, 4.9, 4.3, 3.7, 3.0, 2.6, 2.25, 1.9] as Lv8Numbers,
    radius: [9.0, 10.5, 12.0, 14.0, 16.5, 18.0, 19.5, 21.5] as Lv8Numbers,
  },
  net_launcher: {
    glbNode: 'Auto_NetLauncher',
    dps: [6, 9, 13, 18, 25, 33, 42, 54] as Lv8Numbers,
    cooldown: [4.2, 3.7, 3.2, 2.7, 2.2, 1.9, 1.65, 1.4] as Lv8Numbers,
    radius: [2.8, 3.2, 3.6, 4.1, 4.7, 5.1, 5.6, 6.1] as Lv8Numbers,
    duration: [2.6, 3.0, 3.4, 3.8, 4.4, 4.8, 5.3, 5.8] as Lv8Numbers,
    slowFactor: [0.42, 0.36, 0.3, 0.25, 0.2, 0.17, 0.14, 0.12] as Lv8Numbers,
  },
  molotov: {
    glbNode: 'Auto_MolotovRack',
    dps: [18, 25, 33, 43, 56, 72, 90, 112] as Lv8Numbers,
    cooldown: [3.6, 3.1, 2.65, 2.25, 1.8, 1.55, 1.35, 1.15] as Lv8Numbers,
    radius: [2.4, 2.75, 3.1, 3.5, 4.0, 4.45, 4.95, 5.45] as Lv8Numbers,
    duration: [2.8, 3.1, 3.5, 3.9, 4.5, 5.0, 5.5, 6.0] as Lv8Numbers,
  },
  sonic_horn: {
    glbNode: 'Auto_SonicHorn',
    damage: [16, 22, 30, 40, 54, 70, 88, 110] as Lv8Numbers,
    cooldown: [4.5, 4.0, 3.5, 3.0, 2.4, 2.05, 1.75, 1.5] as Lv8Numbers,
    radius: [6.0, 7.0, 8.0, 9.2, 10.8, 11.8, 13.0, 14.2] as Lv8Numbers,
    knockback: [14, 16, 18, 21, 26, 29, 33, 37] as Lv8Numbers,
  },
  chain_whip: {
    glbNode: 'Auto_ChainWhip',
    damage: [22, 30, 40, 54, 72, 92, 115, 142] as Lv8Numbers,
    cooldown: [1.85, 1.6, 1.38, 1.18, 0.95, 0.82, 0.7, 0.58] as Lv8Numbers,
    range: [5.5, 6.2, 7.0, 7.8, 9.0, 9.9, 10.8, 11.8] as Lv8Numbers,
    knockback: [10, 11, 13, 15, 18, 20, 22, 25] as Lv8Numbers,
  },
  bambu_runcing: {
    glbNode: 'Auto_BambuRuncing',
    damage: [22, 30, 40, 52, 68, 86, 108, 134] as Lv8Numbers,
    cooldown: [2.4, 2.1, 1.8, 1.5, 1.2, 1.02, 0.86, 0.72] as Lv8Numbers,
    pierce: [3, 4, 5, 6, 8, 10, 12, 15] as Lv8Numbers,
  },
  salt_ring: {
    glbNode: 'Auto_SaltDispenser',
    dps: [11, 16, 22, 30, 40, 52, 66, 82] as Lv8Numbers,
    cooldown: [4.4, 3.8, 3.3, 2.8, 2.3, 2.0, 1.72, 1.45] as Lv8Numbers,
    radius: [3.2, 3.6, 4.0, 4.5, 5.1, 5.6, 6.1, 6.65] as Lv8Numbers,
    duration: [3.8, 4.2, 4.6, 5.2, 6.0, 6.5, 7.1, 7.7] as Lv8Numbers,
    slowFactor: [0.65, 0.58, 0.52, 0.45, 0.38, 0.33, 0.28, 0.24] as Lv8Numbers,
  },
} as const;

export const PASSIVE_STATS = {
  armor_plate: {
    damageReduction: [0.1, 0.18, 0.26, 0.34, 0.42] as Lv5Numbers,
    maxHpBonus: [15, 30, 45, 65, 90] as Lv5Numbers,
  },
  spike_bumper: {
    ramDamageBonus: [0.25, 0.5, 0.75, 1.05, 1.4] as Lv5Numbers,
  },
  energy_shield: {
    cooldown: [16, 13.5, 11, 9, 7] as Lv5Numbers,
  },
  field_repair: {
    hpPerSec: [1.0, 1.8, 2.6, 3.6, 5.0] as Lv5Numbers,
  },
  armored_glass: {
    projectileReduction: [0.2, 0.35, 0.48, 0.6, 0.72] as Lv5Numbers,
  },
  electric_fence: {
    shockDamage: [14, 22, 32, 44, 60] as Lv5Numbers,
  },
  guardian_amulet: {
    reviveHpRatio: [0.45, 0.55, 0.65, 0.8, 1.0] as Lv5Numbers,
    invulnSec: [2.2, 2.6, 3.0, 3.5, 4.2] as Lv5Numbers,
  },
  turbo_engine: {
    speedMultiplier: [1.08, 1.16, 1.24, 1.32, 1.42] as Lv5Numbers,
  },
  mud_tires: {
    turnBonus: [0.14, 0.26, 0.38, 0.5, 0.65] as Lv5Numbers,
    slowResist: [0.25, 0.45, 0.62, 0.78, 0.92] as Lv5Numbers,
  },
  nitro: {
    boostSpeedBonus: [0.12, 0.22, 0.32, 0.44, 0.58] as Lv5Numbers,
    boostRamBonus: [0.2, 0.38, 0.55, 0.75, 1.0] as Lv5Numbers,
  },
  radiator: {
    boostDurationBonus: [0.2, 0.38, 0.56, 0.78, 1.0] as Lv5Numbers,
    boostCooldownReduction: [0.08, 0.16, 0.24, 0.32, 0.4] as Lv5Numbers,
  },
  suspension: {
    dragReduction: [0.2, 0.38, 0.54, 0.7, 0.85] as Lv5Numbers,
  },
  magnet: {
    radiusBonus: [0.25, 0.5, 0.75, 1.0, 1.35] as Lv5Numbers,
  },
  extended_mag: {
    ammoBonusRatio: [0.2, 0.4, 0.6, 0.85, 1.15] as Lv5Numbers,
  },
  quick_loader: {
    reloadReduction: [0.16, 0.28, 0.4, 0.5, 0.6] as Lv5Numbers,
  },
  heavy_battery: {
    autoCdr: [0.1, 0.18, 0.26, 0.34, 0.42] as Lv5Numbers,
  },
  scope: {
    rangeBonus: [0.15, 0.28, 0.42, 0.58, 0.76] as Lv5Numbers,
  },
  lucky_charm: {
    xpBonus: [0.1, 0.2, 0.3, 0.42, 0.56] as Lv5Numbers,
    rareWeightBonus: [0.18, 0.36, 0.55, 0.75, 1.0] as Lv5Numbers,
  },
} as const;

export interface UpgradeCatalogEntry {
  id: UpgradeId;
  name: string;
  shortLabel: string;
  category: UpgradeCategory;
  rarity: ItemRarity;
  levelDescriptions: readonly string[];
}

function makePrimaryDescriptions(
  baseDesc: string,
  lv5Extra: string,
  maxExtra: string,
): readonly string[] {
  return [
    baseDesc,
    'Damage +22%, tembak lebih cepat & magasin bertambah.',
    'Damage +46%, laju tembak naik & magasin lebih besar.',
    'Damage +74%, performa tinggi melawan gerombolan.',
    `${lv5Extra} Bisa hancurkan pohon & buka Evolusi!`,
    'Damage +155%, laju tembak meningkat & magasin ekstra.',
    'Damage +200%, tembakan sangat deras untuk 200+ musuh.',
    `MAX: ${maxExtra}`,
  ];
}

export const UPGRADE_CATALOG: readonly UpgradeCatalogEntry[] = [
  // ---- 8 PRIMARY WEAPONS ----
  {
    id: 'machine_gun',
    name: 'Senapan Mesin',
    shortLabel: 'MG',
    category: 'primary',
    rarity: 'biasa',
    levelDescriptions: [
      'Senjata utama tembakan cepat serba bisa.',
      'Damage +22%, tembak lebih cepat & +6 peluru.',
      'Damage +46%, tembak lebih cepat & +12 peluru.',
      'Damage +74%, tembak lebih cepat & +18 peluru.',
      'Damage +110%, +30 peluru. Hancurkan pohon & buka Evolusi!',
      'Damage +152%, tembak lebih deras & +42 peluru.',
      'Damage +202%, laju tembak sangat tinggi & +54 peluru.',
      'MAX: Damage +260%, laju brutal & +70 peluru!',
    ],
  },
  {
    id: 'shotgun',
    name: 'Shotgun',
    shortLabel: 'SG',
    category: 'primary',
    rarity: 'biasa',
    levelDescriptions: makePrimaryDescriptions(
      'Semburan 5 peluru kuat jarak dekat.',
      'Damage +108% & +8 peluru.',
      'Damage +258%, laju tinggi & +18 peluru!',
    ),
  },
  {
    id: 'flamethrower',
    name: 'Pelontar Api',
    shortLabel: 'Api',
    category: 'primary',
    rarity: 'langka',
    levelDescriptions: makePrimaryDescriptions(
      'Membakar area depan & menembus kerumunan.',
      'Damage +115% & +40 tangki.',
      'Damage +268% & tangki raksasa +92!',
    ),
  },
  {
    id: 'harpoon',
    name: 'Harpun',
    shortLabel: 'Harpun',
    category: 'primary',
    rarity: 'langka',
    levelDescriptions: makePrimaryDescriptions(
      'Tembakan lambat menembus 5 musuh.',
      'Damage +120% & penetrasi dahsyat.',
      'Damage +278% & penetrasi pemusnah gerombolan!',
    ),
  },
  {
    id: 'bamboo_bow',
    name: 'Panah Bambu',
    shortLabel: 'Panah',
    category: 'primary',
    rarity: 'biasa',
    levelDescriptions: makePrimaryDescriptions(
      '3 anak panah sekaligus jarak menengah.',
      'Damage +110% & +18 anak panah.',
      'Damage +258% & +38 anak panah bertubi-tubi!',
    ),
  },
  {
    id: 'firecracker_cannon',
    name: 'Meriam Petasan',
    shortLabel: 'Petasan',
    category: 'primary',
    rarity: 'langka',
    levelDescriptions: makePrimaryDescriptions(
      'Peluru meledak kuat lawan kerumunan.',
      'Damage +118% & ledakan besar.',
      'Damage +274% & rentetan ledakan masif!',
    ),
  },
  {
    id: 'nail_gun',
    name: 'Senapan Paku',
    shortLabel: 'Paku',
    category: 'primary',
    rarity: 'biasa',
    levelDescriptions: makePrimaryDescriptions(
      'Paku tajam memperlambat musuh.',
      'Damage +105% & laju tembak +52%.',
      'Damage +255%, laju +98% & +58 paku!',
    ),
  },
  {
    id: 'flower_sprayer',
    name: 'Semprotan Air Kembang',
    shortLabel: 'Kembang',
    category: 'primary',
    rarity: 'langka',
    levelDescriptions: makePrimaryDescriptions(
      'Gelombang air yang mendorong mundur musuh.',
      'Damage +112% & dorongan masif.',
      'Damage +264% & semburan sapu bersih!',
    ),
  },

  // ---- 14 AUTO WEAPONS ----
  {
    id: 'side_saw',
    name: 'Gergaji Samping',
    shortLabel: 'Gergaji',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Gergaji kembar di sisi mobil melukai musuh dekat.',
      'Damage 14, jangkauan luas & putaran cepat.',
      'Damage 19, radius 2.8m & dorongan kuat.',
      'Damage 25, tebasan makin rapat.',
      'Damage 34, radius 3.4m. Hancurkan pohon & buka Evolusi!',
      'Damage 44, radius 3.7m & tebasan lebih rapat.',
      'Damage 56, radius 4.0m & dorongan kuat 12.',
      'MAX: Damage 70, radius 4.35m & gergaji magma!',
    ],
  },
  {
    id: 'roof_turret',
    name: 'Turret Atap',
    shortLabel: 'Turret',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Turret otomatis menembak musuh terdekat.',
      'Damage 15 & jeda tembak 0.52 dtk.',
      'Damage 20, jangkauan 18m.',
      'Damage 26, jeda 0.36 dtk.',
      'Damage 35, jeda 0.28 dtk. Hancurkan pohon & buka Evolusi!',
      'Damage 45, jangkauan 25m & jeda 0.24 dtk.',
      'Damage 56, jangkauan 27m & jeda 0.20 dtk.',
      'MAX: Damage 70, jangkauan 29m & jeda 0.17 dtk!',
    ],
  },
  {
    id: 'rear_mine',
    name: 'Ranjau Belakang',
    shortLabel: 'Ranjau',
    category: 'auto',
    rarity: 'langka',
    levelDescriptions: [
      'Menjatuhkan ranjau peledak di belakang kendaraan.',
      'Damage 44 & radius ledakan 3.6m.',
      'Damage 58 & jeda tanam 2.4 dtk.',
      'Damage 76 & radius 4.5m.',
      'Damage 100 & ledakan 5.2m. Buka Evolusi!',
      'Damage 130, radius 5.7m & jeda tanam 1.4 dtk.',
      'Damage 162, radius 6.2m & jeda tanam 1.2 dtk.',
      'MAX: Damage 200 & ledakan raksasa 6.8m!',
    ],
  },
  {
    id: 'tesla_coil',
    name: 'Kumparan Petir',
    shortLabel: 'Petir',
    category: 'auto',
    rarity: 'langka',
    levelDescriptions: [
      'Menyambar musuh terdekat & merambat ke 2 target.',
      'Rantai 3 target, damage 22.',
      'Rantai 4 target, damage 28 & jangkauan 14m.',
      'Rantai 5 target, damage 36 & jeda 1.1 dtk.',
      'Rantai 7 target, damage 48. Hancurkan pohon!',
      'Rantai 8 target, damage 61 & jangkauan 19m.',
      'Rantai 9 target, damage 76 & jeda 0.62 dtk.',
      'MAX: Rantai 11 target, damage 94 & badai surya!',
    ],
  },
  {
    id: 'lamp_drone',
    name: 'Drone Lampu',
    shortLabel: 'Drone',
    category: 'auto',
    rarity: 'langka',
    levelDescriptions: [
      'Drone cahaya mengitari mobil, memperlambat musuh.',
      'Radius 3.4m, slow lebih kuat & damage 10.',
      'Radius 3.8m & damage 14.',
      'Radius 4.3m & slow 48%.',
      'Radius 4.9m, slow 56% & damage 26!',
      'Radius 5.3m, slow 61% & damage 34.',
      'Radius 5.8m, slow 66% & damage 44.',
      'MAX: Radius 6.3m, slow 71% & damage 56!',
    ],
  },
  {
    id: 'flame_exhaust',
    name: 'Knalpot Api',
    shortLabel: 'Knalpot',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Meninggalkan jejak api membakar pengejar.',
      'DPS 20 & durasi api lebih lama.',
      'DPS 27 & lebar api 2.0m.',
      'DPS 36 & jeda tetes 0.35 dtk.',
      'DPS 48 & api 2.6m. Hancurkan pohon & buka Evolusi!',
      'DPS 62, lebar 2.95m & durasi 4.4 dtk.',
      'DPS 78, lebar 3.3m & jeda 0.21 dtk.',
      'MAX: DPS 98 & jalur lahar 3.65m!',
    ],
  },
  {
    id: 'orbit_torch',
    name: 'Obor Keliling',
    shortLabel: 'Obor',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      '2 obor menyala berputar mengitari kendaraan.',
      'Damage 18 & putaran lebih cepat.',
      '3 obor keliling, damage 22.',
      '4 obor keliling, damage 28.',
      '5 obor, damage 36. Hancurkan pohon & buka Evolusi!',
      '6 obor keliling, damage 46 & radius lebih luas.',
      '6 obor cepat, damage 57 & jangkauan 3.85m.',
      'MAX: 7 obor membara, damage 70 & radius 4.05m!',
    ],
  },
  {
    id: 'kentongan',
    name: 'Kentongan',
    shortLabel: 'Kentongan',
    category: 'auto',
    rarity: 'langka',
    levelDescriptions: [
      'Gelombang suara membatalkan serangan boss & proyektil.',
      'Radius 10.5m & damage 20.',
      'Radius 12m & jeda 4.3 dtk.',
      'Radius 14m & damage 38.',
      'Radius 16.5m & jeda 3.0 dtk. Buka Evolusi!',
      'Radius 18m, damage 68 & jeda 2.6 dtk.',
      'Radius 19.5m, damage 86 & jeda 2.25 dtk.',
      'MAX: Radius 21.5m, damage 108 & jeda 1.9 dtk!',
    ],
  },
  {
    id: 'net_launcher',
    name: 'Jaring',
    shortLabel: 'Jaring',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Melempar jaring penahan gerak sekelompok musuh.',
      'Radius 3.2m & slow 64%.',
      'Radius 3.6m & durasi 3.4 dtk.',
      'Radius 4.1m & slow 75%.',
      'Radius 4.7m, slow 80% & DPS 25. Buka Evolusi!',
      'Radius 5.1m, slow 83% & DPS 33.',
      'Radius 5.6m, slow 86% & DPS 42.',
      'MAX: Radius 6.1m, slow 88% & DPS 54!',
    ],
  },
  {
    id: 'molotov',
    name: 'Molotov',
    shortLabel: 'Molotov',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Melempar botol api membakar kerumunan.',
      'DPS 25 & radius 2.75m.',
      'DPS 33 & durasi 3.5 dtk.',
      'DPS 43 & jeda 2.25 dtk.',
      'DPS 56 & kolam 4.0m. Hancurkan pohon!',
      'DPS 72, radius 4.45m & jeda 1.55 dtk.',
      'DPS 90, radius 4.95m & durasi 5.5 dtk.',
      'MAX: DPS 112 & lautan api 5.45m!',
    ],
  },
  {
    id: 'sonic_horn',
    name: 'Klakson Gelegar',
    shortLabel: 'Klakson',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Dentuman suara mendorong musuh ke segala arah.',
      'Radius 7m & dorongan makin keras.',
      'Radius 8m & damage 30.',
      'Radius 9.2m & jeda 3.0 dtk.',
      'Radius 10.8m & damage 54!',
      'Radius 11.8m, damage 70 & jeda 2.05 dtk.',
      'Radius 13m, damage 88 & jeda 1.75 dtk.',
      'MAX: Radius 14.2m, damage 110 & hempasan masif!',
    ],
  },
  {
    id: 'chain_whip',
    name: 'Cambuk Rantai',
    shortLabel: 'Cambuk',
    category: 'auto',
    rarity: 'langka',
    levelDescriptions: [
      'Menyapu sisi kiri & kanan bergantian.',
      'Damage 30 & jangkauan 6.2m.',
      'Damage 40 & jangkauan 7.0m.',
      'Damage 54 & jeda 1.18 dtk.',
      'Damage 72 & jangkauan 9.0m!',
      'Damage 92, jangkauan 9.9m & jeda 0.82 dtk.',
      'Damage 115, jangkauan 10.8m & jeda 0.70 dtk.',
      'MAX: Damage 142, jangkauan 11.8m & sabetan kilat!',
    ],
  },
  {
    id: 'bambu_runcing',
    name: 'Pelontar Bambu Runcing',
    shortLabel: 'Bambu',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Menusuk musuh dalam garis lurus depan & belakang.',
      'Damage 30 & tembus 4 musuh.',
      'Damage 40 & tembus 5 musuh.',
      'Damage 52 & jeda 1.5 dtk.',
      'Damage 68 & tembus 8 musuh. Hancurkan pohon!',
      'Damage 86, tembus 10 musuh & jeda 1.02 dtk.',
      'Damage 108, tembus 12 musuh & jeda 0.86 dtk.',
      'MAX: Damage 134, tembus 15 musuh & jeda 0.72 dtk!',
    ],
  },
  {
    id: 'salt_ring',
    name: 'Taburan Garam',
    shortLabel: 'Garam',
    category: 'auto',
    rarity: 'biasa',
    levelDescriptions: [
      'Lingkaran garam mistis melukai & memperlambat.',
      'DPS 16 & slow 42%.',
      'DPS 22 & radius 4.0m.',
      'DPS 30 & durasi 5.2 dtk.',
      'DPS 40, radius 5.1m & slow 62%!',
      'DPS 52, radius 5.6m & slow 67%.',
      'DPS 66, radius 6.1m & slow 72%.',
      'MAX: DPS 82, radius 6.65m & slow 76%!',
    ],
  },

  // ---- 18 PASSIVE MODULES ----
  {
    id: 'armor_plate',
    name: 'Pelat Baja',
    shortLabel: 'Baja',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Kurangi damage masuk 10% & +15 HP maks.',
      'Kurangi damage masuk 18% & +30 HP maks.',
      'Kurangi damage masuk 26% & +45 HP maks.',
      'Kurangi damage masuk 34% & +65 HP maks.',
      'MAX: Kurangi damage 42% & +90 HP maks.',
    ],
  },
  {
    id: 'spike_bumper',
    name: 'Bumper Duri',
    shortLabel: 'Duri',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Damage tabrakan kendaraan +25%.',
      'Damage tabrakan kendaraan +50%.',
      'Damage tabrakan kendaraan +75%.',
      'Damage tabrakan kendaraan +105%.',
      'MAX: Damage tabrakan kendaraan +140%.',
    ],
  },
  {
    id: 'energy_shield',
    name: 'Perisai Energi',
    shortLabel: 'Perisai',
    category: 'passive',
    rarity: 'langka',
    levelDescriptions: [
      'Tahan 1 serangan penuh (isi ulang 16 dtk).',
      'Isi ulang perisai 13.5 dtk.',
      'Isi ulang perisai 11 dtk.',
      'Isi ulang perisai 9 dtk.',
      'MAX: Isi ulang perisai hanya 7 dtk!',
    ],
  },
  {
    id: 'field_repair',
    name: 'Bengkel Darurat',
    shortLabel: 'Regen',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Pulihkan 1.0 HP setiap detik.',
      'Pulihkan 1.8 HP setiap detik.',
      'Pulihkan 2.6 HP setiap detik.',
      'Pulihkan 3.6 HP setiap detik.',
      'MAX: Pulihkan 5.0 HP setiap detik!',
    ],
  },
  {
    id: 'armored_glass',
    name: 'Kaca Berlapis',
    shortLabel: 'Kaca',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Redam serangan jarak jauh musuh 20%.',
      'Redam serangan jarak jauh musuh 35%.',
      'Redam serangan jarak jauh musuh 48%.',
      'Redam serangan jarak jauh musuh 60%.',
      'MAX: Redam serangan jarak jauh 72%!',
    ],
  },
  {
    id: 'electric_fence',
    name: 'Pagar Listrik',
    shortLabel: 'Pagar',
    category: 'passive',
    rarity: 'langka',
    levelDescriptions: [
      'Menyetrum (14 dmg) & mendorong musuh yang menempel.',
      'Sengatan 22 dmg pada kontak kendaraan.',
      'Sengatan 32 dmg pada kontak kendaraan.',
      'Sengatan 44 dmg pada kontak kendaraan.',
      'MAX: Sengatan 60 dmg pada kontak kendaraan!',
    ],
  },
  {
    id: 'guardian_amulet',
    name: 'Jimat Pelindung',
    shortLabel: 'Jimat',
    category: 'passive',
    rarity: 'langka',
    levelDescriptions: [
      'Bangkit 1× saat HP habis (45% HP + kebal 2.2 dtk).',
      'Bangkit dengan 55% HP + kebal 2.6 dtk.',
      'Bangkit dengan 65% HP + kebal 3.0 dtk.',
      'Bangkit dengan 80% HP + kebal 3.5 dtk.',
      'MAX: Bangkit dengan 100% HP + kebal 4.2 dtk!',
    ],
  },
  {
    id: 'turbo_engine',
    name: 'Mesin Turbo',
    shortLabel: 'Turbo',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Kecepatan maksimum kendaraan +8%.',
      'Kecepatan maksimum kendaraan +16%.',
      'Kecepatan maksimum kendaraan +24%.',
      'Kecepatan maksimum kendaraan +32%.',
      'MAX: Kecepatan maksimum kendaraan +42%.',
    ],
  },
  {
    id: 'mud_tires',
    name: 'Ban Lumpur',
    shortLabel: 'Ban',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Belokan +14% & tahan perlambatan lumpur/sungai 25%.',
      'Belokan +26% & tahan lumpur/sungai 45%.',
      'Belokan +38% & tahan lumpur/sungai 62%.',
      'Belokan +50% & tahan lumpur/sungai 78%.',
      'MAX: Belokan +65% & tahan lumpur/sungai 92%!',
    ],
  },
  {
    id: 'nitro',
    name: 'Nitro',
    shortLabel: 'Nitro',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Kecepatan boost +12% & tabrak boost +20%.',
      'Kecepatan boost +22% & tabrak boost +38%.',
      'Kecepatan boost +32% & tabrak boost +55%.',
      'Kecepatan boost +44% & tabrak boost +75%.',
      'MAX: Kecepatan boost +58% & tabrak boost +100%!',
    ],
  },
  {
    id: 'radiator',
    name: 'Radiator',
    shortLabel: 'Radiator',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Durasi boost +20% & cooldown boost -8%.',
      'Durasi boost +38% & cooldown boost -16%.',
      'Durasi boost +56% & cooldown boost -24%.',
      'Durasi boost +78% & cooldown boost -32%.',
      'MAX: Durasi boost +100% & cooldown boost -40%!',
    ],
  },
  {
    id: 'suspension',
    name: 'Suspensi',
    shortLabel: 'Suspensi',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Kurangi perlambatan saat menabrak monster besar 20%.',
      'Kurangi perlambatan tabrak besar 38%.',
      'Kurangi perlambatan tabrak besar 54%.',
      'Kurangi perlambatan tabrak besar 70%.',
      'MAX: Kurangi perlambatan tabrak besar 85%!',
    ],
  },
  {
    id: 'magnet',
    name: 'Magnet XP',
    shortLabel: 'Magnet',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Perluas radius tarik orb XP +25%.',
      'Perluas radius tarik orb XP +50%.',
      'Perluas radius tarik orb XP +75%.',
      'Perluas radius tarik orb XP +100%.',
      'MAX: Radius tarik orb XP +135%.',
    ],
  },
  {
    id: 'extended_mag',
    name: 'Magasin Besar',
    shortLabel: 'Magasin',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Kapasitas peluru utama +20%.',
      'Kapasitas peluru utama +40%.',
      'Kapasitas peluru utama +60%.',
      'Kapasitas peluru utama +85%.',
      'MAX: Kapasitas peluru utama +115%!',
    ],
  },
  {
    id: 'quick_loader',
    name: 'Pengokang Cepat',
    shortLabel: 'Kokang',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Waktu reload senjata utama -16%.',
      'Waktu reload senjata utama -28%.',
      'Waktu reload senjata utama -40%.',
      'Waktu reload senjata utama -50%.',
      'MAX: Waktu reload senjata utama -60%!',
    ],
  },
  {
    id: 'heavy_battery',
    name: 'Aki Besar',
    shortLabel: 'Aki',
    category: 'passive',
    rarity: 'langka',
    levelDescriptions: [
      'Senjata otomatis aktif 10% lebih sering.',
      'Senjata otomatis aktif 18% lebih sering.',
      'Senjata otomatis aktif 26% lebih sering.',
      'Senjata otomatis aktif 34% lebih sering.',
      'MAX: Senjata otomatis aktif 42% lebih sering!',
    ],
  },
  {
    id: 'scope',
    name: 'Teropong',
    shortLabel: 'Teropong',
    category: 'passive',
    rarity: 'biasa',
    levelDescriptions: [
      'Jangkauan tembak senjata +15%.',
      'Jangkauan tembak senjata +28%.',
      'Jangkauan tembak senjata +42%.',
      'Jangkauan tembak senjata +58%.',
      'MAX: Jangkauan tembak senjata +76%!',
    ],
  },
  {
    id: 'lucky_charm',
    name: 'Gantungan Hoki',
    shortLabel: 'Hoki',
    category: 'passive',
    rarity: 'langka',
    levelDescriptions: [
      'Bonus XP +10% & peluang kartu langka lebih tinggi.',
      'Bonus XP +20% & peluang langka naik.',
      'Bonus XP +30% & peluang langka tinggi.',
      'Bonus XP +42% & peluang langka sangat tinggi.',
      'MAX: Bonus XP +56% & banjir item langka!',
    ],
  },
];

export function findUpgradeEntry(id: UpgradeId): UpgradeCatalogEntry | undefined {
  for (let i = 0; i < UPGRADE_CATALOG.length; i += 1) {
    if (UPGRADE_CATALOG[i].id === id) {
      return UPGRADE_CATALOG[i];
    }
  }
  return undefined;
}

export function isEvolutionId(id: string): id is EvolutionId {
  return id in EVOLUTIONS;
}

export function isAutoWeaponId(id: string): id is AutoWeaponId {
  return id in AUTO_WEAPON_STATS;
}

export function isPassiveModuleId(id: string): id is PassiveModuleId {
  return id in PASSIVE_STATS;
}

export function getAllEvolutionIds(): readonly EvolutionId[] {
  return EVOLUTION_ORDER;
}

export function getUpgradeStatDeltas(
  id: UpgradeId,
  currentLevel: number,
  nextLevel: number,
): UpgradeStatDelta[] {
  const maxLvl = isEvolutionId(id)
    ? 1
    : isPassiveModuleId(id)
      ? MAX_PASSIVE_LEVEL
      : MAX_WEAPON_LEVEL;
  const prevIdx = currentLevel > 0 ? Math.min(currentLevel - 1, maxLvl - 1) : -1;
  const nextIdx = Math.max(0, Math.min(nextLevel - 1, maxLvl - 1));
  const out: UpgradeStatDelta[] = [];

  if (isEvolutionId(id)) {
    const evo = EVOLUTIONS[id];
    out.push({ label: 'Tingkat', after: 'PUSAKA ★' });
    out.push({ label: 'Kombo', after: evo.shortLabel });
    return out;
  }

  if (id in PRIMARY_WEAPONS) {
    const pid = id as PrimaryWeaponId;
    const base = PRIMARY_WEAPONS[pid];
    const stats = PRIMARY_LEVEL_STATS[pid];
    out.push({
      label: 'Damage',
      before: prevIdx >= 0 ? String(Math.round(base.damage * stats.damageMul[prevIdx])) : undefined,
      after: String(Math.round(base.damage * stats.damageMul[nextIdx])),
    });
    out.push({
      label: 'Laju Tembak',
      before: prevIdx >= 0 ? `${(base.fireRate * stats.fireRateMul[prevIdx]).toFixed(1)}/dtk` : undefined,
      after: `${(base.fireRate * stats.fireRateMul[nextIdx]).toFixed(1)}/dtk`,
    });
    out.push({
      label: 'Magasin',
      before: prevIdx >= 0 ? String(base.magazineSize + stats.magazineBonus[prevIdx]) : undefined,
      after: `${base.magazineSize + stats.magazineBonus[nextIdx]} peluru`,
    });
    return out;
  }

  switch (id) {
    case 'side_saw': {
      const s = AUTO_WEAPON_STATS.side_saw;
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      out.push({ label: 'Jangkauan', before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined, after: `${s.radius[nextIdx]}m` });
      return out;
    }
    case 'roof_turret': {
      const s = AUTO_WEAPON_STATS.roof_turret;
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      out.push({ label: 'Cooldown', before: prevIdx >= 0 ? `${s.cooldown[prevIdx]}dtk` : undefined, after: `${s.cooldown[nextIdx]}dtk` });
      return out;
    }
    case 'rear_mine': {
      const s = AUTO_WEAPON_STATS.rear_mine;
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      out.push({ label: 'Ledakan', before: prevIdx >= 0 ? `${s.blastRadius[prevIdx]}m` : undefined, after: `${s.blastRadius[nextIdx]}m` });
      return out;
    }
    case 'tesla_coil': {
      const s = AUTO_WEAPON_STATS.tesla_coil;
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      out.push({ label: 'Rantai', before: prevIdx >= 0 ? String(s.chainCount[prevIdx]) : undefined, after: `${s.chainCount[nextIdx]} target` });
      return out;
    }
    case 'lamp_drone': {
      const s = AUTO_WEAPON_STATS.lamp_drone;
      out.push({ label: 'Radius', before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined, after: `${s.radius[nextIdx]}m` });
      out.push({ label: 'Slow', before: prevIdx >= 0 ? `${Math.round((1 - s.slowFactor[prevIdx]) * 100)}%` : undefined, after: `${Math.round((1 - s.slowFactor[nextIdx]) * 100)}%` });
      return out;
    }
    case 'flame_exhaust': {
      const s = AUTO_WEAPON_STATS.flame_exhaust;
      out.push({ label: 'DPS Api', before: prevIdx >= 0 ? String(s.dps[prevIdx]) : undefined, after: String(s.dps[nextIdx]) });
      out.push({ label: 'Lebar', before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined, after: `${s.radius[nextIdx]}m` });
      return out;
    }
    case 'orbit_torch': {
      const s = AUTO_WEAPON_STATS.orbit_torch;
      out.push({ label: 'Jumlah', before: prevIdx >= 0 ? String(s.count[prevIdx]) : undefined, after: `${s.count[nextIdx]} obor` });
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      return out;
    }
    case 'kentongan': {
      const s = AUTO_WEAPON_STATS.kentongan;
      out.push({ label: 'Radius', before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined, after: `${s.radius[nextIdx]}m` });
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      return out;
    }
    case 'net_launcher': {
      const s = AUTO_WEAPON_STATS.net_launcher;
      out.push({ label: 'Slow', before: prevIdx >= 0 ? `${Math.round((1 - s.slowFactor[prevIdx]) * 100)}%` : undefined, after: `${Math.round((1 - s.slowFactor[nextIdx]) * 100)}%` });
      out.push({ label: 'Radius', before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined, after: `${s.radius[nextIdx]}m` });
      return out;
    }
    case 'molotov': {
      const s = AUTO_WEAPON_STATS.molotov;
      out.push({ label: 'DPS Api', before: prevIdx >= 0 ? String(s.dps[prevIdx]) : undefined, after: String(s.dps[nextIdx]) });
      out.push({ label: 'Radius', before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined, after: `${s.radius[nextIdx]}m` });
      return out;
    }
    case 'sonic_horn': {
      const s = AUTO_WEAPON_STATS.sonic_horn;
      out.push({ label: 'Radius', before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined, after: `${s.radius[nextIdx]}m` });
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      return out;
    }
    case 'chain_whip': {
      const s = AUTO_WEAPON_STATS.chain_whip;
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      out.push({ label: 'Jangkauan', before: prevIdx >= 0 ? `${s.range[prevIdx]}m` : undefined, after: `${s.range[nextIdx]}m` });
      return out;
    }
    case 'bambu_runcing': {
      const s = AUTO_WEAPON_STATS.bambu_runcing;
      out.push({ label: 'Damage', before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined, after: String(s.damage[nextIdx]) });
      out.push({ label: 'Tembus', before: prevIdx >= 0 ? String(s.pierce[prevIdx]) : undefined, after: `${s.pierce[nextIdx]} musuh` });
      return out;
    }
    case 'salt_ring': {
      const s = AUTO_WEAPON_STATS.salt_ring;
      out.push({ label: 'DPS', before: prevIdx >= 0 ? String(s.dps[prevIdx]) : undefined, after: String(s.dps[nextIdx]) });
      out.push({ label: 'Slow', before: prevIdx >= 0 ? `${Math.round((1 - s.slowFactor[prevIdx]) * 100)}%` : undefined, after: `${Math.round((1 - s.slowFactor[nextIdx]) * 100)}%` });
      return out;
    }
    case 'armor_plate':
      out.push({ label: 'Redam', before: prevIdx >= 0 ? `${Math.round(PASSIVE_STATS.armor_plate.damageReduction[prevIdx] * 100)}%` : undefined, after: `${Math.round(PASSIVE_STATS.armor_plate.damageReduction[nextIdx] * 100)}%` });
      out.push({ label: 'Bonus HP', before: prevIdx >= 0 ? `+${PASSIVE_STATS.armor_plate.maxHpBonus[prevIdx]}` : undefined, after: `+${PASSIVE_STATS.armor_plate.maxHpBonus[nextIdx]} HP` });
      return out;
    case 'spike_bumper':
      out.push({ label: 'Tabrak', before: prevIdx >= 0 ? `+${Math.round(PASSIVE_STATS.spike_bumper.ramDamageBonus[prevIdx] * 100)}%` : undefined, after: `+${Math.round(PASSIVE_STATS.spike_bumper.ramDamageBonus[nextIdx] * 100)}%` });
      return out;
    case 'energy_shield':
      out.push({ label: 'Isi Ulang', before: prevIdx >= 0 ? `${PASSIVE_STATS.energy_shield.cooldown[prevIdx]}dtk` : undefined, after: `${PASSIVE_STATS.energy_shield.cooldown[nextIdx]}dtk` });
      return out;
    case 'field_repair':
      out.push({ label: 'Regen', before: prevIdx >= 0 ? `${PASSIVE_STATS.field_repair.hpPerSec[prevIdx]}/dtk` : undefined, after: `${PASSIVE_STATS.field_repair.hpPerSec[nextIdx]}/dtk` });
      return out;
    case 'armored_glass':
      out.push({ label: 'Tahan Jauh', before: prevIdx >= 0 ? `${Math.round(PASSIVE_STATS.armored_glass.projectileReduction[prevIdx] * 100)}%` : undefined, after: `${Math.round(PASSIVE_STATS.armored_glass.projectileReduction[nextIdx] * 100)}%` });
      return out;
    case 'electric_fence':
      out.push({ label: 'Setrum', before: prevIdx >= 0 ? String(PASSIVE_STATS.electric_fence.shockDamage[prevIdx]) : undefined, after: `${PASSIVE_STATS.electric_fence.shockDamage[nextIdx]} dmg` });
      return out;
    case 'guardian_amulet':
      out.push({ label: 'Bangkit HP', before: prevIdx >= 0 ? `${Math.round(PASSIVE_STATS.guardian_amulet.reviveHpRatio[prevIdx] * 100)}%` : undefined, after: `${Math.round(PASSIVE_STATS.guardian_amulet.reviveHpRatio[nextIdx] * 100)}%` });
      return out;
    case 'turbo_engine':
      out.push({ label: 'Kecepatan', before: prevIdx >= 0 ? `+${Math.round((PASSIVE_STATS.turbo_engine.speedMultiplier[prevIdx] - 1) * 100)}%` : undefined, after: `+${Math.round((PASSIVE_STATS.turbo_engine.speedMultiplier[nextIdx] - 1) * 100)}%` });
      return out;
    case 'mud_tires':
      out.push({ label: 'Tahan Lumpur', before: prevIdx >= 0 ? `${Math.round(PASSIVE_STATS.mud_tires.slowResist[prevIdx] * 100)}%` : undefined, after: `${Math.round(PASSIVE_STATS.mud_tires.slowResist[nextIdx] * 100)}%` });
      return out;
    case 'nitro':
      out.push({ label: 'Boost Speed', before: prevIdx >= 0 ? `+${Math.round(PASSIVE_STATS.nitro.boostSpeedBonus[prevIdx] * 100)}%` : undefined, after: `+${Math.round(PASSIVE_STATS.nitro.boostSpeedBonus[nextIdx] * 100)}%` });
      return out;
    case 'radiator':
      out.push({ label: 'Durasi Boost', before: prevIdx >= 0 ? `+${Math.round(PASSIVE_STATS.radiator.boostDurationBonus[prevIdx] * 100)}%` : undefined, after: `+${Math.round(PASSIVE_STATS.radiator.boostDurationBonus[nextIdx] * 100)}%` });
      return out;
    case 'suspension':
      out.push({ label: 'Tahan Berat', before: prevIdx >= 0 ? `${Math.round(PASSIVE_STATS.suspension.dragReduction[prevIdx] * 100)}%` : undefined, after: `${Math.round(PASSIVE_STATS.suspension.dragReduction[nextIdx] * 100)}%` });
      return out;
    case 'magnet':
      out.push({ label: 'Radius XP', before: prevIdx >= 0 ? `+${Math.round(PASSIVE_STATS.magnet.radiusBonus[prevIdx] * 100)}%` : undefined, after: `+${Math.round(PASSIVE_STATS.magnet.radiusBonus[nextIdx] * 100)}%` });
      return out;
    case 'extended_mag':
      out.push({ label: 'Magasin', before: prevIdx >= 0 ? `+${Math.round(PASSIVE_STATS.extended_mag.ammoBonusRatio[prevIdx] * 100)}%` : undefined, after: `+${Math.round(PASSIVE_STATS.extended_mag.ammoBonusRatio[nextIdx] * 100)}%` });
      return out;
    case 'quick_loader':
      out.push({ label: 'Reload', before: prevIdx >= 0 ? `-${Math.round(PASSIVE_STATS.quick_loader.reloadReduction[prevIdx] * 100)}%` : undefined, after: `-${Math.round(PASSIVE_STATS.quick_loader.reloadReduction[nextIdx] * 100)}%` });
      return out;
    case 'heavy_battery':
      out.push({ label: 'CDR Auto', before: prevIdx >= 0 ? `-${Math.round(PASSIVE_STATS.heavy_battery.autoCdr[prevIdx] * 100)}%` : undefined, after: `-${Math.round(PASSIVE_STATS.heavy_battery.autoCdr[nextIdx] * 100)}%` });
      return out;
    case 'scope':
      out.push({ label: 'Jangkauan', before: prevIdx >= 0 ? `+${Math.round(PASSIVE_STATS.scope.rangeBonus[prevIdx] * 100)}%` : undefined, after: `+${Math.round(PASSIVE_STATS.scope.rangeBonus[nextIdx] * 100)}%` });
      return out;
    case 'lucky_charm':
      out.push({ label: 'Bonus XP', before: prevIdx >= 0 ? `+${Math.round(PASSIVE_STATS.lucky_charm.xpBonus[prevIdx] * 100)}%` : undefined, after: `+${Math.round(PASSIVE_STATS.lucky_charm.xpBonus[nextIdx] * 100)}%` });
      return out;
    default:
      return out;
  }
}
