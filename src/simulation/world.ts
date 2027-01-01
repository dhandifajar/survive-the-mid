import {
  DEFAULT_DIFFICULTY,
  DEFAULT_DURATION_MINUTES,
  DIFFICULTIES,
  type DifficultyId,
  type GamePhase,
} from '../data/gameConfig';
import { HEALTH_PICKUP_CONFIG, MAP_CONFIG } from '../data/map';
import {
  ENEMY_POOL_SIZE,
  ENEMY_PROJECTILE_POOL_SIZE,
  MONSTERS,
  SPAWN_CONFIG,
  TELEGRAPH_POOL_SIZE,
  VFX_EVENT_POOL_SIZE,
  WAVE1_CONFIG,
  type MonsterTypeId,
} from '../data/monsters';
import {
  INITIAL_REROLLS,
  LIGHTNING_POOL_SIZE,
  MAX_ITEM_LEVEL,
  MAX_PASSIVE_MODULES,
  PASSIVE_STATS,
  PRIMARY_LEVEL_STATS,
  UPGRADE_CATALOG,
  XP_ORB_POOL_SIZE,
  findUpgradeEntry,
  getXpToNextLevel,
  type AutoWeaponId,
  type PassiveModuleId,
  type UpgradeId,
} from '../data/upgrades';
import { DEFAULT_VEHICLE, VEHICLES, type VehicleTypeId } from '../data/vehicles';
import {
  BULLET_POOL_SIZE,
  PRIMARY_WEAPONS,
  type PrimaryWeaponId,
} from '../data/weapons';
import {
  clearAllLightning,
  createLightningPool,
  createOrbitTorchPositions,
  stepAutoWeapons,
} from './autoWeapons';
import { createBulletPool, spawnBullet, stepBullets } from './bulletPool';
import {
  createChunkMap,
  forEachPropInArea,
  resetChunkMap,
  syncActiveChunks,
  type MapPropInstance,
} from './chunkMap';
import { clearAllEnemies, createEnemyPool, spawnEnemy } from './enemyPool';
import { SpatialGrid } from './spatialGrid';
import { sampleTerrain, type TerrainSample } from './terrain';
import type {
  EnemyProjectileState,
  EnemyState,
  GroundTelegraph,
  SimulationState,
  UpgradeChoice,
  VehicleCommand,
  VehicleState,
  VfxEvent,
  VfxEventKind,
} from './types';
import {
  clearAllXpOrbs,
  createXpOrbPool,
  spawnOrMergeXpOrb,
  stepXpOrbs,
} from './xpOrbPool';

const terrainTmp: TerrainSample = {
  height: 0,
  riverFactor: 0,
  roadFactor: 0,
  mudFactor: 0,
  slopeX: 0,
  slopeZ: 0,
};

function createTelegraphPool(capacity: number): GroundTelegraph[] {
  const pool: GroundTelegraph[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      x: 0,
      z: 0,
      radius: 1,
      progress: 0,
      elapsed: 0,
      duration: 1,
      burstTimer: 0,
    };
  }
  return pool;
}

function createVfxEventPool(capacity: number): VfxEvent[] {
  const pool: VfxEvent[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = { seq: 0, kind: 'hit', x: 0, y: 0, z: 0, scale: 1 };
  }
  return pool;
}

function emitVfx(
  state: SimulationState,
  kind: VfxEventKind,
  x: number,
  y: number,
  z: number,
  scale = 1,
): void {
  const slotIdx = state.vfxSeq & (VFX_EVENT_POOL_SIZE - 1);
  state.vfxSeq += 1;
  const ev = state.vfxEvents[slotIdx];
  ev.seq = state.vfxSeq;
  ev.kind = kind;
  ev.x = x;
  ev.y = y;
  ev.z = z;
  ev.scale = scale;
}

function allocateTelegraph(
  state: SimulationState,
  x: number,
  z: number,
  radius: number,
  duration: number,
): number {
  const pool = state.telegraphs;
  for (let i = 0; i < pool.length; i += 1) {
    const t = pool[i];
    if (!t.active && t.burstTimer <= 0) {
      t.active = true;
      t.x = x;
      t.z = z;
      t.radius = radius;
      t.elapsed = 0;
      t.duration = duration;
      t.progress = 0;
      t.burstTimer = 0;
      return i;
    }
  }
  return -1;
}

function clearAllTelegraphs(state: SimulationState): void {
  const pool = state.telegraphs;
  for (let i = 0; i < pool.length; i += 1) {
    pool[i].active = false;
    pool[i].burstTimer = 0;
    pool[i].progress = 0;
  }
}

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

function createEnemyProjectilePool(capacity: number): EnemyProjectileState[] {
  const pool: EnemyProjectileState[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      position: { x: 0, z: 0 },
      velocity: { x: 0, z: 0 },
      radius: 0.4,
      damage: 10,
      ttl: 0,
      isBossShot: false,
    };
  }
  return pool;
}

function clearAllEnemyProjectiles(state: SimulationState): void {
  const pool = state.enemyProjectiles;
  for (let i = 0; i < pool.length; i += 1) {
    pool[i].active = false;
  }
}

function spawnEnemyProjectile(
  state: SimulationState,
  x: number,
  z: number,
  vx: number,
  vz: number,
  radius: number,
  damage: number,
  ttl: number,
  isBossShot: boolean,
): boolean {
  const pool = state.enemyProjectiles;
  for (let i = 0; i < pool.length; i += 1) {
    const p = pool[i];
    if (!p.active) {
      p.active = true;
      p.position.x = x;
      p.position.z = z;
      p.velocity.x = vx;
      p.velocity.z = vz;
      p.radius = radius;
      p.damage = damage;
      p.ttl = ttl;
      p.isBossShot = isBossShot;
      return true;
    }
  }
  return false;
}

