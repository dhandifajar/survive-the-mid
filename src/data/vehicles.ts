export type VehicleTypeId = 'van';

export interface VehicleConfig {
  id: VehicleTypeId;
  name: string;
  maxHp: number;
  width: number;
  height: number;
  length: number;
  color: number;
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
}

export const VEHICLES: Record<VehicleTypeId, VehicleConfig> = {
  van: {
    id: 'van',
    name: 'Van',
    maxHp: 100,
    width: 1.9,
    height: 1.5,
    length: 3.6,
    color: 0xd99b43,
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
  },
};
