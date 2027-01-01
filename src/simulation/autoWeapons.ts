import { MONSTERS } from '../data/monsters';
import {
  AUTO_WEAPON_STATS,
  HAZARD_POOL_SIZE,
  LIGHTNING_POOL_SIZE,
  MAX_ORBIT_TORCHES,
  MAX_WEAPON_LEVEL,
  MINE_POOL_SIZE,
  PASSIVE_STATS,
  SHOCKWAVE_POOL_SIZE,
  TREE_BREAK_LEVEL,
} from '../data/upgrades';
import { spawnBullet } from './bulletPool';
import { forEachPropInArea, type MapPropInstance } from './chunkMap';
import { applyDamageToEnemy } from './enemyPool';
import type {
  EnemyState,
  HazardKind,
  HazardZoneState,
  LightningBoltFx,
  MineState,
  OrbitTorchPos,
  ShockwaveFx,
  ShockwaveKind,
  SimulationState,
  VehicleState,
} from './types';

const MAX_CHAIN_VISITED = 12;
const chainVisited = new Int32Array(MAX_CHAIN_VISITED);

export function createOrbitTorchPositions(): OrbitTorchPos[] {
  const arr: OrbitTorchPos[] = new Array(MAX_ORBIT_TORCHES);
  for (let i = 0; i < MAX_ORBIT_TORCHES; i += 1) {
    arr[i] = { active: false, x: 0, z: 0 };
  }
  return arr;
}

export function createLightningPool(
  capacity = LIGHTNING_POOL_SIZE,
): LightningBoltFx[] {
  const pool: LightningBoltFx[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      x1: 0,
      z1: 0,
      x2: 0,
      z2: 0,
      ttl: 0,
      maxTtl: 0.26,
      level: 1,
      hopIndex: 0,
    };
  }
  return pool;
}

export function createHazardPool(capacity = HAZARD_POOL_SIZE): HazardZoneState[] {
  const pool: HazardZoneState[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      kind: 'fire',
      x: 0,
      z: 0,
      originX: 0,
      originZ: 0,
      radius: 1,
      dps: 10,
      slowFactor: 1,
      ttl: 0,
      maxTtl: 1,
      tickTimer: 0,
      canDestroyTrees: false,
    };
  }
  return pool;
}

export function createMinePool(capacity = MINE_POOL_SIZE): MineState[] {
  const pool: MineState[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      x: 0,
      z: 0,
      radius: 3,
      damage: 30,
      vortex: false,
      ttl: 0,
      armedTimer: 0.35,
    };
  }
  return pool;
}

export function createShockwavePool(
  capacity = SHOCKWAVE_POOL_SIZE,
): ShockwaveFx[] {
  const pool: ShockwaveFx[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      kind: 'horn',
      x: 0,
      z: 0,
      radius: 5,
      age: 0,
      duration: 0.4,
      colorHex: 0x38bdf8,
      angle: 0,
    };
  }
  return pool;
}

export function clearAllLightning(state: SimulationState): void {
  const bolts = state.lightningBolts;
  for (let i = 0; i < bolts.length; i += 1) {
    bolts[i].active = false;
    bolts[i].ttl = 0;
  }
}

export function clearAllHazards(state: SimulationState): void {
  const pool = state.hazardZones;
  for (let i = 0; i < pool.length; i += 1) {
    pool[i].active = false;
  }
}

export function clearAllMines(state: SimulationState): void {
  const pool = state.mines;
  for (let i = 0; i < pool.length; i += 1) {
    pool[i].active = false;
  }
}

export function clearAllShockwaves(state: SimulationState): void {
  const pool = state.shockwaves;
  for (let i = 0; i < pool.length; i += 1) {
    pool[i].active = false;
  }
}

export function spawnShockwave(
  state: SimulationState,
  kind: ShockwaveKind,
  x: number,
  z: number,
  radius: number,
  duration: number,
  colorHex: number,
  angle = 0,
): void {
  const pool = state.shockwaves;
  for (let i = 0; i < pool.length; i += 1) {
    const sw = pool[i];
    if (!sw.active) {
      sw.active = true;
      sw.kind = kind;
      sw.x = x;
      sw.z = z;
      sw.radius = radius;
      sw.age = 0;
      sw.duration = duration;
      sw.colorHex = colorHex;
      sw.angle = angle;
      return;
    }
  }
}

export function spawnHazardZone(
  state: SimulationState,
  kind: HazardKind,
  x: number,
  z: number,
  radius: number,
  dps: number,
  slowFactor: number,
  duration: number,
  canDestroyTrees = false,
  originX = x,
  originZ = z,
): void {
  const pool = state.hazardZones;
  let oldestIdx = 0;
  let lowestTtl = Infinity;
  for (let i = 0; i < pool.length; i += 1) {
    const hz = pool[i];
    if (!hz.active) {
      hz.active = true;
      hz.kind = kind;
      hz.x = x;
      hz.z = z;
      hz.originX = originX;
      hz.originZ = originZ;
      hz.radius = radius;
      hz.dps = dps;
      hz.slowFactor = slowFactor;
      hz.ttl = duration;
      hz.maxTtl = duration;
      hz.tickTimer = 0;
      hz.canDestroyTrees = canDestroyTrees;
      return;
    }
    if (hz.ttl < lowestTtl) {
      lowestTtl = hz.ttl;
      oldestIdx = i;
    }
  }
  const slot = pool[oldestIdx];
  slot.kind = kind;
  slot.x = x;
  slot.z = z;
  slot.originX = originX;
  slot.originZ = originZ;
  slot.radius = radius;
  slot.dps = dps;
  slot.slowFactor = slowFactor;
  slot.ttl = duration;
  slot.maxTtl = duration;
  slot.tickTimer = 0;
  slot.canDestroyTrees = canDestroyTrees;
}

