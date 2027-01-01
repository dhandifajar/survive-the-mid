export const SPIKE_ROOM_NAME = 'convoy_spike';
export const SPIKE_DEFAULT_PORT = 2567;
export const SPIKE_MAX_CLIENTS = 4;

export interface SpikeInputPayload {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  firing: boolean;
  boost: boolean;
  reload: boolean;
  autoMode: boolean;
}

export interface SpikeVehicleSnapshot {
  id: string;
  slot: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speed: number;
  steerAngle: number;
  aimAngle: number;
  aimX: number;
  aimZ: number;
  isBoosting: boolean;
  boostRemaining: number;
  boostCooldown: number;
  hp: number;
  maxHp: number;
  ammo: number;
  maxAmmo: number;
  reloadRemaining: number;
  muzzleFlashTimer: number;
  inMud: boolean;
  inRiver: boolean;
}

export interface SpikeBulletSnapshot {
  x: number;
  z: number;
  h: number;
}

export interface SpikeSnapshot {
  seed: number;
  elapsedTime: number;
  vehicles: SpikeVehicleSnapshot[];
  bullets: SpikeBulletSnapshot[];
}
