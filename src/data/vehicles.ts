export type VehicleTypeId = 'van' | 'pikap' | 'truk';

export const VEHICLE_ORDER: readonly VehicleTypeId[] = ['van', 'pikap', 'truk'];
export const DEFAULT_VEHICLE: VehicleTypeId = 'van';

export interface VehicleConfig {
  id: VehicleTypeId;
  name: string;
  tagline: string;
  perkLabel: string;
  maxHp: number;
  width: number;
  height: number;
  length: number;
  color: number;
  visualScale: number;
  wheelRadius: number;
  mass: number;
  maxSpeed: number;
  boostSpeedMultiplier: number;
  acceleration: number;
  boostAcceleration: number;
  deceleration: number;
  turnRadius: number;
  minTurnRate: number;
  maxTurnRate: number;
  boostTurnMultiplier: number;
  lateralGrip: number;
  driftGrip: number;
  boostDuration: number;
  boostCooldown: number;
  collisionRadius: number;
  ramMinSpeed: number;
  ramDamage: number;
  boostRamDamageMultiplier: number;
  ramKnockback: number;
  damageCooldown: number;
  xpMagnetMultiplier: number;
  maxAutoWeapons: number;
  roofMountPos: { y: number; z: number };
  hasAuxRoofTurret: boolean;
  auxTurretDamage: number;
  auxTurretRange: number;
  auxTurretCooldown: number;
}

export const VEHICLES: Record<VehicleTypeId, VehicleConfig> = {
  van: {
    id: 'van',
    name: 'Van',
    tagline: 'Seimbang & serbaguna',
    perkLabel: 'Magnet XP +25%',
    maxHp: 100,
    width: 1.9,
    height: 1.5,
    length: 3.6,
    color: 0xd99b43,
    visualScale: 1.0,
    wheelRadius: 0.38,
    mass: 2.2,
    maxSpeed: 13.8,
    boostSpeedMultiplier: 1.65,
    acceleration: 34,
    boostAcceleration: 56,
    deceleration: 20,
    turnRadius: 2.55,
    minTurnRate: 4.2,
    maxTurnRate: 6.4,
    boostTurnMultiplier: 0.84,
    lateralGrip: 7.2,
    driftGrip: 3.4,
    boostDuration: 1.2,
    boostCooldown: 3.5,
    collisionRadius: 1.35,
    ramMinSpeed: 6.5,
    ramDamage: 18,
    boostRamDamageMultiplier: 1.6,
    ramKnockback: 14,
    damageCooldown: 0.4,
    xpMagnetMultiplier: 1.25,
    maxAutoWeapons: 4,
    roofMountPos: { y: 1.56, z: 1.12 },
    hasAuxRoofTurret: false,
    auxTurretDamage: 0,
    auxTurretRange: 0,
    auxTurretCooldown: 0,
  },
  pikap: {
    id: 'pikap',
    name: 'Pikap',
    tagline: 'Lincah & gesit',
    perkLabel: 'Boost isi ulang +30%',
    maxHp: 80,
    width: 1.8,
    height: 1.4,
    length: 3.6,
    color: 0xc2410c,
    visualScale: 1.0,
    wheelRadius: 0.36,
    mass: 1.65,
    maxSpeed: 16.4,
    boostSpeedMultiplier: 1.72,
    acceleration: 42,
    boostAcceleration: 68,
    deceleration: 23,
    turnRadius: 2.25,
    minTurnRate: 4.8,
    maxTurnRate: 7.2,
    boostTurnMultiplier: 0.88,
    lateralGrip: 7.8,
    driftGrip: 3.8,
    boostDuration: 1.3,
    boostCooldown: 2.45,
    collisionRadius: 1.25,
    ramMinSpeed: 7.2,
    ramDamage: 15,
    boostRamDamageMultiplier: 1.65,
    ramKnockback: 12,
    damageCooldown: 0.4,
    xpMagnetMultiplier: 1.0,
    maxAutoWeapons: 4,
    roofMountPos: { y: 1.48, z: -0.25 },
    hasAuxRoofTurret: false,
    auxTurretDamage: 0,
    auxTurretRange: 0,
    auxTurretCooldown: 0,
  },
  truk: {
    id: 'truk',
    name: 'Truk',
    tagline: 'Tank baja berat',
    perkLabel: 'Tabrak 2× · +Slot Atap',
    maxHp: 150,
    width: 2.4,
    height: 2.35,
    length: 4.8,
    color: 0x3f6212,
    visualScale: 1.22,
    wheelRadius: 0.55,
    mass: 4.5,
    maxSpeed: 11.4,
    boostSpeedMultiplier: 1.6,
    acceleration: 25,
    boostAcceleration: 46,
    deceleration: 16,
    turnRadius: 3.25,
    minTurnRate: 3.3,
    maxTurnRate: 5.0,
    boostTurnMultiplier: 0.82,
    lateralGrip: 6.4,
    driftGrip: 2.9,
    boostDuration: 1.35,
    boostCooldown: 4.2,
    collisionRadius: 1.75,
    ramMinSpeed: 4.8,
    ramDamage: 36,
    boostRamDamageMultiplier: 1.85,
    ramKnockback: 22,
    damageCooldown: 0.42,
    xpMagnetMultiplier: 1.0,
    maxAutoWeapons: 5,
    roofMountPos: { y: 2.52, z: -1.15 },
    hasAuxRoofTurret: true,
    auxTurretDamage: 10,
    auxTurretRange: 15,
    auxTurretCooldown: 0.42,
  },
};
