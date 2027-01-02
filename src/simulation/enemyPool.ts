import { DIFFICULTIES, getCoopScaling } from '../data/gameConfig';
import {
  ELITE_CONFIG,
  MONSTERS,
  type EliteTraitId,
  type MonsterTypeId,
} from '../data/monsters';
import type { EnemyState, SimulationState } from './types';

export function createEnemyPool(capacity: number): EnemyState[] {
  const pool: EnemyState[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      uid: 0,
      id: '',
      typeId: 'tuyul',
      active: false,
      position: { x: 0, z: 0 },
      heading: 0,
      radius: 0.5,
      hp: 0,
      maxHp: 0,
      knockbackVx: 0,
      knockbackVz: 0,
      hitFlashTimer: 0,
      ramCooldown: 0,
      torchHitCooldown: 0,
      slowFactor: 1,
      slowTimer: 0,
      animPhase: 0,
      hopProgress: 0,
      slamTimer: 3.2,
      slamWindup: 0,
      telegraphIndex: -1,
      rangedTimer: 1.6,
      enraged: false,
      eliteTrait: 'none',
      eliteShield: 0,
      revivedOnce: false,
      specialTimer: 0,
      chargeWindup: 0,
      chargeActiveTimer: 0,
      chargeDirX: 0,
      chargeDirZ: -1,
      stolenXp: 0,
      isShadowClone: false,
    };
  }
  return pool;
}

/**
 * Applies damage to an enemy, absorbing into eliteShield first when present.
 */
export function applyDamageToEnemy(enemy: EnemyState, amount: number): void {
  if (amount <= 0) return;
  if (enemy.eliteShield > 0) {
    const absorbed = Math.min(enemy.eliteShield, amount);
    enemy.eliteShield -= absorbed;
    const rem = amount - absorbed;
    if (rem > 0) {
      enemy.hp -= rem;
    }
    return;
  }
  enemy.hp -= amount;
}

export function spawnEnemy(
  state: SimulationState,
  typeId: MonsterTypeId,
  x: number,
  z: number,
  animPhase: number,
  eliteTrait: EliteTraitId = 'none',
  opts?: { scaleHpMul?: number; isShadowClone?: boolean },
): boolean {
  const pool = state.enemies;
  const config = MONSTERS[typeId];
  const diff = DIFFICULTIES[state.difficulty];
  const coop = getCoopScaling(state.vehicles.length);
  const isElite = eliteTrait !== 'none' && !config.isBoss;
  const hpMul =
    (config.isBoss ? diff.bossHpMul : diff.enemyHpMul) *
    (config.isBoss ? coop.bossHpMul : coop.enemyHpMul);
  const endlessHpMul = state.isEndless
    ? 1 + Math.max(0, state.endlessWave - 1) * (config.isBoss ? 0.25 : 0.14)
    : 1;
  const eliteHpMul = isElite ? ELITE_CONFIG.hpMul : 1;
  const extraHpMul = opts?.scaleHpMul ?? 1;
  const scaledMaxHp = Math.max(
    1,
    Math.round(config.maxHp * hpMul * endlessHpMul * eliteHpMul * extraHpMul),
  );

  for (let i = 0; i < pool.length; i += 1) {
    const enemy = pool[i];
    if (!enemy.active) {
      enemy.uid = state.nextEnemyUid;
      enemy.id = `e-${state.nextEnemyUid}`;
      state.nextEnemyUid += 1;
      enemy.typeId = typeId;
      enemy.active = true;
      enemy.position.x = x;
      enemy.position.z = z;
      enemy.heading = 0;
      enemy.radius = config.radius * (isElite ? ELITE_CONFIG.radiusMul : 1);
      enemy.hp = scaledMaxHp;
      enemy.maxHp = scaledMaxHp;
      enemy.knockbackVx = 0;
      enemy.knockbackVz = 0;
      enemy.hitFlashTimer = 0;
      enemy.ramCooldown = 0;
      enemy.torchHitCooldown = 0;
      enemy.slowFactor = 1;
      enemy.slowTimer = 0;
      enemy.animPhase = animPhase;
      enemy.hopProgress = 0;
      enemy.slamTimer = config.isBoss ? 2.4 : 0;
      enemy.slamWindup = 0;
      enemy.telegraphIndex = -1;
      enemy.rangedTimer =
        config.behavior === 'ranged' || config.isBoss ? 1.6 : 0;
      enemy.enraged = false;
      enemy.eliteTrait = isElite ? eliteTrait : 'none';
      enemy.eliteShield =
        isElite && eliteTrait === 'shielded'
          ? Math.round(scaledMaxHp * ELITE_CONFIG.shieldRatio)
          : 0;
      enemy.revivedOnce = false;
      enemy.chargeWindup = 0;
      enemy.chargeActiveTimer = 0;
      enemy.chargeDirX = 0;
      enemy.chargeDirZ = -1;
      enemy.stolenXp = 0;
      enemy.isShadowClone = Boolean(opts?.isShadowClone);
      switch (config.behavior) {
        case 'charge':
          enemy.specialTimer = 2.5;
          break;
        case 'teleport_ambush':
          enemy.specialTimer = 4.5;
          break;
        case 'summoner':
          enemy.specialTimer = 5.0;
          break;
        case 'healer':
          enemy.specialTimer = 2.8;
          break;
        case 'boss_meteor':
          enemy.specialTimer = 3.0;
          break;
        case 'boss_shriek':
          enemy.specialTimer = 3.0;
          break;
        case 'boss_coil':
          enemy.specialTimer = 3.5;
          break;
        case 'boss_buto_ijo':
          enemy.specialTimer = 2.8;
          break;
        default:
          enemy.specialTimer = 0;
      }
      state.activeEnemyCount += 1;
      if (config.isBoss && !opts?.isShadowClone) {
        state.activeBossIndex = i;
      }
      return true;
    }
  }

  return false;
}

export function clearAllEnemies(state: SimulationState): void {
  const pool = state.enemies;
  for (let i = 0; i < pool.length; i += 1) {
    pool[i].active = false;
    pool[i].telegraphIndex = -1;
    pool[i].eliteTrait = 'none';
    pool[i].eliteShield = 0;
    pool[i].isShadowClone = false;
  }
  state.activeEnemyCount = 0;
  state.activeBossIndex = -1;
}