export function spawnMine(
  state: SimulationState,
  x: number,
  z: number,
  radius: number,
  damage: number,
  vortex: boolean,
): void {
  const pool = state.mines;
  for (let i = 0; i < pool.length; i += 1) {
    const m = pool[i];
    if (!m.active) {
      m.active = true;
      m.x = x;
      m.z = z;
      m.radius = radius;
      m.damage = damage;
      m.vortex = vortex;
      m.ttl = 18;
      m.armedTimer = 0.28;
      return;
    }
  }
}

function spawnLightningSegment(
  pool: LightningBoltFx[],
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  level = 1,
  duration = 0.26,
  hopIndex = 0,
): void {
  for (let i = 0; i < pool.length; i += 1) {
    const bolt = pool[i];
    if (!bolt.active) {
      bolt.active = true;
      bolt.x1 = x1;
      bolt.z1 = z1;
      bolt.x2 = x2;
      bolt.z2 = z2;
      bolt.level = level;
      bolt.hopIndex = hopIndex;
      bolt.ttl = duration;
      bolt.maxTtl = duration;
      return;
    }
  }
}

function isInChainVisited(idx: number, count: number): boolean {
  for (let i = 0; i < count; i += 1) {
    if (chainVisited[i] === idx) {
      return true;
    }
  }
  return false;
}

export function triggerLightningStormBurst(
  state: SimulationState,
  originX: number,
  originZ: number,
  maxTargets: number,
  damage: number,
  level: number,
  onEnemyKilled: (state: SimulationState, enemy: EnemyState) => void,
  onLightningStrike?: (
    state: SimulationState,
    x: number,
    z: number,
    level: number,
    hopIndex: number,
  ) => void,
): void {
  const enemies = state.enemies;
  const grid = state.spatialGrid;
  const cap = Math.min(maxTargets, MAX_CHAIN_VISITED);
  const qCount = grid.query(originX, originZ, 16.5);
  let hits = 0;
  for (let q = 0; q < qCount && hits < cap; q += 1) {
    const enemy = enemies[grid.queryResult[q]];
    if (!enemy.active) continue;
    spawnLightningSegment(
      state.lightningBolts,
      originX,
      originZ,
      enemy.position.x,
      enemy.position.z,
      level,
      0.32,
      hits,
    );
    onLightningStrike?.(state, enemy.position.x, enemy.position.z, level, hits);
    applyDamageToEnemy(enemy, damage);
    enemy.hitFlashTimer = 0.16;
    if (enemy.hp <= 0) {
      onEnemyKilled(state, enemy);
    }
    hits += 1;
  }
}

function findNearestEnemy(
  state: SimulationState,
  x: number,
  z: number,
  maxRange: number,
): EnemyState | null {
  const grid = state.spatialGrid;
  const enemies = state.enemies;
  const qCount = grid.query(x, z, maxRange);
  let best: EnemyState | null = null;
  let bestDistSq = maxRange * maxRange;
  for (let q = 0; q < qCount; q += 1) {
    const e = enemies[grid.queryResult[q]];
    if (!e.active) continue;
    const dx = e.position.x - x;
    const dz = e.position.z - z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = e;
    }
  }
  return best;
}

export function applyAoEExplosion(
  state: SimulationState,
  x: number,
  z: number,
  radius: number,
  damage: number,
  knockback: number,
  colorHex: number,
  onEnemyKilled: (state: SimulationState, enemy: EnemyState) => void,
  onExplosionFx?: (state: SimulationState, x: number, z: number, scale: number) => void,
): void {
  spawnShockwave(state, 'explosion', x, z, radius, 0.36, colorHex);
  onExplosionFx?.(state, x, z, Math.max(0.8, radius * 0.3));
  const enemies = state.enemies;
  const grid = state.spatialGrid;
  const qCount = grid.query(x, z, radius + 0.8);
  for (let q = 0; q < qCount; q += 1) {
    const enemy = enemies[grid.queryResult[q]];
    if (!enemy.active) continue;
    const dx = enemy.position.x - x;
    const dz = enemy.position.z - z;
    const radSum = radius + enemy.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq <= radSum * radSum) {
      const eCfg = MONSTERS[enemy.typeId];
      applyDamageToEnemy(enemy, damage);
      enemy.hitFlashTimer = 0.14;
      const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
      const kb = (knockback * (1 - eCfg.knockbackResist)) / dist;
      enemy.knockbackVx += dx * kb;
      enemy.knockbackVz += dz * kb;
      if (enemy.hp <= 0) {
        onEnemyKilled(state, enemy);
      }
    }
  }
}

