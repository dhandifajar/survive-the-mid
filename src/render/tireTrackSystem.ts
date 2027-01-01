import * as THREE from 'three';
import { getTerrainHeight } from '../simulation/terrain';
import type { VehicleState } from '../simulation/types';

const MAX_SEGMENTS = 480; // continuous quad segments (2880 verts max, 1 draw call)
const VERTS_PER_SEG = 6;
const TRACK_LIFE = 11.0;
const TRACK_FADE_TAIL = 2.8;
const TRACK_SPACING = 0.32;
const RIBBON_HALF_WIDTH = 0.17;
const TELEPORT_BREAK_DIST = 6.0;

interface RibbonSegment {
  active: boolean;
  // Previous (start) edge left/right
  x0L: number;
  y0L: number;
  z0L: number;
  x0R: number;
  y0R: number;
  z0R: number;
  // Current (end) edge left/right
  x1L: number;
  y1L: number;
  z1L: number;
  x1R: number;
  y1R: number;
  z1R: number;
  // Ages tracked per node so adjacent segments match alpha with zero seams
  age0: number;
  age1: number;
  r0: number;
  g0: number;
  b0: number;
  a0: number;
  r1: number;
  g1: number;
  b1: number;
  a1: number;
}

interface WheelEdgeState {
  hasPrev: boolean;
  xL: number;
  yL: number;
  zL: number;
  xR: number;
  yR: number;
  zR: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

interface VehicleRibbonCursor {
  lastX: number;
  lastZ: number;
  wetTimer: number;
  left: WheelEdgeState;
  right: WheelEdgeState;
}

function emptyEdge(): WheelEdgeState {
  return {
    hasPrev: false,
    xL: 0,
    yL: 0,
    zL: 0,
    xR: 0,
    yR: 0,
    zR: 0,
    r: 0.09,
    g: 0.08,
    b: 0.06,
    a: 0.42,
  };
}

function fadeAlpha(age: number, baseAlpha: number): number {
  const remaining = TRACK_LIFE - age;
  if (remaining <= 0) return 0;
  if (remaining < TRACK_FADE_TAIL) {
    return baseAlpha * (remaining / TRACK_FADE_TAIL);
  }
  return baseAlpha;
}

export class TireTrackSystem {
  private readonly segments: RibbonSegment[];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly cursors = new Map<string, VehicleRibbonCursor>();
  private nextSlot = 0;

