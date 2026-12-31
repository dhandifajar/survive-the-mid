import { ENEMY_POOL_SIZE, MONSTERS, SPAWN_CONFIG } from '../data/monsters';
import { VEHICLES, type VehicleTypeId } from '../data/vehicles';
import {
  BULLET_POOL_SIZE,
  PRIMARY_WEAPONS,
  type PrimaryWeaponId,
} from '../data/weapons';
import { createBulletPool, spawnBullet, stepBullets } from './bulletPool';
import { clearAllEnemies, createEnemyPool, spawnEnemy } from './enemyPool';
import { SpatialGrid } from './spatialGrid';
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

function findNearestLivingVehicle(
  vehicles: readonly VehicleState[],
  x: number,
  z: number,
): VehicleState | null {
  let best: VehicleState | null = null;
  let bestDistSq = Infinity;

  for (let i = 0; i < vehicles.length; i += 1) {
    const v = vehicles[i];
    if (v.destroyed) {
      continue;
    }
    const dx = v.position.x - x;
    const dz = v.position.z - z;
    const distSq = dx * dx + dz * dz;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = v;
    }
  }

  return best;
}

function rebuildEnemyGrid(state: SimulationState): void {
  const grid = state.spatialGrid;
  const enemies = state.enemies;
  grid.clear();
  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (enemy.active) {
      grid.insert(i, enemy.position.x, enemy.position.z);
    }
  }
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
    collisionRadius: config.collisionRadius,
    damageCooldown: 0,
    hitFlashTimer: 0,
    destroyed: false,
    width: config.width,
    height: config.height,
    length: config.length,
    weaponId,
    aimAngle: 0,
    aimDir: { x: 0, z: -1 },
    autoTargetActive: false,
    autoTargetPos: { x: 0, z: -8 },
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
    enemies: createEnemyPool(ENEMY_POOL_SIZE),
    activeEnemyCount: 0,
    targetEnemyCount: SPAWN_CONFIG.defaultTargetCount,
    spawnTimer: 0,
    killCount: 0,
    nextEnemyUid: 1,
    spatialGrid: new SpatialGrid(ENEMY_POOL_SIZE, SPAWN_CONFIG.spatialCellSize),
  };
}

export function setTargetEnemyCount(state: SimulationState, count: number): void {
  const target = clamp(Math.floor(count), 0, ENEMY_POOL_SIZE);
  state.targetEnemyCount = target;

  if (state.activeEnemyCount <= target) {
    return;
  }

  // Deactivate farthest enemies first so switching 400 -> 12 feels immediate
  const anchor = findNearestLivingVehicle(state.vehicles, 0, 0) ?? state.vehicles[0];
  const ax = anchor ? anchor.position.x : 0;
  const az = anchor ? anchor.position.z : 0;
  const enemies = state.enemies;

  while (state.activeEnemyCount > target) {
    let farthestIdx = -1;
    let farthestDistSq = -1;
    for (let i = 0; i < enemies.length; i += 1) {
      const e = enemies[i];
      if (!e.active) {
        continue;
      }
      const dx = e.position.x - ax;
      const dz = e.position.z - az;
      const distSq = dx * dx + dz * dz;
      if (distSq > farthestDistSq) {
        farthestDistSq = distSq;
        farthestIdx = i;
      }
    }
    if (farthestIdx === -1) {
      break;
    }
    enemies[farthestIdx].active = false;
    state.activeEnemyCount -= 1;
  }
}

export function resetPrototypeRun(state: SimulationState): void {
  for (let i = 0; i < state.vehicles.length; i += 1) {
    const v = state.vehicles[i];
    const config = VEHICLES[v.typeId];
    const weapon = PRIMARY_WEAPONS[v.weaponId];
    v.position.x = i * 4;
    v.position.z = 0;
    v.velocity.x = 0;
    v.velocity.z = 0;
    v.heading = 0;
    v.speed = 0;
    v.steerAngle = 0;
    v.isBoosting = false;
    v.boostRemaining = 0;
    v.boostCooldown = 0;
    v.hp = config.maxHp;
    v.maxHp = config.maxHp;
    v.damageCooldown = 0;
    v.hitFlashTimer = 0;
    v.destroyed = false;
    v.aimAngle = 0;
    v.aimDir.x = 0;
    v.aimDir.z = -1;
    v.autoTargetActive = false;
    v.ammo = weapon.magazineSize;
    v.maxAmmo = weapon.magazineSize;
    v.reloadRemaining = 0;
    v.fireCooldown = 0;
    v.muzzleFlashTimer = 0;
  }

  for (let i = 0; i < state.bullets.length; i += 1) {
    state.bullets[i].active = false;
  }
  state.activeBulletCount = 0;

  clearAllEnemies(state);
  state.spatialGrid.clear();
  state.spawnTimer = 0;
  state.killCount = 0;
}

