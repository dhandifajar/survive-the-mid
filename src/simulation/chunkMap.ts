import {
  HEALTH_PICKUP_CONFIG,
  MAP_CONFIG,
  MAP_PROPS,
  MAP_PROP_IDS,
  POI_IDS,
  POI_CONFIGS,
  POI_SPAWN_CONFIG,
  type MapPropTypeId,
  type PoiTypeId,
} from '../data/map';
import { sampleTerrain } from './terrain';
import type { VehicleState } from './types';

export interface HealthPickupInstance {
  id: number;
  x: number;
  z: number;
  collected: boolean;
}

export interface PoiInstance {
  id: number;
  typeId: PoiTypeId;
  x: number;
  z: number;
  rotY: number;
  claimed: boolean;
}

export interface MapPropInstance {
  id: number;
  typeId: MapPropTypeId;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  radius: number;
  isSolid: boolean;
  isTree: boolean;
  isMud: boolean;
  blocksBullets: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export interface MapChunk {
  cx: number;
  cz: number;
  key: string;
  props: MapPropInstance[];
  healthPickup: HealthPickupInstance | null;
  poi: PoiInstance | null;
}

export interface ChunkMapState {
  seed: number;
  version: number;
  chunks: Map<string, MapChunk>;
  activeProps: MapPropInstance[];
  activeHealthPickups: HealthPickupInstance[];
  activePois: PoiInstance[];
  collectedPickupIds: Set<number>;
  claimedPoiIds: Set<number>;
  destroyedPropIds: Set<number>;
}

const TOTAL_PROP_WEIGHT = MAP_PROP_IDS.reduce(
  (sum, id) => sum + MAP_PROPS[id].spawnWeight,
  0,
);
const TOTAL_POI_WEIGHT = POI_IDS.reduce(
  (sum, id) => sum + POI_CONFIGS[id].spawnWeight,
  0,
);

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

function hashChunkSeed(seed: number, cx: number, cz: number): number {
  let h =
    (Math.imul(seed, 374761393) +
      Math.imul(cx, 668265263) +
      Math.imul(cz, 2147483647)) >>>
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function nextRng(stateObj: { s: number }): number {
  stateObj.s = (Math.imul(stateObj.s, 1664525) + 1013904223) >>> 0;
  return stateObj.s / 4294967296;
}

function pickPropType(rng: { s: number }): MapPropTypeId {
  let roll = nextRng(rng) * TOTAL_PROP_WEIGHT;
  for (let i = 0; i < MAP_PROP_IDS.length; i += 1) {
    const id = MAP_PROP_IDS[i];
    roll -= MAP_PROPS[id].spawnWeight;
    if (roll <= 0) {
      return id;
    }
  }
  return 'tree_pine';
}

function pickPoiType(rng: { s: number }): PoiTypeId {
  let roll = nextRng(rng) * TOTAL_POI_WEIGHT;
  for (let i = 0; i < POI_IDS.length; i += 1) {
    const id = POI_IDS[i];
    roll -= POI_CONFIGS[id].spawnWeight;
    if (roll <= 0) {
      return id;
    }
  }
  return 'supply_crate';
}

function generateChunk(seed: number, cx: number, cz: number): MapChunk {
  const rng = { s: hashChunkSeed(seed, cx, cz) };
  const size = MAP_CONFIG.chunkSize;
  const originX = cx * size;
  const originZ = cz * size;
  const margin = 2.6;
  const safeSq = MAP_CONFIG.spawnSafeRadius * MAP_CONFIG.spawnSafeRadius;
  const minSpacingSq = MAP_CONFIG.minPropSpacing * MAP_CONFIG.minPropSpacing;
  const targetCount =
    MAP_CONFIG.propsPerChunkMin +
    Math.floor(
      nextRng(rng) * (MAP_CONFIG.propsPerChunkMax - MAP_CONFIG.propsPerChunkMin + 1),
    );

  const props: MapPropInstance[] = [];
  const maxAttempts = targetCount * 7;
  let uidCounter = (hashChunkSeed(seed + 7, cx, cz) & 0x00ffffff) << 4;

  for (let attempt = 0; attempt < maxAttempts && props.length < targetCount; attempt += 1) {
    const x = originX + margin + nextRng(rng) * (size - margin * 2);
    const z = originZ + margin + nextRng(rng) * (size - margin * 2);
    if (x * x + z * z < safeSq) {
      continue;
    }

    const typeId = pickPropType(rng);
    const cfg = MAP_PROPS[typeId];

    // Keep river channel and muddy dirt road clear and drivable
    const tSample = sampleTerrain(x, z, seed);
    if (cfg.isSolid && (tSample.riverFactor > 0.25 || tSample.roadFactor > 0.55)) {
      continue;
    }
    if (cfg.isMud && tSample.riverFactor > 0.35) {
      continue;
    }

    // Keep generous driving lanes between solid obstacles inside the chunk
    let tooClose = false;
    for (let i = 0; i < props.length; i += 1) {
      const other = props[i];
      const dx = x - other.x;
      const dz = z - other.z;
      const dSq = dx * dx + dz * dz;
      const reqSq = cfg.isMud || other.isMud ? 4.2 * 4.2 : minSpacingSq;
      if (dSq < reqSq) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) {
      continue;
    }

    const scale = cfg.minScale + nextRng(rng) * (cfg.maxScale - cfg.minScale);
    const rotY = nextRng(rng) * Math.PI * 2;
    uidCounter += 1;

    props.push({
      id: uidCounter,
      typeId,
      x,
      z,
      rotY,
      scale,
      radius: cfg.collisionRadius * scale,
      isSolid: cfg.isSolid,
      isTree: cfg.isTree,
      isMud: cfg.isMud,
      blocksBullets: cfg.blocksBullets,
      hp: cfg.treeHp ?? 0,
      maxHp: cfg.treeHp ?? 0,
      destroyed: false,
    });
  }

  // Deterministic macro-block POI placement (1 POI per 2x2 chunk block = 64m x 64m)
  // Plus 3 guaranteed starter POIs framing spawn so players discover all 3 immediately
  let poi: PoiInstance | null = null;
  const macro = POI_SPAWN_CONFIG.macroBlockChunks;
  const bx = Math.floor(cx / macro);
  const bz = Math.floor(cz / macro);

  let wantsPoi = false;
  let forcedType: PoiTypeId | null = null;

  if (bx === 0 && bz === -1) {
    wantsPoi = cx === 0 && cz === -1;
    forcedType = 'supply_crate';
  } else if (bx === 1 && bz === 0) {
    wantsPoi = cx === 2 && cz === 0;
    forcedType = 'pos_ronda';
  } else if (bx === -1 && bz === 0) {
    wantsPoi = cx === -1 && cz === 0;
    forcedType = 'altar';
  } else if (bx === 0 && bz === 0) {
    wantsPoi = false;
  } else {
    const bRng = { s: hashChunkSeed(seed + 311, bx, bz) };
    const subX = Math.floor(nextRng(bRng) * macro);
    const subZ = Math.floor(nextRng(bRng) * macro);
    wantsPoi = cx === bx * macro + subX && cz === bz * macro + subZ;
  }

  if (wantsPoi) {
    const pRng = { s: hashChunkSeed(seed + 389, cx, cz) };
    const poiType = forcedType ?? pickPoiType(pRng);
    const minDistSq =
      POI_SPAWN_CONFIG.minSpawnDistance * POI_SPAWN_CONFIG.minSpawnDistance;
    let px = originX + size * 0.5;
    let pz = originZ + size * 0.5;

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const tx = originX + 7 + nextRng(pRng) * (size - 14);
      const tz = originZ + 7 + nextRng(pRng) * (size - 14);
      if (tx * tx + tz * tz < minDistSq) continue;
      if (sampleTerrain(tx, tz, seed).riverFactor <= 0.2) {
        px = tx;
        pz = tz;
        break;
      }
    }

    // Clear solid props around the POI so vehicles always have a clean entry lane
    const clearSq = POI_SPAWN_CONFIG.clearingRadius * POI_SPAWN_CONFIG.clearingRadius;
    for (let i = props.length - 1; i >= 0; i -= 1) {
      const pr = props[i];
      if (!pr.isSolid) continue;
      const dx = pr.x - px;
      const dz = pr.z - pz;
      if (dx * dx + dz * dz < clearSq) {
        props.splice(i, 1);
      }
    }

    const id = (hashChunkSeed(seed + 419, cx, cz) & 0x7fffffff) | 1;
    poi = {
      id,
      typeId: poiType,
      x: px,
      z: pz,
      rotY: nextRng(pRng) * Math.PI * 2,
      claimed: false,
    };
  }

  // Dedicated RNG stream for rare scattered terrain Health Buffs
  const pickupRng = { s: hashChunkSeed(seed + 91, cx, cz) };
  let healthPickup: HealthPickupInstance | null = null;
  if (nextRng(pickupRng) < HEALTH_PICKUP_CONFIG.spawnChancePerChunk) {
    const minDistSq =
      HEALTH_PICKUP_CONFIG.minSpawnDistance *
      HEALTH_PICKUP_CONFIG.minSpawnDistance;
    const clearPropSq = 3.2 * 3.2;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const px = originX + margin + nextRng(pickupRng) * (size - margin * 2);
      const pz = originZ + margin + nextRng(pickupRng) * (size - margin * 2);
      if (px * px + pz * pz < minDistSq) {
        continue;
      }
      if (sampleTerrain(px, pz, seed).riverFactor > 0.25) {
        continue;
      }
      if (poi && (px - poi.x) * (px - poi.x) + (pz - poi.z) * (pz - poi.z) < 25) {
        continue;
      }
      let blocked = false;
      for (let i = 0; i < props.length; i += 1) {
        const other = props[i];
        if (!other.isSolid) continue;
        const dx = px - other.x;
        const dz = pz - other.z;
        if (dx * dx + dz * dz < clearPropSq) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        const id = (hashChunkSeed(seed + 137, cx, cz) & 0x7fffffff) | 1;
        healthPickup = { id, x: px, z: pz, collected: false };
        break;
      }
    }
  }

