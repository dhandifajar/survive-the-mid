import { VEHICLES, type VehicleTypeId } from '../data/vehicles';
import {
  BULLET_POOL_SIZE,
  PRIMARY_WEAPONS,
  type PrimaryWeaponId,
} from '../data/weapons';
import { createBulletPool, spawnBullet, stepBullets } from './bulletPool';
import type { SimulationState, VehicleCommand, VehicleState } from './types';

function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = (angle + Math.PI) % twoPi;
  if (wrapped < 0) {
    wrapped += twoPi;
  }
  return wrapped - Math.PI;
}

function shortestAngleDiff(current: number, target: number): number {
  return normalizeAngle(target - current);
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function moveTowards(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) {
    return target;
  }
  return current + Math.sign(target - current) * maxDelta;
}

function findCommand(
  commands: readonly VehicleCommand[],
  vehicleId: string,
): VehicleCommand | undefined {
  for (let i = 0; i < commands.length; i += 1) {
    if (commands[i].vehicleId === vehicleId) {
      return commands[i];
    }
  }
  return undefined;
}

function nextRandom(state: SimulationState): number {
  state.rngState = (Math.imul(state.rngState, 1664525) + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

export function createVehicle(
  id: string,
  typeId: VehicleTypeId,
  x = 0,
  z = 0,
  weaponId: PrimaryWeaponId = 'machine_gun',
): VehicleState {
  const config = VEHICLES[typeId];
  const weapon = PRIMARY_WEAPONS[weaponId];

  return {
    id,
    typeId,
    position: { x, z },
    velocity: { x: 0, z: 0 },
    heading: 0,
    speed: 0,
    steerAngle: 0,
    isBoosting: false,
    boostRemaining: 0,
    boostCooldown: 0,
    hp: config.maxHp,
    maxHp: config.maxHp,
    width: config.width,
    height: config.height,
    length: config.length,
    weaponId,
    aimAngle: 0,
    aimDir: { x: 0, z: -1 },
    ammo: weapon.magazineSize,
    maxAmmo: weapon.magazineSize,
    reloadRemaining: 0,
    fireCooldown: 0,
    autoMode: false,
    muzzleFlashTimer: 0,
  };
}

export function createSimulationState(): SimulationState {
  return {
    elapsedTime: 0,
    rngState: 0x5f3759df,
    vehicles: [createVehicle('local-1', 'van', 0, 0, 'machine_gun')],
    bullets: createBulletPool(BULLET_POOL_SIZE),
    activeBulletCount: 0,
    enemies: [],
  };
}

export function stepSimulation(
  state: SimulationState,
  commands: readonly VehicleCommand[],
  dt: number,
): void {
  state.elapsedTime += dt;

  for (let i = 0; i < state.vehicles.length; i += 1) {
    const vehicle = state.vehicles[i];
    const cmd = findCommand(commands, vehicle.id);
    const config = VEHICLES[vehicle.typeId];
    const weapon = PRIMARY_WEAPONS[vehicle.weaponId];

    // Boost state machine
    if (vehicle.boostRemaining > 0) {
      vehicle.boostRemaining -= dt;
      if (vehicle.boostRemaining <= 0) {
        vehicle.boostRemaining = 0;
        vehicle.isBoosting = false;
        vehicle.boostCooldown = config.boostCooldown;
      }
    } else if (vehicle.boostCooldown > 0) {
      vehicle.boostCooldown = Math.max(0, vehicle.boostCooldown - dt);
    }

    if (cmd?.boost && !vehicle.isBoosting && vehicle.boostCooldown <= 0) {
      vehicle.isBoosting = true;
      vehicle.boostRemaining = config.boostDuration;
    }

    // Directional steering with turning radius
    // Convention: heading = 0 faces -Z (screen UP); forward = (-sin(h), -cos(h))
    const moveX = cmd?.moveX ?? 0;
    const moveZ = cmd?.moveZ ?? 0;
    const inputLen = Math.hypot(moveX, moveZ);
    const throttle = inputLen > 0.05 ? Math.min(inputLen, 1) : 0;

    const currentFwdX = -Math.sin(vehicle.heading);
    const currentFwdZ = -Math.cos(vehicle.heading);
    const currentFwdSpeed =
      vehicle.velocity.x * currentFwdX + vehicle.velocity.z * currentFwdZ;

    let angleDiff = 0;
    if (throttle > 0) {
      const dx = moveX / inputLen;
      const dz = moveZ / inputLen;
      const targetHeading = Math.atan2(-dx, -dz);
      angleDiff = shortestAngleDiff(vehicle.heading, targetHeading);

      const baseTurnRate = clamp(
        Math.abs(currentFwdSpeed) / config.turnRadius,
        config.minTurnRate,
        config.maxTurnRate,
      );
      const turnRate = vehicle.isBoosting
        ? baseTurnRate * config.boostTurnMultiplier
        : baseTurnRate;
      const maxTurnStep = turnRate * dt;
      vehicle.heading = normalizeAngle(
        vehicle.heading + clamp(angleDiff, -maxTurnStep, maxTurnStep),
      );

      const targetSteer = clamp(angleDiff / (Math.PI * 0.45), -1, 1);
      vehicle.steerAngle +=
        (targetSteer - vehicle.steerAngle) * Math.min(1, 12 * dt);
    } else {
      vehicle.steerAngle *= Math.exp(-10 * dt);
    }

    // Forward acceleration + lateral grip
    const fwdX = -Math.sin(vehicle.heading);
    const fwdZ = -Math.cos(vehicle.heading);
    const rightX = Math.cos(vehicle.heading);
    const rightZ = -Math.sin(vehicle.heading);

    let forwardSpeed = vehicle.velocity.x * fwdX + vehicle.velocity.z * fwdZ;
    let lateralSpeed = vehicle.velocity.x * rightX + vehicle.velocity.z * rightZ;

    if (vehicle.isBoosting) {
      const boostTarget = config.maxSpeed * config.boostSpeedMultiplier;
      forwardSpeed = moveTowards(
        forwardSpeed,
        boostTarget,
        config.boostAcceleration * dt,
      );
    } else if (throttle > 0) {
      const turnSpeedFactor = Math.abs(angleDiff) > Math.PI * 0.55 ? 0.65 : 1;
      const targetSpeed = config.maxSpeed * throttle * turnSpeedFactor;
      const rate =
        targetSpeed >= forwardSpeed ? config.acceleration : config.deceleration;
      forwardSpeed = moveTowards(forwardSpeed, targetSpeed, rate * dt);
    } else {
      forwardSpeed = moveTowards(forwardSpeed, 0, config.deceleration * dt);
    }

    lateralSpeed *= Math.exp(-config.lateralGrip * dt);
    if (Math.abs(lateralSpeed) < 0.01) {
      lateralSpeed = 0;
    }

    vehicle.velocity.x = fwdX * forwardSpeed + rightX * lateralSpeed;
    vehicle.velocity.z = fwdZ * forwardSpeed + rightZ * lateralSpeed;
    vehicle.speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.z);
    vehicle.position.x += vehicle.velocity.x * dt;
    vehicle.position.z += vehicle.velocity.z * dt;

    // Weapon timers & Auto Mode sync
    vehicle.muzzleFlashTimer = Math.max(0, vehicle.muzzleFlashTimer - dt);
    vehicle.fireCooldown = Math.max(0, vehicle.fireCooldown - dt);
    vehicle.autoMode = cmd?.autoMode ?? vehicle.autoMode;

    // Reload state machine
    if (vehicle.reloadRemaining > 0) {
      vehicle.reloadRemaining -= dt;
      if (vehicle.reloadRemaining <= 0) {
        vehicle.reloadRemaining = 0;
        vehicle.ammo = vehicle.maxAmmo;
      }
    } else if (
      vehicle.ammo <= 0 ||
      (cmd?.reload && vehicle.ammo < vehicle.maxAmmo)
    ) {
      vehicle.reloadRemaining = weapon.reloadDuration;
    }

    // Aim & firing resolution
    let shouldFire = false;
    if (vehicle.autoMode) {
      const rangeSq = weapon.range * weapon.range;
      let hasActiveEnemy = false;
      let bestDistSq = rangeSq;
      let targetDirX = fwdX;
      let targetDirZ = fwdZ;
      let foundTarget = false;

      for (let e = 0; e < state.enemies.length; e += 1) {
        const enemy = state.enemies[e];
        if (!enemy.active) {
          continue;
        }
        hasActiveEnemy = true;
        const ex = enemy.position.x - vehicle.position.x;
        const ez = enemy.position.z - vehicle.position.z;
        const distSq = ex * ex + ez * ez;
        if (distSq <= bestDistSq && distSq > 0.0001) {
          bestDistSq = distSq;
          const invDist = 1 / Math.sqrt(distSq);
          targetDirX = ex * invDist;
          targetDirZ = ez * invDist;
          foundTarget = true;
        }
      }

      vehicle.aimDir.x = targetDirX;
      vehicle.aimDir.z = targetDirZ;
      vehicle.aimAngle = Math.atan2(-targetDirX, -targetDirZ);
      // In Task 0.4 (no enemies spawned yet), Auto Mode fires forward so it is testable
      shouldFire = foundTarget || !hasActiveEnemy;
    } else {
      if (cmd) {
        const aimLen = Math.hypot(cmd.aimX, cmd.aimZ);
        if (aimLen > 0.001) {
          const ax = cmd.aimX / aimLen;
          const az = cmd.aimZ / aimLen;
          vehicle.aimDir.x = ax;
          vehicle.aimDir.z = az;
          vehicle.aimAngle = Math.atan2(-ax, -az);
        }
        shouldFire = cmd.firing;
      }
    }

    if (
      shouldFire &&
      vehicle.reloadRemaining <= 0 &&
      vehicle.ammo > 0 &&
      vehicle.fireCooldown <= 0
    ) {
      const spread = (nextRandom(state) - 0.5) * 2 * weapon.spreadRad;
      const shotAngle = vehicle.aimAngle + spread;
      const shotDirX = -Math.sin(shotAngle);
      const shotDirZ = -Math.cos(shotAngle);
      const muzzleDist = vehicle.length * 0.35 + 0.55;
      const damage =
        weapon.damage * (vehicle.autoMode ? 1 : weapon.manualDamageBonus);

      spawnBullet(
        state.bullets,
        vehicle.id,
        vehicle.position.x + shotDirX * muzzleDist,
        vehicle.position.z + shotDirZ * muzzleDist,
        shotDirX,
        shotDirZ,
        shotAngle,
        weapon.bulletSpeed,
        weapon.bulletRadius,
        damage,
        weapon.range,
      );

      vehicle.ammo -= 1;
      vehicle.fireCooldown = 1 / weapon.fireRate;
      vehicle.muzzleFlashTimer = 0.045;

      if (vehicle.ammo <= 0) {
        vehicle.reloadRemaining = weapon.reloadDuration;
      }
    }
  }

  stepBullets(state, dt);
}
