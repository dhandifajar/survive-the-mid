import type { BulletExtras, BulletState, SimulationState } from './types';

export function createBulletPool(capacity: number): BulletState[] {
  const pool: BulletState[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      ownerVehicleId: '',
      position: { x: 0, z: 0 },
      velocity: { x: 0, z: 0 },
      heading: 0,
      radius: 0,
      damage: 0,
      remainingRange: 0,
      canDestroyTrees: false,
      pierceLeft: 0,
      explosionRadius: 0,
      slowFactor: 1,
      slowDuration: 0,
      knockback: 4.5,
      colorHex: 0xfacc15,
      scale: 1,
      healsOwner: false,
      dragsEnemies: false,
      clusterCount: 0,
      visualKind: 'bullet',
      lastHitEnemyUid: -1,
    };
  }
  return pool;
}

export function spawnBullet(
  pool: BulletState[],
  ownerVehicleId: string,
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  heading: number,
  speed: number,
  radius: number,
  damage: number,
  range: number,
  canDestroyTrees = false,
  extras?: BulletExtras,
): boolean {
  for (let i = 0; i < pool.length; i += 1) {
    const bullet = pool[i];
    if (!bullet.active) {
      bullet.active = true;
      bullet.ownerVehicleId = ownerVehicleId;
      bullet.position.x = x;
      bullet.position.z = z;
      bullet.velocity.x = dirX * speed;
      bullet.velocity.z = dirZ * speed;
      bullet.heading = heading;
      bullet.radius = radius;
      bullet.damage = damage;
      bullet.remainingRange = range;
      bullet.canDestroyTrees = canDestroyTrees;
      bullet.pierceLeft = extras?.pierceLeft ?? 0;
      bullet.explosionRadius = extras?.explosionRadius ?? 0;
      bullet.slowFactor = extras?.slowFactor ?? 1;
      bullet.slowDuration = extras?.slowDuration ?? 0;
      bullet.knockback = extras?.knockback ?? 4.5;
      bullet.colorHex = extras?.colorHex ?? 0xfacc15;
      bullet.scale = extras?.scale ?? 1;
      bullet.healsOwner = Boolean(extras?.healsOwner);
      bullet.dragsEnemies = Boolean(extras?.dragsEnemies);
      bullet.clusterCount = extras?.clusterCount ?? 0;
      bullet.visualKind = extras?.visualKind ?? 'bullet';
      bullet.lastHitEnemyUid = -1;
      return true;
    }
  }
  return false;
}

export function stepBullets(state: SimulationState, dt: number): void {
  const bullets = state.bullets;
  let activeCount = 0;

  for (let i = 0; i < bullets.length; i += 1) {
    const bullet = bullets[i];
    if (!bullet.active) {
      continue;
    }

    const stepX = bullet.velocity.x * dt;
    const stepZ = bullet.velocity.z * dt;
    bullet.position.x += stepX;
    bullet.position.z += stepZ;
    bullet.remainingRange -= Math.hypot(stepX, stepZ);

    if (bullet.remainingRange <= 0) {
      bullet.active = false;
      continue;
    }

    activeCount += 1;
  }

  state.activeBulletCount = activeCount;
}
