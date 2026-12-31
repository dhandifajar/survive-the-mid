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
    maxSpeed: 13,
    boostSpeedMultiplier: 1.65,
    acceleration: 26,
    boostAcceleration: 52,
    deceleration: 14,
    turnRadius: 3.8,
    minTurnRate: 2.6,
    maxTurnRate: 4.2,
    boostTurnMultiplier: 0.72,
    lateralGrip: 6.5,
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