function stepEnemySpawningAndRelocation(state: SimulationState, dt: number): void {
  const enemies = state.enemies;
  const vehicles = state.vehicles;

  // Pick a living anchor vehicle
  let anchor: VehicleState | null = null;
  for (let i = 0; i < vehicles.length; i += 1) {
    if (!vehicles[i].destroyed) {
      anchor = vehicles[i];
      break;
    }
  }
  if (!anchor) {
    return;
  }

  const minR = SPAWN_CONFIG.spawnMinDistance;
  const maxR = SPAWN_CONFIG.spawnMaxDistance;
  const relocateDistSq = SPAWN_CONFIG.relocateDistance * SPAWN_CONFIG.relocateDistance;

  // Relocate enemies that drifted far behind every living vehicle
  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (!enemy.active) {
      continue;
    }
    const nearest = findNearestLivingVehicle(vehicles, enemy.position.x, enemy.position.z);
    if (!nearest) {
      break;
    }
    const dx = enemy.position.x - nearest.position.x;
    const dz = enemy.position.z - nearest.position.z;
    if (dx * dx + dz * dz > relocateDistSq) {
      const angle = nextRandom(state) * Math.PI * 2;
      const dist = minR + nextRandom(state) * (maxR - minR);
      enemy.position.x = nearest.position.x + Math.cos(angle) * dist;
      enemy.position.z = nearest.position.z + Math.sin(angle) * dist;
      enemy.knockbackVx = 0;
      enemy.knockbackVz = 0;
    }
  }

  // Spawn Tuyul up to targetEnemyCount
  if (state.activeEnemyCount >= state.targetEnemyCount) {
    return;
  }

  if (state.targetEnemyCount >= 50) {
    const needed = state.targetEnemyCount - state.activeEnemyCount;
    const toSpawn = needed < SPAWN_CONFIG.stressBatchPerTick
      ? needed
      : SPAWN_CONFIG.stressBatchPerTick;
    for (let s = 0; s < toSpawn; s += 1) {
      const angle = nextRandom(state) * Math.PI * 2;
      const dist = minR + nextRandom(state) * (maxR - minR);
      const sx = anchor.position.x + Math.cos(angle) * dist;
      const sz = anchor.position.z + Math.sin(angle) * dist;
      const phase = nextRandom(state) * Math.PI * 2;
      if (!spawnEnemy(state, 'tuyul', sx, sz, phase)) {
        break;
      }
    }
  } else {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = SPAWN_CONFIG.normalSpawnInterval;
      const angle = nextRandom(state) * Math.PI * 2;
      const dist = minR + nextRandom(state) * (maxR - minR);
      const sx = anchor.position.x + Math.cos(angle) * dist;
      const sz = anchor.position.z + Math.sin(angle) * dist;
      const phase = nextRandom(state) * Math.PI * 2;
      spawnEnemy(state, 'tuyul', sx, sz, phase);
    }
  }
}

