import { PRIMARY_WEAPONS, type PrimaryWeaponId } from './weapons';

export interface UpgradeStatDelta {
  label: string;
  before?: string;
  after: string;
}

export type AutoWeaponId = 'side_saw' | 'orbit_torch' | 'tesla_coil';
export type PassiveModuleId = 'magnet' | 'armor_plate' | 'turbo_engine';
export type UpgradeId = PrimaryWeaponId | AutoWeaponId | PassiveModuleId;
export type UpgradeCategory = 'primary' | 'auto' | 'passive';

export const MAX_ITEM_LEVEL = 5;
export const MAX_AUTO_WEAPONS = 4;
export const MAX_PASSIVE_MODULES = 4;
export const INITIAL_REROLLS = 2;
export const XP_ORB_POOL_SIZE = 320;
export const LIGHTNING_POOL_SIZE = 32;
export const MAX_ORBIT_TORCHES = 5;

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

export interface PrimaryLevelStats {
  damageMul: readonly [number, number, number, number, number];
  fireRateMul: readonly [number, number, number, number, number];
  magazineBonus: readonly [number, number, number, number, number];
}

export const PRIMARY_LEVEL_STATS: Record<PrimaryWeaponId, PrimaryLevelStats> = {
  machine_gun: {
    damageMul: [1, 1.22, 1.46, 1.74, 2.1],
    fireRateMul: [1, 1.1, 1.2, 1.32, 1.48],
    magazineBonus: [0, 6, 12, 18, 30],
  },
};

export interface SideSawStats {
  damage: readonly [number, number, number, number, number];
  radius: readonly [number, number, number, number, number];
  tickInterval: readonly [number, number, number, number, number];
  knockback: readonly [number, number, number, number, number];
}

export interface OrbitTorchStats {
  count: readonly [number, number, number, number, number];
  damage: readonly [number, number, number, number, number];
  orbitRadius: readonly [number, number, number, number, number];
  angularSpeed: readonly [number, number, number, number, number];
  hitRadius: readonly [number, number, number, number, number];
  hitCooldown: number;
}

export interface TeslaCoilStats {
  damage: readonly [number, number, number, number, number];
  cooldown: readonly [number, number, number, number, number];
  range: readonly [number, number, number, number, number];
  chainCount: readonly [number, number, number, number, number];
  chainRange: readonly [number, number, number, number, number];
}

export const AUTO_WEAPON_STATS = {
  side_saw: {
    damage: [10, 14, 19, 25, 34],
    radius: [2.3, 2.55, 2.8, 3.05, 3.4],
    tickInterval: [0.35, 0.3, 0.26, 0.22, 0.18],
    knockback: [6, 6.5, 7, 7.5, 9],
  } satisfies SideSawStats,
  orbit_torch: {
    count: [2, 2, 3, 4, 5],
    damage: [14, 18, 22, 28, 36],
    orbitRadius: [2.75, 2.9, 3.05, 3.25, 3.45],
    angularSpeed: [2.6, 2.9, 3.2, 3.6, 4.2],
    hitRadius: [0.9, 0.95, 1.0, 1.05, 1.15],
    hitCooldown: 0.32,
  } satisfies OrbitTorchStats,
  tesla_coil: {
    damage: [16, 22, 28, 36, 48],
    cooldown: [1.8, 1.55, 1.3, 1.1, 0.85],
    range: [11, 12.5, 14, 15.5, 17.5],
    chainCount: [2, 3, 4, 5, 7],
    chainRange: [6.0, 6.5, 7.0, 7.5, 8.5],
  } satisfies TeslaCoilStats,
} as const;

export const PASSIVE_STATS = {
  magnet: {
    radiusBonus: [0.25, 0.5, 0.75, 1.0, 1.35] as const,
  },
  armor_plate: {
    damageReduction: [0.1, 0.18, 0.26, 0.34, 0.42] as const,
    maxHpBonus: [15, 30, 45, 65, 90] as const,
  },
  turbo_engine: {
    speedMultiplier: [1.08, 1.16, 1.24, 1.32, 1.42] as const,
  },
} as const;

export interface UpgradeCatalogEntry {
  id: UpgradeId;
  name: string;
  shortLabel: string;
  category: UpgradeCategory;
  levelDescriptions: readonly [string, string, string, string, string];
}