  return { cx, cz, key: chunkKey(cx, cz), props, healthPickup, poi };
}

export function createChunkMap(seed = MAP_CONFIG.defaultSeed): ChunkMapState {
  return {
    seed,
    version: 0,
    chunks: new Map(),
    activeProps: [],
    activeHealthPickups: [],
    activePois: [],
    collectedPickupIds: new Set(),
    claimedPoiIds: new Set(),
    destroyedPropIds: new Set(),
  };
}

export function resetChunkMap(
  map: ChunkMapState,
  vehicles: readonly VehicleState[],
): void {
  map.chunks.clear();
  map.collectedPickupIds.clear();
  map.claimedPoiIds.clear();
  map.destroyedPropIds.clear();
  map.activeProps = [];
  map.activeHealthPickups = [];
  map.activePois = [];
  map.version += 1;
  syncActiveChunks(map, vehicles);
}

export function syncActiveChunks(
  map: ChunkMapState,
  vehicles: readonly VehicleState[],
): boolean {
  const size = MAP_CONFIG.chunkSize;
  const r = MAP_CONFIG.activeChunkRadius;
  const needed = new Set<string>();

  for (let v = 0; v < vehicles.length; v += 1) {
    const veh = vehicles[v];
    const baseCx = Math.floor(veh.position.x / size);
    const baseCz = Math.floor(veh.position.z / size);
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dz = -r; dz <= r; dz += 1) {
        needed.add(chunkKey(baseCx + dx, baseCz + dz));
      }
    }
  }

  let changed = false;

  for (const key of map.chunks.keys()) {
    if (!needed.has(key)) {
      map.chunks.delete(key);
      changed = true;
    }
  }

  for (const key of needed) {
    if (!map.chunks.has(key)) {
      const comma = key.indexOf(',');
      const cx = Number(key.slice(0, comma));
      const cz = Number(key.slice(comma + 1));
      map.chunks.set(key, generateChunk(map.seed, cx, cz));
      changed = true;
    }
  }

  if (changed) {
    const flat: MapPropInstance[] = [];
    const pickups: HealthPickupInstance[] = [];
    const pois: PoiInstance[] = [];
    for (const chunk of map.chunks.values()) {
      for (let i = 0; i < chunk.props.length; i += 1) {
        const prop = chunk.props[i];
        if (map.destroyedPropIds.has(prop.id)) {
          prop.destroyed = true;
          prop.isSolid = false;
          prop.blocksBullets = false;
          continue;
        }
        flat.push(prop);
      }
      if (chunk.healthPickup) {
        const hp = chunk.healthPickup;
        hp.collected = map.collectedPickupIds.has(hp.id);
        if (!hp.collected) {
          pickups.push(hp);
        }
      }
      if (chunk.poi) {
        const p = chunk.poi;
        p.claimed = map.claimedPoiIds.has(p.id);
        if (!p.claimed) {
          pois.push(p);
        }
      }
    }
    map.activeProps = flat;
    map.activeHealthPickups = pickups;
    map.activePois = pois;
    map.version += 1;
  }

  return changed;
}

export function forEachPropInArea(
  map: ChunkMapState,
  x: number,
  z: number,
  radius: number,
  visitor: (prop: MapPropInstance) => void,
): void {
  const size = MAP_CONFIG.chunkSize;
  const pad = radius + 2.5;
  const minCx = Math.floor((x - pad) / size);
  const maxCx = Math.floor((x + pad) / size);
  const minCz = Math.floor((z - pad) / size);
  const maxCz = Math.floor((z + pad) / size);

  for (let cx = minCx; cx <= maxCx; cx += 1) {
    for (let cz = minCz; cz <= maxCz; cz += 1) {
      const chunk = map.chunks.get(chunkKey(cx, cz));
      if (!chunk) continue;
      const props = chunk.props;
      for (let i = 0; i < props.length; i += 1) {
        visitor(props[i]);
      }
    }
  }
}
