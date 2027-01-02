import {
  EVOLUTIONS,
  EVOLUTION_ORDER,
  type EvolutionId,
} from '../data/evolutions';
import {
  COOP_CONFIG,
  DEFAULT_DIFFICULTY,
  DEFAULT_DURATION_MINUTES,
  DIFFICULTIES,
  getCoopScaling,
  getDurationXpMul,
  type DifficultyId,
  type GamePhase,
} from '../data/gameConfig';
import {
  HEALTH_PICKUP_CONFIG,
  MAP_CONFIG,
  POI_CONFIGS,
  POI_SPAWN_CONFIG,
} from '../data/map';
import {
  BOSS_PROGRESSION_ORDER,
  BOSS_SCHEDULE_FRACTIONS,
  ELITE_CONFIG,
  ELITE_TRAIT_ORDER,
  ENEMY_POOL_SIZE,
  ENEMY_PROJECTILE_POOL_SIZE,
  MONSTERS,
  REGULAR_MONSTER_IDS,
  SPAWN_CONFIG,
  TELEGRAPH_POOL_SIZE,
  VFX_EVENT_POOL_SIZE,
  WAVE1_CONFIG,
  type EliteTraitId,
  type MonsterTypeId,
} from '../data/monsters';
import {
  AUTO_WEAPON_ORDER,
  EVOLUTION_UNLOCK_LEVEL,
  HAZARD_POOL_SIZE,
  INITIAL_REROLLS,
  LIGHTNING_POOL_SIZE,
  MAX_PASSIVE_LEVEL,
  MAX_PASSIVE_MODULES,
  MAX_WEAPON_LEVEL,
  MINE_POOL_SIZE,
  PASSIVE_MODULE_ORDER,
  PASSIVE_STATS,
  PRIMARY_LEVEL_STATS,
  SHOCKWAVE_POOL_SIZE,
  TREE_BREAK_LEVEL,
  UPGRADE_CATALOG,
  XP_ORB_POOL_SIZE,
  findUpgradeEntry,
  getMaxUpgradeLevel,
  getXpToNextLevel,
  type AutoWeaponId,
  type PassiveModuleId,
  type UpgradeId,
} from '../data/upgrades';
import { DEFAULT_VEHICLE, VEHICLES, type VehicleTypeId } from '../data/vehicles';
import {
  BULLET_POOL_SIZE,
  DEFAULT_PRIMARY_WEAPON,
  PRIMARY_WEAPONS,
  type PrimaryWeaponId,
} from '../data/weapons';
import {
  applyAoEExplosion,
  clearAllHazards,
  clearAllLightning,
  clearAllMines,
  clearAllShockwaves,
  createHazardPool,
  createLightningPool,
  createMinePool,
  createOrbitTorchPositions,
  createShockwavePool,
  spawnShockwave,
  stepAutoWeapons,
  triggerLightningStormBurst,
} from './autoWeapons';
import { createBulletPool, spawnBullet, stepBullets } from './bulletPool';
import {
  createChunkMap,
  forEachPropInArea,
  resetChunkMap,
  syncActiveChunks,
  type MapPropInstance,
} from './chunkMap';
import {
  applyDamageToEnemy,
  clearAllEnemies,
  createEnemyPool,
  spawnEnemy,
} from './enemyPool';
import { SpatialGrid } from './spatialGrid';
import { sampleTerrain, type TerrainSample } from './terrain';
import type {
  EnemyProjectileState,
  EnemyState,
  GroundTelegraph,
  PlayerLevelUpState,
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
      isMeteor: false,
      damage: 0,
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
  isMeteor = false,
  damage = 0,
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
      t.isMeteor = isMeteor;
      t.damage = damage;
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

function pickScheduledMonsterType(state: SimulationState): MonsterTypeId {
  const refMin = state.isEndless
    ? (state.elapsedTime / 60) * 1.6
    : (state.elapsedTime / Math.max(60, state.targetDurationSec)) * 20;

  let totalWeight = 0;
  for (let i = 0; i < REGULAR_MONSTER_IDS.length; i += 1) {
    const id = REGULAR_MONSTER_IDS[i];
    const cfg = MONSTERS[id];
    if (cfg.unlockMinute <= refMin) {
      // Gently boost newly unlocked monsters so later waves feel distinct
      const recency = refMin - cfg.unlockMinute <= 4 ? 1.35 : 1.0;
      totalWeight += cfg.spawnWeight * recency;
    }
  }
  if (totalWeight <= 0) return 'tuyul';

  let roll = nextRandom(state) * totalWeight;
  for (let i = 0; i < REGULAR_MONSTER_IDS.length; i += 1) {
    const id = REGULAR_MONSTER_IDS[i];
    const cfg = MONSTERS[id];
    if (cfg.unlockMinute <= refMin) {
      const recency = refMin - cfg.unlockMinute <= 4 ? 1.35 : 1.0;
      roll -= cfg.spawnWeight * recency;
      if (roll <= 0) {
        return id;
      }
    }
  }
  return 'tuyul';
}

function pickRandomEliteTrait(state: SimulationState): Exclude<EliteTraitId, 'none'> {
  const idx = Math.floor(nextRandom(state) * ELITE_TRAIT_ORDER.length);
  return ELITE_TRAIT_ORDER[clamp(idx, 0, ELITE_TRAIT_ORDER.length - 1)];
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

function createZeroAutoWeaponLevels(): Record<AutoWeaponId, number> {
  return {
    side_saw: 0,
    roof_turret: 0,
    rear_mine: 0,
    tesla_coil: 0,
    lamp_drone: 0,
    flame_exhaust: 0,
    orbit_torch: 0,
    kentongan: 0,
    net_launcher: 0,
    molotov: 0,
    sonic_horn: 0,
    chain_whip: 0,
    bambu_runcing: 0,
    salt_ring: 0,
  };
}

function createZeroPassiveLevels(): Record<PassiveModuleId, number> {
  return {
    armor_plate: 0,
    spike_bumper: 0,
    energy_shield: 0,
    field_repair: 0,
    armored_glass: 0,
    electric_fence: 0,
    guardian_amulet: 0,
    turbo_engine: 0,
    mud_tires: 0,
    nitro: 0,
    radiator: 0,
    suspension: 0,
    magnet: 0,
    extended_mag: 0,
    quick_loader: 0,
    heavy_battery: 0,
    scope: 0,
    lucky_charm: 0,
  };
}

function createZeroEvolutions(): Record<EvolutionId, boolean> {
  return {
    penggiling: false,
    jalur_neraka: false,
    kubah_petir: false,
    turret_kembar: false,
    pusaran_ranjau: false,
    cincin_api: false,
    gema_desa: false,
    jala_setrum: false,
    moncong_badak: false,
    petasan_renteng: false,
    tombak_rantai: false,
    air_tujuh_sumur: false,
  };
}

function computeVehicleMaxAmmo(v: Readonly<VehicleState>): number {
  const wCfg = PRIMARY_WEAPONS[v.weaponId];
  const baseBonus =
    PRIMARY_LEVEL_STATS[v.weaponId].magazineBonus[
      Math.max(0, Math.min(v.weaponLevel - 1, MAX_WEAPON_LEVEL - 1))
    ];
  const extLvl = v.passiveLevels.extended_mag;
  const mul =
    extLvl > 0 ? 1 + PASSIVE_STATS.extended_mag.ammoBonusRatio[extLvl - 1] : 1;
  return Math.max(1, Math.round((wCfg.magazineSize + baseBonus) * mul));
}

function applyVehicleDamage(
  state: SimulationState,
  v: VehicleState,
  rawDamage: number,
  isProjectile: boolean,
): void {
  if (v.destroyed || v.invulnTimer > 0 || v.disconnected) {
    return;
  }

  // Energy Shield absorbs 1 full hit (+ Kubah Petir storm burst on shield break!)
  if (v.passiveLevels.energy_shield > 0 && v.shieldReady) {
    v.shieldReady = false;
    v.shieldCooldown = v.shieldMaxCooldown;
    v.hitFlashTimer = 0.14;
    spawnShockwave(state, 'shield_break', v.position.x, v.position.z, 5.2, 0.38, 0x38bdf8);
    if (v.evolutions.kubah_petir) {
      triggerLightningStormBurst(
        state,
        v.position.x,
        v.position.z,
        10,
        46,
        5,
        killEnemy,
        (st, x, z, lvl, hop) => {
          emitVfx(st, 'lightning', x, 1.0, z, lvl);
          if (hop === 0) st.screenShake = Math.max(st.screenShake, 0.24);
        },
      );
    }
    return;
  }

  const armorLvl = v.passiveLevels.armor_plate;
  const dmgReduction =
    armorLvl > 0 ? PASSIVE_STATS.armor_plate.damageReduction[armorLvl - 1] : 0;
  const glassLvl = v.passiveLevels.armored_glass;
  const projReduction =
    isProjectile && glassLvl > 0
      ? PASSIVE_STATS.armored_glass.projectileReduction[glassLvl - 1]
      : 0;
  const taken = Math.max(1, rawDamage * (1 - dmgReduction) * (1 - projReduction));
  v.hp = Math.max(0, v.hp - taken);
  v.hitFlashTimer = 0.18;

  if (v.hp <= 0) {
    const amuletLvl = v.passiveLevels.guardian_amulet;
    if (amuletLvl > 0 && v.revivesUsed < 1) {
      v.revivesUsed += 1;
      v.hp = Math.max(
        1,
        Math.round(v.maxHp * PASSIVE_STATS.guardian_amulet.reviveHpRatio[amuletLvl - 1]),
      );
      v.invulnTimer = PASSIVE_STATS.guardian_amulet.invulnSec[amuletLvl - 1];
      v.healFlashTimer = 0.8;
      spawnShockwave(state, 'revive', v.position.x, v.position.z, 9.5, 0.55, 0xfbbf24);
      emitVfx(state, 'revive', v.position.x, 1.0, v.position.z, 1.8);
      state.screenShake = Math.max(state.screenShake, 0.35);
      // Knock nearby enemies back on revive
      const enemies = state.enemies;
      const qCount = state.spatialGrid.query(v.position.x, v.position.z, 9.5);
      for (let q = 0; q < qCount; q += 1) {
        const e = enemies[state.spatialGrid.queryResult[q]];
        if (!e.active) continue;
        const dx = e.position.x - v.position.x;
        const dz = e.position.z - v.position.z;
        const inv = 1 / (Math.hypot(dx, dz) || 1);
        e.knockbackVx += dx * inv * 18;
        e.knockbackVz += dz * inv * 18;
      }
      return;
    }

    v.destroyed = true;
    v.reviveProgress = 0;
    v.beingRevived = false;
    v.isBoosting = false;
    v.boostRemaining = 0;
    v.velocity.x = 0;
    v.velocity.z = 0;
    v.speed = 0;
    v.muzzleFlashTimer = 0;
    v.auxTurretFlashTimer = 0;
    if (state.vehicles.length > 1) {
      state.poiBannerText = `${(v.displayName ?? 'REKAN').toUpperCase()} HANCUR! DEKATI 3 DTK UNTUK REVIVE`;
      state.poiBannerTimer = 3.6;
      state.poiBannerKind = 'supply_crate';
    }
  }
}

function getCurrentUpgradeLevel(vehicle: VehicleState, id: UpgradeId): number {
  if (id === vehicle.weaponId) {
    return vehicle.weaponLevel;
  }
  if (id in vehicle.autoWeaponLevels) {
    return vehicle.autoWeaponLevels[id as AutoWeaponId];
  }
  if (id in vehicle.passiveLevels) {
    return vehicle.passiveLevels[id as PassiveModuleId];
  }
  return 0;
}

function countOwnedAutoWeapons(vehicle: VehicleState): number {
  let count = 0;
  for (let i = 0; i < AUTO_WEAPON_ORDER.length; i += 1) {
    if (vehicle.autoWeaponLevels[AUTO_WEAPON_ORDER[i]] > 0) count += 1;
  }
  return count;
}

function countOwnedPassives(vehicle: VehicleState): number {
  let count = 0;
  for (let i = 0; i < PASSIVE_MODULE_ORDER.length; i += 1) {
    if (vehicle.passiveLevels[PASSIVE_MODULE_ORDER[i]] > 0) count += 1;
  }
  return count;
}

export function getEligibleEvolutions(vehicle: Readonly<VehicleState>): EvolutionId[] {
  const ready: EvolutionId[] = [];
  for (let i = 0; i < EVOLUTION_ORDER.length; i += 1) {
    const evoId = EVOLUTION_ORDER[i];
    if (vehicle.evolutions[evoId]) continue;
    const evo = EVOLUTIONS[evoId];
    const weaponLvl =
      evo.weaponKind === 'primary'
        ? vehicle.weaponId === evo.weaponId
          ? vehicle.weaponLevel
          : 0
        : vehicle.autoWeaponLevels[evo.weaponId as AutoWeaponId];
    const passiveLvl = vehicle.passiveLevels[evo.passiveId];
    if (weaponLvl >= EVOLUTION_UNLOCK_LEVEL && passiveLvl >= 1) {
      ready.push(evoId);
    }
  }
  return ready;
}

function buildLevelUpChoicesForVehicle(
  state: SimulationState,
  vehicle: VehicleState,
  avoidIds: readonly UpgradeId[],
  consumeRareBoost: boolean,
): UpgradeChoice[] {
  // Prioritize eligible Pusaka Evolutions (guaranteed slot when available!)
  const evoChoices: UpgradeChoice[] = getEligibleEvolutions(vehicle).map((evoId) => {
    const evo = EVOLUTIONS[evoId];
    return {
      id: evo.id,
      category: 'evolution',
      rarity: 'pusaka',
      name: evo.name,
      currentLevel: 0,
      nextLevel: 1,
      description: evo.description,
      comboLabel: evo.comboLabel,
    };
  });

  const ownedAuto = countOwnedAutoWeapons(vehicle);
  const ownedPassives = countOwnedPassives(vehicle);
  const maxAuto = VEHICLES[vehicle.typeId].maxAutoWeapons;
  const luckyLvl = vehicle.passiveLevels.lucky_charm;
  const rareBoostMul = state.nextLevelUpRareBoost
    ? POI_SPAWN_CONFIG.altarRareWeightMul
    : 1;
  if (consumeRareBoost) {
    state.nextLevelUpRareBoost = false;
  }
  const rareWeight =
    (1 + (luckyLvl > 0 ? PASSIVE_STATS.lucky_charm.rareWeightBonus[luckyLvl - 1] : 0)) *
    rareBoostMul;

  const eligible: UpgradeChoice[] = [];
  for (let i = 0; i < UPGRADE_CATALOG.length; i += 1) {
    const entry = UPGRADE_CATALOG[i];
    if (entry.category === 'primary' && entry.id !== vehicle.weaponId) {
      continue;
    }
    const curLvl = getCurrentUpgradeLevel(vehicle, entry.id);
    if (curLvl >= getMaxUpgradeLevel(entry.category)) {
      continue;
    }
    if (entry.category === 'auto' && curLvl === 0 && ownedAuto >= maxAuto) {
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
      rarity: entry.rarity,
      name: entry.name,
      currentLevel: curLvl,
      nextLevel: nextLvl,
      description:
        entry.levelDescriptions[
          Math.min(nextLvl - 1, entry.levelDescriptions.length - 1)
        ] ?? '',
    });
  }

  const result: UpgradeChoice[] = [];
  for (let i = 0; i < evoChoices.length && result.length < 3; i += 1) {
    result.push(evoChoices[i]);
  }

  const preferred = eligible.filter((c) => !avoidIds.includes(c.id));
  const pool = (preferred.length >= 3 - result.length ? preferred : eligible).slice();

  // Weighted random pick favoring 'langka' items with Lucky Charm
  while (result.length < 3 && pool.length > 0) {
    let totalW = 0;
    for (let i = 0; i < pool.length; i += 1) {
      totalW += pool[i].rarity === 'langka' ? rareWeight : 1;
    }
    let roll = nextRandom(state) * totalW;
    let pickIdx = 0;
    for (let i = 0; i < pool.length; i += 1) {
      roll -= pool[i].rarity === 'langka' ? rareWeight : 1;
      if (roll <= 0) {
        pickIdx = i;
        break;
      }
    }
    result.push(pool[pickIdx]);
    pool.splice(pickIdx, 1);
  }

  return result;
}

function applyUpgradeChoiceToVehicle(
  state: SimulationState,
  v: VehicleState,
  choice: UpgradeChoice,
): void {
  const vCfg = VEHICLES[v.typeId];
  if (choice.category === 'evolution') {
    const evoId = choice.id as EvolutionId;
    v.evolutions[evoId] = true;
    emitVfx(state, 'revive', v.position.x, 1.1, v.position.z, 1.5);
    spawnShockwave(state, 'revive', v.position.x, v.position.z, 7.5, 0.45, 0xf5be3b);
  } else if (choice.category === 'primary') {
    v.weaponLevel = Math.min(MAX_WEAPON_LEVEL, v.weaponLevel + 1);
    const nextMax = computeVehicleMaxAmmo(v);
    const diff = nextMax - v.maxAmmo;
    v.maxAmmo = nextMax;
    if (diff > 0) {
      v.ammo = Math.min(v.maxAmmo, v.ammo + diff);
    }
  } else if (choice.category === 'auto') {
    const id = choice.id as AutoWeaponId;
    v.autoWeaponLevels[id] = Math.min(MAX_WEAPON_LEVEL, v.autoWeaponLevels[id] + 1);
  } else if (choice.category === 'passive') {
    const id = choice.id as PassiveModuleId;
    v.passiveLevels[id] = Math.min(MAX_PASSIVE_LEVEL, v.passiveLevels[id] + 1);
    if (id === 'armor_plate') {
      const hpBonus =
        PASSIVE_STATS.armor_plate.maxHpBonus[v.passiveLevels.armor_plate - 1];
      const nextMaxHp = vCfg.maxHp + v.bonusMaxHp + hpBonus;
      const gained = nextMaxHp - v.maxHp;
      v.maxHp = nextMaxHp;
      if (gained > 0 && !v.destroyed) {
        v.hp = Math.min(v.maxHp, v.hp + gained);
      }
    } else if (id === 'energy_shield') {
      v.shieldMaxCooldown =
        PASSIVE_STATS.energy_shield.cooldown[v.passiveLevels.energy_shield - 1];
      v.shieldReady = true;
      v.shieldCooldown = 0;
    } else if (id === 'extended_mag') {
      const nextMax = computeVehicleMaxAmmo(v);
      const diff = nextMax - v.maxAmmo;
      v.maxAmmo = nextMax;
      if (diff > 0) {
        v.ammo = Math.min(v.maxAmmo, v.ammo + diff);
      }
    }
  }
}

function allConvoyPlayersPicked(state: SimulationState): boolean {
  for (let i = 0; i < state.vehicles.length; i += 1) {
    const plu = state.playerLevelUps[state.vehicles[i].id];
    if (plu && !plu.picked) {
      return false;
    }
  }
  return true;
}

function finishCurrentLevelUp(state: SimulationState): void {
  state.pendingLevelUps = Math.max(0, state.pendingLevelUps - 1);
  if (state.pendingLevelUps > 0) {
    openNextLevelUp(state);
  } else {
    state.isPausedForLevelUp = false;
    state.levelUpTimer = 0;
    state.playerLevelUps = {};
    state.levelUpChoices = [];
  }
}

function openNextLevelUp(
  state: SimulationState,
  avoidIds: readonly UpgradeId[] = [],
): void {
  if (state.vehicles.length > 1) {
    const map: Record<string, PlayerLevelUpState> = {};
    let anyOpen = false;
    let fallbackChoices: UpgradeChoice[] = [];
    for (let i = 0; i < state.vehicles.length; i += 1) {
      const v = state.vehicles[i];
      const choices = buildLevelUpChoicesForVehicle(state, v, avoidIds, false);
      const isDropped = v.disconnected && choices.length > 0;
      if (isDropped) {
        let pickIdx = 0;
        for (let c = 0; c < choices.length; c += 1) {
          if (choices[c].category === 'evolution') {
            pickIdx = c;
            break;
          }
        }
        applyUpgradeChoiceToVehicle(state, v, choices[pickIdx]);
      }
      const picked = choices.length === 0 || isDropped;
      map[v.id] = {
        vehicleId: v.id,
        choices,
        rerollsRemaining: v.rerollsRemaining,
        picked,
      };
      if (!picked) {
        anyOpen = true;
        if (fallbackChoices.length === 0) {
          fallbackChoices = choices;
        }
      }
    }
    state.nextLevelUpRareBoost = false;
    if (!anyOpen) {
      state.pendingLevelUps = 0;
      state.isPausedForLevelUp = false;
      state.levelUpTimer = 0;
      state.playerLevelUps = {};
      state.levelUpChoices = [];
      return;
    }
    state.playerLevelUps = map;
    state.levelUpChoices = fallbackChoices;
    state.levelUpTimer = COOP_CONFIG.upgradeTimeoutSec;
    state.isPausedForLevelUp = true;
    return;
  }

  const solo = state.vehicles[0];
  if (!solo) {
    state.pendingLevelUps = 0;
    state.isPausedForLevelUp = false;
    state.levelUpChoices = [];
    return;
  }
  const choices = buildLevelUpChoicesForVehicle(state, solo, avoidIds, true);
  if (choices.length === 0) {
    state.pendingLevelUps = 0;
    state.isPausedForLevelUp = false;
    state.levelUpChoices = [];
    return;
  }
  state.levelUpTimer = 0;
  state.playerLevelUps = {};
  state.levelUpChoices = choices;
  state.isPausedForLevelUp = true;
}

export function grantXp(state: SimulationState, amount: number): void {
  if (amount <= 0) {
    return;
  }
  const primary = state.vehicles[0];
  const luckyLvl = primary?.passiveLevels.lucky_charm ?? 0;
  const xpMul =
    luckyLvl > 0 ? 1 + PASSIVE_STATS.lucky_charm.xpBonus[luckyLvl - 1] : 1;
  state.xp += Math.max(1, Math.round(amount * xpMul));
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

export function chooseLevelUpUpgradeForVehicle(
  state: SimulationState,
  vehicleId: string,
  choiceIndex: number,
): boolean {
  if (!state.isPausedForLevelUp) {
    return false;
  }
  if (state.vehicles.length <= 1) {
    return chooseLevelUpUpgrade(state, choiceIndex);
  }
  const plu = state.playerLevelUps[vehicleId];
  if (!plu || plu.picked) {
    return false;
  }
  const choice = plu.choices[choiceIndex];
  if (!choice) {
    return false;
  }
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) {
    return false;
  }
  applyUpgradeChoiceToVehicle(state, vehicle, choice);
  plu.picked = true;
  if (allConvoyPlayersPicked(state)) {
    finishCurrentLevelUp(state);
  }
  return true;
}

export function rerollLevelUpChoicesForVehicle(
  state: SimulationState,
  vehicleId: string,
): boolean {
  if (!state.isPausedForLevelUp) {
    return false;
  }
  if (state.vehicles.length <= 1) {
    return rerollLevelUpChoices(state);
  }
  const plu = state.playerLevelUps[vehicleId];
  if (!plu || plu.picked || plu.rerollsRemaining <= 0) {
    return false;
  }
  const vehicle = state.vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) {
    return false;
  }
  const prevIds = plu.choices.map((c) => c.id);
  vehicle.rerollsRemaining = Math.max(0, vehicle.rerollsRemaining - 1);
  plu.rerollsRemaining = vehicle.rerollsRemaining;
  plu.choices = buildLevelUpChoicesForVehicle(state, vehicle, prevIds, false);
  return true;
}