export const UPGRADE_CATALOG: readonly UpgradeCatalogEntry[] = [
  {
    id: 'machine_gun',
    name: 'Senapan Mesin',
    shortLabel: 'MG',
    category: 'primary',
    levelDescriptions: [
      'Senjata utama tembakan cepat serba bisa.',
      'Damage +22%, tembak lebih cepat & +6 peluru.',
      'Damage +46%, tembak lebih cepat & +12 peluru.',
      'Damage +74%, tembak lebih cepat & +18 peluru.',
      'MAX: Damage +110%, laju tinggi & +30 peluru. Bisa hancurkan pohon!',
    ],
  },
  {
    id: 'side_saw',
    name: 'Gergaji Samping',
    shortLabel: 'Gergaji',
    category: 'auto',
    levelDescriptions: [
      'Pasang gergaji kembar di sisi kendaraan yang melukai musuh dekat.',
      'Damage naik (14), jangkauan lebih luas & putaran lebih cepat.',
      'Damage naik (19), area lebih besar & dorongan lebih kuat.',
      'Damage naik (25), interval tebasan makin rapat.',
      'MAX: Damage 34, radius 3.4m & hempasan keras. Bisa hancurkan pohon!',
    ],
  },
  {
    id: 'orbit_torch',
    name: 'Obor Keliling',
    shortLabel: 'Obor',
    category: 'auto',
    levelDescriptions: [
      '2 obor menyala berputar mengitari kendaraan.',
      'Damage obor naik (18) & putaran lebih cepat.',
      'Tambah menjadi 3 obor keliling dengan damage 22.',
      'Tambah menjadi 4 obor keliling dengan damage 28.',
      'MAX: 5 obor penuh mengitari kendaraan (damage 36). Bisa hancurkan pohon!',
    ],
  },
  {
    id: 'tesla_coil',
    name: 'Kumparan Petir',
    shortLabel: 'Petir',
    category: 'auto',
    levelDescriptions: [
      'Menyambar musuh terdekat dan merambat ke 2 target.',
      'Rantai 3 target, damage 22 & jeda lebih singkat.',
      'Rantai 4 target, damage 28 & jangkauan 14m.',
      'Rantai 5 target, damage 36 & jeda 1.1s.',
      'MAX: Rantai 7 target, damage 48 & jeda 0.85s. Bisa hancurkan pohon!',
    ],
  },
  {
    id: 'magnet',
    name: 'Magnet XP',
    shortLabel: 'Magnet',
    category: 'passive',
    levelDescriptions: [
      'Perluas radius tarik orb XP sebesar +25%.',
      'Perluas radius tarik orb XP sebesar +50%.',
      'Perluas radius tarik orb XP sebesar +75%.',
      'Perluas radius tarik orb XP sebesar +100%.',
      'MAX: Radius tarik orb XP +135%.',
    ],
  },
  {
    id: 'armor_plate',
    name: 'Pelat Baja',
    shortLabel: 'Baja',
    category: 'passive',
    levelDescriptions: [
      'Kurangi damage masuk 10% & +15 HP maks.',
      'Kurangi damage masuk 18% & +30 HP maks.',
      'Kurangi damage masuk 26% & +45 HP maks.',
      'Kurangi damage masuk 34% & +65 HP maks.',
      'MAX: Kurangi damage masuk 42% & +90 HP maks.',
    ],
  },
  {
    id: 'turbo_engine',
    name: 'Mesin Turbo',
    shortLabel: 'Turbo',
    category: 'passive',
    levelDescriptions: [
      'Kecepatan maksimum kendaraan +8%.',
      'Kecepatan maksimum kendaraan +16%.',
      'Kecepatan maksimum kendaraan +24%.',
      'Kecepatan maksimum kendaraan +32%.',
      'MAX: Kecepatan maksimum kendaraan +42%.',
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

export function getUpgradeStatDeltas(
  id: UpgradeId,
  currentLevel: number,
  nextLevel: number,
): UpgradeStatDelta[] {
  const prevIdx = currentLevel > 0 ? Math.min(currentLevel - 1, MAX_ITEM_LEVEL - 1) : -1;
  const nextIdx = Math.max(0, Math.min(nextLevel - 1, MAX_ITEM_LEVEL - 1));
  const out: UpgradeStatDelta[] = [];

  if (id === 'machine_gun') {
    const base = PRIMARY_WEAPONS.machine_gun;
    const stats = PRIMARY_LEVEL_STATS.machine_gun;
    const dmgNext = Math.round(base.damage * stats.damageMul[nextIdx]);
    const dmgPrev = prevIdx >= 0 ? Math.round(base.damage * stats.damageMul[prevIdx]) : undefined;
    out.push({
      label: 'Damage',
      before: dmgPrev !== undefined ? String(dmgPrev) : undefined,
      after: String(dmgNext),
    });

    const rofNext = (base.fireRate * stats.fireRateMul[nextIdx]).toFixed(1);
    const rofPrev = prevIdx >= 0 ? (base.fireRate * stats.fireRateMul[prevIdx]).toFixed(1) : undefined;
    out.push({
      label: 'Laju Tembak',
      before: rofPrev !== undefined ? `${rofPrev}/dtk` : undefined,
      after: `${rofNext}/dtk`,
    });

    const magNext = base.magazineSize + stats.magazineBonus[nextIdx];
    const magPrev = prevIdx >= 0 ? base.magazineSize + stats.magazineBonus[prevIdx] : undefined;
    out.push({
      label: 'Magasin',
      before: magPrev !== undefined ? String(magPrev) : undefined,
      after: `${magNext} peluru`,
    });
    return out;
  }

  if (id === 'side_saw') {
    const s = AUTO_WEAPON_STATS.side_saw;
    out.push({
      label: 'Damage',
      before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined,
      after: String(s.damage[nextIdx]),
    });
    out.push({
      label: 'Jangkauan',
      before: prevIdx >= 0 ? `${s.radius[prevIdx]}m` : undefined,
      after: `${s.radius[nextIdx]}m`,
    });
    out.push({
      label: 'Interval',
      before: prevIdx >= 0 ? `${s.tickInterval[prevIdx]}dtk` : undefined,
      after: `${s.tickInterval[nextIdx]}dtk`,
    });
    return out;
  }

  if (id === 'orbit_torch') {
    const s = AUTO_WEAPON_STATS.orbit_torch;
    out.push({
      label: 'Jumlah Obor',
      before: prevIdx >= 0 ? String(s.count[prevIdx]) : undefined,
      after: `${s.count[nextIdx]} obor`,
    });
    out.push({
      label: 'Damage',
      before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined,
      after: String(s.damage[nextIdx]),
    });
    out.push({
      label: 'Radius',
      before: prevIdx >= 0 ? `${s.orbitRadius[prevIdx]}m` : undefined,
      after: `${s.orbitRadius[nextIdx]}m`,
    });
    return out;
  }

  if (id === 'tesla_coil') {
    const s = AUTO_WEAPON_STATS.tesla_coil;
    out.push({
      label: 'Damage',
      before: prevIdx >= 0 ? String(s.damage[prevIdx]) : undefined,
      after: String(s.damage[nextIdx]),
    });
    out.push({
      label: 'Rantai',
      before: prevIdx >= 0 ? `${s.chainCount[prevIdx]}` : undefined,
      after: `${s.chainCount[nextIdx]} target`,
    });
    out.push({
      label: 'Cooldown',
      before: prevIdx >= 0 ? `${s.cooldown[prevIdx]}dtk` : undefined,
      after: `${s.cooldown[nextIdx]}dtk`,
    });
    return out;
  }

  if (id === 'magnet') {
    const s = PASSIVE_STATS.magnet.radiusBonus;
    out.push({
      label: 'Radius Magnet',
      before: prevIdx >= 0 ? `+${Math.round(s[prevIdx] * 100)}%` : undefined,
      after: `+${Math.round(s[nextIdx] * 100)}%`,
    });
    return out;
  }

  if (id === 'armor_plate') {
    const s = PASSIVE_STATS.armor_plate;
    out.push({
      label: 'Redam Damage',
      before: prevIdx >= 0 ? `${Math.round(s.damageReduction[prevIdx] * 100)}%` : undefined,
      after: `${Math.round(s.damageReduction[nextIdx] * 100)}%`,
    });
    out.push({
      label: 'Bonus HP Maks',
      before: prevIdx >= 0 ? `+${s.maxHpBonus[prevIdx]}` : undefined,
      after: `+${s.maxHpBonus[nextIdx]} HP`,
    });
    return out;
  }

  if (id === 'turbo_engine') {
    const s = PASSIVE_STATS.turbo_engine.speedMultiplier;
    out.push({
      label: 'Kecepatan',
      before: prevIdx >= 0 ? `+${Math.round((s[prevIdx] - 1) * 100)}%` : undefined,
      after: `+${Math.round((s[nextIdx] - 1) * 100)}%`,
    });
    return out;
  }

  return out;
}
