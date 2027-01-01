import { MONSTERS } from '../data/monsters';
import {
  AUTO_WEAPON_STATS,
  LIGHTNING_POOL_SIZE,
  MAX_ITEM_LEVEL,
  MAX_ORBIT_TORCHES,
} from '../data/upgrades';
import { forEachPropInArea, type MapPropInstance } from './chunkMap';
import type {
  EnemyState,
  LightningBoltFx,
  OrbitTorchPos,
  SimulationState,
} from './types';

const MAX_CHAIN_VISITED = 8;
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

export function clearAllLightning(state: SimulationState): void {
  const bolts = state.lightningBolts;
  for (let i = 0; i < bolts.length; i += 1) {
    bolts[i].active = false;
    bolts[i].ttl = 0;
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
): void {
  const bolts = state.lightningBolts;
  for (let i = 0; i < bolts.length; i += 1) {
    const bolt = bolts[i];
    if (!bolt.active) {
      continue;
    }
    bolt.ttl -= dt;
    if (bolt.ttl <= 0) {
      bolt.active = false;
      bolt.ttl = 0;
    }
  }

  const enemies = state.enemies;
  const grid = state.spatialGrid;
  const vehicles = state.vehicles;

  for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
    const v = vehicles[vIdx];

    if (v.destroyed) {
      for (let t = 0; t < v.orbitTorches.length; t += 1) {
        v.orbitTorches[t].active = false;
      }
      continue;
    }

    // 1. Gergaji Samping (Side Saw)
    const sawLvl = v.autoWeaponLevels.side_saw;
    if (sawLvl > 0) {
      const sCfg = AUTO_WEAPON_STATS.side_saw;
      const idx = sawLvl - 1;
      v.sideSawTimer -= dt;
      if (v.sideSawTimer <= 0) {
        v.sideSawTimer = sCfg.tickInterval[idx];
        const radius = sCfg.radius[idx];
        const damage = sCfg.damage[idx];
        const kb = sCfg.knockback[idx];
        const qCount = grid.query(v.position.x, v.position.z, radius + 0.75);

        for (let q = 0; q < qCount; q += 1) {
          const enemy = enemies[grid.queryResult[q]];
          if (!enemy.active) {
            continue;
          }
          const dx = enemy.position.x - v.position.x;
          const dz = enemy.position.z - v.position.z;
          const radSum = radius + enemy.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq <= radSum * radSum) {
            const eCfg = MONSTERS[enemy.typeId];
            enemy.hp -= damage;
            enemy.hitFlashTimer = 0.1;
            const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
            const kbScale = (kb * (1 - eCfg.knockbackResist)) / dist;
            enemy.knockbackVx += dx * kbScale;
            enemy.knockbackVz += dz * kbScale;
            if (enemy.hp <= 0) {
              onEnemyKilled(state, enemy);
            }
          }
        }

        // MAX-level Side Saw cuts through trees!
        if (onTreeDamaged && sawLvl >= MAX_ITEM_LEVEL) {
          forEachPropInArea(
            state.chunkMap,
            v.position.x,
            v.position.z,
            radius + 1.0,
            (prop) => {
              if (!prop.isTree || prop.destroyed) return;
              const dx = prop.x - v.position.x;
              const dz = prop.z - v.position.z;
              const radSum = radius + prop.radius + 0.6;
              if (dx * dx + dz * dz <= radSum * radSum) {
                onTreeDamaged(state, prop, damage);
              }
            },
          );
        }
      }
    }

    // 2. Obor Keliling (Orbiting Torches)
    const torchLvl = v.autoWeaponLevels.orbit_torch;
    if (torchLvl > 0) {
      const tCfg = AUTO_WEAPON_STATS.orbit_torch;
      const idx = torchLvl - 1;
      const count = tCfg.count[idx];
      const orbitR = tCfg.orbitRadius[idx];
      const damage = tCfg.damage[idx];
      const hitR = tCfg.hitRadius[idx];

      v.orbitTorchAngle =
        (v.orbitTorchAngle + tCfg.angularSpeed[idx] * dt) % (Math.PI * 2);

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
          if (!enemy.active || enemy.torchHitCooldown > 0) {
            continue;
          }
          const dx = enemy.position.x - tx;
          const dz = enemy.position.z - tz;
          const radSum = hitR + enemy.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq <= radSum * radSum) {
            const eCfg = MONSTERS[enemy.typeId];
            enemy.hp -= damage;
            enemy.hitFlashTimer = 0.1;
            enemy.torchHitCooldown = tCfg.hitCooldown;
            // Knock outward away from the vehicle so the fire ring protects instead of trapping enemies inside
            const vx = enemy.position.x - v.position.x;
            const vz = enemy.position.z - v.position.z;
            const vDist = Math.hypot(vx, vz);
            const kbMag = 8.5 * (1 - eCfg.knockbackResist);
            if (vDist > 0.001) {
              enemy.knockbackVx += (vx / vDist) * kbMag;
              enemy.knockbackVz += (vz / vDist) * kbMag;
            }
            if (enemy.hp <= 0) {
              onEnemyKilled(state, enemy);
            }
          }
        }

        // MAX-level Orbit Torch burns down touching trees!
        if (onTreeDamaged && torchLvl >= MAX_ITEM_LEVEL) {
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

    // 3. Kumparan Petir (Tesla Coil chain lightning)
    const teslaLvl = v.autoWeaponLevels.tesla_coil;
    if (teslaLvl > 0) {
      const cCfg = AUTO_WEAPON_STATS.tesla_coil;
      const idx = teslaLvl - 1;
      v.teslaTimer -= dt;
      if (v.teslaTimer <= 0) {
        const range = cCfg.range[idx];
        const chainRange = cCfg.chainRange[idx];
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
            if (isInChainVisited(eIdx, visitedCount)) {
              continue;
            }
            const enemy = enemies[eIdx];
            if (!enemy.active) {
              continue;
            }
            const dx = enemy.position.x - originX;
            const dz = enemy.position.z - originZ;
            const distSq = dx * dx + dz * dz;
            if (distSq <= bestDistSq) {
              bestDistSq = distSq;
              bestIdx = eIdx;
            }
          }

          if (bestIdx === -1) {
            break;
          }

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
          onLightningStrike?.(
            state,
            target.position.x,
            target.position.z,
            teslaLvl,
            step,
          );

          target.hp -= damage;
          target.hitFlashTimer = 0.14;
          if (target.hp <= 0) {
            onEnemyKilled(state, target);
          }

          // MAX-level Tesla Coil shatters nearby trees!
          if (onTreeDamaged && teslaLvl >= MAX_ITEM_LEVEL) {
            forEachPropInArea(
              state.chunkMap,
              target.position.x,
              target.position.z,
              2.2,
              (prop) => {
                if (!prop.isTree || prop.destroyed) return;
                const pdx = prop.x - target.position.x;
                const pdz = prop.z - target.position.z;
                const rSum = 2.2 + prop.radius;
                if (pdx * pdx + pdz * pdz <= rSum * rSum) {
                  onTreeDamaged(state, prop, damage);
                }
              },
            );
          }

          originX = target.position.x;
          originZ = target.position.z;
          searchRange = chainRange;
        }

        if (visitedCount > 0) {
          v.teslaTimer = cCfg.cooldown[idx];
        } else {
          // Retry quickly once an enemy enters range
          v.teslaTimer = 0.12;
        }
      }
    }
  }
}
