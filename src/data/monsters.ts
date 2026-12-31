export type MonsterTypeId = 'tuyul';

export interface MonsterConfig {
  id: MonsterTypeId;
  name: string;
  maxHp: number;
  speed: number;
  radius: number;
  contactDamage: number;
  knockbackResist: number;
  xpValue: number;
  visualScale: number;
  shadowRadius: number;
  color: number;
  eyeColor: number;
}

export const ENEMY_POOL_SIZE = 400;

export const MONSTERS: Record<MonsterTypeId, MonsterConfig> = {
  tuyul: {
    id: 'tuyul',
    name: 'Tuyul',
    maxHp: 28,
    speed: 6.4,
    radius: 0.5,
    contactDamage: 8,
    knockbackResist: 0.15,
    xpValue: 2,
    visualScale: 1.15,
    shadowRadius: 0.58,
    color: 0x6b8e5a,
    eyeColor: 0xd9f99d,
  },
};

export const SPAWN_CONFIG = {
  defaultTargetCount: 12,
  stressPresets: [12, 200, 400] as const,
  spawnMinDistance: 20,
  spawnMaxDistance: 30,
  relocateDistance: 44,
  normalSpawnInterval: 0.45,
  stressBatchPerTick: 24,
  spatialCellSize: 4,
  enemySeparationStrength: 6.5,
  ramCooldown: 0.25,
} as const;
