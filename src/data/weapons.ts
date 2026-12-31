export type PrimaryWeaponId = 'machine_gun';

export interface WeaponConfig {
  id: PrimaryWeaponId;
  name: string;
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
}

export const BULLET_POOL_SIZE = 256;

export const PRIMARY_WEAPONS: Record<PrimaryWeaponId, WeaponConfig> = {
  machine_gun: {
    id: 'machine_gun',
    name: 'Senapan Mesin',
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
  },
};
