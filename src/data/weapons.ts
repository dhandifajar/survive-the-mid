export type PrimaryWeaponId =
  | 'machine_gun'
  | 'shotgun'
  | 'flamethrower'
  | 'harpoon'
  | 'bamboo_bow'
  | 'firecracker_cannon'
  | 'nail_gun'
  | 'flower_sprayer';

export const PRIMARY_WEAPON_ORDER: readonly PrimaryWeaponId[] = [
  'machine_gun',
  'shotgun',
  'flamethrower',
  'harpoon',
  'bamboo_bow',
  'firecracker_cannon',
  'nail_gun',
  'flower_sprayer',
];

export const DEFAULT_PRIMARY_WEAPON: PrimaryWeaponId = 'machine_gun';

export interface WeaponConfig {
  id: PrimaryWeaponId;
  name: string;
  shortLabel: string;
  tagline: string;
  glbNode: string;
  damage: number;
  manualDamageBonus: number;
  fireRate: number;
  bulletSpeed: number;
  range: number;
  bulletRadius: number;
  magazineSize: number;
  reloadDuration: number;
  spreadRad: number;
  muzzleOffsetY: number;
  bulletColorHex: number;
  bulletScale: number;
  pellets: number;
  fanSpreadRad: number;
  pierceCount: number;
  explosionRadius: number;
  slowFactor: number;
  slowDuration: number;
  knockback: number;
}

export const BULLET_POOL_SIZE = 320;