function stepEnemiesAndCollisions(state: SimulationState, dt: number): void {
  const enemies = state.enemies;
  const bullets = state.bullets;
  const vehicles = state.vehicles;
  const grid = state.spatialGrid;

  stepEnemySpawningAndRelocation(state, dt);

  // Pass 1: Build spatial grid for enemy chase & soft separation
  rebuildEnemyGrid(state);
  const knockbackDecay = Math.exp(-8 * dt);
  const sepStrength = SPAWN_CONFIG.enemySeparationStrength;

  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (!enemy.active) {
      continue;
    }

    if (enemy.hitFlashTimer > 0) {
      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);
    }
    if (enemy.ramCooldown > 0) {
      enemy.ramCooldown = Math.max(0, enemy.ramCooldown - dt);
    }

    const eCfg = MONSTERS[enemy.typeId];
    const target = findNearestLivingVehicle(vehicles, enemy.position.x, enemy.position.z);

    if (target) {
      const dx = target.position.x - enemy.position.x;
      const dz = target.position.z - enemy.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001) {
        const invDist = 1 / Math.sqrt(distSq);
        const dirX = dx * invDist;
        const dirZ = dz * invDist;
        enemy.position.x += dirX * eCfg.speed * dt;
        enemy.position.z += dirZ * eCfg.speed * dt;
        enemy.heading = Math.atan2(-dirX, -dirZ);
      }
    }

    // Apply decaying knockback
    enemy.position.x += enemy.knockbackVx * dt;
    enemy.position.z += enemy.knockbackVz * dt;
    enemy.knockbackVx *= knockbackDecay;
    enemy.knockbackVz *= knockbackDecay;
    if (Math.abs(enemy.knockbackVx) < 0.01) enemy.knockbackVx = 0;
    if (Math.abs(enemy.knockbackVz) < 0.01) enemy.knockbackVz = 0;

    // Soft enemy-enemy separation via spatial grid
    const queryCount = grid.query(enemy.position.x, enemy.position.z, enemy.radius * 2.1);
    let pushX = 0;
    let pushZ = 0;
    for (let q = 0; q < queryCount; q += 1) {
      const otherIdx = grid.queryResult[q];
      if (otherIdx === i) {
        continue;
      }
      const other = enemies[otherIdx];
      if (!other.active) {
        continue;
      }
      const sx = enemy.position.x - other.position.x;
      const sz = enemy.position.z - other.position.z;
      const minDist = enemy.radius + other.radius;
      const dSq = sx * sx + sz * sz;
      if (dSq < minDist * minDist && dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const overlap = (minDist - d) / minDist;
        pushX += (sx / d) * overlap;
        pushZ += (sz / d) * overlap;
      }
    }
    if (pushX !== 0 || pushZ !== 0) {
      enemy.position.x += pushX * sepStrength * dt;
      enemy.position.z += pushZ * sepStrength * dt;
    }
  }

  // Pass 2: Rebuild spatial grid for Bullet <-> Enemy & Vehicle <-> Enemy collisions
  rebuildEnemyGrid(state);

  let activeBulletCount = 0;
  for (let b = 0; b < bullets.length; b += 1) {
    const bullet = bullets[b];
    if (!bullet.active) {
      continue;
    }

    const hitQueryCount = grid.query(
      bullet.position.x,
      bullet.position.z,
      bullet.radius + 0.75,
    );
    let hit = false;

    for (let q = 0; q < hitQueryCount; q += 1) {
      const enemy = enemies[grid.queryResult[q]];
      if (!enemy.active) {
        continue;
      }
      const dx = enemy.position.x - bullet.position.x;
      const dz = enemy.position.z - bullet.position.z;
      const radSum = bullet.radius + enemy.radius;
      if (dx * dx + dz * dz <= radSum * radSum) {
        const eCfg = MONSTERS[enemy.typeId];
        enemy.hp -= bullet.damage;
        enemy.hitFlashTimer = 0.1;

        const bSpeed = Math.hypot(bullet.velocity.x, bullet.velocity.z);
        if (bSpeed > 0.001) {
          const kbScale = (4.5 * (1 - eCfg.knockbackResist)) / bSpeed;
          enemy.knockbackVx += bullet.velocity.x * kbScale;
          enemy.knockbackVz += bullet.velocity.z * kbScale;
        }

        if (enemy.hp <= 0) {
          enemy.active = false;
          state.killCount += 1;
        }

        bullet.active = false;
        hit = true;
        break;
      }
    }

    if (!hit) {
      activeBulletCount += 1;
    }
  }
  state.activeBulletCount = activeBulletCount;

  // Vehicle <-> Enemy collisions (ramming & contact damage)
  for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
    const v = vehicles[vIdx];
    if (v.destroyed) {
      continue;
    }
    const vCfg = VEHICLES[v.typeId];
    const queryCount = grid.query(v.position.x, v.position.z, v.collisionRadius + 0.75);

    for (let q = 0; q < queryCount; q += 1) {
      const enemy = enemies[grid.queryResult[q]];
      if (!enemy.active) {
        continue;
      }
      const dx = enemy.position.x - v.position.x;
      const dz = enemy.position.z - v.position.z;
      const minDist = v.collisionRadius + enemy.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq >= minDist * minDist) {
        continue;
      }

      const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
      const nx = dx / dist;
      const nz = dz / dist;

      // Push enemy out of vehicle collision circle
      enemy.position.x = v.position.x + nx * minDist;
      enemy.position.z = v.position.z + nz * minDist;

      const eCfg = MONSTERS[enemy.typeId];

      // Ramming attack when moving fast or boosting
      if ((v.speed >= vCfg.ramMinSpeed || v.isBoosting) && enemy.ramCooldown <= 0) {
        const dmg = vCfg.ramDamage * (v.isBoosting ? vCfg.boostRamDamageMultiplier : 1);
        enemy.hp -= dmg;
        enemy.ramCooldown = SPAWN_CONFIG.ramCooldown;
        enemy.hitFlashTimer = 0.12;
        enemy.knockbackVx += nx * vCfg.ramKnockback * (1 - eCfg.knockbackResist);
        enemy.knockbackVz += nz * vCfg.ramKnockback * (1 - eCfg.knockbackResist);

        if (!v.isBoosting) {
          v.velocity.x *= 0.985;
          v.velocity.z *= 0.985;
        }

        if (enemy.hp <= 0) {
          enemy.active = false;
          state.killCount += 1;
          continue;
        }
      }

      // Enemy contact damage to vehicle
      if (v.damageCooldown <= 0) {
        v.hp = Math.max(0, v.hp - eCfg.contactDamage);
        v.damageCooldown = vCfg.damageCooldown;
        v.hitFlashTimer = 0.16;
        if (v.hp <= 0) {
          v.destroyed = true;
          v.isBoosting = false;
          v.boostRemaining = 0;
          v.velocity.x = 0;
          v.velocity.z = 0;
          v.speed = 0;
          v.muzzleFlashTimer = 0;
          break;
        }
      }
    }
  }

  // Exact recount of active enemies
  let activeEnemies = 0;
  for (let i = 0; i < enemies.length; i += 1) {
    if (enemies[i].active) {
      activeEnemies += 1;
    }
  }
  state.activeEnemyCount = activeEnemies;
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

    vehicle.damageCooldown = Math.max(0, vehicle.damageCooldown - dt);
    vehicle.hitFlashTimer = Math.max(0, vehicle.hitFlashTimer - dt);

    if (vehicle.destroyed) {
      vehicle.velocity.x = 0;
      vehicle.velocity.z = 0;
      vehicle.speed = 0;
      vehicle.isBoosting = false;
      vehicle.boostRemaining = 0;
      vehicle.muzzleFlashTimer = 0;
      vehicle.autoTargetActive = false;
      continue;
    }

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
      let bestDistSq = rangeSq;
      let targetDirX = fwdX;
      let targetDirZ = fwdZ;
      let foundTarget = false;

      for (let e = 0; e < state.enemies.length; e += 1) {
        const enemy = state.enemies[e];
        if (!enemy.active) {
          continue;
        }
        const ex = enemy.position.x - vehicle.position.x;
        const ez = enemy.position.z - vehicle.position.z;
        const distSq = ex * ex + ez * ez;
        if (distSq <= bestDistSq && distSq > 0.0001) {
          bestDistSq = distSq;
          const invDist = 1 / Math.sqrt(distSq);
          targetDirX = ex * invDist;
          targetDirZ = ez * invDist;
          foundTarget = true;
          vehicle.autoTargetPos.x = enemy.position.x;
          vehicle.autoTargetPos.z = enemy.position.z;
        }
      }

      vehicle.autoTargetActive = foundTarget;
      vehicle.aimDir.x = targetDirX;
      vehicle.aimDir.z = targetDirZ;
      vehicle.aimAngle = Math.atan2(-targetDirX, -targetDirZ);
      shouldFire = foundTarget;
    } else {
      vehicle.autoTargetActive = false;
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
  stepEnemiesAndCollisions(state, dt);
}
