import { DIFFICULTIES } from '../data/gameConfig';
import { MONSTERS, type MonsterTypeId } from '../data/monsters';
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
    };
  }
  return pool;
}

export function spawnEnemy(
  state: SimulationState,
  typeId: MonsterTypeId,
  x: number,
  z: number,
  animPhase: number,
): boolean {
  const pool = state.enemies;
  const config = MONSTERS[typeId];
  const diff = DIFFICULTIES[state.difficulty];
  const hpMul = config.isBoss ? diff.bossHpMul : diff.enemyHpMul;
  const endlessHpMul = state.isEndless
    ? 1 + Math.max(0, state.endlessWave - 1) * (config.isBoss ? 0.25 : 0.14)
    : 1;
  const scaledMaxHp = Math.max(1, Math.round(config.maxHp * hpMul * endlessHpMul));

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
      enemy.radius = config.radius;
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
      state.activeEnemyCount += 1;
      if (config.isBoss) {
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
  }
  state.activeEnemyCount = 0;
  state.activeBossIndex = -1;
}