export const PRIMARY_WEAPONS: Record<PrimaryWeaponId, WeaponConfig> = {
  machine_gun: {
    id: 'machine_gun',
    name: 'Senapan Mesin',
    shortLabel: 'MG',
    tagline: 'Tembakan cepat serba bisa',
    glbNode: 'Wep_MachineGun',
    damage: 12,
    manualDamageBonus: 1.1,
    fireRate: 9,
    bulletSpeed: 42,
    range: 28,
    bulletRadius: 0.28,
    magazineSize: 30,
    reloadDuration: 1.35,
    spreadRad: 0.045,
    muzzleOffsetY: 1.45,
    bulletColorHex: 0xfacc15,
    bulletScale: 1.0,
    pellets: 1,
    fanSpreadRad: 0,
    pierceCount: 0,
    explosionRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    knockback: 4.5,
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun',
    shortLabel: 'SG',
    tagline: '5 peluru menyebar, kuat jarak dekat',
    glbNode: 'Wep_Shotgun',
    damage: 11,
    manualDamageBonus: 1.1,
    fireRate: 1.9,
    bulletSpeed: 34,
    range: 14,
    bulletRadius: 0.26,
    magazineSize: 8,
    reloadDuration: 1.5,
    spreadRad: 0.05,
    muzzleOffsetY: 1.45,
    bulletColorHex: 0xf97316,
    bulletScale: 1.1,
    pellets: 5,
    fanSpreadRad: 0.42,
    pierceCount: 0,
    explosionRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    knockback: 7.5,
  },
  flamethrower: {
    id: 'flamethrower',
    name: 'Pelontar Api',
    shortLabel: 'Api',
    tagline: 'Membakar & menembus area depan',
    glbNode: 'Wep_Flamethrower',
    damage: 9,
    manualDamageBonus: 1.1,
    fireRate: 12,
    bulletSpeed: 18,
    range: 10.5,
    bulletRadius: 0.62,
    magazineSize: 40,
    reloadDuration: 1.65,
    spreadRad: 0.14,
    muzzleOffsetY: 1.4,
    bulletColorHex: 0xef4444,
    bulletScale: 1.65,
    pellets: 1,
    fanSpreadRad: 0,
    pierceCount: 4,
    explosionRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    knockback: 1.8,
  },
  harpoon: {
    id: 'harpoon',
    name: 'Harpun',
    shortLabel: 'Harpun',
    tagline: 'Lambat, menembus banyak musuh',
    glbNode: 'Wep_Harpoon',
    damage: 42,
    manualDamageBonus: 1.15,
    fireRate: 1.2,
    bulletSpeed: 40,
    range: 34,
    bulletRadius: 0.42,
    magazineSize: 6,
    reloadDuration: 1.45,
    spreadRad: 0.012,
    muzzleOffsetY: 1.45,
    bulletColorHex: 0x38bdf8,
    bulletScale: 1.45,
    pellets: 1,
    fanSpreadRad: 0,
    pierceCount: 5,
    explosionRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    knockback: 8.5,
  },
  bamboo_bow: {
    id: 'bamboo_bow',
    name: 'Panah Bambu',
    shortLabel: 'Panah',
    tagline: '3 anak panah sekaligus, jarak sedang',
    glbNode: 'Wep_BambooBow',
    damage: 14,
    manualDamageBonus: 1.12,
    fireRate: 2.8,
    bulletSpeed: 36,
    range: 24,
    bulletRadius: 0.28,
    magazineSize: 15,
    reloadDuration: 1.15,
    spreadRad: 0.025,
    muzzleOffsetY: 1.45,
    bulletColorHex: 0x84cc16,
    bulletScale: 1.15,
    pellets: 3,
    fanSpreadRad: 0.28,
    pierceCount: 1,
    explosionRadius: 0,
    slowFactor: 1,
    slowDuration: 0,
    knockback: 4.0,
  },
  firecracker_cannon: {
    id: 'firecracker_cannon',
    name: 'Meriam Petasan',
    shortLabel: 'Petasan',
    tagline: 'Peluru meledak, kuat lawan kerumunan',
    glbNode: 'Wep_FirecrackerCannon',
    damage: 28,
    manualDamageBonus: 1.1,
    fireRate: 1.35,
    bulletSpeed: 26,
    range: 25,
    bulletRadius: 0.44,
    magazineSize: 6,
    reloadDuration: 1.75,
    spreadRad: 0.03,
    muzzleOffsetY: 1.48,
    bulletColorHex: 0xf43f5e,
    bulletScale: 1.5,
    pellets: 1,
    fanSpreadRad: 0,
    pierceCount: 0,
    explosionRadius: 4.2,
    slowFactor: 1,
    slowDuration: 0,
    knockback: 9.5,
  },
  nail_gun: {
    id: 'nail_gun',
    name: 'Senapan Paku',
    shortLabel: 'Paku',
    tagline: 'Paku tajam yang memperlambat musuh',
    glbNode: 'Wep_NailGun',
    damage: 11,
    manualDamageBonus: 1.1,
    fireRate: 6.5,
    bulletSpeed: 39,
    range: 26,
    bulletRadius: 0.26,
    magazineSize: 24,
    reloadDuration: 1.25,
    spreadRad: 0.04,
    muzzleOffsetY: 1.45,
    bulletColorHex: 0x94a3b8,
    bulletScale: 0.95,
    pellets: 1,
    fanSpreadRad: 0,
    pierceCount: 0,
    explosionRadius: 0,
    slowFactor: 0.55,
    slowDuration: 1.8,
    knockback: 3.0,
  },
  flower_sprayer: {
    id: 'flower_sprayer',
    name: 'Semprotan Air Kembang',
    shortLabel: 'Kembang',
    tagline: 'Gelombang air yang mendorong musuh',
    glbNode: 'Wep_FlowerSprayer',
    damage: 14,
    manualDamageBonus: 1.1,
    fireRate: 2.3,
    bulletSpeed: 21,
    range: 15,
    bulletRadius: 0.85,
    magazineSize: 12,
    reloadDuration: 1.4,
    spreadRad: 0.03,
    muzzleOffsetY: 1.4,
    bulletColorHex: 0x2dd4bf,
    bulletScale: 1.8,
    pellets: 1,
    fanSpreadRad: 0,
    pierceCount: 6,
    explosionRadius: 0,
    slowFactor: 0.72,
    slowDuration: 1.2,
    knockback: 14.5,
  },
};