function pickWave1MonsterType(state: SimulationState): MonsterTypeId {
  const elapsed = state.elapsedTime;
  const r = nextRandom(state);
  const phases = WAVE1_CONFIG.phases;
  let phase = phases[phases.length - 1];
  for (let i = 0; i < phases.length; i += 1) {
    if (elapsed < phases[i].until) {
      phase = phases[i];
      break;
    }
  }
  if (r < phase.tuyul) return 'tuyul';
  if (r < phase.tuyul + phase.pocong) return 'pocong';
  if (r < phase.tuyul + phase.pocong + phase.kuntilanak) return 'kuntilanak';
  return 'genderuwo';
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

function getCurrentUpgradeLevel(vehicle: VehicleState, id: UpgradeId): number {
  if (id === vehicle.weaponId) {
    return vehicle.weaponLevel;
  }
  if (id === 'side_saw' || id === 'orbit_torch' || id === 'tesla_coil') {
    return vehicle.autoWeaponLevels[id];
  }
  if (id === 'magnet' || id === 'armor_plate' || id === 'turbo_engine') {
    return vehicle.passiveLevels[id];
  }
  return 0;
}

function countOwnedAutoWeapons(vehicle: VehicleState): number {
  let count = 0;
  if (vehicle.autoWeaponLevels.side_saw > 0) count += 1;
  if (vehicle.autoWeaponLevels.orbit_torch > 0) count += 1;
  if (vehicle.autoWeaponLevels.tesla_coil > 0) count += 1;
  return count;
}

function countOwnedPassives(vehicle: VehicleState): number {
  let count = 0;
  if (vehicle.passiveLevels.magnet > 0) count += 1;
  if (vehicle.passiveLevels.armor_plate > 0) count += 1;
  if (vehicle.passiveLevels.turbo_engine > 0) count += 1;
  return count;
}

function buildLevelUpChoices(
  state: SimulationState,
  avoidIds: readonly UpgradeId[],
): UpgradeChoice[] {
  const vehicle = state.vehicles[0];
  if (!vehicle) {
    return [];
  }

  const ownedAuto = countOwnedAutoWeapons(vehicle);
  const ownedPassives = countOwnedPassives(vehicle);
  const eligible: UpgradeChoice[] = [];

  for (let i = 0; i < UPGRADE_CATALOG.length; i += 1) {
    const entry = UPGRADE_CATALOG[i];
    if (entry.category === 'primary' && entry.id !== vehicle.weaponId) {
      continue;
    }
    const curLvl = getCurrentUpgradeLevel(vehicle, entry.id);
    if (curLvl >= MAX_ITEM_LEVEL) {
      continue;
    }
    if (
      entry.category === 'auto' &&
      curLvl === 0 &&
      ownedAuto >= VEHICLES[vehicle.typeId].maxAutoWeapons
    ) {
      continue;
    }
    if (
      entry.category === 'passive' &&
      curLvl === 0 &&
      ownedPassives >= MAX_PASSIVE_MODULES
    ) {
      continue;
    }

    const nextLvl = curLvl + 1;
    eligible.push({
      id: entry.id,
      category: entry.category,
      name: entry.name,
      currentLevel: curLvl,
      nextLevel: nextLvl,
      description: entry.levelDescriptions[nextLvl - 1],
    });
  }

  const preferred = eligible.filter((c) => !avoidIds.includes(c.id));
  const pool = preferred.length >= 3 ? preferred : eligible;

  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  return pool.slice(0, 3);
}

function openNextLevelUp(
  state: SimulationState,
  avoidIds: readonly UpgradeId[] = [],
): void {
  const choices = buildLevelUpChoices(state, avoidIds);
  if (choices.length === 0) {
    state.pendingLevelUps = 0;
    state.isPausedForLevelUp = false;
    state.levelUpChoices = [];
    return;
  }
  state.levelUpChoices = choices;
  state.isPausedForLevelUp = true;
}

export function grantXp(state: SimulationState, amount: number): void {
  if (amount <= 0) {
    return;
  }
  state.xp += amount;
  while (state.xp >= state.xpToNext) {
    state.xp -= state.xpToNext;
    state.level += 1;
    state.xpToNext = getXpToNextLevel(state.level);
    state.pendingLevelUps += 1;
  }

  if (state.pendingLevelUps > 0 && !state.isPausedForLevelUp) {
    openNextLevelUp(state);
  }
}

export function chooseLevelUpUpgrade(
  state: SimulationState,
  choiceIndex: number,
): boolean {
  if (!state.isPausedForLevelUp) {
    return false;
  }
  const choice = state.levelUpChoices[choiceIndex];
  if (!choice) {
    return false;
  }

  for (let i = 0; i < state.vehicles.length; i += 1) {
    const v = state.vehicles[i];
    const vCfg = VEHICLES[v.typeId];
    const wCfg = PRIMARY_WEAPONS[v.weaponId];

    if (choice.category === 'primary' && choice.id === v.weaponId) {
      v.weaponLevel = Math.min(MAX_ITEM_LEVEL, v.weaponLevel + 1);
      const bonus = PRIMARY_LEVEL_STATS[v.weaponId].magazineBonus[v.weaponLevel - 1];
      const nextMax = wCfg.magazineSize + bonus;
      const diff = nextMax - v.maxAmmo;
      v.maxAmmo = nextMax;
      if (diff > 0) {
        v.ammo = Math.min(v.maxAmmo, v.ammo + diff);
      }
    } else if (choice.category === 'auto') {
      const id = choice.id as AutoWeaponId;
      v.autoWeaponLevels[id] = Math.min(MAX_ITEM_LEVEL, v.autoWeaponLevels[id] + 1);
    } else if (choice.category === 'passive') {
      const id = choice.id as PassiveModuleId;
      v.passiveLevels[id] = Math.min(MAX_ITEM_LEVEL, v.passiveLevels[id] + 1);
      if (id === 'armor_plate') {
        const hpBonus =
          PASSIVE_STATS.armor_plate.maxHpBonus[v.passiveLevels.armor_plate - 1];
        const nextMaxHp = vCfg.maxHp + v.bonusMaxHp + hpBonus;
        const gained = nextMaxHp - v.maxHp;
        v.maxHp = nextMaxHp;
        if (gained > 0 && !v.destroyed) {
          v.hp = Math.min(v.maxHp, v.hp + gained);
        }
      }
    }
  }

  state.pendingLevelUps = Math.max(0, state.pendingLevelUps - 1);
  if (state.pendingLevelUps > 0) {
    openNextLevelUp(state);
  } else {
    state.isPausedForLevelUp = false;
    state.levelUpChoices = [];
  }
  return true;
}

export function rerollLevelUpChoices(state: SimulationState): boolean {
  if (!state.isPausedForLevelUp || state.rerollsRemaining <= 0) {
    return false;
  }
  const previousIds = state.levelUpChoices.map((c) => c.id);
  state.rerollsRemaining -= 1;
  openNextLevelUp(state, previousIds);
  return true;
}

export function getUpgradeDisplaySummary(
  vehicle: Readonly<VehicleState>,
): string[] {
  const badges: string[] = [];
  const primaryEntry = findUpgradeEntry(vehicle.weaponId);
  if (primaryEntry) {
    badges.push(`${primaryEntry.shortLabel} Lv.${vehicle.weaponLevel}`);
  }
  const autoIds: AutoWeaponId[] = ['side_saw', 'orbit_torch', 'tesla_coil'];
  for (let i = 0; i < autoIds.length; i += 1) {
    const id = autoIds[i];
    const lvl = vehicle.autoWeaponLevels[id];
    if (lvl > 0) {
      const entry = findUpgradeEntry(id);
      if (entry) badges.push(`${entry.shortLabel} Lv.${lvl}`);
    }
  }
  const passiveIds: PassiveModuleId[] = ['magnet', 'armor_plate', 'turbo_engine'];
  for (let i = 0; i < passiveIds.length; i += 1) {
    const id = passiveIds[i];
    const lvl = vehicle.passiveLevels[id];
    if (lvl > 0) {
      const entry = findUpgradeEntry(id);
      if (entry) badges.push(`${entry.shortLabel} Lv.${lvl}`);
    }
  }
  return badges;
}

export function damageTreeProp(
  state: SimulationState,
  prop: MapPropInstance,
  damage: number,
): boolean {
  if (!prop.isTree || prop.destroyed || damage <= 0) {
    return false;
  }
  prop.hp -= damage;
  if (prop.hp > 0) {
    return false;
  }
  prop.hp = 0;
  prop.destroyed = true;
  prop.isSolid = false;
  prop.blocksBullets = false;
  state.chunkMap.destroyedPropIds.add(prop.id);
  state.chunkMap.version += 1;
  emitVfx(state, 'tree_break', prop.x, 1.6, prop.z, prop.scale);
  state.screenShake = Math.max(state.screenShake, 0.14);
  return true;
}

function killEnemy(state: SimulationState, enemy: EnemyState): void {
  if (!enemy.active) {
    return;
  }
  const cfg = MONSTERS[enemy.typeId];
  enemy.active = false;
  if (enemy.telegraphIndex !== -1) {
    const tel = state.telegraphs[enemy.telegraphIndex];
    if (tel) {
      tel.active = false;
    }
    enemy.telegraphIndex = -1;
  }
  state.killCount += 1;

  const diff = DIFFICULTIES[state.difficulty];
  if (cfg.isBoss) {
    state.activeBossIndex = -1;
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.05);
    state.screenShake = Math.max(state.screenShake, 0.52);
    emitVfx(state, 'slam', enemy.position.x, 0.8, enemy.position.z, 2.4);
    const orbXp = Math.max(1, Math.round(WAVE1_CONFIG.bossDropOrbValue * diff.xpMul));
    for (let i = 0; i < WAVE1_CONFIG.bossDropOrbCount; i += 1) {
      const a = (i * Math.PI * 2) / WAVE1_CONFIG.bossDropOrbCount;
      spawnOrMergeXpOrb(
        state,
        enemy.position.x + Math.cos(a) * 1.4,
        enemy.position.z + Math.sin(a) * 1.4,
        orbXp,
      );
    }
  } else {
    emitVfx(
      state,
      'kill',
      enemy.position.x,
      0.65,
      enemy.position.z,
      cfg.mass >= 4 ? 1.6 : 1.0,
    );
    const orbXp = Math.max(1, Math.round(cfg.xpValue * diff.xpMul));
    spawnOrMergeXpOrb(state, enemy.position.x, enemy.position.z, orbXp);
  }
}