  constructor(scene: THREE.Scene) {
    this.segments = new Array(MAX_SEGMENTS);
    for (let i = 0; i < MAX_SEGMENTS; i += 1) {
      this.segments[i] = {
        active: false,
        x0L: 0,
        y0L: 0,
        z0L: 0,
        x0R: 0,
        y0R: 0,
        z0R: 0,
        x1L: 0,
        y1L: 0,
        z1L: 0,
        x1R: 0,
        y1R: 0,
        z1R: 0,
        age0: 0,
        age1: 0,
        r0: 0.09,
        g0: 0.08,
        b0: 0.06,
        a0: 0.42,
        r1: 0.09,
        g1: 0.08,
        b1: 0.06,
        a1: 0.42,
      };
    }

    const totalVerts = MAX_SEGMENTS * VERTS_PER_SEG;
    this.positions = new Float32Array(totalVerts * 3);
    this.colors = new Float32Array(totalVerts * 4);

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 4);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', posAttr);
    this.geometry.setAttribute('color', colAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  private pushWheelPoint(
    edge: WheelEdgeState,
    cx: number,
    cz: number,
    rightX: number,
    rightZ: number,
    halfWidth: number,
    seed: number,
    r: number,
    g: number,
    b: number,
    a: number,
  ): void {
    const xL = cx - rightX * halfWidth;
    const zL = cz - rightZ * halfWidth;
    const xR = cx + rightX * halfWidth;
    const zR = cz + rightZ * halfWidth;
    const yL = getTerrainHeight(xL, zL, seed) + 0.04;
    const yR = getTerrainHeight(xR, zR, seed) + 0.04;

    if (edge.hasPrev) {
      const seg = this.segments[this.nextSlot];
      this.nextSlot = (this.nextSlot + 1) % MAX_SEGMENTS;
      seg.active = true;
      seg.x0L = edge.xL;
      seg.y0L = edge.yL;
      seg.z0L = edge.zL;
      seg.x0R = edge.xR;
      seg.y0R = edge.yR;
      seg.z0R = edge.zR;
      seg.x1L = xL;
      seg.y1L = yL;
      seg.z1L = zL;
      seg.x1R = xR;
      seg.y1R = yR;
      seg.z1R = zR;
      seg.age0 = 0;
      seg.age1 = 0;
      seg.r0 = edge.r;
      seg.g0 = edge.g;
      seg.b0 = edge.b;
      seg.a0 = edge.a;
      seg.r1 = r;
      seg.g1 = g;
      seg.b1 = b;
      seg.a1 = a;
    }

    edge.hasPrev = true;
    edge.xL = xL;
    edge.yL = yL;
    edge.zL = zL;
    edge.xR = xR;
    edge.yR = yR;
    edge.zR = zR;
    edge.r = r;
    edge.g = g;
    edge.b = b;
    edge.a = a;
  }

  public update(
    vehicles: readonly VehicleState[],
    dt: number,
    terrainSeed: number,
  ): void {
    if (dt > 0) {
      for (let i = 0; i < vehicles.length; i += 1) {
        const v = vehicles[i];
        let cur = this.cursors.get(v.id);
        if (!cur) {
          cur = {
            lastX: v.position.x,
            lastZ: v.position.z,
            wetTimer: 0,
            left: emptyEdge(),
            right: emptyEdge(),
          };
          this.cursors.set(v.id, cur);
        }

        if (v.inRiver) {
          cur.wetTimer = 4.0;
        } else if (cur.wetTimer > 0) {
          cur.wetTimer = Math.max(0, cur.wetTimer - dt);
        }

        if (v.destroyed || v.inRiver) {
          cur.left.hasPrev = false;
          cur.right.hasPrev = false;
          cur.lastX = v.position.x;
          cur.lastZ = v.position.z;
          continue;
        }

        const dx = v.position.x - cur.lastX;
        const dz = v.position.z - cur.lastZ;
        const dist = Math.hypot(dx, dz);

        if (dist > TELEPORT_BREAK_DIST) {
          cur.left.hasPrev = false;
          cur.right.hasPrev = false;
          cur.lastX = v.position.x;
          cur.lastZ = v.position.z;
          continue;
        }

        if (!cur.left.hasPrev || dist >= TRACK_SPACING) {
          cur.lastX = v.position.x;
          cur.lastZ = v.position.z;

          const fwdX = -Math.sin(v.heading);
          const fwdZ = -Math.cos(v.heading);
          const rightX = Math.cos(v.heading);
          const rightZ = -Math.sin(v.heading);

          const isDriftOrBoost = v.isBoosting || Math.abs(v.steerAngle) > 0.35;
          let r = 0.09;
          let g = 0.08;
          let b = 0.06;
          let a = 0.42;
          let hw = RIBBON_HALF_WIDTH;

          if (v.inMud) {
            r = 0.07;
            g = 0.05;
            b = 0.03;
            a = 0.62;
            hw = 0.21;
          } else if (cur.wetTimer > 0) {
            r = 0.04;
            g = 0.07;
            b = 0.09;
            a = 0.58;
            hw = 0.19;
          } else if (isDriftOrBoost) {
            r = 0.04;
            g = 0.04;
            b = 0.04;
            a = 0.58;
            hw = 0.2;
          }

          const isTruk = v.typeId === 'truk';
          const rearOffset = -v.length * 0.32;
          const halfTrack = v.width * 0.41;
          const widthScale = isTruk ? 1.28 : 1.0;

          const rx = v.position.x + fwdX * rearOffset;
          const rz = v.position.z + fwdZ * rearOffset;

          this.pushWheelPoint(
            cur.left,
            rx - rightX * halfTrack,
            rz - rightZ * halfTrack,
            rightX,
            rightZ,
            hw * widthScale,
            terrainSeed,
            r,
            g,
            b,
            a,
          );
          this.pushWheelPoint(
            cur.right,
            rx + rightX * halfTrack,
            rz + rightZ * halfTrack,
            rightX,
            rightZ,
            hw * widthScale,
            terrainSeed,
            r,
            g,
            b,
            a,
          );
        }
      }
    }

    const pos = this.positions;
    const col = this.colors;
    let pCur = 0;
    let cCur = 0;
    let vertCount = 0;

    for (let i = 0; i < MAX_SEGMENTS; i += 1) {
      const s = this.segments[i];
      if (!s.active) continue;
      if (dt > 0) {
        s.age0 += dt;
        s.age1 += dt;
        if (s.age1 >= TRACK_LIFE) {
          s.active = false;
          continue;
        }
      }

      const al0 = fadeAlpha(s.age0, s.a0);
      const al1 = fadeAlpha(s.age1, s.a1);
      if (al0 <= 0.004 && al1 <= 0.004) {
        continue;
      }

      // Triangle 1: (0L, 1L, 0R)
      pos[pCur] = s.x0L;
      pos[pCur + 1] = s.y0L;
      pos[pCur + 2] = s.z0L;
      pos[pCur + 3] = s.x1L;
      pos[pCur + 4] = s.y1L;
      pos[pCur + 5] = s.z1L;
      pos[pCur + 6] = s.x0R;
      pos[pCur + 7] = s.y0R;
      pos[pCur + 8] = s.z0R;

      // Triangle 2: (0R, 1L, 1R)
      pos[pCur + 9] = s.x0R;
      pos[pCur + 10] = s.y0R;
      pos[pCur + 11] = s.z0R;
      pos[pCur + 12] = s.x1L;
      pos[pCur + 13] = s.y1L;
      pos[pCur + 14] = s.z1L;
      pos[pCur + 15] = s.x1R;
      pos[pCur + 16] = s.y1R;
      pos[pCur + 17] = s.z1R;
      pCur += 18;

      // RGBA colors for Triangle 1
      col[cCur] = s.r0; col[cCur + 1] = s.g0; col[cCur + 2] = s.b0; col[cCur + 3] = al0;
      col[cCur + 4] = s.r1; col[cCur + 5] = s.g1; col[cCur + 6] = s.b1; col[cCur + 7] = al1;
      col[cCur + 8] = s.r0; col[cCur + 9] = s.g0; col[cCur + 10] = s.b0; col[cCur + 11] = al0;
      // RGBA colors for Triangle 2
      col[cCur + 12] = s.r0; col[cCur + 13] = s.g0; col[cCur + 14] = s.b0; col[cCur + 15] = al0;
      col[cCur + 16] = s.r1; col[cCur + 17] = s.g1; col[cCur + 18] = s.b1; col[cCur + 19] = al1;
      col[cCur + 20] = s.r1; col[cCur + 21] = s.g1; col[cCur + 22] = s.b1; col[cCur + 23] = al1;
      cCur += 24;

      vertCount += VERTS_PER_SEG;
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.setDrawRange(0, vertCount);
  }

  public clear(): void {
    for (let i = 0; i < MAX_SEGMENTS; i += 1) {
      this.segments[i].active = false;
    }
    this.cursors.clear();
    this.nextSlot = 0;
    this.geometry.setDrawRange(0, 0);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.removeFromParent();
  }
}
