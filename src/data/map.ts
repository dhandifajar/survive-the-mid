export type MapPropTypeId =
  | 'tree_beringin'
  | 'tree_pine'
  | 'tree_dead'
  | 'rock_a'
  | 'rock_b'
  | 'grave_fence'
  | 'mud_puddle';

export interface MapPropConfig {
  id: MapPropTypeId;
  meshName: string;
  secondaryMeshName?: string;
  isSolid: boolean;
  isTree: boolean;
  isMud: boolean;
  blocksBullets: boolean;
  collisionRadius: number;
  canopyRadius: number;
  canopyHeight: number;
  treeHp?: number;
  minScale: number;
  maxScale: number;
  shadowRadius: number;
  instanceCapacity: number;
  spawnWeight: number;
}

export const MAP_PROP_IDS: readonly MapPropTypeId[] = [
  'tree_beringin',
  'tree_pine',
  'tree_dead',
  'rock_a',
  'rock_b',
  'grave_fence',
  'mud_puddle',
];

export const MAP_PROPS: Record<MapPropTypeId, MapPropConfig> = {
  tree_beringin: {
    id: 'tree_beringin',
    meshName: 'Tree_BeringinMesh',
    isSolid: true,
    isTree: true,
    isMud: false,
    blocksBullets: true,
    collisionRadius: 0.95,
    canopyRadius: 3.8,
    canopyHeight: 4.5,
    treeHp: 95,
    minScale: 0.85,
    maxScale: 1.15,
    shadowRadius: 2.6,
    instanceCapacity: 140,
    spawnWeight: 18,
  },
  tree_pine: {
    id: 'tree_pine',
    meshName: 'Tree_PineDarkMesh',
    isSolid: true,
    isTree: true,
    isMud: false,
    blocksBullets: true,
    collisionRadius: 0.7,
    canopyRadius: 2.3,
    canopyHeight: 3.8,
    treeHp: 60,
    minScale: 0.85,
    maxScale: 1.2,
    shadowRadius: 1.65,
    instanceCapacity: 140,
    spawnWeight: 26,
  },
  tree_dead: {
    id: 'tree_dead',
    meshName: 'Tree_DeadGnarledMesh',
    isSolid: true,
    isTree: true,
    isMud: false,
    blocksBullets: true,
    collisionRadius: 0.65,
    canopyRadius: 2.0,
    canopyHeight: 3.2,
    treeHp: 50,
    minScale: 0.85,
    maxScale: 1.15,
    shadowRadius: 1.3,
    instanceCapacity: 140,
    spawnWeight: 16,
  },
  rock_a: {
    id: 'rock_a',
    meshName: 'Rock_BoulderAMesh',
    isSolid: true,
    isTree: false,
    isMud: false,
    blocksBullets: true,
    collisionRadius: 1.05,
    canopyRadius: 0,
    canopyHeight: 0,
    minScale: 0.85,
    maxScale: 1.2,
    shadowRadius: 1.35,
    instanceCapacity: 140,
    spawnWeight: 14,
  },
  rock_b: {
    id: 'rock_b',
    meshName: 'Rock_BoulderBMesh',
    isSolid: true,
    isTree: false,
    isMud: false,
    blocksBullets: true,
    collisionRadius: 0.78,
    canopyRadius: 0,
    canopyHeight: 0,
    minScale: 0.85,
    maxScale: 1.2,
    shadowRadius: 1.0,
    instanceCapacity: 140,
    spawnWeight: 14,
  },
  grave_fence: {
    id: 'grave_fence',
    meshName: 'Grave_FenceMesh',
    isSolid: true,
    isTree: false,
    isMud: false,
    blocksBullets: false,
    collisionRadius: 1.1,
    canopyRadius: 0,
    canopyHeight: 0,
    minScale: 0.9,
    maxScale: 1.1,
    shadowRadius: 1.35,
    instanceCapacity: 80,
    spawnWeight: 6,
  },
  mud_puddle: {
    id: 'mud_puddle',
    meshName: 'Mud_PuddleBank',
    secondaryMeshName: 'Mud_PuddleWet',
    isSolid: false,
    isTree: false,
    isMud: true,
    blocksBullets: false,
    collisionRadius: 1.45,
    canopyRadius: 0,
    canopyHeight: 0,
    minScale: 0.95,
    maxScale: 1.35,
    shadowRadius: 0,
    instanceCapacity: 80,
    spawnWeight: 10,
  },
};

export const MAP_CONFIG = {
  defaultSeed: 20270101,
  chunkSize: 32,
  activeChunkRadius: 2,
  spawnSafeRadius: 12,
  minPropSpacing: 6.5,
  propsPerChunkMin: 5,
  propsPerChunkMax: 8,
  mudSlowFactor: 0.58,
  riverSlowFactor: 0.68,
  treeFadeCapacity: 16,
  propShadowCapacity: 260,
} as const;

export const HEALTH_PICKUP_CONFIG = {
  spawnChancePerChunk: 0.24,
  minSpawnDistance: 18,
  pickupRadius: 1.75,
  healAmount: 25,
  maxHpBonus: 6,
  instanceCapacity: 24,
} as const;