export function spawnMiniBossNow(state: SimulationState): boolean {
  if (state.activeBossIndex !== -1 && state.enemies[state.activeBossIndex]?.active) {
    return false;
  }
  const anchor =
    findNearestLivingVehicle(state.vehicles, 0, 0) ?? state.vehicles[0];
  if (!anchor) {
    return false;
  }
  if (state.activeEnemyCount >= ENEMY_POOL_SIZE) {
    const enemies = state.enemies;
    let farthestIdx = -1;
    let farthestDistSq = -1;
    for (let i = 0; i < enemies.length; i += 1) {
      const e = enemies[i];
      if (!e.active || MONSTERS[e.typeId].isBoss) {
        continue;
      }
      const dx = e.position.x - anchor.position.x;
      const dz = e.position.z - anchor.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > farthestDistSq) {
        farthestDistSq = distSq;
        farthestIdx = i;
      }
    }
    if (farthestIdx !== -1) {
      const victim = enemies[farthestIdx];
      victim.active = false;
      victim.telegraphIndex = -1;
      state.activeEnemyCount = Math.max(0, state.activeEnemyCount - 1);
    }
  }
  const angle = anchor.heading;
  const dist = 16;
  const sx = anchor.position.x - Math.sin(angle) * dist;
  const sz = anchor.position.z - Math.cos(angle) * dist;
  const ok = spawnEnemy(state, 'raja_genderuwo', sx, sz, 0);
  if (ok) {
    state.bossSpawnedOnce = true;
    emitVfx(state, 'slam', sx, 0.5, sz, 1.8);
    state.screenShake = Math.max(state.screenShake, 0.25);
  }
  return ok;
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
    bonusMaxHp: 0,
    healFlashTimer: 0,
    collisionRadius: config.collisionRadius,
    damageCooldown: 0,
    hitFlashTimer: 0,
    destroyed: false,
    inMud: false,
    inRiver: false,
    width: config.width,
    height: config.height,
    length: config.length,
    weaponId,
    weaponLevel: 1,
    autoWeaponLevels: {
      side_saw: 0,
      orbit_torch: 0,
      tesla_coil: 0,
    },
    passiveLevels: {
      magnet: 0,
      armor_plate: 0,
      turbo_engine: 0,
    },
    sideSawTimer: 0,
    orbitTorchAngle: 0,
    orbitTorches: createOrbitTorchPositions(),
    teslaTimer: 0,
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
    auxTurretAngle: 0,
    auxTurretCooldown: 0,
    auxTurretFlashTimer: 0,
  };
}

export function createSimulationState(): SimulationState {
  const vehicles = [createVehicle('local-1', DEFAULT_VEHICLE, 0, 0, 'machine_gun')];
  const chunkMap = createChunkMap(MAP_CONFIG.defaultSeed);
  syncActiveChunks(chunkMap, vehicles);
  const defaultDiff = DIFFICULTIES[DEFAULT_DIFFICULTY];

  return {
    phase: 'menu',
    selectedVehicleType: DEFAULT_VEHICLE,
    difficulty: DEFAULT_DIFFICULTY,
    isEndless: false,
    endlessWave: 1,
    nextBossTime: WAVE1_CONFIG.bossSpawnTime,
    targetDurationSec: DEFAULT_DURATION_MINUTES * 60,
    elapsedTime: 0,
    rngState: 0x5f3759df,
    vehicles,
    bullets: createBulletPool(BULLET_POOL_SIZE),
    activeBulletCount: 0,
    enemies: createEnemyPool(ENEMY_POOL_SIZE),
    activeEnemyCount: 0,
    targetEnemyCount: Math.max(
      1,
      Math.round(SPAWN_CONFIG.defaultTargetCount * defaultDiff.targetCountMul),
    ),
    spawnTimer: 0,
    killCount: 0,
    nextEnemyUid: 1,
    spatialGrid: new SpatialGrid(ENEMY_POOL_SIZE, SPAWN_CONFIG.spatialCellSize),
    chunkMap,
    xpOrbs: createXpOrbPool(XP_ORB_POOL_SIZE),
    activeXpOrbCount: 0,
    lightningBolts: createLightningPool(LIGHTNING_POOL_SIZE),
    enemyProjectiles: createEnemyProjectilePool(ENEMY_PROJECTILE_POOL_SIZE),
    telegraphs: createTelegraphPool(TELEGRAPH_POOL_SIZE),
    vfxEvents: createVfxEventPool(VFX_EVENT_POOL_SIZE),
    vfxSeq: 0,
    hitstopTimer: 0,
    screenShake: 0,
    bossSpawnedOnce: false,
    activeBossIndex: -1,
    level: 1,
    xp: 0,
    xpToNext: getXpToNextLevel(1),
    pendingLevelUps: 0,
    isPausedForLevelUp: false,
    rerollsRemaining: INITIAL_REROLLS,
    levelUpChoices: [],
  };
}