function getVehicleCdrMultiplier(v: VehicleState): number {
  const lvl = v.passiveLevels.heavy_battery;
  return lvl > 0 ? 1 - PASSIVE_STATS.heavy_battery.autoCdr[lvl - 1] : 1;
}

function getVehicleRangeMultiplier(v: VehicleState): number {
  const lvl = v.passiveLevels.scope;
  return lvl > 0 ? 1 + PASSIVE_STATS.scope.rangeBonus[lvl - 1] : 1;
}

export function stepAutoWeapons(
  state: SimulationState,
  dt: number,
  onEnemyKilled: (state: SimulationState, enemy: EnemyState) => void,
  onTreeDamaged?: (
    state: SimulationState,
    prop: MapPropInstance,
    damage: number,
  ) => void,
  onLightningStrike?: (
    state: SimulationState,
    x: number,
    z: number,
    level: number,
    hopIndex: number,
  ) => void,
  onExtraFx?: (
    state: SimulationState,
    kind: 'explosion' | 'shockwave',
    x: number,
    z: number,
    scale: number,
  ) => void,
): void {
  // Update lightning bolts
  const bolts = state.lightningBolts;
  for (let i = 0; i < bolts.length; i += 1) {
    const bolt = bolts[i];
    if (!bolt.active) continue;
    bolt.ttl -= dt;
    if (bolt.ttl <= 0) {
      bolt.active = false;
      bolt.ttl = 0;
    }
  }

  // Update shockwaves
  const waves = state.shockwaves;
  for (let i = 0; i < waves.length; i += 1) {
    const sw = waves[i];
    if (!sw.active) continue;
    sw.age += dt;
    if (sw.age >= sw.duration) {
      sw.active = false;
    }
  }

  const enemies = state.enemies;
  const grid = state.spatialGrid;
  const vehicles = state.vehicles;

  // Update ground hazard zones (flame exhaust, molotov, net, salt, shock_net)
  const hazards = state.hazardZones;
  for (let i = 0; i < hazards.length; i += 1) {
    const hz = hazards[i];
    if (!hz.active) continue;
    hz.ttl -= dt;
    if (hz.ttl <= 0) {
      hz.active = false;
      continue;
    }
    hz.tickTimer -= dt;
    if (hz.tickTimer > 0) continue;
    hz.tickTimer = 0.25;
    const tickDmg = hz.dps * 0.25;
    const qCount = grid.query(hz.x, hz.z, hz.radius + 0.7);
    for (let q = 0; q < qCount; q += 1) {
      const enemy = enemies[grid.queryResult[q]];
      if (!enemy.active) continue;
      const dx = enemy.position.x - hz.x;
      const dz = enemy.position.z - hz.z;
      const rSum = hz.radius + enemy.radius;
      if (dx * dx + dz * dz <= rSum * rSum) {
        applyDamageToEnemy(enemy, tickDmg);
        enemy.hitFlashTimer = 0.08;
        if (hz.slowFactor < 1) {
          enemy.slowFactor = Math.min(enemy.slowFactor, hz.slowFactor);
          enemy.slowTimer = Math.max(enemy.slowTimer, 0.45);
        }
        if (hz.kind === 'shock_net' && q % 2 === 0) {
          spawnLightningSegment(
            bolts,
            hz.x,
            hz.z,
            enemy.position.x,
            enemy.position.z,
            3,
            0.16,
            1,
          );
        }
        if (enemy.hp <= 0) {
          onEnemyKilled(state, enemy);
        }
      }
    }
    if (hz.canDestroyTrees && onTreeDamaged) {
      forEachPropInArea(state.chunkMap, hz.x, hz.z, hz.radius + 0.5, (prop) => {
        if (!prop.isTree || prop.destroyed) return;
        const dx = prop.x - hz.x;
        const dz = prop.z - hz.z;
        const rSum = hz.radius + prop.radius;
        if (dx * dx + dz * dz <= rSum * rSum) {
          onTreeDamaged(state, prop, tickDmg * 2);
        }
      });
    }
  }

  // Update armed mines (with vortex pull for Pusaran Ranjau!)
  const mines = state.mines;
  for (let i = 0; i < mines.length; i += 1) {
    const m = mines[i];
    if (!m.active) continue;
    m.ttl -= dt;
    if (m.ttl <= 0) {
      m.active = false;
      continue;
    }
    if (m.armedTimer > 0) {
      m.armedTimer -= dt;
      continue;
    }
    let triggered = false;
    const triggerR = m.vortex ? m.radius * 1.45 : Math.max(1.8, m.radius * 0.6);
    const qCount = grid.query(m.x, m.z, triggerR);
    for (let q = 0; q < qCount; q += 1) {
      const enemy = enemies[grid.queryResult[q]];
      if (!enemy.active) continue;
      const dx = m.x - enemy.position.x;
      const dz = m.z - enemy.position.z;
      const distSq = dx * dx + dz * dz;
      if (m.vortex && distSq > 1.2 && distSq <= triggerR * triggerR) {
        const inv = 1 / Math.sqrt(distSq);
        enemy.position.x += dx * inv * 6.5 * dt;
        enemy.position.z += dz * inv * 6.5 * dt;
      }
      if (distSq <= (enemy.radius + 1.45) * (enemy.radius + 1.45)) {
        triggered = true;
      }
    }
    if (triggered) {
      m.active = false;
      applyAoEExplosion(
        state,
        m.x,
        m.z,
        m.radius,
        m.damage,
        m.vortex ? 15 : 10,
        m.vortex ? 0xa855f7 : 0xf97316,
        onEnemyKilled,
        (st, ex, ez, sc) => onExtraFx?.(st, 'explosion', ex, ez, sc),
      );
    }
  }

  for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
    const v = vehicles[vIdx];
    if (v.destroyed) {
      for (let t = 0; t < v.orbitTorches.length; t += 1) {
        v.orbitTorches[t].active = false;
      }
      continue;
    }

    const cdr = getVehicleCdrMultiplier(v);
    const rangeMul = getVehicleRangeMultiplier(v);
    const fwdX = -Math.sin(v.heading);
    const fwdZ = -Math.cos(v.heading);
    const rightX = Math.cos(v.heading);
    const rightZ = -Math.sin(v.heading);

    // 1. Gergaji Samping (+ Evolusi Penggiling)
    const sawLvl = v.autoWeaponLevels.side_saw;
    if (sawLvl > 0) {
      const sCfg = AUTO_WEAPON_STATS.side_saw;
      const idx = Math.max(0, Math.min(sawLvl - 1, MAX_WEAPON_LEVEL - 1));
      const evolved = v.evolutions.penggiling;
      v.sideSawTimer -= dt;
      if (v.sideSawTimer <= 0) {
        v.sideSawTimer = sCfg.tickInterval[idx] * cdr * (evolved ? 0.72 : 1);
        const radius = sCfg.radius[idx] * (evolved ? 1.4 : 1);
        const damage = sCfg.damage[idx] * (evolved ? 1.55 : 1);
        const kb = sCfg.knockback[idx] * (evolved ? 1.35 : 1);
        const qCount = grid.query(v.position.x, v.position.z, radius + 0.75);
        for (let q = 0; q < qCount; q += 1) {
          const enemy = enemies[grid.queryResult[q]];
          if (!enemy.active) continue;
          const dx = enemy.position.x - v.position.x;
          const dz = enemy.position.z - v.position.z;
          const radSum = radius + enemy.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq <= radSum * radSum) {
            const eCfg = MONSTERS[enemy.typeId];
            applyDamageToEnemy(enemy, damage);
            enemy.hitFlashTimer = 0.1;
            const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
            const kbScale = (kb * (1 - eCfg.knockbackResist)) / dist;
            enemy.knockbackVx += dx * kbScale;
            enemy.knockbackVz += dz * kbScale;
            if (enemy.hp <= 0) onEnemyKilled(state, enemy);
          }
        }
        if (onTreeDamaged && (sawLvl >= TREE_BREAK_LEVEL || evolved)) {
          forEachPropInArea(state.chunkMap, v.position.x, v.position.z, radius + 1.0, (prop) => {
            if (!prop.isTree || prop.destroyed) return;
            const dx = prop.x - v.position.x;
            const dz = prop.z - v.position.z;
            const radSum = radius + prop.radius + 0.6;
            if (dx * dx + dz * dz <= radSum * radSum) onTreeDamaged(state, prop, damage);
          });
        }
      }
    }

    // 2. Turret Atap (+ Evolusi Turret Kembar)
    v.roofTurretFlashTimer = Math.max(0, v.roofTurretFlashTimer - dt);
    const turretLvl = v.autoWeaponLevels.roof_turret;
    if (turretLvl > 0) {
      const rCfg = AUTO_WEAPON_STATS.roof_turret;
      const idx = Math.max(0, Math.min(turretLvl - 1, MAX_WEAPON_LEVEL - 1));
      const twin = v.evolutions.turret_kembar;
      v.roofTurretTimer -= dt;
      if (v.roofTurretTimer <= 0) {
        const range = rCfg.range[idx] * rangeMul;
        const target = findNearestEnemy(state, v.position.x, v.position.z, range);
        if (target) {
          const dx = target.position.x - v.position.x;
          const dz = target.position.z - v.position.z;
          const inv = 1 / (Math.hypot(dx, dz) || 1);
          const dirX = dx * inv;
          const dirZ = dz * inv;
          const ang = Math.atan2(-dirX, -dirZ);
          v.roofTurretAngle = ang;
          const perpX = Math.cos(ang);
          const perpZ = -Math.sin(ang);
          const dmg = rCfg.damage[idx] * (twin ? 1.2 : 1);
          const barrels = twin ? [-0.28, 0.28] : [0];
          for (let b = 0; b < barrels.length; b += 1) {
            spawnBullet(
              state.bullets,
              v.id,
              v.position.x + dirX * 1.1 + perpX * barrels[b],
              v.position.z + dirZ * 1.1 + perpZ * barrels[b],
              dirX,
              dirZ,
              ang,
              38,
              0.28,
              dmg,
              range + 3,
              turretLvl >= TREE_BREAK_LEVEL || twin,
              { colorHex: twin ? 0xfbbf24 : 0x38bdf8, scale: twin ? 1.18 : 0.96 },
            );
          }
          v.roofTurretFlashTimer = 0.055;
          v.roofTurretTimer = rCfg.cooldown[idx] * cdr * (twin ? 0.65 : 1);
        } else {
          v.roofTurretTimer = 0.1;
        }
      }
    }

    // 3. Ranjau Belakang (+ Evolusi Pusaran Ranjau)
    const mineLvl = v.autoWeaponLevels.rear_mine;
    if (mineLvl > 0) {
      const mCfg = AUTO_WEAPON_STATS.rear_mine;
      const idx = Math.max(0, Math.min(mineLvl - 1, MAX_WEAPON_LEVEL - 1));
      const vortex = v.evolutions.pusaran_ranjau;
      v.rearMineTimer -= dt;
      if (v.rearMineTimer <= 0) {
        const dropX = v.position.x - fwdX * (v.length * 0.52);
        const dropZ = v.position.z - fwdZ * (v.length * 0.52);
        spawnMine(
          state,
          dropX,
          dropZ,
          mCfg.blastRadius[idx] * (vortex ? 1.55 : 1),
          mCfg.damage[idx] * (vortex ? 1.6 : 1),
          vortex,
        );
        v.rearMineTimer = mCfg.cooldown[idx] * cdr;
      }
    }

    // 4. Obor Keliling (+ Evolusi Cincin Api)
    const torchLvl = v.autoWeaponLevels.orbit_torch;
    if (torchLvl > 0) {
      const tCfg = AUTO_WEAPON_STATS.orbit_torch;
      const idx = Math.max(0, Math.min(torchLvl - 1, MAX_WEAPON_LEVEL - 1));
      const ringEvolved = v.evolutions.cincin_api;
      const count = ringEvolved ? MAX_ORBIT_TORCHES : tCfg.count[idx];
      const orbitR = tCfg.orbitRadius[idx] * (ringEvolved ? 1.16 : 1);
      const damage = tCfg.damage[idx] * (ringEvolved ? 1.45 : 1);
      const hitR = tCfg.hitRadius[idx] * (ringEvolved ? 1.25 : 1);

      v.orbitTorchAngle =
        (v.orbitTorchAngle + tCfg.angularSpeed[idx] * (ringEvolved ? 1.25 : 1) * dt) %
        (Math.PI * 2);

      for (let t = 0; t < v.orbitTorches.length; t += 1) {
        const torch = v.orbitTorches[t];
        if (t >= count) {
          torch.active = false;
          continue;
        }
        const angle = v.orbitTorchAngle + (t * Math.PI * 2) / count;
        const tx = v.position.x + Math.cos(angle) * orbitR;
        const tz = v.position.z + Math.sin(angle) * orbitR;
        torch.active = true;
        torch.x = tx;
        torch.z = tz;

        const qCount = grid.query(tx, tz, hitR + 0.75);
        for (let q = 0; q < qCount; q += 1) {
          const enemy = enemies[grid.queryResult[q]];
          if (!enemy.active || enemy.torchHitCooldown > 0) continue;
          const dx = enemy.position.x - tx;
          const dz = enemy.position.z - tz;
          const radSum = hitR + enemy.radius;
          if (dx * dx + dz * dz <= radSum * radSum) {
            const eCfg = MONSTERS[enemy.typeId];
            applyDamageToEnemy(enemy, damage);
            enemy.hitFlashTimer = 0.1;
            enemy.torchHitCooldown = tCfg.hitCooldown * (ringEvolved ? 0.75 : 1);
            const vx = enemy.position.x - v.position.x;
            const vz = enemy.position.z - v.position.z;
            const vDist = Math.hypot(vx, vz);
            if (vDist > 0.001) {
              const kbMag = 8.5 * (1 - eCfg.knockbackResist);
              enemy.knockbackVx += (vx / vDist) * kbMag;
              enemy.knockbackVz += (vz / vDist) * kbMag;
            }
            if (enemy.hp <= 0) onEnemyKilled(state, enemy);
          }
        }

        if (onTreeDamaged && (torchLvl >= TREE_BREAK_LEVEL || ringEvolved)) {
          forEachPropInArea(state.chunkMap, tx, tz, hitR + 0.8, (prop) => {
            if (!prop.isTree || prop.destroyed) return;
            const dx = prop.x - tx;
            const dz = prop.z - tz;
            const radSum = hitR + prop.radius + 0.45;
            if (dx * dx + dz * dz <= radSum * radSum) {
              onTreeDamaged(state, prop, damage * dt * 4.5);
            }
          });
        }
      }
    } else {
      for (let t = 0; t < v.orbitTorches.length; t += 1) {
        v.orbitTorches[t].active = false;
      }
    }

    // 5. Kumparan Petir (Chain Lightning)
    const teslaLvl = v.autoWeaponLevels.tesla_coil;
    if (teslaLvl > 0) {
      const cCfg = AUTO_WEAPON_STATS.tesla_coil;
      const idx = Math.max(0, Math.min(teslaLvl - 1, MAX_WEAPON_LEVEL - 1));
      v.teslaTimer -= dt;
      if (v.teslaTimer <= 0) {
        const range = cCfg.range[idx] * rangeMul;
        const chainRange = cCfg.chainRange[idx] * rangeMul;
        const maxTargets = Math.min(cCfg.chainCount[idx], MAX_CHAIN_VISITED);
        const damage = cCfg.damage[idx];

        let originX = v.position.x;
        let originZ = v.position.z;
        let searchRange = range;
        let visitedCount = 0;

        for (let step = 0; step < maxTargets; step += 1) {
          const rangeSq = searchRange * searchRange;
          let bestIdx = -1;
          let bestDistSq = rangeSq;
          const qCount = grid.query(originX, originZ, searchRange);

          for (let q = 0; q < qCount; q += 1) {
            const eIdx = grid.queryResult[q];
            if (isInChainVisited(eIdx, visitedCount)) continue;
            const enemy = enemies[eIdx];
            if (!enemy.active) continue;
            const dx = enemy.position.x - originX;
            const dz = enemy.position.z - originZ;
            const distSq = dx * dx + dz * dz;
            if (distSq <= bestDistSq) {
              bestDistSq = distSq;
              bestIdx = eIdx;
            }
          }
          if (bestIdx === -1) break;

          const target = enemies[bestIdx];
          chainVisited[visitedCount] = bestIdx;
          visitedCount += 1;

          spawnLightningSegment(
            bolts,
            originX,
            originZ,
            target.position.x,
            target.position.z,
            teslaLvl,
            0.26,
            step,
          );
          onLightningStrike?.(state, target.position.x, target.position.z, teslaLvl, step);

          applyDamageToEnemy(target, damage);
          target.hitFlashTimer = 0.14;
          if (target.hp <= 0) onEnemyKilled(state, target);

          if (onTreeDamaged && teslaLvl >= TREE_BREAK_LEVEL) {
            forEachPropInArea(state.chunkMap, target.position.x, target.position.z, 2.2, (prop) => {
              if (!prop.isTree || prop.destroyed) return;
              const pdx = prop.x - target.position.x;
              const pdz = prop.z - target.position.z;
              const rSum = 2.2 + prop.radius;
              if (pdx * pdx + pdz * pdz <= rSum * rSum) onTreeDamaged(state, prop, damage);
            });
          }

          originX = target.position.x;
          originZ = target.position.z;
          searchRange = chainRange;
        }
        v.teslaTimer = visitedCount > 0 ? cCfg.cooldown[idx] * cdr : 0.12;
      }
    }

    // 6. Drone Lampu (Orbiting spotlight aura that slows & burns)
    const droneLvl = v.autoWeaponLevels.lamp_drone;
    if (droneLvl > 0) {
      const dCfg = AUTO_WEAPON_STATS.lamp_drone;
      const idx = Math.max(0, Math.min(droneLvl - 1, MAX_WEAPON_LEVEL - 1));
      v.lampDroneAngle = (v.lampDroneAngle + 1.85 * dt) % (Math.PI * 2);
      const orbitR = 4.6;
      v.lampDronePos.x = v.position.x + Math.cos(v.lampDroneAngle) * orbitR;
      v.lampDronePos.z = v.position.z + Math.sin(v.lampDroneAngle) * orbitR;
      v.lampDroneTickTimer -= dt;
      if (v.lampDroneTickTimer <= 0) {
        v.lampDroneTickTimer = dCfg.tickInterval[idx] * cdr;
        const r = dCfg.radius[idx];
        const qCount = grid.query(v.lampDronePos.x, v.lampDronePos.z, r + 0.6);
        for (let q = 0; q < qCount; q += 1) {
          const enemy = enemies[grid.queryResult[q]];
          if (!enemy.active) continue;
          const dx = enemy.position.x - v.lampDronePos.x;
          const dz = enemy.position.z - v.lampDronePos.z;
          if (dx * dx + dz * dz <= (r + enemy.radius) * (r + enemy.radius)) {
            applyDamageToEnemy(enemy, dCfg.damage[idx]);
            enemy.slowFactor = Math.min(enemy.slowFactor, dCfg.slowFactor[idx]);
            enemy.slowTimer = Math.max(enemy.slowTimer, 0.7);
            enemy.hitFlashTimer = 0.08;
            if (enemy.hp <= 0) onEnemyKilled(state, enemy);
          }
        }
      }
    }

    // 7. Knalpot Api (+ Evolusi Jalur Neraka)
    const exhaustLvl = v.autoWeaponLevels.flame_exhaust;
    if (exhaustLvl > 0) {
      const fCfg = AUTO_WEAPON_STATS.flame_exhaust;
      const idx = Math.max(0, Math.min(exhaustLvl - 1, MAX_WEAPON_LEVEL - 1));
      const hellfire = v.evolutions.jalur_neraka;
      v.flameExhaustTimer -= dt;
      if (v.flameExhaustTimer <= 0 && (v.speed > 2.2 || v.isBoosting)) {
        const dropX = v.position.x - fwdX * (v.length * 0.56);
        const dropZ = v.position.z - fwdZ * (v.length * 0.56);
        const wideMul = hellfire ? (v.isBoosting ? 2.15 : 1.75) : 1;
        spawnHazardZone(
          state,
          'fire',
          dropX,
          dropZ,
          fCfg.radius[idx] * wideMul,
          fCfg.dps[idx] * (hellfire ? 1.85 : 1),
          hellfire ? 0.8 : 1,
          fCfg.duration[idx] * (hellfire ? 1.35 : 1),
          exhaustLvl >= TREE_BREAK_LEVEL || hellfire,
        );
        v.flameExhaustTimer = fCfg.cooldown[idx] * cdr * (v.isBoosting && hellfire ? 0.55 : 1);
      }
    }

    // 8. Kentongan (+ Evolusi Gema Desa: cancels boss slams & wipes enemy projectiles!)
    const kentLvl = v.autoWeaponLevels.kentongan;
    if (kentLvl > 0) {
      const kCfg = AUTO_WEAPON_STATS.kentongan;
      const idx = Math.max(0, Math.min(kentLvl - 1, MAX_WEAPON_LEVEL - 1));
      const gema = v.evolutions.gema_desa;
      v.kentonganTimer -= dt;
      if (v.kentonganTimer <= 0) {
        const radius = gema ? 26 : kCfg.radius[idx] * rangeMul;
        const dmg = kCfg.damage[idx] * (gema ? 2.0 : 1);
        spawnShockwave(state, 'kentongan', v.position.x, v.position.z, radius, 0.55, 0xfbbf24);
        onExtraFx?.(state, 'shockwave', v.position.x, v.position.z, 1.3);

        // Cancel enemy projectiles inside wave
        const projs = state.enemyProjectiles;
        for (let p = 0; p < projs.length; p += 1) {
          const pr = projs[p];
          if (!pr.active) continue;
          const dx = pr.position.x - v.position.x;
          const dz = pr.position.z - v.position.z;
          if (dx * dx + dz * dz <= radius * radius) {
            pr.active = false;
          }
        }

        const qCount = grid.query(v.position.x, v.position.z, radius + 0.8);
        for (let q = 0; q < qCount; q += 1) {
          const enemy = enemies[grid.queryResult[q]];
          if (!enemy.active) continue;
          const dx = enemy.position.x - v.position.x;
          const dz = enemy.position.z - v.position.z;
          if (dx * dx + dz * dz <= radius * radius) {
            applyDamageToEnemy(enemy, dmg);
            enemy.hitFlashTimer = 0.14;
            if (enemy.slamWindup > 0) {
              enemy.slamWindup = 0;
              if (enemy.telegraphIndex !== -1 && state.telegraphs[enemy.telegraphIndex]) {
                state.telegraphs[enemy.telegraphIndex].active = false;
                enemy.telegraphIndex = -1;
              }
            }
            enemy.slowFactor = Math.min(enemy.slowFactor, 0.65);
            enemy.slowTimer = Math.max(enemy.slowTimer, 1.1);
            if (enemy.hp <= 0) onEnemyKilled(state, enemy);
          }
        }
        v.kentonganTimer = kCfg.cooldown[idx] * cdr;
      }
    }

    // 9. Jaring (+ Evolusi Jala Setrum)
    const netLvl = v.autoWeaponLevels.net_launcher;
    if (netLvl > 0) {
      const nCfg = AUTO_WEAPON_STATS.net_launcher;
      const idx = Math.max(0, Math.min(netLvl - 1, MAX_WEAPON_LEVEL - 1));
      const shock = v.evolutions.jala_setrum;
      v.netTimer -= dt;
      if (v.netTimer <= 0) {
        const target = findNearestEnemy(state, v.position.x, v.position.z, 18 * rangeMul);
        const tx = target ? target.position.x : v.position.x + fwdX * 7;
        const tz = target ? target.position.z : v.position.z + fwdZ * 7;
        spawnHazardZone(
          state,
          shock ? 'shock_net' : 'net',
          tx,
          tz,
          nCfg.radius[idx] * (shock ? 1.3 : 1),
          nCfg.dps[idx] * (shock ? 2.4 : 1),
          shock ? 0.12 : nCfg.slowFactor[idx],
          nCfg.duration[idx] * (shock ? 1.25 : 1),
          false,
          v.position.x,
          v.position.z,
        );
        v.netTimer = nCfg.cooldown[idx] * cdr;
      }
    }

    // 10. Molotov
    const molLvl = v.autoWeaponLevels.molotov;
    if (molLvl > 0) {
      const moCfg = AUTO_WEAPON_STATS.molotov;
      const idx = Math.max(0, Math.min(molLvl - 1, MAX_WEAPON_LEVEL - 1));
      v.molotovTimer -= dt;
      if (v.molotovTimer <= 0) {
        const target = findNearestEnemy(state, v.position.x, v.position.z, 17 * rangeMul);
        const tx = target ? target.position.x : v.position.x + fwdX * 8;
        const tz = target ? target.position.z : v.position.z + fwdZ * 8;
        spawnHazardZone(
          state,
          'molotov',
          tx,
          tz,
          moCfg.radius[idx],
          moCfg.dps[idx],
          0.9,
          moCfg.duration[idx],
          molLvl >= TREE_BREAK_LEVEL,
          v.position.x,
          v.position.z,
        );
        onExtraFx?.(state, 'explosion', tx, tz, 0.9);
        v.molotovTimer = moCfg.cooldown[idx] * cdr;
      }
    }

    // 11. Klakson Gelegar (Radial pushback shockwave)
    const hornLvl = v.autoWeaponLevels.sonic_horn;
    if (hornLvl > 0) {
      const hCfg = AUTO_WEAPON_STATS.sonic_horn;
      const idx = Math.max(0, Math.min(hornLvl - 1, MAX_WEAPON_LEVEL - 1));
      v.sonicHornTimer -= dt;
      if (v.sonicHornTimer <= 0) {
        const radius = hCfg.radius[idx] * rangeMul;
        spawnShockwave(state, 'horn', v.position.x, v.position.z, radius, 0.42, 0x38bdf8);
        onExtraFx?.(state, 'shockwave', v.position.x, v.position.z, 1.0);
        const qCount = grid.query(v.position.x, v.position.z, radius + 0.8);
        for (let q = 0; q < qCount; q += 1) {
          const enemy = enemies[grid.queryResult[q]];
          if (!enemy.active) continue;
          const dx = enemy.position.x - v.position.x;
          const dz = enemy.position.z - v.position.z;
          const distSq = dx * dx + dz * dz;
          if (distSq <= radius * radius) {
            const eCfg = MONSTERS[enemy.typeId];
            applyDamageToEnemy(enemy, hCfg.damage[idx]);
            enemy.hitFlashTimer = 0.12;
            const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
            const kb = (hCfg.knockback[idx] * (1 - eCfg.knockbackResist)) / dist;
            enemy.knockbackVx += dx * kb;
            enemy.knockbackVz += dz * kb;
            if (enemy.hp <= 0) onEnemyKilled(state, enemy);
          }
        }
        v.sonicHornTimer = hCfg.cooldown[idx] * cdr;
      }
    }

    // 12. Cambuk Rantai (Alternating left/right wide sweeps)
    const whipLvl = v.autoWeaponLevels.chain_whip;
    if (whipLvl > 0) {
      const wCfg = AUTO_WEAPON_STATS.chain_whip;
      const idx = Math.max(0, Math.min(whipLvl - 1, MAX_WEAPON_LEVEL - 1));
      v.chainWhipTimer -= dt;
      if (v.chainWhipTimer <= 0) {
        const side = v.chainWhipSide;
        v.chainWhipSide = -side;
        const reach = wCfg.range[idx] * rangeMul;
        const cx = v.position.x + rightX * side * (reach * 0.55);
        const cz = v.position.z + rightZ * side * (reach * 0.55);
        spawnShockwave(
          state,
          'whip',
          cx,
          cz,
          reach * 0.55,
          0.24,
          0xf43f5e,
          Math.atan2(rightX * side, rightZ * side),
        );
        const qCount = grid.query(cx, cz, reach * 0.65);
        for (let q = 0; q < qCount; q += 1) {
          const enemy = enemies[grid.queryResult[q]];
          if (!enemy.active) continue;
          const dx = enemy.position.x - cx;
          const dz = enemy.position.z - cz;
          const rSum = reach * 0.58 + enemy.radius;
          if (dx * dx + dz * dz <= rSum * rSum) {
            const eCfg = MONSTERS[enemy.typeId];
            applyDamageToEnemy(enemy, wCfg.damage[idx]);
            enemy.hitFlashTimer = 0.12;
            const kb = wCfg.knockback[idx] * (1 - eCfg.knockbackResist);
            enemy.knockbackVx += rightX * side * kb;
            enemy.knockbackVz += rightZ * side * kb;
            if (enemy.hp <= 0) onEnemyKilled(state, enemy);
          }
        }
        v.chainWhipTimer = wCfg.cooldown[idx] * cdr;
      }
    }

    // 13. Pelontar Bambu Runcing (Piercing straight spears forward & back)
    const bambuLvl = v.autoWeaponLevels.bambu_runcing;
    if (bambuLvl > 0) {
      const bCfg = AUTO_WEAPON_STATS.bambu_runcing;
      const idx = Math.max(0, Math.min(bambuLvl - 1, MAX_WEAPON_LEVEL - 1));
      v.bambuTimer -= dt;
      if (v.bambuTimer <= 0) {
        for (const sign of [1, -1]) {
          const dx = fwdX * sign;
          const dz = fwdZ * sign;
          spawnBullet(
            state.bullets,
            v.id,
            v.position.x + dx * 1.4,
            v.position.z + dz * 1.4,
            dx,
            dz,
            Math.atan2(-dx, -dz),
            34,
            0.38,
            bCfg.damage[idx],
            22 * rangeMul,
            bambuLvl >= TREE_BREAK_LEVEL,
            {
              pierceLeft: bCfg.pierce[idx],
              colorHex: 0xa3e635,
              scale: 1.45,
              knockback: 7,
              visualKind: 'spear',
            },
          );
        }
        v.bambuTimer = bCfg.cooldown[idx] * cdr;
      }
    }

    // 14. Taburan Garam (Slowing & damaging mystic salt circle)
    const saltLvl = v.autoWeaponLevels.salt_ring;
    if (saltLvl > 0) {
      const saCfg = AUTO_WEAPON_STATS.salt_ring;
      const idx = Math.max(0, Math.min(saltLvl - 1, MAX_WEAPON_LEVEL - 1));
      v.saltTimer -= dt;
      if (v.saltTimer <= 0) {
        spawnHazardZone(
          state,
          'salt',
          v.position.x,
          v.position.z,
          saCfg.radius[idx],
          saCfg.dps[idx],
          saCfg.slowFactor[idx],
          saCfg.duration[idx],
          false,
        );
        v.saltTimer = saCfg.cooldown[idx] * cdr;
      }
    }
  }
}
