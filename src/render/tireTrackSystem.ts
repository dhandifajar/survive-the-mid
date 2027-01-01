import * as THREE from 'three';
import { sampleTerrain, type TerrainSample } from '../simulation/terrain';
import type { VehicleState } from '../simulation/types';

const TRACK_CAPACITY = 360; // 180 pairs of rear wheel marks
const TRACK_LIFE = 11.0;
const TRACK_FADE_TAIL = 2.5;
const TRACK_SPACING = 0.62;
const REAR_OFFSET = -1.15;
const HALF_TRACK_WIDTH = 0.78;

interface TrackSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  age: number;
  width: number;
  length: number;
  r: number;
  g: number;
  b: number;
}

interface VehicleTrackCursor {
  initialized: boolean;
  lastX: number;
  lastZ: number;
  wetTimer: number;
}

function createTreadTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft outer fade along length (y) so stamped segments join seamlessly
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  // Twin tire tread bars
  ctx.fillRect(10, 0, 17, size);
  ctx.fillRect(37, 0, 17, size);

  // Subtle chevron notches
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  for (let y = 6; y < size; y += 14) {
    ctx.fillRect(8, y, 21, 3);
    ctx.fillRect(35, y + 4, 21, 3);
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class TireTrackSystem {
  private readonly slots: TrackSlot[];
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();
  private readonly cursors = new Map<string, VehicleTrackCursor>();
  private readonly terrainTmp: TerrainSample = {
    height: 0,
    riverFactor: 0,
    roadFactor: 0,
    mudFactor: 0,
    slopeX: 0,
    slopeZ: 0,
  };
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private cursorIdx = 0;

  constructor(scene: THREE.Scene) {
    this.slots = new Array(TRACK_CAPACITY);
    for (let i = 0; i < TRACK_CAPACITY; i += 1) {
      this.slots[i] = {
        active: false,
        x: 0,
        y: 0,
        z: 0,
        heading: 0,
        pitch: 0,
        roll: 0,
        age: 0,
        width: 0.42,
        length: 0.88,
        r: 0.14,
        g: 0.11,
        b: 0.08,
      };
    }

    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const treadTex = createTreadTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: treadTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, TRACK_CAPACITY);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < TRACK_CAPACITY; i += 1) {
      this.mesh.setColorAt(i, this.colorTmp.setRGB(0.14, 0.11, 0.08));
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }

    scene.add(this.mesh);
    this.disposables.push(geo, treadTex, mat);
  }

  private stampMark(
    x: number,
    z: number,
    heading: number,
    seed: number,
    r: number,
    g: number,
    b: number,
    width: number,
    length: number,
  ): void {
    const t = sampleTerrain(x, z, seed, this.terrainTmp);
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    const slopeFwd = t.slopeX * fwdX + t.slopeZ * fwdZ;
    const slopeRight = t.slopeX * rightX + t.slopeZ * rightZ;

    const slot = this.slots[this.cursorIdx];
    this.cursorIdx = (this.cursorIdx + 1) % TRACK_CAPACITY;
    slot.active = true;
    slot.x = x;
    slot.y = t.height + 0.045;
    slot.z = z;
    slot.heading = heading;
    slot.pitch = Math.atan(slopeFwd);
    slot.roll = -Math.atan(slopeRight);
    slot.age = 0;
    slot.width = width;
    slot.length = length;
    slot.r = r;
    slot.g = g;
    slot.b = b;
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
            initialized: false,
            lastX: v.position.x,
            lastZ: v.position.z,
            wetTimer: 0,
          };
          this.cursors.set(v.id, cur);
        }

        if (v.inRiver) {
          cur.wetTimer = 4.0;
        } else if (cur.wetTimer > 0) {
          cur.wetTimer = Math.max(0, cur.wetTimer - dt);
        }

        if (v.destroyed || v.inRiver) {
          cur.lastX = v.position.x;
          cur.lastZ = v.position.z;
          cur.initialized = true;
          continue;
        }

        if (!cur.initialized) {
          cur.initialized = true;
          cur.lastX = v.position.x;
          cur.lastZ = v.position.z;
          continue;
        }

        const dx = v.position.x - cur.lastX;
        const dz = v.position.z - cur.lastZ;
        const dist = Math.hypot(dx, dz);
        if (dist >= TRACK_SPACING) {
          cur.lastX = v.position.x;
          cur.lastZ = v.position.z;

          const fwdX = -Math.sin(v.heading);
          const fwdZ = -Math.cos(v.heading);
          const rightX = Math.cos(v.heading);
          const rightZ = -Math.sin(v.heading);

          const isDriftOrBoost = v.isBoosting || Math.abs(v.steerAngle) > 0.35;
          let r = 0.24;
          let g = 0.2;
          let b = 0.14;
          let width = 0.4;
          if (v.inMud) {
            r = 0.14;
            g = 0.09;
            b = 0.05;
            width = 0.5;
          } else if (cur.wetTimer > 0) {
            r = 0.09;
            g = 0.13;
            b = 0.16;
            width = 0.46;
          } else if (isDriftOrBoost) {
            r = 0.08;
            g = 0.07;
            b = 0.06;
            width = 0.48;
          }

          const rx = v.position.x + fwdX * REAR_OFFSET;
          const rz = v.position.z + fwdZ * REAR_OFFSET;
          const len = Math.max(0.82, Math.min(1.35, dist * 1.18));

          this.stampMark(
            rx - rightX * HALF_TRACK_WIDTH,
            rz - rightZ * HALF_TRACK_WIDTH,
            v.heading,
            terrainSeed,
            r,
            g,
            b,
            width,
            len,
          );
          this.stampMark(
            rx + rightX * HALF_TRACK_WIDTH,
            rz + rightZ * HALF_TRACK_WIDTH,
            v.heading,
            terrainSeed,
            r,
            g,
            b,
            width,
            len,
          );
        }
      }
    }

    let writeIdx = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      const s = this.slots[i];
      if (!s.active) continue;
      if (dt > 0) {
        s.age += dt;
        if (s.age >= TRACK_LIFE) {
          s.active = false;
          continue;
        }
      }

      const remaining = TRACK_LIFE - s.age;
      const fade =
        remaining < TRACK_FADE_TAIL
          ? Math.max(0, remaining / TRACK_FADE_TAIL)
          : 1;

      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.order = 'YXZ';
      this.dummy.rotation.set(s.pitch, s.heading, s.roll);
      this.dummy.scale.set(s.width * fade, 1, s.length);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(writeIdx, this.dummy.matrix);
      this.colorTmp.setRGB(s.r, s.g, s.b);
      this.mesh.setColorAt(writeIdx, this.colorTmp);
      writeIdx += 1;
    }

    this.mesh.count = writeIdx;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      this.slots[i].active = false;
    }
    this.cursors.clear();
    this.mesh.count = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
  }
}