export function setTargetEnemyCount(state: SimulationState, count: number): void {
  const target = clamp(Math.floor(count), 0, ENEMY_POOL_SIZE);
  state.targetEnemyCount = target;

  if (state.activeEnemyCount <= target) {
    return;
  }

  const anchor = findNearestLivingVehicle(state.vehicles, 0, 0) ?? state.vehicles[0];
  const ax = anchor ? anchor.position.x : 0;
  const az = anchor ? anchor.position.z : 0;
  const enemies = state.enemies;

  while (state.activeEnemyCount > target) {
    let farthestIdx = -1;
    let farthestDistSq = -1;
    for (let i = 0; i < enemies.length; i += 1) {
      const e = enemies[i];
      if (!e.active || MONSTERS[e.typeId].isBoss) {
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
    v.bonusMaxHp = 0;
    v.healFlashTimer = 0;
    v.damageCooldown = 0;
    v.hitFlashTimer = 0;
    v.destroyed = false;
    v.inMud = false;
    v.inRiver = false;
    v.weaponLevel = 1;
    v.autoWeaponLevels.side_saw = 0;
    v.autoWeaponLevels.orbit_torch = 0;
    v.autoWeaponLevels.tesla_coil = 0;
    v.passiveLevels.magnet = 0;
    v.passiveLevels.armor_plate = 0;
    v.passiveLevels.turbo_engine = 0;
    v.sideSawTimer = 0;
    v.orbitTorchAngle = 0;
    for (let t = 0; t < v.orbitTorches.length; t += 1) {
      v.orbitTorches[t].active = false;
    }
    v.teslaTimer = 0;
    v.aimAngle = 0;
    v.aimDir.x = 0;
    v.aimDir.z = -1;
    v.autoTargetActive = false;
    v.ammo = weapon.magazineSize;
    v.maxAmmo = weapon.magazineSize;
    v.reloadRemaining = 0;
    v.fireCooldown = 0;
    v.muzzleFlashTimer = 0;
    v.auxTurretAngle = 0;
    v.auxTurretCooldown = 0;
    v.auxTurretFlashTimer = 0;
  }

  for (let i = 0; i < state.bullets.length; i += 1) {
    state.bullets[i].active = false;
  }
  state.activeBulletCount = 0;

  clearAllEnemies(state);
  clearAllXpOrbs(state);
  clearAllLightning(state);
  clearAllEnemyProjectiles(state);
  clearAllTelegraphs(state);
  state.spatialGrid.clear();
  resetChunkMap(state.chunkMap, state.vehicles);
  state.elapsedTime = 0;
  state.spawnTimer = 0;
  state.killCount = 0;
  state.hitstopTimer = 0;
  state.screenShake = 0;
  state.bossSpawnedOnce = false;
  state.activeBossIndex = -1;
  state.endlessWave = 1;
  state.nextBossTime = WAVE1_CONFIG.bossSpawnTime;
  state.level = 1;
  state.xp = 0;
  state.xpToNext = getXpToNextLevel(1);
  state.pendingLevelUps = 0;
  state.isPausedForLevelUp = false;
  state.rerollsRemaining = INITIAL_REROLLS;
  state.levelUpChoices = [];
  const diff = DIFFICULTIES[state.difficulty];
  state.targetEnemyCount = clamp(
    Math.round(SPAWN_CONFIG.defaultTargetCount * diff.targetCountMul),
    1,
    ENEMY_POOL_SIZE,
  );
  state.phase = 'playing';
}

export function setSelectedVehicleType(
  state: SimulationState,
  typeId: VehicleTypeId,
): void {
  state.selectedVehicleType = typeId;
  const primary = state.vehicles[0];
  if (!primary) {
    return;
  }
  const config = VEHICLES[typeId];
  primary.typeId = typeId;
  primary.width = config.width;
  primary.height = config.height;
  primary.length = config.length;
  primary.collisionRadius = config.collisionRadius;
  primary.maxHp = config.maxHp + primary.bonusMaxHp;
  primary.hp = primary.maxHp;
}

export function startRun(
  state: SimulationState,
  difficulty: DifficultyId,
  durationMinutes: number,
  vehicleTypeId?: VehicleTypeId,
): void {
  if (vehicleTypeId) {
    setSelectedVehicleType(state, vehicleTypeId);
  }
  state.difficulty = difficulty;
  state.isEndless = durationMinutes <= 0;
  state.targetDurationSec = state.isEndless
    ? 0
    : Math.max(60, Math.round(durationMinutes * 60));
  resetPrototypeRun(state);
}

export function setGamePhase(
  state: SimulationState,
  phase: GamePhase,
): void {
  state.phase = phase;
}

export function togglePauseRun(state: SimulationState): boolean {
  if (state.isPausedForLevelUp) {
    return false;
  }
  if (state.phase === 'playing') {
    state.phase = 'paused';
    return true;
  }
  if (state.phase === 'paused') {
    state.phase = 'playing';
    return true;
  }
  return false;
}

function stepEnemySpawningAndRelocation(state: SimulationState, dt: number): void {
  const enemies = state.enemies;
  const vehicles = state.vehicles;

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

  // Endless escalation: tougher waves every 60s & recurring mini-bosses every 120s
  if (state.isEndless) {
    const wave = Math.floor(state.elapsedTime / 60) + 1;
    if (wave > state.endlessWave) {
      state.endlessWave = wave;
      const baseTarget = Math.round(
        SPAWN_CONFIG.defaultTargetCount * DIFFICULTIES[state.difficulty].targetCountMul,
      );
      const nextTarget = Math.min(ENEMY_POOL_SIZE, baseTarget + (wave - 1) * 14);
      if (nextTarget > state.targetEnemyCount) {
        state.targetEnemyCount = nextTarget;
      }
    }
    if (state.elapsedTime >= state.nextBossTime && state.activeBossIndex === -1) {
      spawnMiniBossNow(state);
      state.nextBossTime = state.elapsedTime + 120;
    }
  } else if (
    !state.bossSpawnedOnce &&
    state.elapsedTime >= WAVE1_CONFIG.bossSpawnTime
  ) {
    // Automatic mini-boss spawn at 90s (only once per timed run unless triggered manually)
    spawnMiniBossNow(state);
  }

  const minR = SPAWN_CONFIG.spawnMinDistance;
  const maxR = SPAWN_CONFIG.spawnMaxDistance;
  const relocateDistSq =
    SPAWN_CONFIG.relocateDistance * SPAWN_CONFIG.relocateDistance;

  for (let i = 0; i < enemies.length; i += 1) {
    const enemy = enemies[i];
    if (!enemy.active || MONSTERS[enemy.typeId].isBoss) {
      continue;
    }
    const nearest = findNearestLivingVehicle(
      vehicles,
      enemy.position.x,
      enemy.position.z,
    );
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

  if (state.activeEnemyCount >= state.targetEnemyCount) {
    return;
  }

  if (state.targetEnemyCount >= 50) {
    const needed = state.targetEnemyCount - state.activeEnemyCount;
    const toSpawn =
      needed < SPAWN_CONFIG.stressBatchPerTick
        ? needed
        : SPAWN_CONFIG.stressBatchPerTick;
    for (let s = 0; s < toSpawn; s += 1) {
      const angle = nextRandom(state) * Math.PI * 2;
      const dist = minR + nextRandom(state) * (maxR - minR);
      const sx = anchor.position.x + Math.cos(angle) * dist;
      const sz = anchor.position.z + Math.sin(angle) * dist;
      const phase = nextRandom(state) * Math.PI * 2;
      const typeId = pickWave1MonsterType(state);
      if (!spawnEnemy(state, typeId, sx, sz, phase)) {
        break;
      }
    }
  } else {
    const diff = DIFFICULTIES[state.difficulty];
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = SPAWN_CONFIG.normalSpawnInterval / diff.spawnRateMul;
      const angle = nextRandom(state) * Math.PI * 2;
      const dist = minR + nextRandom(state) * (maxR - minR);
      const sx = anchor.position.x + Math.cos(angle) * dist;
      const sz = anchor.position.z + Math.sin(angle) * dist;
      const phase = nextRandom(state) * Math.PI * 2;
      spawnEnemy(state, pickWave1MonsterType(state), sx, sz, phase);
    }
  }
}

function executeBossSlam(state: SimulationState, boss: EnemyState): void {
  const cfg = MONSTERS[boss.typeId];
  const diff = DIFFICULTIES[state.difficulty];
  const radius = cfg.slamRadius ?? 6.5;
  const dmgBase = (cfg.slamDamage ?? 28) * diff.enemyDamageMul;
  const radSq = radius * radius;

  emitVfx(state, 'slam', boss.position.x, 0.35, boss.position.z, 2.2);
  state.screenShake = Math.max(state.screenShake, 0.48);
  state.hitstopTimer = Math.max(state.hitstopTimer, 0.035);

  // Radial shock orbs released on boss slam (more when enraged!)
  const ringCount = boss.enraged ? 8 : 6;
  const ringSpeed = (cfg.projectileSpeed ?? 13.5) * 0.78;
  for (let i = 0; i < ringCount; i += 1) {
    const a = (i / ringCount) * Math.PI * 2 + (boss.enraged ? 0.2 : 0);
    spawnEnemyProjectile(
      state,
      boss.position.x,
      boss.position.z,
      Math.cos(a) * ringSpeed,
      Math.sin(a) * ringSpeed,
      0.52,
      Math.round((cfg.projectileDamage ?? 16) * 0.85 * diff.enemyDamageMul),
      2.4,
      true,
    );
  }

  if (boss.telegraphIndex !== -1) {
    const tel = state.telegraphs[boss.telegraphIndex];
    if (tel) {
      tel.active = false;
      tel.progress = 1;
      tel.burstTimer = 0.35;
    }
    boss.telegraphIndex = -1;
  }

  for (let i = 0; i < state.vehicles.length; i += 1) {
    const v = state.vehicles[i];
    if (v.destroyed) {
      continue;
    }
    const dx = v.position.x - boss.position.x;
    const dz = v.position.z - boss.position.z;
    const distSq = dx * dx + dz * dz;
    if (distSq <= (radius + v.collisionRadius) * (radius + v.collisionRadius) && distSq <= radSq + 4) {
      const armorLvl = v.passiveLevels.armor_plate;
      const dmgReduction =
        armorLvl > 0 ? PASSIVE_STATS.armor_plate.damageReduction[armorLvl - 1] : 0;
      const taken = Math.max(1, dmgBase * (1 - dmgReduction));
      v.hp = Math.max(0, v.hp - taken);
      v.hitFlashTimer = 0.22;
      const dist = distSq > 0.001 ? Math.sqrt(distSq) : 0.01;
      v.velocity.x += (dx / dist) * 14;
      v.velocity.z += (dz / dist) * 14;

      if (v.hp <= 0) {
        v.destroyed = true;
        v.isBoosting = false;
        v.boostRemaining = 0;
        v.velocity.x = 0;
        v.velocity.z = 0;
        v.speed = 0;
        v.muzzleFlashTimer = 0;
      }
    }
  }
}

function stepEnemiesAndCollisions(state: SimulationState, dt: number): void {
  const enemies = state.enemies;
  const bullets = state.bullets;
  const vehicles = state.vehicles;
  const grid = state.spatialGrid;

  // Fade burst ring timers on telegraphs
  for (let t = 0; t < state.telegraphs.length; t += 1) {
    const tel = state.telegraphs[t];
    if (tel.burstTimer > 0) {
      tel.burstTimer = Math.max(0, tel.burstTimer - dt);
    }
  }

  stepEnemySpawningAndRelocation(state, dt);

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
    if (enemy.torchHitCooldown > 0) {
      enemy.torchHitCooldown = Math.max(0, enemy.torchHitCooldown - dt);
    }

    const eCfg = MONSTERS[enemy.typeId];
    const diff = DIFFICULTIES[state.difficulty];
    const target = findNearestLivingVehicle(
      vehicles,
      enemy.position.x,
      enemy.position.z,
    );

    let speedMul = 1;
    enemy.hopProgress = 0;

    if (eCfg.behavior === 'hop') {
      const cycle = eCfg.hopCycle ?? 0.95;
      const phase = ((state.elapsedTime + enemy.animPhase) % cycle) / cycle;
      if (phase < 0.58) {
        enemy.hopProgress = Math.sin((phase / 0.58) * Math.PI);
        speedMul = 1.75;
      } else {
        enemy.hopProgress = 0;
        speedMul = 0.12;
      }
    } else if (eCfg.behavior === 'ranged') {
      enemy.rangedTimer = Math.max(0, enemy.rangedTimer - dt);
      if (target) {
        const dx = target.position.x - enemy.position.x;
        const dz = target.position.z - enemy.position.z;
        const dist = Math.hypot(dx, dz);
        const pref = eCfg.preferredRange ?? 11.5;
        if (dist < pref * 0.72) {
          speedMul = 0.05;
        } else if (dist <= pref * 1.2) {
          speedMul = 0.28;
        } else {
          speedMul = 1.05;
        }
        if (enemy.rangedTimer <= 0 && dist <= 18 && dist > 1.5) {
          enemy.rangedTimer = eCfg.rangedCooldown ?? 2.8;
          const pSpeed = eCfg.projectileSpeed ?? 12.5;
          const inv = 1 / dist;
          spawnEnemyProjectile(
            state,
            enemy.position.x,
            enemy.position.z,
            dx * inv * pSpeed,
            dz * inv * pSpeed,
            eCfg.projectileRadius ?? 0.42,
            Math.round((eCfg.projectileDamage ?? 11) * diff.enemyDamageMul),
            2.6,
            false,
          );
          emitVfx(state, 'hit', enemy.position.x, 1.35, enemy.position.z, 0.7);
        }
      }
    } else if (eCfg.behavior === 'boss_slam') {
      // Phase 2 Enrage below 50% HP: faster movement & shorter cooldowns
      const enrageRatio = eCfg.enrageHpRatio ?? 0.5;
      if (!enemy.enraged && enemy.hp <= enemy.maxHp * enrageRatio) {
        enemy.enraged = true;
        emitVfx(state, 'slam', enemy.position.x, 1.0, enemy.position.z, 2.0);
        state.screenShake = Math.max(state.screenShake, 0.35);
      }
      const cdMul = enemy.enraged ? 0.75 : 1.0;
      const moveMul = enemy.enraged ? 1.25 : 1.0;
      speedMul = moveMul;

      if (enemy.slamWindup > 0) {
        enemy.slamWindup -= dt;
        speedMul = 0;
        if (enemy.telegraphIndex !== -1) {
          const tel = state.telegraphs[enemy.telegraphIndex];
          if (tel) {
            tel.elapsed += dt;
            tel.progress = clamp(tel.elapsed / tel.duration, 0, 1);
            tel.x = enemy.position.x;
            tel.z = enemy.position.z;
          }
        }
        if (enemy.slamWindup <= 0) {
          enemy.slamWindup = 0;
          enemy.slamTimer = (eCfg.slamCooldown ?? 4.8) * cdMul;
          executeBossSlam(state, enemy);
        }
      } else {
        enemy.slamTimer = Math.max(0, enemy.slamTimer - dt);
        enemy.rangedTimer = Math.max(0, enemy.rangedTimer - dt);

        if (target) {
          const dx = target.position.x - enemy.position.x;
          const dz = target.position.z - enemy.position.z;
          const distSq = dx * dx + dz * dz;
          const triggerR = WAVE1_CONFIG.bossSlamTriggerRange;
          if (enemy.slamTimer <= 0 && distSq <= triggerR * triggerR) {
            const dur = (eCfg.slamTelegraphDuration ?? 1.1) * (enemy.enraged ? 0.85 : 1.0);
            enemy.slamWindup = dur;
            enemy.telegraphIndex = allocateTelegraph(
              state,
              enemy.position.x,
              enemy.position.z,
              eCfg.slamRadius ?? 7.0,
              dur,
            );
            speedMul = 0;
          } else if (enemy.rangedTimer <= 0 && distSq > 25 && distSq <= 900) {
            enemy.rangedTimer = (eCfg.rangedCooldown ?? 4.2) * cdMul;
            const baseAng = Math.atan2(dz, dx);
            const fanCount = enemy.enraged ? 8 : 5;
            const spread = 0.22;
            const pSpeed = (eCfg.projectileSpeed ?? 13.5) * (enemy.enraged ? 1.12 : 1.0);
            for (let f = 0; f < fanCount; f += 1) {
              const offset = (f - (fanCount - 1) * 0.5) * spread;
              const a = baseAng + offset;
              spawnEnemyProjectile(
                state,
                enemy.position.x,
                enemy.position.z,
                Math.cos(a) * pSpeed,
                Math.sin(a) * pSpeed,
                eCfg.projectileRadius ?? 0.55,
                Math.round((eCfg.projectileDamage ?? 16) * diff.enemyDamageMul),
                2.8,
                true,
              );
            }
            emitVfx(state, 'ram', enemy.position.x, 1.8, enemy.position.z, 1.4);
          }
        }
      }
    }

    if (target && speedMul > 0) {
      const dx = target.position.x - enemy.position.x;
      const dz = target.position.z - enemy.position.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 0.0001) {
        const invDist = 1 / Math.sqrt(distSq);
        const dirX = dx * invDist;
        const dirZ = dz * invDist;
        const endlessSpeedMul = state.isEndless
          ? 1 + Math.min(0.45, Math.max(0, state.endlessWave - 1) * 0.03)
          : 1;
        const eSpeed = eCfg.speed * diff.enemySpeedMul * endlessSpeedMul * speedMul;
        enemy.position.x += dirX * eSpeed * dt;
        enemy.position.z += dirZ * eSpeed * dt;
        enemy.heading = Math.atan2(-dirX, -dirZ);
      }
    }

    enemy.position.x += enemy.knockbackVx * dt;
    enemy.position.z += enemy.knockbackVz * dt;
    enemy.knockbackVx *= knockbackDecay;
    enemy.knockbackVz *= knockbackDecay;
    if (Math.abs(enemy.knockbackVx) < 0.01) enemy.knockbackVx = 0;
    if (Math.abs(enemy.knockbackVz) < 0.01) enemy.knockbackVz = 0;

    // Soft enemy-enemy separation via spatial grid
    const queryCount = grid.query(
      enemy.position.x,
      enemy.position.z,
      enemy.radius * 2.1,
    );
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

    // Flow smoothly around solid forest obstacles (trees, boulders, grave fences)
    forEachPropInArea(
      state.chunkMap,
      enemy.position.x,
      enemy.position.z,
      enemy.radius,
      (prop) => {
        if (!prop.isSolid) return;
        const dx = enemy.position.x - prop.x;
        const dz = enemy.position.z - prop.z;
        const minDist = enemy.radius + prop.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDist * minDist) {
          const d = dSq > 0.0001 ? Math.sqrt(dSq) : 0;
          const nx = d > 0 ? dx / d : 1;
          const nz = d > 0 ? dz / d : 0;
          enemy.position.x = prop.x + nx * minDist;
          enemy.position.z = prop.z + nz * minDist;
        }
      },
    );
  }

  rebuildEnemyGrid(state);

  // Bullet <-> Solid Prop & Enemy collisions
  let activeBulletCount = 0;
  for (let b = 0; b < bullets.length; b += 1) {
    const bullet = bullets[b];
    if (!bullet.active) {
      continue;
    }

    let hitProp = false;
    forEachPropInArea(
      state.chunkMap,
      bullet.position.x,
      bullet.position.z,
      bullet.radius,
      (prop) => {
        if (hitProp || !prop.blocksBullets) return;
        const dx = bullet.position.x - prop.x;
        const dz = bullet.position.z - prop.z;
        const radSum = bullet.radius + prop.radius;
        if (dx * dx + dz * dz <= radSum * radSum) {
          hitProp = true;
          emitVfx(state, 'hit', bullet.position.x, 1.1, bullet.position.z, 0.55);
          if (bullet.canDestroyTrees && prop.isTree && !prop.destroyed) {
            damageTreeProp(state, prop, bullet.damage);
          }
          bullet.active = false;
        }
      },
    );
    if (hitProp) {
      continue;
    }

    const hitQueryCount = grid.query(
      bullet.position.x,
      bullet.position.z,
      bullet.radius + 1.65,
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
        emitVfx(state, 'hit', bullet.position.x, 1.15, bullet.position.z, 0.8);

        const bSpeed = Math.hypot(bullet.velocity.x, bullet.velocity.z);
        if (bSpeed > 0.001) {
          const kbScale = (4.5 * (1 - eCfg.knockbackResist)) / bSpeed;
          enemy.knockbackVx += bullet.velocity.x * kbScale;
          enemy.knockbackVz += bullet.velocity.z * kbScale;
        }

        if (enemy.hp <= 0) {
          killEnemy(state, enemy);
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

  // Auto Weapons (Side Saw, Orbit Torch, Tesla Coil)
  stepAutoWeapons(state, dt, killEnemy, damageTreeProp, (st, x, z, lvl, hopIndex) => {
    emitVfx(st, 'lightning', x, 1.0, z, lvl);
    if (hopIndex === 0) {
      const shake = lvl >= 5 ? 0.1 : lvl >= 3 ? 0.065 : 0.04;
      st.screenShake = Math.max(st.screenShake, shake);
    }
  });

  // Vehicle <-> Enemy collisions (ramming & contact damage)
  for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
    const v = vehicles[vIdx];
    if (v.destroyed) {
      continue;
    }
    const vCfg = VEHICLES[v.typeId];
    const armorLvl = v.passiveLevels.armor_plate;
    const dmgReduction =
      armorLvl > 0 ? PASSIVE_STATS.armor_plate.damageReduction[armorLvl - 1] : 0;
    const queryCount = grid.query(
      v.position.x,
      v.position.z,
      v.collisionRadius + 1.65,
    );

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

      enemy.position.x = v.position.x + nx * minDist;
      enemy.position.z = v.position.z + nz * minDist;

      const eCfg = MONSTERS[enemy.typeId];

      if ((v.speed >= vCfg.ramMinSpeed || v.isBoosting) && enemy.ramCooldown <= 0) {
        const speedRatio = clamp(v.speed / vCfg.maxSpeed, 0, 1.8);
        const massRatio = vCfg.mass / Math.max(0.5, eCfg.mass);
        const dmg =
          vCfg.ramDamage *
          (0.75 + speedRatio * 0.45) *
          (v.isBoosting ? vCfg.boostRamDamageMultiplier : 1);
        enemy.hp -= dmg;
        enemy.ramCooldown = SPAWN_CONFIG.ramCooldown;
        enemy.hitFlashTimer = 0.12;
        const kbForce =
          vCfg.ramKnockback *
          clamp(massRatio, 0.75, 2.2) *
          (v.isBoosting ? 1.35 : 1) *
          (1 - eCfg.knockbackResist);
        enemy.knockbackVx += nx * kbForce;
        enemy.knockbackVz += nz * kbForce;
        emitVfx(
          state,
          'ram',
          (v.position.x + enemy.position.x) * 0.5,
          0.75,
          (v.position.z + enemy.position.z) * 0.5,
          v.isBoosting ? 1.45 : 1.0,
        );

        // PRD §6 & Task 2.1: full mass-based ramming physics
        if (eCfg.mass >= 4) {
          const slowRatio = clamp(0.18 * (eCfg.mass / vCfg.mass), 0.06, 0.42);
          const drag = 1 - (v.isBoosting ? slowRatio * 0.5 : slowRatio);
          v.velocity.x *= drag;
          v.velocity.z *= drag;
          v.speed = Math.hypot(v.velocity.x, v.velocity.z);
          if (eCfg.isBoss && !v.isBoosting) {
            v.position.x -= nx * 0.16;
            v.position.z -= nz * 0.16;
          }
          if (vCfg.mass >= 4.0) {
            state.hitstopTimer = Math.max(state.hitstopTimer, 0.03);
            state.screenShake = Math.max(state.screenShake, 0.26);
          } else {
            state.screenShake = Math.max(state.screenShake, 0.22);
          }
        } else {
          const drag = 1 - clamp(0.025 / massRatio, 0.005, 0.04);
          if (!v.isBoosting) {
            v.velocity.x *= drag;
            v.velocity.z *= drag;
            v.speed = Math.hypot(v.velocity.x, v.velocity.z);
          } else {
            state.hitstopTimer = Math.max(state.hitstopTimer, 0.025);
            state.screenShake = Math.max(state.screenShake, 0.18);
          }
        }

        if (enemy.hp <= 0) {
          killEnemy(state, enemy);
          continue;
        }
      }

      if (v.damageCooldown <= 0) {
        const diff = DIFFICULTIES[state.difficulty];
        const taken = Math.max(
          1,
          eCfg.contactDamage * diff.enemyDamageMul * (1 - dmgReduction),
        );
        v.hp = Math.max(0, v.hp - taken);
        v.damageCooldown = vCfg.damageCooldown;
        v.hitFlashTimer = 0.16;
        state.screenShake = Math.max(state.screenShake, 0.18);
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

  // Enemy projectiles movement & collision with obstacles/vehicles
  const eProj = state.enemyProjectiles;
  for (let i = 0; i < eProj.length; i += 1) {
    const p = eProj[i];
    if (!p.active) continue;
    p.ttl -= dt;
    if (p.ttl <= 0) {
      p.active = false;
      continue;
    }
    p.position.x += p.velocity.x * dt;
    p.position.z += p.velocity.z * dt;

    let blocked = false;
    forEachPropInArea(
      state.chunkMap,
      p.position.x,
      p.position.z,
      p.radius,
      (prop) => {
        if (blocked || !prop.blocksBullets) return;
        const dx = p.position.x - prop.x;
        const dz = p.position.z - prop.z;
        const rSum = p.radius + prop.radius;
        if (dx * dx + dz * dz <= rSum * rSum) {
          blocked = true;
          emitVfx(state, 'hit', p.position.x, 1.0, p.position.z, 0.7);
          p.active = false;
        }
      },
    );
    if (blocked) continue;

    for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
      const v = vehicles[vIdx];
      if (v.destroyed) continue;
      const dx = v.position.x - p.position.x;
      const dz = v.position.z - p.position.z;
      const rSum = v.collisionRadius * 0.85 + p.radius;
      if (dx * dx + dz * dz <= rSum * rSum) {
        const armorLvl = v.passiveLevels.armor_plate;
        const dmgReduction =
          armorLvl > 0 ? PASSIVE_STATS.armor_plate.damageReduction[armorLvl - 1] : 0;
        const taken = Math.max(1, p.damage * (1 - dmgReduction));
        v.hp = Math.max(0, v.hp - taken);
        v.hitFlashTimer = 0.16;
        state.screenShake = Math.max(state.screenShake, p.isBossShot ? 0.28 : 0.14);
        emitVfx(state, 'ram', p.position.x, 0.9, p.position.z, p.isBossShot ? 1.15 : 0.75);
        p.active = false;

        if (v.hp <= 0) {
          v.destroyed = true;
          v.isBoosting = false;
          v.boostRemaining = 0;
          v.velocity.x = 0;
          v.velocity.z = 0;
          v.speed = 0;
          v.muzzleFlashTimer = 0;
        }
        break;
      }
    }
  }

  // Exact recount of active enemies & active boss index
  let activeEnemies = 0;
  let bossIdx = -1;
  for (let i = 0; i < enemies.length; i += 1) {
    if (enemies[i].active) {
      activeEnemies += 1;
      if (MONSTERS[enemies[i].typeId].isBoss) {
        bossIdx = i;
      }
    }
  }
  state.activeEnemyCount = activeEnemies;
  state.activeBossIndex = bossIdx;

  // XP Orbs & Level-up triggers
  stepXpOrbs(state, dt, (st, amount) => {
    const p = st.vehicles[0];
    if (p) {
      emitVfx(st, 'xp', p.position.x, 1.0, p.position.z, 0.7);
    }
    grantXp(st, amount);
  });
}

export function stepSimulation(
  state: SimulationState,
  commands: readonly VehicleCommand[],
  dt: number,
): void {
  if (state.phase !== 'playing' || state.isPausedForLevelUp) {
    return;
  }

  state.screenShake = Math.max(0, state.screenShake - dt * 1.45);

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.elapsedTime += dt;
  syncActiveChunks(state.chunkMap, state.vehicles);

  for (let i = 0; i < state.vehicles.length; i += 1) {
    const vehicle = state.vehicles[i];
    const cmd = findCommand(commands, vehicle.id);
    const config = VEHICLES[vehicle.typeId];
    const weapon = PRIMARY_WEAPONS[vehicle.weaponId];
    const lvlIdx = vehicle.weaponLevel - 1;
    const pStats = PRIMARY_LEVEL_STATS[vehicle.weaponId];
    const turboLvl = vehicle.passiveLevels.turbo_engine;
    const speedMul =
      turboLvl > 0 ? PASSIVE_STATS.turbo_engine.speedMultiplier[turboLvl - 1] : 1;

    // Check if vehicle is driving through a mud puddle prop
    let inMudProp = false;
    forEachPropInArea(
      state.chunkMap,
      vehicle.position.x,
      vehicle.position.z,
      vehicle.collisionRadius * 0.65,
      (prop) => {
        if (inMudProp || !prop.isMud) return;
        const dx = vehicle.position.x - prop.x;
        const dz = vehicle.position.z - prop.z;
        const r = prop.radius + vehicle.collisionRadius * 0.3;
        if (dx * dx + dz * dz <= r * r) {
          inMudProp = true;
        }
      },
    );

    sampleTerrain(
      vehicle.position.x,
      vehicle.position.z,
      state.chunkMap.seed,
      terrainTmp,
    );
    vehicle.inRiver = terrainTmp.riverFactor > 0.52;
    vehicle.inMud =
      inMudProp || (!vehicle.inRiver && terrainTmp.mudFactor > 0.58);

    const surfaceMul = vehicle.isBoosting
      ? 1
      : vehicle.inRiver
        ? MAP_CONFIG.riverSlowFactor
        : vehicle.inMud
          ? MAP_CONFIG.mudSlowFactor
          : 1;
    const effectiveMaxSpeed = config.maxSpeed * speedMul * surfaceMul;

    vehicle.damageCooldown = Math.max(0, vehicle.damageCooldown - dt);
    vehicle.hitFlashTimer = Math.max(0, vehicle.hitFlashTimer - dt);
    vehicle.healFlashTimer = Math.max(0, vehicle.healFlashTimer - dt);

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

    const moveX = cmd?.moveX ?? 0;
    const moveZ = cmd?.moveZ ?? 0;
    const inputLen = Math.hypot(moveX, moveZ);
    const throttle = inputLen > 0.05 ? Math.min(inputLen, 1) : 0;

    const currentFwdX = -Math.sin(vehicle.heading);
    const currentFwdZ = -Math.cos(vehicle.heading);
    const currentFwdSpeed =
      vehicle.velocity.x * currentFwdX + vehicle.velocity.z * currentFwdZ;

    let angleDiff = 0;
    let turnUrgency = 0;
    if (throttle > 0) {
      const dx = moveX / inputLen;
      const dz = moveZ / inputLen;
      const targetHeading = Math.atan2(-dx, -dz);
      angleDiff = shortestAngleDiff(vehicle.heading, targetHeading);
      turnUrgency = clamp(Math.abs(angleDiff) / (Math.PI * 0.65), 0, 1);

      const baseTurnRate = clamp(
        Math.abs(currentFwdSpeed) / config.turnRadius,
        config.minTurnRate,
        config.maxTurnRate,
      );
      let turnRate = baseTurnRate * (1 + turnUrgency * 0.45);
      if (vehicle.isBoosting) {
        turnRate *= config.boostTurnMultiplier;
      }
      const smoothedTurnRate = Math.min(Math.abs(angleDiff) * 11, turnRate);
      const maxTurnStep = smoothedTurnRate * dt;
      vehicle.heading = normalizeAngle(
        vehicle.heading + clamp(angleDiff, -maxTurnStep, maxTurnStep),
      );

      const targetSteer = clamp(angleDiff / (Math.PI * 0.42), -1, 1);
      vehicle.steerAngle +=
        (targetSteer - vehicle.steerAngle) * Math.min(1, 14 * dt);
    } else {
      vehicle.steerAngle *= Math.exp(-11 * dt);
    }

    const fwdX = -Math.sin(vehicle.heading);
    const fwdZ = -Math.cos(vehicle.heading);
    const rightX = Math.cos(vehicle.heading);
    const rightZ = -Math.sin(vehicle.heading);

    let forwardSpeed = vehicle.velocity.x * fwdX + vehicle.velocity.z * fwdZ;
    let lateralSpeed = vehicle.velocity.x * rightX + vehicle.velocity.z * rightZ;

    if (vehicle.isBoosting) {
      const boostTarget = effectiveMaxSpeed * config.boostSpeedMultiplier;
      forwardSpeed = moveTowards(
        forwardSpeed,
        boostTarget,
        config.boostAcceleration * dt,
      );
    } else if (throttle > 0) {
      const turnSpeedFactor =
        1 - clamp((Math.abs(angleDiff) - Math.PI * 0.45) / (Math.PI * 0.55), 0, 1) * 0.22;
      const targetSpeed = effectiveMaxSpeed * throttle * turnSpeedFactor;
      const rate =
        targetSpeed >= forwardSpeed ? config.acceleration : config.deceleration;
      forwardSpeed = moveTowards(forwardSpeed, targetSpeed, rate * dt);
    } else {
      forwardSpeed = moveTowards(forwardSpeed, 0, config.deceleration * dt);
    }

    const effectiveGrip =
      config.lateralGrip + (config.driftGrip - config.lateralGrip) * turnUrgency;
    lateralSpeed *= Math.exp(-effectiveGrip * dt);
    if (Math.abs(lateralSpeed) < 0.01) {
      lateralSpeed = 0;
    }

    vehicle.velocity.x = fwdX * forwardSpeed + rightX * lateralSpeed;
    vehicle.velocity.z = fwdZ * forwardSpeed + rightZ * lateralSpeed;
    vehicle.speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.z);
    vehicle.position.x += vehicle.velocity.x * dt;
    vehicle.position.z += vehicle.velocity.z * dt;

    // Collect rare scattered terrain Health Buff pickups (+heal + permanent +maxHp)
    const pickups = state.chunkMap.activeHealthPickups;
    for (let pIdx = pickups.length - 1; pIdx >= 0; pIdx -= 1) {
      const pickup = pickups[pIdx];
      if (pickup.collected) continue;
      const pdx = vehicle.position.x - pickup.x;
      const pdz = vehicle.position.z - pickup.z;
      const pickR = vehicle.collisionRadius + HEALTH_PICKUP_CONFIG.pickupRadius;
      if (pdx * pdx + pdz * pdz <= pickR * pickR) {
        pickup.collected = true;
        state.chunkMap.collectedPickupIds.add(pickup.id);
        vehicle.bonusMaxHp += HEALTH_PICKUP_CONFIG.maxHpBonus;
        vehicle.maxHp += HEALTH_PICKUP_CONFIG.maxHpBonus;
        vehicle.hp = Math.min(
          vehicle.maxHp,
          vehicle.hp +
            HEALTH_PICKUP_CONFIG.healAmount +
            HEALTH_PICKUP_CONFIG.maxHpBonus,
        );
        vehicle.healFlashTimer = 0.65;
        emitVfx(state, 'heal', pickup.x, 0.9, pickup.z, 1.3);
      }
    }

    // Slide cleanly around solid forest obstacles (trees, boulders, grave fences)
    forEachPropInArea(
      state.chunkMap,
      vehicle.position.x,
      vehicle.position.z,
      vehicle.collisionRadius,
      (prop) => {
        if (!prop.isSolid) return;
        const dx = vehicle.position.x - prop.x;
        const dz = vehicle.position.z - prop.z;
        const minDist = vehicle.collisionRadius + prop.radius;
        const dSq = dx * dx + dz * dz;
        if (dSq >= minDist * minDist) return;

        const d = dSq > 0.0001 ? Math.sqrt(dSq) : 0;
        const nx = d > 0 ? dx / d : 1;
        const nz = d > 0 ? dz / d : 0;
        vehicle.position.x = prop.x + nx * minDist;
        vehicle.position.z = prop.z + nz * minDist;

        const vn = vehicle.velocity.x * nx + vehicle.velocity.z * nz;
        if (vn < 0) {
          vehicle.velocity.x -= vn * nx * 1.08;
          vehicle.velocity.z -= vn * nz * 1.08;
          vehicle.speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.z);
          if (Math.abs(vn) > 6) {
            state.screenShake = Math.max(state.screenShake, 0.14);
            emitVfx(
              state,
              'ram',
              prop.x + nx * prop.radius,
              0.8,
              prop.z + nz * prop.radius,
              0.7,
            );
          }
        }
      },
    );

    vehicle.muzzleFlashTimer = Math.max(0, vehicle.muzzleFlashTimer - dt);
    vehicle.fireCooldown = Math.max(0, vehicle.fireCooldown - dt);
    vehicle.autoMode = cmd?.autoMode ?? vehicle.autoMode;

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
        weapon.damage *
        pStats.damageMul[lvlIdx] *
        (vehicle.autoMode ? 1 : weapon.manualDamageBonus);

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
        vehicle.weaponLevel >= MAX_ITEM_LEVEL,
      );

      vehicle.ammo -= 1;
      vehicle.fireCooldown = 1 / (weapon.fireRate * pStats.fireRateMul[lvlIdx]);
      vehicle.muzzleFlashTimer = 0.045;

      if (vehicle.ammo <= 0) {
        vehicle.reloadRemaining = weapon.reloadDuration;
      }
    }

    // Extra automated cab roof turret (e.g. Truk) — fires independently without draining main ammo
    vehicle.auxTurretFlashTimer = Math.max(0, vehicle.auxTurretFlashTimer - dt);
    vehicle.auxTurretCooldown = Math.max(0, vehicle.auxTurretCooldown - dt);
    if (config.hasAuxRoofTurret) {
      const auxRangeSq = config.auxTurretRange * config.auxTurretRange;
      let bestDistSq = auxRangeSq;
      let auxDirX = fwdX;
      let auxDirZ = fwdZ;
      let hasAuxTarget = false;
      const mountX = vehicle.position.x + fwdX * (vehicle.length * 0.25);
      const mountZ = vehicle.position.z + fwdZ * (vehicle.length * 0.25);

      for (let e = 0; e < state.enemies.length; e += 1) {
        const enemy = state.enemies[e];
        if (!enemy.active) continue;
        const ex = enemy.position.x - mountX;
        const ez = enemy.position.z - mountZ;
        const dSq = ex * ex + ez * ez;
        if (dSq <= bestDistSq && dSq > 0.0001) {
          bestDistSq = dSq;
          const inv = 1 / Math.sqrt(dSq);
          auxDirX = ex * inv;
          auxDirZ = ez * inv;
          hasAuxTarget = true;
        }
      }

      if (hasAuxTarget) {
        const targetAng = Math.atan2(-auxDirX, -auxDirZ);
        const diff = shortestAngleDiff(vehicle.auxTurretAngle, targetAng);
        vehicle.auxTurretAngle = normalizeAngle(
          vehicle.auxTurretAngle + clamp(diff, -10 * dt, 10 * dt),
        );
        if (vehicle.auxTurretCooldown <= 0) {
          spawnBullet(
            state.bullets,
            vehicle.id,
            mountX + auxDirX * 1.15,
            mountZ + auxDirZ * 1.15,
            auxDirX,
            auxDirZ,
            Math.atan2(-auxDirX, -auxDirZ),
            weapon.bulletSpeed * 0.96,
            weapon.bulletRadius * 0.92,
            config.auxTurretDamage * pStats.damageMul[lvlIdx],
            config.auxTurretRange + 2,
            vehicle.weaponLevel >= MAX_ITEM_LEVEL,
          );
          vehicle.auxTurretCooldown =
            config.auxTurretCooldown / pStats.fireRateMul[lvlIdx];
          vehicle.auxTurretFlashTimer = 0.055;
        }
      } else {
        const diff = shortestAngleDiff(vehicle.auxTurretAngle, vehicle.heading);
        vehicle.auxTurretAngle = normalizeAngle(
          vehicle.auxTurretAngle + clamp(diff, -5 * dt, 5 * dt),
        );
      }
    }
  }

  // Pairwise vehicle-to-vehicle circle separation (zero cost in solo, keeps mabar convoys solid)
  if (state.vehicles.length > 1) {
    for (let i = 0; i < state.vehicles.length; i += 1) {
      const vA = state.vehicles[i];
      if (vA.destroyed) continue;
      for (let j = i + 1; j < state.vehicles.length; j += 1) {
        const vB = state.vehicles[j];
        if (vB.destroyed) continue;
        const dx = vB.position.x - vA.position.x;
        const dz = vB.position.z - vA.position.z;
        const minDist = vA.collisionRadius + vB.collisionRadius;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0;
        const nx = dist > 0 ? dx / dist : 1;
        const nz = dist > 0 ? dz / dist : 0;
        const halfOverlap = (minDist - dist) * 0.5;
        vA.position.x -= nx * halfOverlap;
        vA.position.z -= nz * halfOverlap;
        vB.position.x += nx * halfOverlap;
        vB.position.z += nz * halfOverlap;

        const rvx = vB.velocity.x - vA.velocity.x;
        const rvz = vB.velocity.z - vA.velocity.z;
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const impulse = -vn * 0.65;
          vA.velocity.x -= nx * impulse;
          vA.velocity.z -= nz * impulse;
          vB.velocity.x += nx * impulse;
          vB.velocity.z += nz * impulse;
          vA.speed = Math.hypot(vA.velocity.x, vA.velocity.z);
          vB.speed = Math.hypot(vB.velocity.x, vB.velocity.z);
        }
      }
    }
  }

  stepBullets(state, dt);
  stepEnemiesAndCollisions(state, dt);

  let anyAlive = false;
  for (let i = 0; i < state.vehicles.length; i += 1) {
    if (!state.vehicles[i].destroyed) {
      anyAlive = true;
      break;
    }
  }
  if (!anyAlive) {
    state.isPausedForLevelUp = false;
    state.pendingLevelUps = 0;
    state.levelUpChoices = [];
    state.phase = 'defeat';
  } else if (!state.isEndless && state.elapsedTime >= state.targetDurationSec) {
    state.isPausedForLevelUp = false;
    state.pendingLevelUps = 0;
    state.levelUpChoices = [];
    state.phase = 'victory';
  }
}