export function removeVehicleFromLevelUp(
  state: SimulationState,
  vehicleId: string,
): void {
  if (!state.isPausedForLevelUp || !(vehicleId in state.playerLevelUps)) {
    return;
  }
  delete state.playerLevelUps[vehicleId];
  if (state.vehicles.length === 0) {
    state.isPausedForLevelUp = false;
    state.levelUpTimer = 0;
    state.playerLevelUps = {};
    state.levelUpChoices = [];
    return;
  }
  if (allConvoyPlayersPicked(state)) {
    finishCurrentLevelUp(state);
  }
}

export function setVehicleDisconnected(
  state: SimulationState,
  vehicleId: string,
  disconnected: boolean,
  graceSec: number = COOP_CONFIG.reconnectGraceSec,
): boolean {
  const v = state.vehicles.find((veh) => veh.id === vehicleId);
  if (!v) {
    return false;
  }
  if (disconnected) {
    v.disconnected = true;
    v.disconnectTimer = graceSec;
    v.autoMode = true;
    state.poiBannerText = `${(v.displayName ?? 'REKAN').toUpperCase()} TERPUTUS — AUTO-PILOT ${Math.ceil(graceSec)} DTK`;
    state.poiBannerTimer = 3.2;
    state.poiBannerKind = 'supply_crate';
    if (state.isPausedForLevelUp) {
      const plu = state.playerLevelUps[v.id];
      if (plu && !plu.picked && plu.choices.length > 0) {
        let pickIdx = 0;
        for (let c = 0; c < plu.choices.length; c += 1) {
          if (plu.choices[c].category === 'evolution') {
            pickIdx = c;
            break;
          }
        }
        chooseLevelUpUpgradeForVehicle(state, v.id, pickIdx);
      }
    }
  } else {
    v.disconnected = false;
    v.disconnectTimer = 0;
    v.invulnTimer = Math.max(v.invulnTimer, 2.0);
    state.poiBannerText = `${(v.displayName ?? 'REKAN').toUpperCase()} KEMBALI BERGABUNG!`;
    state.poiBannerTimer = 2.6;
    state.poiBannerKind = 'pos_ronda';
  }
  return true;
}

