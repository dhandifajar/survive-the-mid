// Pure TypeScript procedural terrain math (NO Three.js, DOM, window, or performance).

export const TERRAIN_WATER_LEVEL = -0.32;

export interface TerrainSample {
  height: number;
  riverFactor: number;
  roadFactor: number;
  mudFactor: number;
  slopeX: number;
  slopeZ: number;
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function seedPhase(seed: number): number {
  return ((seed & 0xffff) / 65536) * Math.PI * 2;
}

function evalCore(
  x: number,
  z: number,
  seed: number,
): { height: number; riverFactor: number; roadFactor: number; mudFactor: number } {
  const ph = seedPhase(seed);

  // Winding north-south muddy forestry dirt road passing cleanly through spawn (0, 0)
  const roadOffsetAtZero = Math.sin(ph * 0.7) * 6.5 + Math.sin(ph * 1.3) * 3.0;
  const roadCenterX =
    Math.sin(z * 0.024 + ph * 0.7) * 6.5 +
    Math.sin(z * 0.055 + ph * 1.3) * 3.0 -
    roadOffsetAtZero;
  const distRoad = Math.abs(x - roadCenterX);
  const roadFactor = 1 - smoothstep(2.4, 5.2, distRoad);

  // Winding shallow forest river repeating periodically every 96m in X
  // Nearest channel flows cleanly around x ≈ +24m east of spawn
  const riverPeriod = 96;
  const riverMeander =
    Math.sin(z * 0.032 + ph) * 8.5 +
    Math.sin(z * 0.071 + ph * 1.9) * 3.2;
  const riverBaseX = 24 + riverMeander;
  let dxRiver = (x - riverBaseX) % riverPeriod;
  if (dxRiver > riverPeriod * 0.5) dxRiver -= riverPeriod;
  if (dxRiver < -riverPeriod * 0.5) dxRiver += riverPeriod;
  const distRiver = Math.abs(dxRiver);

  // Smooth river channel (core <= 4.2m, wet bank transition out to 7.7m)
  const riverHalfWidth = 4.2;
  const riverFactor = 1 - smoothstep(riverHalfWidth - 0.6, riverHalfWidth + 3.5, distRiver);

  // Rolling multi-octave forest hills (±2.0m relief)
  const hillA = Math.sin(x * 0.041 + z * 0.029 + ph) * 1.05;
  const hillB = Math.cos(x * 0.073 - z * 0.058 + ph * 1.7) * 0.55;
  const hillC = Math.sin(x * 0.13 + z * 0.11 + ph * 2.3) * 0.25;
  const rawHill = hillA + hillB + hillC + 0.35;

  // Keep spawn clearing gently flattened so the run opens cleanly
  const spawnDist = Math.hypot(x, z);
  const spawnFlat = smoothstep(4, 15, spawnDist);
  let height = rawHill * (0.18 + 0.82 * spawnFlat);

  // Gently level the forestry dirt road
  height = height * (1 - roadFactor * 0.68) + 0.04 * (roadFactor * 0.68);

  // Carve river channel smoothly below water level (shallower ford where road crosses river)
  const isFord = roadFactor > 0.35;
  const riverBedTarget = isFord ? -0.44 : -0.78;
  const bankBlend = smoothstep(0.18, 0.92, riverFactor);
  height = height * (1 - bankBlend) + riverBedTarget * bankBlend;

  // Muddy wet patches along damp dirt road stretches and riverbanks
  const mudNoise =
    0.5 +
    0.32 * Math.sin(x * 0.095 + z * 0.088 + ph * 2.1) +
    0.18 * Math.cos(x * 0.19 - z * 0.16 + ph * 0.9);
  const roadMud = roadFactor * smoothstep(0.46, 0.82, mudNoise);
  const bankMud = smoothstep(0.08, 0.55, riverFactor) * (1 - smoothstep(0.6, 0.95, riverFactor));
  const mudFactor = clamp01(Math.max(roadMud, bankMud * 0.92));

  return { height, riverFactor, roadFactor, mudFactor };
}

export function getTerrainHeight(x: number, z: number, seed: number): number {
  return evalCore(x, z, seed).height;
}

export function sampleTerrain(
  x: number,
  z: number,
  seed: number,
  out?: TerrainSample,
): TerrainSample {
  const c = evalCore(x, z, seed);
  const eps = 0.5;
  const hx = evalCore(x + eps, z, seed).height;
  const hz = evalCore(x, z + eps, seed).height;
  const slopeX = (hx - c.height) / eps;
  const slopeZ = (hz - c.height) / eps;

  if (out) {
    out.height = c.height;
    out.riverFactor = c.riverFactor;
    out.roadFactor = c.roadFactor;
    out.mudFactor = c.mudFactor;
    out.slopeX = slopeX;
    out.slopeZ = slopeZ;
    return out;
  }
  return {
    height: c.height,
    riverFactor: c.riverFactor,
    roadFactor: c.roadFactor,
    mudFactor: c.mudFactor,
    slopeX,
    slopeZ,
  };
}
