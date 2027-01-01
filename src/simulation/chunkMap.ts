import {
  MAP_CONFIG,
  MAP_PROPS,
  MAP_PROP_IDS,
  type MapPropTypeId,
} from '../data/map';
import { sampleTerrain } from './terrain';
import type { VehicleState } from './types';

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
}

export interface MapChunk {
  cx: number;
  cz: number;
  key: string;
  props: MapPropInstance[];
}

export interface ChunkMapState {
  seed: number;
  version: number;
  chunks: Map<string, MapChunk>;
  activeProps: MapPropInstance[];
}

const TOTAL_PROP_WEIGHT = MAP_PROP_IDS.reduce(
  (sum, id) => sum + MAP_PROPS[id].spawnWeight,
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
    });
  }

  return { cx, cz, key: chunkKey(cx, cz), props };
}

export function createChunkMap(seed = MAP_CONFIG.defaultSeed): ChunkMapState {
  return {
    seed,
    version: 0,
    chunks: new Map(),
    activeProps: [],
  };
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
    for (const chunk of map.chunks.values()) {
      for (let i = 0; i < chunk.props.length; i += 1) {
        flat.push(chunk.props[i]);
      }
    }
    map.activeProps = flat;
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