const autopilotCmd: VehicleCommand = {
  vehicleId: '',
  moveX: 0,
  moveZ: 0,
  aimX: 0,
  aimZ: -1,
  firing: true,
  boost: false,
  reload: false,
  autoMode: true,
};

function computeAutopilotCommand(
  state: SimulationState,
  v: VehicleState,
  out: VehicleCommand,
): VehicleCommand {
  let mx = 0;
  let mz = 0;

  // Follow nearest living connected teammate if too far away
  let nearestAlly: VehicleState | null = null;
  let bestAllyDistSq = Infinity;
  for (let i = 0; i < state.vehicles.length; i += 1) {
    const ally = state.vehicles[i];
    if (ally.id === v.id || ally.destroyed || ally.disconnected) continue;
    const dx = ally.position.x - v.position.x;
    const dz = ally.position.z - v.position.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestAllyDistSq) {
      bestAllyDistSq = dSq;
      nearestAlly = ally;
    }
  }
  if (nearestAlly && bestAllyDistSq > 6.5 * 6.5) {
    const inv = 1 / Math.sqrt(bestAllyDistSq);
    mx += (nearestAlly.position.x - v.position.x) * inv;
    mz += (nearestAlly.position.z - v.position.z) * inv;
  }

  // Gently weave away from close enemies
  const enemies = state.enemies;
  const qCount = state.spatialGrid.query(v.position.x, v.position.z, 7.5);
  for (let q = 0; q < qCount; q += 1) {
    const e = enemies[state.spatialGrid.queryResult[q]];
    if (!e.active) continue;
    const dx = v.position.x - e.position.x;
    const dz = v.position.z - e.position.z;
    const dSq = dx * dx + dz * dz;
    if (dSq > 0.01 && dSq < 7.5 * 7.5) {
      const d = Math.sqrt(dSq);
      const w = (1 - d / 7.5) * 0.7;
      mx += (dx / d) * w;
      mz += (dz / d) * w;
    }
  }

  // Repel from nearby solid obstacles
  forEachPropInArea(state.chunkMap, v.position.x, v.position.z, 3.5, (prop) => {
    if (!prop.isSolid || prop.destroyed) return;
    const dx = v.position.x - prop.x;
    const dz = v.position.z - prop.z;
    const dSq = dx * dx + dz * dz;
    if (dSq > 0.01 && dSq < 3.5 * 3.5) {
      const d = Math.sqrt(dSq);
      const w = (1 - d / 3.5) * 1.1;
      mx += (dx / d) * w;
      mz += (dz / d) * w;
    }
  });

  const mag = Math.hypot(mx, mz);
  if (mag > 1) {
    mx /= mag;
    mz /= mag;
  } else if (mag < 0.15) {
    // Gentle forward patrol loop when already near teammates and clear of danger
    mx = -Math.sin(v.heading + 0.35) * 0.55;
    mz = -Math.cos(v.heading + 0.35) * 0.55;
  }

  out.vehicleId = v.id;
  out.moveX = mx;
  out.moveZ = mz;
  out.aimX = v.aimDir.x;
  out.aimZ = v.aimDir.z;
  out.firing = true;
  out.boost = false;
  out.reload = v.ammo <= 0;
  out.autoMode = true;
  return out;
}

export function stepLevelUpTimeout(
  state: SimulationState,
  dt: number,
): boolean {
  if (
    !state.isPausedForLevelUp ||
    state.vehicles.length <= 1 ||
    state.levelUpTimer <= 0
  ) {
    return false;
  }
  state.levelUpTimer = Math.max(0, state.levelUpTimer - dt);
  if (state.levelUpTimer > 0) {
    return false;
  }

  // Auto-pick for every player who hasn't chosen yet (prioritizing Pusaka evolution!)
  for (let i = 0; i < state.vehicles.length; i += 1) {
    const v = state.vehicles[i];
    const plu = state.playerLevelUps[v.id];
    if (!plu || plu.picked || plu.choices.length === 0) {
      continue;
    }
    let pickIdx = 0;
    for (let c = 0; c < plu.choices.length; c += 1) {
      if (plu.choices[c].category === 'evolution') {
        pickIdx = c;
        break;
      }
    }
    applyUpgradeChoiceToVehicle(state, v, plu.choices[pickIdx]);
    plu.picked = true;
  }
  finishCurrentLevelUp(state);
  return true;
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
    applyUpgradeChoiceToVehicle(state, state.vehicles[i], choice);
  }

  finishCurrentLevelUp(state);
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
  for (let i = 0; i < EVOLUTION_ORDER.length; i += 1) {
    const evoId = EVOLUTION_ORDER[i];
    if (vehicle.evolutions[evoId]) {
      badges.push(`★ ${EVOLUTIONS[evoId].shortLabel}`);
    }
  }
  const primaryEntry = findUpgradeEntry(vehicle.weaponId);
  if (primaryEntry) {
    badges.push(`${primaryEntry.shortLabel} Lv.${vehicle.weaponLevel}`);
  }
  for (let i = 0; i < AUTO_WEAPON_ORDER.length; i += 1) {
    const id = AUTO_WEAPON_ORDER[i];
    const lvl = vehicle.autoWeaponLevels[id];
    if (lvl > 0) {
      const entry = findUpgradeEntry(id);
      if (entry) badges.push(`${entry.shortLabel} Lv.${lvl}`);
    }
  }
  for (let i = 0; i < PASSIVE_MODULE_ORDER.length; i += 1) {
    const id = PASSIVE_MODULE_ORDER[i];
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

  // Jerangkong revives once at 60% HP!
  if (cfg.behavior === 'revive_once' && !enemy.revivedOnce) {
    enemy.revivedOnce = true;
    enemy.hp = Math.max(1, Math.round(enemy.maxHp * 0.6));
    enemy.hitFlashTimer = 0.22;
    spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 2.8, 0.34, 0xfde68a);
    emitVfx(state, 'hit', enemy.position.x, 0.9, enemy.position.z, 1.1);
    return;
  }

  const wasElite = enemy.eliteTrait !== 'none';
  const eliteTrait = enemy.eliteTrait;
  const stolenXp = enemy.stolenXp;
  const wasClone = enemy.isShadowClone;

  enemy.active = false;
  enemy.eliteTrait = 'none';
  enemy.eliteShield = 0;
  enemy.stolenXp = 0;
  enemy.isShadowClone = false;

  if (enemy.telegraphIndex !== -1) {
    const tel = state.telegraphs[enemy.telegraphIndex];
    if (tel) {
      tel.active = false;
    }
    enemy.telegraphIndex = -1;
  }
  state.killCount += 1;

  const diff = DIFFICULTIES[state.difficulty];
  const xpMulTotal =
    diff.xpMul * getDurationXpMul(state.targetDurationSec, state.isEndless);

  if (cfg.isBoss && !wasClone) {
    state.activeBossIndex = -1;
    state.postBossCalmTimer = 8.0;
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.05);
    state.screenShake = Math.max(state.screenShake, 0.56);
    emitVfx(state, 'slam', enemy.position.x, 0.8, enemy.position.z, 2.5);
    spawnShockwave(state, 'revive', enemy.position.x, enemy.position.z, 9.5, 0.6, 0xfbbf24);
    const orbXp = Math.max(1, Math.round(WAVE1_CONFIG.bossDropOrbValue * xpMulTotal));
    for (let i = 0; i < WAVE1_CONFIG.bossDropOrbCount; i += 1) {
      const a = (i * Math.PI * 2) / WAVE1_CONFIG.bossDropOrbCount;
      spawnOrMergeXpOrb(
        state,
        enemy.position.x + Math.cos(a) * 1.4,
        enemy.position.z + Math.sin(a) * 1.4,
        orbXp,
      );
    }
    // Boss Chest bonus: +15 HP heal & +1 free upgrade pick!
    for (let vIdx = 0; vIdx < state.vehicles.length; vIdx += 1) {
      const veh = state.vehicles[vIdx];
      if (!veh.destroyed) {
        veh.hp = Math.min(veh.maxHp, veh.hp + 15);
        veh.healFlashTimer = 0.5;
      }
    }
    state.pendingLevelUps += 1;
    if (!state.isPausedForLevelUp && state.phase === 'playing') {
      openNextLevelUp(state);
    }
  } else {
    emitVfx(
      state,
      'kill',
      enemy.position.x,
      0.65,
      enemy.position.z,
      wasElite ? 1.85 : cfg.mass >= 4 ? 1.6 : 1.0,
    );
    const baseXp = wasElite ? ELITE_CONFIG.xpValue : cfg.xpValue;
    const orbXp = Math.max(1, Math.round(baseXp * xpMulTotal)) + stolenXp;
    spawnOrMergeXpOrb(state, enemy.position.x, enemy.position.z, orbXp);

    if (wasElite) {
      if (eliteTrait === 'volatile') {
        const volR = ELITE_CONFIG.volatileRadius;
        const volDmg = Math.round(ELITE_CONFIG.volatileDamage * diff.enemyDamageMul);
        spawnShockwave(state, 'explosion', enemy.position.x, enemy.position.z, volR, 0.4, 0xf97316);
        emitVfx(state, 'explosion', enemy.position.x, 0.7, enemy.position.z, 1.5);
        state.screenShake = Math.max(state.screenShake, 0.28);
        for (let vIdx = 0; vIdx < state.vehicles.length; vIdx += 1) {
          const v = state.vehicles[vIdx];
          if (v.destroyed) continue;
          const dx = v.position.x - enemy.position.x;
          const dz = v.position.z - enemy.position.z;
          const rSum = volR + v.collisionRadius;
          if (dx * dx + dz * dz <= rSum * rSum) {
            applyVehicleDamage(state, v, volDmg, false);
          }
        }
      } else if (eliteTrait === 'splitter') {
        spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 3.2, 0.32, 0xc084fc);
        spawnEnemy(state, enemy.typeId, enemy.position.x - 1.2, enemy.position.z, 0.4, 'none', {
          scaleHpMul: 0.5,
        });
        spawnEnemy(state, enemy.typeId, enemy.position.x + 1.2, enemy.position.z, 2.2, 'none', {
          scaleHpMul: 0.5,
        });
      }
    }
  }
}

export function spawnMiniBossNow(
  state: SimulationState,
  forcedBossId?: MonsterTypeId,
): boolean {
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
  const bossId =
    forcedBossId ??
    BOSS_PROGRESSION_ORDER[state.bossesSpawnedCount % BOSS_PROGRESSION_ORDER.length];
  const angle = anchor.heading;
  const dist = 16;
  const sx = anchor.position.x - Math.sin(angle) * dist;
  const sz = anchor.position.z - Math.cos(angle) * dist;
  const ok = spawnEnemy(state, bossId, sx, sz, 0);
  if (ok) {
    state.bossSpawnedOnce = true;
    state.bossesSpawnedCount += 1;
    emitVfx(state, 'slam', sx, 0.5, sz, 2.0);
    state.screenShake = Math.max(state.screenShake, 0.28);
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
    invulnTimer: 0,
    destroyed: false,
    disconnected: false,
    disconnectTimer: 0,
    reviveProgress: 0,
    beingRevived: false,
    rerollsRemaining: INITIAL_REROLLS,
    inMud: false,
    inRiver: false,
    width: config.width,
    height: config.height,
    length: config.length,
    weaponId,
    weaponLevel: 1,
    autoWeaponLevels: createZeroAutoWeaponLevels(),
    passiveLevels: createZeroPassiveLevels(),
    evolutions: createZeroEvolutions(),
    sideSawTimer: 0,
    roofTurretTimer: 0,
    roofTurretAngle: 0,
    roofTurretFlashTimer: 0,
    rearMineTimer: 0,
    orbitTorchAngle: 0,
    orbitTorches: createOrbitTorchPositions(),
    teslaTimer: 0,
    lampDroneAngle: 0,
    lampDronePos: { x, z },
    lampDroneTickTimer: 0,
    flameExhaustTimer: 0,
    kentonganTimer: 0,
    netTimer: 0,
    molotovTimer: 0,
    sonicHornTimer: 0,
    chainWhipTimer: 0,
    chainWhipSide: 1,
    bambuTimer: 0,
    saltTimer: 0,
    shieldReady: false,
    shieldCooldown: 0,
    shieldMaxCooldown: 16,
    revivesUsed: 0,
    electricFenceCooldown: 0,
    moncongCooldown: 0,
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
  const vehicles = [
    createVehicle('local-1', DEFAULT_VEHICLE, 0, 0, DEFAULT_PRIMARY_WEAPON),
  ];
  const chunkMap = createChunkMap(MAP_CONFIG.defaultSeed);
  syncActiveChunks(chunkMap, vehicles);
  const defaultDiff = DIFFICULTIES[DEFAULT_DIFFICULTY];

  return {
    phase: 'menu',
    selectedVehicleType: DEFAULT_VEHICLE,
    selectedWeaponId: DEFAULT_PRIMARY_WEAPON,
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
    hazardZones: createHazardPool(HAZARD_POOL_SIZE),
    mines: createMinePool(MINE_POOL_SIZE),
    shockwaves: createShockwavePool(SHOCKWAVE_POOL_SIZE),
    enemyProjectiles: createEnemyProjectilePool(ENEMY_PROJECTILE_POOL_SIZE),
    telegraphs: createTelegraphPool(TELEGRAPH_POOL_SIZE),
    vfxEvents: createVfxEventPool(VFX_EVENT_POOL_SIZE),
    vfxSeq: 0,
    hitstopTimer: 0,
    screenShake: 0,
    bossSpawnedOnce: false,
    bossesSpawnedCount: 0,
    eliteSpawnTimer: ELITE_CONFIG.spawnStartSec,
    postBossCalmTimer: 0,
    activeBossIndex: -1,
    level: 1,
    xp: 0,
    xpToNext: getXpToNextLevel(1),
    pendingLevelUps: 0,
    isPausedForLevelUp: false,
    levelUpTimer: 0,
    playerLevelUps: {},
    rerollsRemaining: INITIAL_REROLLS,
    levelUpChoices: [],
    nextLevelUpRareBoost: false,
    poiBannerText: '',
    poiBannerTimer: 0,
    poiBannerKind: '',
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
    v.invulnTimer = 0;
    v.destroyed = false;
    v.disconnected = false;
    v.disconnectTimer = 0;
    v.reviveProgress = 0;
    v.beingRevived = false;
    v.rerollsRemaining = INITIAL_REROLLS;
    v.inMud = false;
    v.inRiver = false;
    v.weaponLevel = 1;
    v.autoWeaponLevels = createZeroAutoWeaponLevels();
    v.passiveLevels = createZeroPassiveLevels();
    v.evolutions = createZeroEvolutions();
    v.sideSawTimer = 0;
    v.roofTurretTimer = 0;
    v.roofTurretAngle = 0;
    v.roofTurretFlashTimer = 0;
    v.rearMineTimer = 0;
    v.orbitTorchAngle = 0;
    for (let t = 0; t < v.orbitTorches.length; t += 1) {
      v.orbitTorches[t].active = false;
    }
    v.teslaTimer = 0;
    v.lampDroneAngle = 0;
    v.lampDronePos.x = v.position.x;
    v.lampDronePos.z = v.position.z;
    v.lampDroneTickTimer = 0;
    v.flameExhaustTimer = 0;
    v.kentonganTimer = 0;
    v.netTimer = 0;
    v.molotovTimer = 0;
    v.sonicHornTimer = 0;
    v.chainWhipTimer = 0;
    v.chainWhipSide = 1;
    v.bambuTimer = 0;
    v.saltTimer = 0;
    v.shieldReady = false;
    v.shieldCooldown = 0;
    v.shieldMaxCooldown = 16;
    v.revivesUsed = 0;
    v.electricFenceCooldown = 0;
    v.moncongCooldown = 0;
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
  clearAllHazards(state);
  clearAllMines(state);
  clearAllShockwaves(state);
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
  state.bossesSpawnedCount = 0;
  state.eliteSpawnTimer = ELITE_CONFIG.spawnStartSec;
  state.postBossCalmTimer = 0;
  state.activeBossIndex = -1;
  state.endlessWave = 1;
  state.nextBossTime = WAVE1_CONFIG.bossSpawnTime;
  state.level = 1;
  state.xp = 0;
  state.xpToNext = getXpToNextLevel(1);
  state.pendingLevelUps = 0;
  state.isPausedForLevelUp = false;
  state.levelUpTimer = 0;
  state.playerLevelUps = {};
  state.rerollsRemaining = INITIAL_REROLLS;
  state.levelUpChoices = [];
  state.nextLevelUpRareBoost = false;
  state.poiBannerText = '';
  state.poiBannerTimer = 0;
  state.poiBannerKind = '';
  const diff = DIFFICULTIES[state.difficulty];
  state.targetEnemyCount = clamp(
    Math.round(SPAWN_CONFIG.defaultTargetCount * diff.targetCountMul),
    1,
    ENEMY_POOL_SIZE,
  );
  state.phase = 'playing';
}

export function startConvoyMatch(
  state: SimulationState,
  difficulty: DifficultyId,
  durationMinutes: number,
  vehicles: VehicleState[],
  maxEnemies: number = COOP_CONFIG.maxCoopEnemies,
): void {
  state.vehicles = vehicles;
  state.difficulty = difficulty;
  state.isEndless = durationMinutes <= 0;
  state.targetDurationSec = state.isEndless
    ? 0
    : Math.max(60, Math.round(durationMinutes * 60));
  if (vehicles[0]) {
    state.selectedVehicleType = vehicles[0].typeId;
    state.selectedWeaponId = vehicles[0].weaponId;
  }

  for (let i = 0; i < state.bullets.length; i += 1) {
    state.bullets[i].active = false;
  }
  state.activeBulletCount = 0;

  clearAllEnemies(state);
  clearAllXpOrbs(state);
  clearAllLightning(state);
  clearAllHazards(state);
  clearAllMines(state);
  clearAllShockwaves(state);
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
  state.bossesSpawnedCount = 0;
  state.eliteSpawnTimer = ELITE_CONFIG.spawnStartSec;
  state.postBossCalmTimer = 0;
  state.activeBossIndex = -1;
  state.endlessWave = 1;
  state.nextBossTime = WAVE1_CONFIG.bossSpawnTime;
  state.level = 1;
  state.xp = 0;
  state.xpToNext = getXpToNextLevel(1);
  state.pendingLevelUps = 0;
  state.isPausedForLevelUp = false;
  state.levelUpTimer = 0;
  state.playerLevelUps = {};
  state.rerollsRemaining = INITIAL_REROLLS;
  state.levelUpChoices = [];
  state.nextLevelUpRareBoost = false;
  state.poiBannerText = '';
  state.poiBannerTimer = 0;
  state.poiBannerKind = '';
  const diff = DIFFICULTIES[state.difficulty];
  const coop = getCoopScaling(vehicles.length);
  state.targetEnemyCount = clamp(
    Math.round(SPAWN_CONFIG.defaultTargetCount * diff.targetCountMul * coop.enemyCountMul),
    1,
    maxEnemies,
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

export function setSelectedWeaponId(
  state: SimulationState,
  weaponId: PrimaryWeaponId,
): void {
  state.selectedWeaponId = weaponId;
  const primary = state.vehicles[0];
  if (!primary) {
    return;
  }
  const wCfg = PRIMARY_WEAPONS[weaponId];
  primary.weaponId = weaponId;
  primary.maxAmmo = wCfg.magazineSize;
  primary.ammo = wCfg.magazineSize;
  primary.reloadRemaining = 0;
  primary.fireCooldown = 0;
}

export function startRun(
  state: SimulationState,
  difficulty: DifficultyId,
  durationMinutes: number,
  vehicleTypeId?: VehicleTypeId,
  weaponId?: PrimaryWeaponId,
): void {
  if (vehicleTypeId) {
    setSelectedVehicleType(state, vehicleTypeId);
  }
  if (weaponId) {
    setSelectedWeaponId(state, weaponId);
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

  let aliveCount = 0;
  for (let i = 0; i < vehicles.length; i += 1) {
    if (!vehicles[i].destroyed) {
      aliveCount += 1;
    }
  }
  if (aliveCount === 0) {
    return;
  }
  let targetAliveIdx = Math.floor(nextRandom(state) * aliveCount);
  let anchor: VehicleState | null = null;
  for (let i = 0; i < vehicles.length; i += 1) {
    if (vehicles[i].destroyed) continue;
    if (targetAliveIdx === 0) {
      anchor = vehicles[i];
      break;
    }
    targetAliveIdx -= 1;
  }
  if (!anchor) {
    return;
  }

  if (state.postBossCalmTimer > 0) {
    state.postBossCalmTimer = Math.max(0, state.postBossCalmTimer - dt);
  }

  const diff = DIFFICULTIES[state.difficulty];
  const coop = getCoopScaling(vehicles.length);
  const enemyCap = vehicles.length > 1 ? COOP_CONFIG.maxCoopEnemies : ENEMY_POOL_SIZE;

  // Endless escalation: tougher waves every 60s & cycling 5 bosses every 120s
  if (state.isEndless) {
    const wave = Math.floor(state.elapsedTime / 60) + 1;
    if (wave > state.endlessWave) {
      state.endlessWave = wave;
      const baseTarget = Math.round(
        SPAWN_CONFIG.defaultTargetCount * diff.targetCountMul * coop.enemyCountMul,
      );
      const nextTarget = Math.min(enemyCap, baseTarget + (wave - 1) * 14);
      if (nextTarget > state.targetEnemyCount) {
        state.targetEnemyCount = nextTarget;
      }
    }
    if (state.elapsedTime >= state.nextBossTime && state.activeBossIndex === -1) {
      spawnMiniBossNow(state);
      state.nextBossTime = state.elapsedTime + 120;
    }
  } else {
    // Timed 10/15/20m progressive density ramp (skip if user activated 200/400 stress preset)
    if (state.targetEnemyCount < 190) {
      const refMin = (state.elapsedTime / Math.max(60, state.targetDurationSec)) * 20;
      const rampedTarget = clamp(
        Math.round(
          (SPAWN_CONFIG.defaultTargetCount + Math.floor(refMin * 5.2)) *
            diff.targetCountMul *
            coop.enemyCountMul,
        ),
        SPAWN_CONFIG.defaultTargetCount,
        vehicles.length > 1 ? COOP_CONFIG.maxCoopEnemies : 180,
      );
      if (rampedTarget > state.targetEnemyCount) {
        state.targetEnemyCount = rampedTarget;
      }
    }
    // 5-Boss progression ending in Buto Ijo at 86% of run duration!
    if (
      state.bossesSpawnedCount < BOSS_SCHEDULE_FRACTIONS.length &&
      state.activeBossIndex === -1 &&
      state.elapsedTime >=
        state.targetDurationSec * BOSS_SCHEDULE_FRACTIONS[state.bossesSpawnedCount]
    ) {
      spawnMiniBossNow(state);
    }
  }

  // Periodic Elite monster spawner with random trait
  state.eliteSpawnTimer -= dt;
  if (state.eliteSpawnTimer <= 0 && state.activeEnemyCount < ENEMY_POOL_SIZE - 4) {
    state.eliteSpawnTimer = ELITE_CONFIG.spawnIntervalSec;
    const angle = nextRandom(state) * Math.PI * 2;
    const dist = SPAWN_CONFIG.spawnMinDistance + nextRandom(state) * 6;
    const ex = anchor.position.x + Math.cos(angle) * dist;
    const ez = anchor.position.z + Math.sin(angle) * dist;
    const eType = pickScheduledMonsterType(state);
    const trait = pickRandomEliteTrait(state);
    if (spawnEnemy(state, eType, ex, ez, nextRandom(state) * Math.PI * 2, trait)) {
      spawnShockwave(state, 'horn', ex, ez, 4.2, 0.45, ELITE_CONFIG.traitColors[trait]);
    }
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

  if (state.targetEnemyCount >= 190) {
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
      const typeId = pickScheduledMonsterType(state);
      if (!spawnEnemy(state, typeId, sx, sz, phase)) {
        break;
      }
    }
  } else {
    const calmMul = state.postBossCalmTimer > 0 ? 0.55 : 1.0;
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer =
        SPAWN_CONFIG.normalSpawnInterval / (diff.spawnRateMul * coop.spawnRateMul * calmMul);
      const angle = nextRandom(state) * Math.PI * 2;
      const dist = minR + nextRandom(state) * (maxR - minR);
      const sx = anchor.position.x + Math.cos(angle) * dist;
      const sz = anchor.position.z + Math.sin(angle) * dist;
      const phase = nextRandom(state) * Math.PI * 2;
      spawnEnemy(state, pickScheduledMonsterType(state), sx, sz, phase);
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
      applyVehicleDamage(state, v, dmgBase, false);
      const dist = distSq > 0.001 ? Math.sqrt(distSq) : 0.01;
      if (!v.destroyed) {
        v.velocity.x += (dx / dist) * 14;
        v.velocity.z += (dz / dist) * 14;
      }
    }
  }
}

function stepEnemiesAndCollisions(state: SimulationState, dt: number): void {
  const enemies = state.enemies;
  const bullets = state.bullets;
  const vehicles = state.vehicles;
  const grid = state.spatialGrid;

  // Fade burst ring timers & detonate Banaspati Agung meteor telegraphs
  for (let t = 0; t < state.telegraphs.length; t += 1) {
    const tel = state.telegraphs[t];
    if (tel.active && tel.isMeteor) {
      tel.elapsed += dt;
      tel.progress = clamp(tel.elapsed / Math.max(0.01, tel.duration), 0, 1);
      if (tel.elapsed >= tel.duration) {
        tel.active = false;
        tel.isMeteor = false;
        tel.progress = 1;
        tel.burstTimer = 0.35;
        spawnShockwave(state, 'explosion', tel.x, tel.z, tel.radius, 0.42, 0xf97316);
        emitVfx(state, 'explosion', tel.x, 0.55, tel.z, 1.45);
        state.screenShake = Math.max(state.screenShake, 0.26);
        for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
          const v = vehicles[vIdx];
          if (v.destroyed) continue;
          const dx = v.position.x - tel.x;
          const dz = v.position.z - tel.z;
          const rSum = tel.radius + v.collisionRadius;
          if (dx * dx + dz * dz <= rSum * rSum) {
            applyVehicleDamage(state, v, tel.damage, true);
          }
        }
      }
    } else if (tel.burstTimer > 0) {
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
    let overrideMoveX: number | null = null;
    let overrideMoveZ: number | null = null;
    let ignoresProps = false;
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
    } else if (eCfg.behavior === 'crawl') {
      const pulse = Math.sin(state.elapsedTime * 5.2 + enemy.animPhase);
      speedMul = pulse > 0 ? 1.55 : 0.65;
    } else if (eCfg.behavior === 'fly') {
      ignoresProps = true;
    } else if (eCfg.behavior === 'charge') {
      enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
      if (enemy.chargeWindup > 0) {
        enemy.chargeWindup -= dt;
        speedMul = 0;
        if (enemy.chargeWindup <= 0) {
          enemy.chargeWindup = 0;
          enemy.chargeActiveTimer = 0.95;
        }
      } else if (enemy.chargeActiveTimer > 0) {
        enemy.chargeActiveTimer = Math.max(0, enemy.chargeActiveTimer - dt);
        overrideMoveX = enemy.chargeDirX;
        overrideMoveZ = enemy.chargeDirZ;
        speedMul = 2.65;
        if (enemy.chargeActiveTimer <= 0) {
          enemy.specialTimer = 4.2;
        }
      } else if (target && enemy.specialTimer <= 0) {
        const dx = target.position.x - enemy.position.x;
        const dz = target.position.z - enemy.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 14 && dist > 1.5) {
          enemy.chargeDirX = dx / dist;
          enemy.chargeDirZ = dz / dist;
          enemy.chargeWindup = 0.65;
          enemy.heading = Math.atan2(-enemy.chargeDirX, -enemy.chargeDirZ);
          speedMul = 0;
        }
      }
    } else if (eCfg.behavior === 'exploder') {
      if (target) {
        const dx = target.position.x - enemy.position.x;
        const dz = target.position.z - enemy.position.z;
        const detR = target.collisionRadius + enemy.radius + 1.15;
        if (dx * dx + dz * dz <= detR * detR) {
          const blastR = 3.4;
          const blastDmg = Math.round(22 * diff.enemyDamageMul);
          spawnShockwave(state, 'explosion', enemy.position.x, enemy.position.z, blastR, 0.36, 0xf97316);
          emitVfx(state, 'explosion', enemy.position.x, 0.65, enemy.position.z, 1.35);
          state.screenShake = Math.max(state.screenShake, 0.24);
          for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
            const v = vehicles[vIdx];
            if (v.destroyed) continue;
            const vdx = v.position.x - enemy.position.x;
            const vdz = v.position.z - enemy.position.z;
            const rSum = blastR + v.collisionRadius;
            if (vdx * vdx + vdz * vdz <= rSum * rSum) {
              applyVehicleDamage(state, v, blastDmg, false);
            }
          }
          enemy.active = false;
          continue;
        }
      }
    } else if (eCfg.behavior === 'orb_thief') {
      ignoresProps = true;
      if (enemy.stolenXp === 0) {
        let bestOrbIdx = -1;
        let bestOrbDistSq = 14 * 14;
        const orbs = state.xpOrbs;
        for (let oi = 0; oi < orbs.length; oi += 1) {
          const o = orbs[oi];
          if (!o.active) continue;
          const dx = o.position.x - enemy.position.x;
          const dz = o.position.z - enemy.position.z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestOrbDistSq) {
            bestOrbDistSq = dSq;
            bestOrbIdx = oi;
          }
        }
        if (bestOrbIdx !== -1) {
          const orb = orbs[bestOrbIdx];
          const dx = orb.position.x - enemy.position.x;
          const dz = orb.position.z - enemy.position.z;
          const d = Math.hypot(dx, dz) || 0.01;
          overrideMoveX = dx / d;
          overrideMoveZ = dz / d;
          speedMul = 1.25;
          if (d <= enemy.radius + 0.9) {
            enemy.stolenXp += orb.value;
            orb.active = false;
            emitVfx(state, 'xp', orb.position.x, 0.7, orb.position.z, 0.8);
          }
        }
      } else if (target) {
        const dx = enemy.position.x - target.position.x;
        const dz = enemy.position.z - target.position.z;
        const d = Math.hypot(dx, dz) || 0.01;
        overrideMoveX = dx / d;
        overrideMoveZ = dz / d;
        speedMul = 1.28;
      }
    } else if (eCfg.behavior === 'teleport_ambush') {
      enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
      if (target && enemy.specialTimer <= 0) {
        const dx = target.position.x - enemy.position.x;
        const dz = target.position.z - enemy.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 6 && dist < 24) {
          enemy.specialTimer = 6.5;
          spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 2.2, 0.3, 0xc084fc);
          const fwdX = -Math.sin(target.heading);
          const fwdZ = -Math.cos(target.heading);
          enemy.position.x = target.position.x - fwdX * 7.5;
          enemy.position.z = target.position.z - fwdZ * 7.5;
          spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 2.4, 0.34, 0xc084fc);
        }
      }
    } else if (eCfg.behavior === 'mud_ambush') {
      sampleTerrain(enemy.position.x, enemy.position.z, state.chunkMap.seed, terrainTmp);
      if (terrainTmp.mudFactor > 0.2 || terrainTmp.riverFactor > 0.2) {
        speedMul = 1.48;
      }
    } else if (eCfg.behavior === 'summoner') {
      enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
      if (target) {
        const dist = Math.hypot(target.position.x - enemy.position.x, target.position.z - enemy.position.z);
        if (dist < (eCfg.preferredRange ?? 12) * 0.78) speedMul = 0.2;
      }
      if (enemy.specialTimer <= 0 && state.activeEnemyCount < ENEMY_POOL_SIZE - 6) {
        enemy.specialTimer = 7.5;
        spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 3.6, 0.38, 0xfbbf24);
        for (let s = 0; s < 3; s += 1) {
          const a = (s / 3) * Math.PI * 2 + enemy.animPhase;
          spawnEnemy(state, 'tuyul', enemy.position.x + Math.cos(a) * 1.6, enemy.position.z + Math.sin(a) * 1.6, a);
        }
      }
    } else if (eCfg.behavior === 'healer') {
      enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
      if (target) {
        const dist = Math.hypot(target.position.x - enemy.position.x, target.position.z - enemy.position.z);
        if (dist < (eCfg.preferredRange ?? 10.5) * 0.8) speedMul = 0.2;
      }
      if (enemy.specialTimer <= 0) {
        enemy.specialTimer = 3.6;
        let healedAny = false;
        let healedCount = 0;
        const qCount = grid.query(enemy.position.x, enemy.position.z, 6.5);
        for (let q = 0; q < qCount && healedCount < 10; q += 1) {
          const ally = enemies[grid.queryResult[q]];
          if (!ally.active || ally.uid === enemy.uid || MONSTERS[ally.typeId].isBoss) continue;
          if (ally.hp < ally.maxHp) {
            ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.18));
            healedAny = true;
            healedCount += 1;
          }
        }
        if (healedAny) {
          spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 6.5, 0.45, 0x34d399);
        }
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
    } else if (eCfg.isBoss) {
      // Phase 2 Enrage below 50% HP for all 5 bosses!
      const enrageRatio = eCfg.enrageHpRatio ?? 0.5;
      if (!enemy.enraged && enemy.hp <= enemy.maxHp * enrageRatio) {
        enemy.enraged = true;
        emitVfx(state, 'slam', enemy.position.x, 1.0, enemy.position.z, 2.0);
        state.screenShake = Math.max(state.screenShake, 0.36);
      }
      const cdMul = enemy.enraged ? 0.75 : 1.0;
      const moveMul = enemy.enraged ? 1.25 : 1.0;
      speedMul = moveMul;

      if (eCfg.behavior === 'boss_slam' || eCfg.behavior === 'boss_buto_ijo') {
        const isButo = eCfg.behavior === 'boss_buto_ijo';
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
            const triggerR = isButo ? 12.0 : WAVE1_CONFIG.bossSlamTriggerRange;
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
            } else if (enemy.rangedTimer <= 0 && distSq > 25 && distSq <= 960) {
              enemy.rangedTimer = (eCfg.rangedCooldown ?? 3.8) * cdMul;
              const baseAng = Math.atan2(dz, dx);
              const fanCount = isButo
                ? enemy.enraged ? 5 : 3
                : enemy.enraged ? 8 : 5;
              const spread = isButo ? 0.28 : 0.22;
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
                  2.9,
                  true,
                );
              }
              emitVfx(state, 'ram', enemy.position.x, 1.8, enemy.position.z, 1.4);
            }
          }
        }
      } else if (eCfg.behavior === 'boss_shriek') {
        enemy.rangedTimer = Math.max(0, enemy.rangedTimer - dt);
        enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
        if (target) {
          const dx = target.position.x - enemy.position.x;
          const dz = target.position.z - enemy.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 10) speedMul *= 0.35;
          if (enemy.rangedTimer <= 0 && dist <= 26) {
            enemy.rangedTimer = (eCfg.rangedCooldown ?? 3.2) * cdMul;
            const baseAng = Math.atan2(dz, dx);
            const count = enemy.enraged ? 9 : 7;
            const pSpeed = eCfg.projectileSpeed ?? 14.5;
            for (let f = 0; f < count; f += 1) {
              const a = baseAng + (f - (count - 1) * 0.5) * 0.16;
              spawnEnemyProjectile(
                state,
                enemy.position.x,
                enemy.position.z,
                Math.cos(a) * pSpeed,
                Math.sin(a) * pSpeed,
                eCfg.projectileRadius ?? 0.54,
                Math.round((eCfg.projectileDamage ?? 17) * diff.enemyDamageMul),
                2.6,
                true,
              );
            }
            spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 10.5, 0.45, 0xe879f9);
          }
          if (enemy.specialTimer <= 0 && state.activeEnemyCount < ENEMY_POOL_SIZE - 4) {
            enemy.specialTimer = enemy.enraged ? 7.5 : 9.5;
            const rx = Math.cos(target.heading);
            const rz = -Math.sin(target.heading);
            spawnEnemy(state, 'kuntilanak', target.position.x + rx * 9, target.position.z + rz * 9, 0.5, 'none', {
              scaleHpMul: 0.65,
              isShadowClone: true,
            });
            spawnEnemy(state, 'kuntilanak', target.position.x - rx * 9, target.position.z - rz * 9, 2.5, 'none', {
              scaleHpMul: 0.65,
              isShadowClone: true,
            });
            spawnShockwave(state, 'horn', enemy.position.x, enemy.position.z, 6.0, 0.45, 0xd946ef);
          }
        }
      } else if (eCfg.behavior === 'boss_meteor') {
        enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
        enemy.rangedTimer = Math.max(0, enemy.rangedTimer - dt);
        if (target) {
          if (enemy.specialTimer <= 0) {
            enemy.specialTimer = (eCfg.rangedCooldown ?? 3.6) * cdMul;
            const count = enemy.enraged ? 5 : 3;
            const metR = eCfg.slamRadius ?? 3.3;
            const metDmg = Math.round((eCfg.slamDamage ?? 26) * diff.enemyDamageMul);
            for (let m = 0; m < count; m += 1) {
              const ang = (m / count) * Math.PI * 2 + state.elapsedTime * 0.7;
              const spread = m === 0 ? 1.5 : 4.5 + nextRandom(state) * 5.0;
              allocateTelegraph(
                state,
                target.position.x + Math.cos(ang) * spread + target.velocity.x * 0.45,
                target.position.z + Math.sin(ang) * spread + target.velocity.z * 0.45,
                metR,
                eCfg.slamTelegraphDuration ?? 1.15,
                true,
                metDmg,
              );
            }
          }
          if (enemy.rangedTimer <= 0) {
            enemy.rangedTimer = 4.6 * cdMul;
            const ring = enemy.enraged ? 8 : 6;
            const pSpeed = eCfg.projectileSpeed ?? 13.0;
            for (let f = 0; f < ring; f += 1) {
              const a = (f / ring) * Math.PI * 2 + state.elapsedTime;
              spawnEnemyProjectile(
                state,
                enemy.position.x,
                enemy.position.z,
                Math.cos(a) * pSpeed,
                Math.sin(a) * pSpeed,
                eCfg.projectileRadius ?? 0.62,
                Math.round((eCfg.projectileDamage ?? 19) * diff.enemyDamageMul),
                2.8,
                true,
              );
            }
          }
        }
      } else if (eCfg.behavior === 'boss_coil') {
        enemy.rangedTimer = Math.max(0, enemy.rangedTimer - dt);
        enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
        if (target) {
          const dx = target.position.x - enemy.position.x;
          const dz = target.position.z - enemy.position.z;
          const dist = Math.hypot(dx, dz) || 0.01;
          const inv = 1 / dist;
          if (enemy.chargeWindup > 0) {
            enemy.chargeWindup -= dt;
            speedMul = 0;
            if (enemy.chargeWindup <= 0) enemy.chargeActiveTimer = 0.85;
          } else if (enemy.chargeActiveTimer > 0) {
            enemy.chargeActiveTimer -= dt;
            overrideMoveX = enemy.chargeDirX;
            overrideMoveZ = enemy.chargeDirZ;
            speedMul = 2.15 * moveMul;
          } else {
            // Tangential coil encircling + gradual constriction toward vehicle
            const tx = -dz * inv;
            const tz = dx * inv;
            const pull = dist > 7.5 ? 0.55 : dist < 4.5 ? -0.2 : 0.15;
            const mx = tx + dx * inv * pull;
            const mz = tz + dz * inv * pull;
            const mLen = Math.hypot(mx, mz) || 1;
            overrideMoveX = mx / mLen;
            overrideMoveZ = mz / mLen;
            if (enemy.specialTimer <= 0 && dist < 14) {
              enemy.specialTimer = 5.5 * cdMul;
              enemy.chargeDirX = dx * inv;
              enemy.chargeDirZ = dz * inv;
              enemy.chargeWindup = 0.6;
            }
          }
          if (enemy.rangedTimer <= 0) {
            enemy.rangedTimer = (eCfg.rangedCooldown ?? 3.0) * cdMul;
            const baseAng = Math.atan2(dz, dx);
            const cnt = enemy.enraged ? 7 : 5;
            const pSpeed = eCfg.projectileSpeed ?? 14.0;
            for (let f = 0; f < cnt; f += 1) {
              const a = baseAng + (f - (cnt - 1) * 0.5) * 0.2;
              spawnEnemyProjectile(
                state,
                enemy.position.x,
                enemy.position.z,
                Math.cos(a) * pSpeed,
                Math.sin(a) * pSpeed,
                eCfg.projectileRadius ?? 0.56,
                Math.round((eCfg.projectileDamage ?? 18) * diff.enemyDamageMul),
                2.5,
                true,
              );
            }
          }
        }
      }
    }

    if (target && speedMul > 0) {
      let dirX = overrideMoveX ?? 0;
      let dirZ = overrideMoveZ ?? 0;
      let hasDir = overrideMoveX !== null && overrideMoveZ !== null;
      if (!hasDir) {
        const dx = target.position.x - enemy.position.x;
        const dz = target.position.z - enemy.position.z;
        const distSq = dx * dx + dz * dz;
        if (distSq > 0.0001) {
          const invDist = 1 / Math.sqrt(distSq);
          dirX = dx * invDist;
          dirZ = dz * invDist;
          hasDir = true;
        }
      }
      if (hasDir) {
        const endlessSpeedMul = state.isEndless
          ? 1 + Math.min(0.45, Math.max(0, state.endlessWave - 1) * 0.03)
          : 1;
        const swiftMul =
          enemy.eliteTrait === 'swift' ? ELITE_CONFIG.swiftSpeedMul : 1;
        if (enemy.slowTimer > 0) {
          enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
          if (enemy.slowTimer <= 0) enemy.slowFactor = 1;
        }
        const eSpeed =
          eCfg.speed *
          diff.enemySpeedMul *
          endlessSpeedMul *
          swiftMul *
          speedMul *
          enemy.slowFactor;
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

    // Flow smoothly around solid forest obstacles (Leak & Kuyang fly right over!)
    if (!ignoresProps) {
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
      if (!enemy.active || bullet.lastHitEnemyUid === enemy.uid) {
        continue;
      }
      const dx = enemy.position.x - bullet.position.x;
      const dz = enemy.position.z - bullet.position.z;
      const radSum = bullet.radius + enemy.radius;
      if (dx * dx + dz * dz <= radSum * radSum) {
        const eCfg = MONSTERS[enemy.typeId];
        applyDamageToEnemy(enemy, bullet.damage);
        enemy.hitFlashTimer = 0.1;
        emitVfx(state, 'hit', bullet.position.x, 1.15, bullet.position.z, 0.8);

        if (bullet.slowDuration > 0 && bullet.slowFactor < 1) {
          enemy.slowFactor = Math.min(enemy.slowFactor, bullet.slowFactor);
          enemy.slowTimer = Math.max(enemy.slowTimer, bullet.slowDuration);
        }

        const bSpeed = Math.hypot(bullet.velocity.x, bullet.velocity.z);
        if (bSpeed > 0.001) {
          const kbDir = bullet.dragsEnemies ? 1.8 : 1;
          const kbScale = (bullet.knockback * kbDir * (1 - eCfg.knockbackResist)) / bSpeed;
          enemy.knockbackVx += bullet.velocity.x * kbScale;
          enemy.knockbackVz += bullet.velocity.z * kbScale;
        }

        if (bullet.healsOwner) {
          const owner = state.vehicles.find((veh) => veh.id === bullet.ownerVehicleId);
          if (owner && !owner.destroyed && owner.hp < owner.maxHp) {
            owner.hp = Math.min(owner.maxHp, owner.hp + 1.5);
            owner.healFlashTimer = 0.2;
          }
        }

        if (enemy.hp <= 0) {
          killEnemy(state, enemy);
        }

        if (bullet.explosionRadius > 0) {
          applyAoEExplosion(
            state,
            bullet.position.x,
            bullet.position.z,
            bullet.explosionRadius,
            bullet.damage * 0.85,
            9.5,
            bullet.colorHex,
            killEnemy,
            (st, ex, ez, sc) => emitVfx(st, 'explosion', ex, 0.8, ez, sc),
          );
          if (bullet.clusterCount > 0) {
            for (let c = 0; c < bullet.clusterCount; c += 1) {
              const ang = (c * Math.PI * 2) / bullet.clusterCount + state.elapsedTime;
              const cx = bullet.position.x + Math.cos(ang) * 2.8;
              const cz = bullet.position.z + Math.sin(ang) * 2.8;
              applyAoEExplosion(
                state,
                cx,
                cz,
                bullet.explosionRadius * 0.65,
                bullet.damage * 0.55,
                7,
                0xf59e0b,
                killEnemy,
                (st, ex, ez, sc) => emitVfx(st, 'explosion', ex, 0.7, ez, sc),
              );
            }
          }
        }

        if (bullet.pierceLeft > 0) {
          bullet.pierceLeft -= 1;
          bullet.lastHitEnemyUid = enemy.uid;
        } else {
          bullet.active = false;
          hit = true;
          break;
        }
      }
    }

    if (!hit) {
      activeBulletCount += 1;
    }
  }
  state.activeBulletCount = activeBulletCount;

  // Auto Weapons (all 14 auto weapons + ground hazards + mines + shockwaves)
  stepAutoWeapons(
    state,
    dt,
    killEnemy,
    damageTreeProp,
    (st, x, z, lvl, hopIndex) => {
      emitVfx(st, 'lightning', x, 1.0, z, lvl);
      if (hopIndex === 0) {
        const shake = lvl >= 5 ? 0.1 : lvl >= 3 ? 0.065 : 0.04;
        st.screenShake = Math.max(st.screenShake, shake);
      }
    },
    (st, kind, x, z, scale) => {
      emitVfx(st, kind, x, 0.9, z, scale);
      if (kind === 'explosion') {
        st.screenShake = Math.max(st.screenShake, 0.16);
      }
    },
  );

  // Vehicle <-> Enemy collisions (ramming & contact damage)
  for (let vIdx = 0; vIdx < vehicles.length; vIdx += 1) {
    const v = vehicles[vIdx];
    if (v.destroyed) {
      continue;
    }
    const vCfg = VEHICLES[v.typeId];
    const bumperLvl = v.passiveLevels.spike_bumper;
    const bumperMul =
      bumperLvl > 0 ? 1 + PASSIVE_STATS.spike_bumper.ramDamageBonus[bumperLvl - 1] : 1;
    const nitroLvl = v.passiveLevels.nitro;
    const nitroRamMul =
      nitroLvl > 0 ? 1 + PASSIVE_STATS.nitro.boostRamBonus[nitroLvl - 1] : 1;
    const suspLvl = v.passiveLevels.suspension;
    const suspDragResist =
      suspLvl > 0 ? PASSIVE_STATS.suspension.dragReduction[suspLvl - 1] : 0;
    const fenceLvl = v.passiveLevels.electric_fence;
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

      // Pagar Listrik contact shock
      if (fenceLvl > 0 && v.electricFenceCooldown <= 0) {
        v.electricFenceCooldown = 0.35;
        applyDamageToEnemy(enemy, PASSIVE_STATS.electric_fence.shockDamage[fenceLvl - 1]);
        enemy.hitFlashTimer = 0.14;
        enemy.knockbackVx += nx * 10;
        enemy.knockbackVz += nz * 10;
        emitVfx(state, 'lightning', enemy.position.x, 1.0, enemy.position.z, 2);
        if (enemy.hp <= 0) {
          killEnemy(state, enemy);
          continue;
        }
      }

      if ((v.speed >= vCfg.ramMinSpeed || v.isBoosting) && enemy.ramCooldown <= 0) {
        const speedRatio = clamp(v.speed / vCfg.maxSpeed, 0, 1.8);
        const massRatio = vCfg.mass / Math.max(0.5, eCfg.mass);
        const dmg =
          vCfg.ramDamage *
          bumperMul *
          (0.75 + speedRatio * 0.45) *
          (v.isBoosting ? vCfg.boostRamDamageMultiplier * nitroRamMul : 1);
        applyDamageToEnemy(enemy, dmg);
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

        // Moncong Badak Pusaka: auto shotgun blast on ram!
        if (v.evolutions.moncong_badak && v.moncongCooldown <= 0) {
          v.moncongCooldown = 0.45;
          const sg = PRIMARY_WEAPONS.shotgun;
          const baseAng = Math.atan2(-nx, -nz);
          for (let p = 0; p < 5; p += 1) {
            const a = baseAng + (p - 2) * 0.16;
            spawnBullet(
              state.bullets,
              v.id,
              v.position.x + nx * 1.4,
              v.position.z + nz * 1.4,
              -Math.sin(a),
              -Math.cos(a),
              a,
              sg.bulletSpeed,
              0.3,
              24,
              sg.range,
              true,
              { colorHex: 0xfb923c, scale: 1.25, knockback: 9 },
            );
          }
        }

        // PRD §6 & Task 2.1: full mass-based ramming physics + Suspension module
        if (eCfg.mass >= 4) {
          const baseSlowRatio = clamp(0.18 * (eCfg.mass / vCfg.mass), 0.06, 0.42);
          const slowRatio = baseSlowRatio * (1 - suspDragResist);
          const drag = 1 - (v.isBoosting ? slowRatio * 0.5 : slowRatio);
          v.velocity.x *= drag;
          v.velocity.z *= drag;
          v.speed = Math.hypot(v.velocity.x, v.velocity.z);
          if (eCfg.isBoss && !v.isBoosting) {
            v.position.x -= nx * 0.16 * (1 - suspDragResist);
            v.position.z -= nz * 0.16 * (1 - suspDragResist);
          }
          if (vCfg.mass >= 4.0) {
            state.hitstopTimer = Math.max(state.hitstopTimer, 0.03);
            state.screenShake = Math.max(state.screenShake, 0.26);
          } else {
            state.screenShake = Math.max(state.screenShake, 0.22);
          }
        } else {
          const drag = 1 - clamp(0.025 / massRatio, 0.005, 0.04) * (1 - suspDragResist);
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
        const eliteDmgMul = enemy.eliteTrait !== 'none' ? ELITE_CONFIG.damageMul : 1;
        applyVehicleDamage(
          state,
          v,
          eCfg.contactDamage * diff.enemyDamageMul * eliteDmgMul,
          false,
        );
        v.damageCooldown = vCfg.damageCooldown;
        state.screenShake = Math.max(state.screenShake, 0.18);
        if (v.destroyed) {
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
        applyVehicleDamage(state, v, p.damage, true);
        state.screenShake = Math.max(state.screenShake, p.isBossShot ? 0.28 : 0.14);
        emitVfx(state, 'ram', p.position.x, 0.9, p.position.z, p.isBossShot ? 1.15 : 0.75);
        p.active = false;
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
      if (MONSTERS[enemies[i].typeId].isBoss && !enemies[i].isShadowClone) {
        bossIdx = i;
      }
    }
  }
  state.activeEnemyCount = activeEnemies;
  state.activeBossIndex = bossIdx;

  // XP Orbs & Level-up triggers
  stepXpOrbs(state, dt, (st, amount, collector) => {
    emitVfx(st, 'xp', collector.position.x, 1.0, collector.position.z, 0.7);
    grantXp(st, amount);
  });
}

export function stepSimulation(
  state: SimulationState,
  commands: readonly VehicleCommand[],
  dt: number,
): void {
  if (state.phase !== 'playing') {
    return;
  }
  if (state.isPausedForLevelUp) {
    stepLevelUpTimeout(state, dt);
    return;
  }

  state.screenShake = Math.max(0, state.screenShake - dt * 1.45);
  if (state.poiBannerTimer > 0) {
    state.poiBannerTimer = Math.max(0, state.poiBannerTimer - dt);
    if (state.poiBannerTimer <= 0) {
      state.poiBannerText = '';
      state.poiBannerKind = '';
    }
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.elapsedTime += dt;
  syncActiveChunks(state.chunkMap, state.vehicles);

  for (let i = 0; i < state.vehicles.length; i += 1) {
    const vehicle = state.vehicles[i];
    if (vehicle.destroyed) {
      vehicle.speed = 0;
      vehicle.velocity.x = 0;
      vehicle.velocity.z = 0;
      vehicle.isBoosting = false;
      vehicle.muzzleFlashTimer = 0;
      vehicle.auxTurretFlashTimer = 0;
      continue;
    }
    if (vehicle.disconnected) {
      vehicle.disconnectTimer = Math.max(0, vehicle.disconnectTimer - dt);
    }
    const cmd = vehicle.disconnected
      ? computeAutopilotCommand(state, vehicle, autopilotCmd)
      : findCommand(commands, vehicle.id);
    const config = VEHICLES[vehicle.typeId];
    const weapon = PRIMARY_WEAPONS[vehicle.weaponId];
    const lvlIdx = Math.max(0, Math.min(vehicle.weaponLevel - 1, MAX_WEAPON_LEVEL - 1));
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

    const mudTiresLvl = vehicle.passiveLevels.mud_tires;
    const mudResist =
      mudTiresLvl > 0 ? PASSIVE_STATS.mud_tires.slowResist[mudTiresLvl - 1] : 0;
    const turnBonusMul =
      mudTiresLvl > 0 ? 1 + PASSIVE_STATS.mud_tires.turnBonus[mudTiresLvl - 1] : 1;
    const nitroLvl = vehicle.passiveLevels.nitro;
    const nitroSpeedMul =
      nitroLvl > 0 ? 1 + PASSIVE_STATS.nitro.boostSpeedBonus[nitroLvl - 1] : 1;
    const radiatorLvl = vehicle.passiveLevels.radiator;
    const boostDurMul =
      radiatorLvl > 0
        ? 1 + PASSIVE_STATS.radiator.boostDurationBonus[radiatorLvl - 1]
        : 1;
    const boostCdMul =
      radiatorLvl > 0
        ? 1 - PASSIVE_STATS.radiator.boostCooldownReduction[radiatorLvl - 1]
        : 1;
    const reloadLvl = vehicle.passiveLevels.quick_loader;
    const reloadMul =
      reloadLvl > 0 ? 1 - PASSIVE_STATS.quick_loader.reloadReduction[reloadLvl - 1] : 1;
    const scopeLvl = vehicle.passiveLevels.scope;
    const scopeMul =
      scopeLvl > 0 ? 1 + PASSIVE_STATS.scope.rangeBonus[scopeLvl - 1] : 1;

    const rawSurfaceMul = vehicle.isBoosting
      ? 1
      : vehicle.inRiver
        ? MAP_CONFIG.riverSlowFactor
        : vehicle.inMud
          ? MAP_CONFIG.mudSlowFactor
          : 1;
    const surfaceMul = 1 - (1 - rawSurfaceMul) * (1 - mudResist);
    const effectiveMaxSpeed = config.maxSpeed * speedMul * surfaceMul;

    vehicle.damageCooldown = Math.max(0, vehicle.damageCooldown - dt);
    vehicle.hitFlashTimer = Math.max(0, vehicle.hitFlashTimer - dt);
    vehicle.healFlashTimer = Math.max(0, vehicle.healFlashTimer - dt);
    vehicle.invulnTimer = Math.max(0, vehicle.invulnTimer - dt);
    vehicle.electricFenceCooldown = Math.max(0, vehicle.electricFenceCooldown - dt);
    vehicle.moncongCooldown = Math.max(0, vehicle.moncongCooldown - dt);

    // Passive HP regeneration (Bengkel Darurat)
    const repairLvl = vehicle.passiveLevels.field_repair;
    if (!vehicle.destroyed && repairLvl > 0 && vehicle.hp < vehicle.maxHp) {
      vehicle.hp = Math.min(
        vehicle.maxHp,
        vehicle.hp + PASSIVE_STATS.field_repair.hpPerSec[repairLvl - 1] * dt,
      );
    }

    // Passive Energy Shield recharge
    if (
      !vehicle.destroyed &&
      vehicle.passiveLevels.energy_shield > 0 &&
      !vehicle.shieldReady
    ) {
      vehicle.shieldCooldown = Math.max(0, vehicle.shieldCooldown - dt);
      if (vehicle.shieldCooldown <= 0) {
        vehicle.shieldReady = true;
      }
    }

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
        vehicle.boostCooldown = config.boostCooldown * boostCdMul;
      }
    } else if (vehicle.boostCooldown > 0) {
      vehicle.boostCooldown = Math.max(0, vehicle.boostCooldown - dt);
    }

    if (cmd?.boost && !vehicle.isBoosting && vehicle.boostCooldown <= 0) {
      vehicle.isBoosting = true;
      vehicle.boostRemaining = config.boostDuration * boostDurMul;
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
      let turnRate = baseTurnRate * turnBonusMul * (1 + turnUrgency * 0.45);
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
      const boostTarget =
        effectiveMaxSpeed * config.boostSpeedMultiplier * nitroSpeedMul;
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

    // Trigger Points of Interest (Peti Suplai, Pos Ronda, Altar Keramat)
    const pois = state.chunkMap.activePois;
    for (let poiIdx = pois.length - 1; poiIdx >= 0; poiIdx -= 1) {
      const poi = pois[poiIdx];
      if (poi.claimed) continue;
      const pCfg = POI_CONFIGS[poi.typeId];
      const pdx = vehicle.position.x - poi.x;
      const pdz = vehicle.position.z - poi.z;
      const trigR = vehicle.collisionRadius + pCfg.triggerRadius;
      if (pdx * pdx + pdz * pdz > trigR * trigR) continue;

      poi.claimed = true;
      state.chunkMap.claimedPoiIds.add(poi.id);
      state.chunkMap.version += 1;

      const diff = DIFFICULTIES[state.difficulty];
      const xpMulTotal =
        diff.xpMul * getDurationXpMul(state.targetDurationSec, state.isEndless);

      if (poi.typeId === 'supply_crate') {
        vehicle.ammo = vehicle.maxAmmo;
        vehicle.reloadRemaining = 0;
        vehicle.boostCooldown = 0;
        vehicle.hp = Math.min(
          vehicle.maxHp,
          vehicle.hp + POI_SPAWN_CONFIG.supplyHealAmount,
        );
        vehicle.healFlashTimer = 0.55;
        const orbXp = Math.max(
          4,
          Math.round(POI_SPAWN_CONFIG.supplyOrbValue * xpMulTotal),
        );
        for (let o = 0; o < POI_SPAWN_CONFIG.supplyOrbCount; o += 1) {
          const a = (o / POI_SPAWN_CONFIG.supplyOrbCount) * Math.PI * 2;
          spawnOrMergeXpOrb(
            state,
            poi.x + Math.cos(a) * 1.5,
            poi.z + Math.sin(a) * 1.5,
            orbXp,
          );
        }
        spawnShockwave(state, 'revive', poi.x, poi.z, 5.8, 0.45, 0xf59e0b);
        emitVfx(state, 'heal', poi.x, 1.0, poi.z, 1.5);
        state.poiBannerKind = 'supply_crate';
        state.poiBannerText = 'PETI SUPLAI! Amunisi Penuh, Boost Siap & Bonus XP!';
        state.poiBannerTimer = 3.4;
      } else if (poi.typeId === 'pos_ronda') {
        for (let v2 = 0; v2 < state.vehicles.length; v2 += 1) {
          const ally = state.vehicles[v2];
          if (ally.destroyed) continue;
          const adx = ally.position.x - poi.x;
          const adz = ally.position.z - poi.z;
          if (ally.id === vehicle.id || adx * adx + adz * adz <= 144) {
            ally.hp = Math.min(
              ally.maxHp,
              ally.hp + Math.round(ally.maxHp * POI_SPAWN_CONFIG.posRondaHealRatio),
            );
            ally.healFlashTimer = 0.85;
          }
        }
        const pushR = POI_SPAWN_CONFIG.posRondaPushRadius;
        const pushRSq = pushR * pushR;
        const allEnemies = state.enemies;
        for (let ei = 0; ei < allEnemies.length; ei += 1) {
          const e = allEnemies[ei];
          if (!e.active) continue;
          const ex = e.position.x - poi.x;
          const ez = e.position.z - poi.z;
          const dSq = ex * ex + ez * ez;
          if (dSq > pushRSq) continue;
          const inv = 1 / (dSq > 0.0001 ? Math.sqrt(dSq) : 1);
          e.knockbackVx += ex * inv * 16;
          e.knockbackVz += ez * inv * 16;
        }
        spawnShockwave(state, 'kentongan', poi.x, poi.z, pushR, 0.52, 0x34d399);
        emitVfx(state, 'heal', poi.x, 1.2, poi.z, 1.9);
        state.poiBannerKind = 'pos_ronda';
        state.poiBannerText = 'POS RONDA! Kendaraan Diperbaiki (+55% HP)!';
        state.poiBannerTimer = 3.4;
      } else {
        // Altar Keramat: guaranteed rare-boosted upgrade + cursed ambush horde!
        state.nextLevelUpRareBoost = true;
        state.pendingLevelUps += 1;
        const hordeCount = POI_SPAWN_CONFIG.altarHordeCount;
        for (let h = 0; h < hordeCount; h += 1) {
          if (state.activeEnemyCount >= ENEMY_POOL_SIZE - 2) break;
          const a = (h / hordeCount) * Math.PI * 2 + nextRandom(state) * 0.35;
          const d = 13 + nextRandom(state) * 4;
          spawnEnemy(
            state,
            pickScheduledMonsterType(state),
            poi.x + Math.cos(a) * d,
            poi.z + Math.sin(a) * d,
            nextRandom(state) * Math.PI * 2,
          );
        }
        if (state.activeEnemyCount < ENEMY_POOL_SIZE - 1) {
          spawnEnemy(
            state,
            pickScheduledMonsterType(state),
            poi.x + 14.5,
            poi.z,
            0.5,
            pickRandomEliteTrait(state),
          );
        }
        spawnShockwave(state, 'horn', poi.x, poi.z, 10.5, 0.55, 0xc084fc);
        emitVfx(state, 'slam', poi.x, 1.0, poi.z, 1.8);
        state.screenShake = Math.max(state.screenShake, 0.35);
        state.poiBannerKind = 'altar';
        state.poiBannerText = 'ALTAR KERAMAT! Upgrade Langka + Gerombolan Terbangun!';
        state.poiBannerTimer = 3.8;
        if (!state.isPausedForLevelUp && state.phase === 'playing') {
          openNextLevelUp(state);
        }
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
      vehicle.reloadRemaining = weapon.reloadDuration * reloadMul;
    }

    let shouldFire = false;
    const effectiveRange = weapon.range * scopeMul;
    if (vehicle.autoMode) {
      const rangeSq = effectiveRange * effectiveRange;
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
      const muzzleDist = vehicle.length * 0.35 + 0.55;
      const damage =
        weapon.damage *
        pStats.damageMul[lvlIdx] *
        (vehicle.autoMode ? 1 : weapon.manualDamageBonus);
      const isMax = vehicle.weaponLevel >= TREE_BREAK_LEVEL;
      const pellets = Math.max(1, weapon.pellets);
      const isTombak = vehicle.evolutions.tombak_rantai && vehicle.weaponId === 'harpoon';
      const isPetasanRenteng =
        vehicle.evolutions.petasan_renteng && vehicle.weaponId === 'firecracker_cannon';
      const isAirTujuh =
        vehicle.evolutions.air_tujuh_sumur && vehicle.weaponId === 'flower_sprayer';
      const bulletVisualKind =
        vehicle.weaponId === 'flamethrower'
          ? 'flame'
          : vehicle.weaponId === 'harpoon'
            ? 'spear'
            : vehicle.weaponId === 'bamboo_bow'
              ? 'arrow'
              : vehicle.weaponId === 'firecracker_cannon'
                ? 'cracker'
                : vehicle.weaponId === 'flower_sprayer'
                  ? 'water'
                  : 'bullet';

      for (let p = 0; p < pellets; p += 1) {
        const fanOffset =
          pellets > 1
            ? ((p / (pellets - 1)) - 0.5) * weapon.fanSpreadRad
            : 0;
        const spread = (nextRandom(state) - 0.5) * 2 * weapon.spreadRad;
        const shotAngle = vehicle.aimAngle + fanOffset + spread;
        const shotDirX = -Math.sin(shotAngle);
        const shotDirZ = -Math.cos(shotAngle);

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
          effectiveRange,
          isMax,
          {
            pierceLeft: isTombak ? 10 : weapon.pierceCount,
            explosionRadius: weapon.explosionRadius * (isPetasanRenteng ? 1.25 : 1),
            slowFactor: weapon.slowFactor,
            slowDuration: weapon.slowDuration,
            knockback: weapon.knockback,
            colorHex: isAirTujuh ? 0x34d399 : weapon.bulletColorHex,
            scale: weapon.bulletScale * (isTombak ? 1.25 : 1),
            healsOwner: isAirTujuh,
            dragsEnemies: isTombak,
            clusterCount: isPetasanRenteng ? 3 : 0,
            visualKind: bulletVisualKind,
          },
        );
      }

      vehicle.ammo -= 1;
      vehicle.fireCooldown = 1 / (weapon.fireRate * pStats.fireRateMul[lvlIdx]);
      vehicle.muzzleFlashTimer = 0.045;

      if (vehicle.ammo <= 0) {
        vehicle.reloadRemaining = weapon.reloadDuration * reloadMul;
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
            vehicle.weaponLevel >= TREE_BREAK_LEVEL,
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
  stepTeamRevives(state, dt);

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
    state.levelUpTimer = 0;
    state.playerLevelUps = {};
    state.levelUpChoices = [];
    state.phase = 'defeat';
  } else if (!state.isEndless && state.elapsedTime >= state.targetDurationSec) {
    state.isPausedForLevelUp = false;
    state.pendingLevelUps = 0;
    state.levelUpTimer = 0;
    state.playerLevelUps = {};
    state.levelUpChoices = [];
    state.phase = 'victory';
  }
}

function stepTeamRevives(state: SimulationState, dt: number): void {
  const vehicles = state.vehicles;
  if (vehicles.length <= 1) {
    return;
  }
  const radSq = COOP_CONFIG.reviveRadius * COOP_CONFIG.reviveRadius;
  for (let i = 0; i < vehicles.length; i += 1) {
    const downed = vehicles[i];
    if (!downed.destroyed) {
      downed.reviveProgress = 0;
      downed.beingRevived = false;
      continue;
    }

    let helperNear = false;
    for (let j = 0; j < vehicles.length; j += 1) {
      if (i === j) continue;
      const ally = vehicles[j];
      if (ally.destroyed || ally.speed > COOP_CONFIG.reviveMaxSpeed) continue;
      const dx = ally.position.x - downed.position.x;
      const dz = ally.position.z - downed.position.z;
      if (dx * dx + dz * dz <= radSq) {
        helperNear = true;
        break;
      }
    }

    if (helperNear) {
      downed.beingRevived = true;
      downed.reviveProgress = Math.min(
        1,
        downed.reviveProgress + dt / COOP_CONFIG.reviveDurationSec,
      );
      if (downed.reviveProgress >= 1) {
        downed.destroyed = false;
        downed.reviveProgress = 0;
        downed.beingRevived = false;
        downed.hp = Math.max(1, Math.round(downed.maxHp * COOP_CONFIG.reviveHpRatio));
        downed.invulnTimer = COOP_CONFIG.reviveInvulnSec;
        downed.healFlashTimer = 0.9;
        downed.ammo = downed.maxAmmo;
        downed.reloadRemaining = 0;
        spawnShockwave(
          state,
          'revive',
          downed.position.x,
          downed.position.z,
          COOP_CONFIG.reviveKnockbackRadius,
          0.55,
          0x34d399,
        );
        emitVfx(state, 'revive', downed.position.x, 1.0, downed.position.z, 1.6);
        state.screenShake = Math.max(state.screenShake, 0.25);

        const kbR = COOP_CONFIG.reviveKnockbackRadius;
        const kbRSq = kbR * kbR;
        const enemies = state.enemies;
        for (let eIdx = 0; eIdx < enemies.length; eIdx += 1) {
          const e = enemies[eIdx];
          if (!e.active) continue;
          const edx = e.position.x - downed.position.x;
          const edz = e.position.z - downed.position.z;
          const dSq = edx * edx + edz * edz;
          if (dSq <= kbRSq) {
            const inv = 1 / (Math.sqrt(dSq) || 0.01);
            e.knockbackVx += edx * inv * 16;
            e.knockbackVz += edz * inv * 16;
          }
        }
        state.poiBannerText = `${(downed.displayName ?? 'REKAN').toUpperCase()} DIHIDUPKAN KEMBALI!`;
        state.poiBannerTimer = 2.6;
        state.poiBannerKind = 'pos_ronda';
      }
    } else {
      downed.beingRevived = false;
      downed.reviveProgress = Math.max(
        0,
        downed.reviveProgress -
          (dt / COOP_CONFIG.reviveDurationSec) * COOP_CONFIG.reviveDecayRate,
      );
    }
  }
}
