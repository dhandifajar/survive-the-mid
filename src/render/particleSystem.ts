import * as THREE from 'three';
import { getTerrainHeight } from '../simulation/terrain';

const PARTICLE_POOL_SIZE = 450;
const FIREFLY_COUNT = 120;
const FIREFLY_RADIUS = 38;

const SAND_AMBIENT_COUNT = 130;
const SAND_WHEEL_COUNT = 130;
const SAND_GRAIN_COUNT = SAND_AMBIENT_COUNT + SAND_WHEEL_COUNT;
const SAND_RADIUS = 26;

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

interface SandGrainSlot {
  active: boolean;
  ambient: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  r: number;
  g: number;
  b: number;
}

export class ParticleSystem {
  private readonly particles: ParticleSlot[];
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();

  private readonly fireflies: THREE.Points;
  private readonly fireflyOffsets: Float32Array;
  private readonly fireflyBasePos: Float32Array;
  private readonly fireflyPositions: Float32Array;
  private readonly fireflyGeo: THREE.BufferGeometry;
  private readonly fireflyMat: THREE.PointsMaterial;

  // Real-time granular sand / dust simulation (1 Points draw call)
  private readonly sandGrains: SandGrainSlot[];
  private readonly sandPoints: THREE.Points;
  private readonly sandPositions: Float32Array;
  private readonly sandColors: Float32Array;
  private readonly sandGeo: THREE.BufferGeometry;
  private readonly sandMat: THREE.PointsMaterial;
  private sandWheelCursor = 0;

  private readonly disposables: Array<{ dispose: () => void }> = [];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    this.particles = new Array(PARTICLE_POOL_SIZE);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
      this.particles[i] = {
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.4,
        size: 0.15,
        gravity: 9,
        r: 1,
        g: 1,
        b: 1,
      };
    }

    const pGeo = new THREE.OctahedronGeometry(0.5, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
      this.mesh.setColorAt(i, this.colorTmp.setRGB(1, 1, 1));
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    scene.add(this.mesh);
    this.disposables.push(pGeo, pMat);

    // Ambient Nusantara forest fireflies (1 draw call)
    this.fireflyBasePos = new Float32Array(FIREFLY_COUNT * 3);
    this.fireflyPositions = new Float32Array(FIREFLY_COUNT * 3);
    this.fireflyOffsets = new Float32Array(FIREFLY_COUNT);

    for (let i = 0; i < FIREFLY_COUNT; i += 1) {
      const x = (Math.random() - 0.5) * FIREFLY_RADIUS * 2;
      const y = 0.6 + Math.random() * 4.2;
      const z = (Math.random() - 0.5) * FIREFLY_RADIUS * 2;
      this.fireflyBasePos[i * 3] = x;
      this.fireflyBasePos[i * 3 + 1] = y;
      this.fireflyBasePos[i * 3 + 2] = z;
      this.fireflyPositions[i * 3] = x;
      this.fireflyPositions[i * 3 + 1] = y;
      this.fireflyPositions[i * 3 + 2] = z;
      this.fireflyOffsets[i] = Math.random() * Math.PI * 2;
    }

    this.fireflyGeo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(this.fireflyPositions, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    this.fireflyGeo.setAttribute('position', attr);

    // Soft radial glow sprite generated on offscreen canvas
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 32;
    spriteCanvas.height = 32;
    const sCtx = spriteCanvas.getContext('2d')!;
    const grad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 16);
    grad.addColorStop(0, 'rgba(254, 249, 195, 1)');
    grad.addColorStop(0.35, 'rgba(190, 242, 100, 0.85)');
    grad.addColorStop(1, 'rgba(132, 204, 22, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 32, 32);
    const spriteTex = new THREE.CanvasTexture(spriteCanvas);

    this.fireflyMat = new THREE.PointsMaterial({
      map: spriteTex,
      size: 0.72,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xd9f99d,
    });

    this.fireflies = new THREE.Points(this.fireflyGeo, this.fireflyMat);
    this.fireflies.frustumCulled = false;
    scene.add(this.fireflies);
    this.disposables.push(this.fireflyGeo, this.fireflyMat, spriteTex);

    // Real-time granular sand/dust simulation (wind-drifted + wheel-displaced)
    this.sandGrains = new Array(SAND_GRAIN_COUNT);
    this.sandPositions = new Float32Array(SAND_GRAIN_COUNT * 3);
    this.sandColors = new Float32Array(SAND_GRAIN_COUNT * 3);

    for (let i = 0; i < SAND_GRAIN_COUNT; i += 1) {
      const isAmbient = i < SAND_AMBIENT_COUNT;
      const sx = isAmbient ? (Math.random() - 0.5) * SAND_RADIUS * 2 : 0;
      const sz = isAmbient ? (Math.random() - 0.5) * SAND_RADIUS * 2 : 0;
      const sy = isAmbient ? 0.14 + Math.random() * 0.95 : -999;
      const tint = 0.75 + Math.random() * 0.25;
      this.sandGrains[i] = {
        active: isAmbient,
        ambient: isAmbient,
        x: sx,
        y: sy,
        z: sz,
        vx: 0,
        vy: 0,
        vz: 0,
        age: Math.random() * 4,
        life: 1,
        r: 0.72 * tint,
        g: 0.62 * tint,
        b: 0.44 * tint,
      };
      this.sandPositions[i * 3] = sx;
      this.sandPositions[i * 3 + 1] = sy;
      this.sandPositions[i * 3 + 2] = sz;
      this.sandColors[i * 3] = this.sandGrains[i].r;
      this.sandColors[i * 3 + 1] = this.sandGrains[i].g;
      this.sandColors[i * 3 + 2] = this.sandGrains[i].b;
    }

    this.sandGeo = new THREE.BufferGeometry();
    const sPosAttr = new THREE.BufferAttribute(this.sandPositions, 3);
    sPosAttr.setUsage(THREE.DynamicDrawUsage);
    const sColAttr = new THREE.BufferAttribute(this.sandColors, 3);
    sColAttr.setUsage(THREE.DynamicDrawUsage);
    this.sandGeo.setAttribute('position', sPosAttr);
    this.sandGeo.setAttribute('color', sColAttr);

    const grainCanvas = document.createElement('canvas');
    grainCanvas.width = 24;
    grainCanvas.height = 24;
    const gCtx = grainCanvas.getContext('2d')!;
    const gGrad = gCtx.createRadialGradient(12, 12, 1, 12, 12, 12);
    gGrad.addColorStop(0, 'rgba(255, 248, 224, 1)');
    gGrad.addColorStop(0.45, 'rgba(218, 194, 148, 0.78)');
    gGrad.addColorStop(1, 'rgba(180, 150, 105, 0)');
    gCtx.fillStyle = gGrad;
    gCtx.fillRect(0, 0, 24, 24);
    const grainTex = new THREE.CanvasTexture(grainCanvas);

    this.sandMat = new THREE.PointsMaterial({
      vertexColors: true,
      map: grainTex,
      size: 0.34,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });

    this.sandPoints = new THREE.Points(this.sandGeo, this.sandMat);
    this.sandPoints.frustumCulled = false;
    scene.add(this.sandPoints);
    this.disposables.push(this.sandGeo, this.sandMat, grainTex);
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    gravity: number,
    r: number,
    g: number,
    b: number,
  ): void {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % PARTICLE_POOL_SIZE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.life = life;
    p.size = size;
    p.gravity = gravity;
    p.r = r;
    p.g = g;
    p.b = b;
  }

  public emitWheelSand(
    x: number,
    y: number,
    z: number,
    velX: number,
    velZ: number,
    intensity: number,
    isRoad: boolean,
  ): void {
    const count = intensity > 1.3 ? 4 : 2;
    const clampedInt = Math.min(2.0, Math.max(0.4, intensity));
    for (let i = 0; i < count; i += 1) {
      const idx = SAND_AMBIENT_COUNT + this.sandWheelCursor;
      this.sandWheelCursor = (this.sandWheelCursor + 1) % SAND_WHEEL_COUNT;
      const g = this.sandGrains[idx];
      g.active = true;
      g.ambient = false;
      g.x = x + (Math.random() - 0.5) * 0.45;
      g.y = y + 0.08 + Math.random() * 0.1;
      g.z = z + (Math.random() - 0.5) * 0.45;
      // Kick backward and outward with spray variance
      g.vx = -velX * (0.28 + Math.random() * 0.25) + (Math.random() - 0.5) * 2.8 * clampedInt;
      g.vy = (1.6 + Math.random() * 2.5) * (0.7 + clampedInt * 0.35);
      g.vz = -velZ * (0.28 + Math.random() * 0.25) + (Math.random() - 0.5) * 2.8 * clampedInt;
      g.age = 0;
      g.life = 0.45 + Math.random() * 0.42;

      const shade = 0.72 + Math.random() * 0.32;
      if (isRoad) {
        g.r = 0.86 * shade;
        g.g = 0.67 * shade;
        g.b = 0.42 * shade;
      } else {
        g.r = 0.56 * shade;
        g.g = 0.48 * shade;
        g.b = 0.33 * shade;
      }
    }
  }

  public emitHit(x: number, y: number, z: number): void {
    for (let i = 0; i < 4; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 4.2;
      this.spawn(
        x,
        y,
        z,
        Math.cos(a) * spd,
        2.0 + Math.random() * 3.0,
        Math.sin(a) * spd,
        0.18 + Math.random() * 0.12,
        0.18 + Math.random() * 0.08,
        12,
        2.2,
        1.8,
        0.55,
      );
    }
  }

  public emitKill(x: number, y: number, z: number, scale = 1): void {
    const count = Math.round(9 * Math.min(scale, 2));
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 5.8;
      this.spawn(
        x,
        y,
        z,
        Math.cos(a) * spd,
        3.0 + Math.random() * 4.2,
        Math.sin(a) * spd,
        0.3 + Math.random() * 0.24,
        (0.24 + Math.random() * 0.16) * scale,
        14,
        1.8,
        0.55,
        0.2,
      );
    }
  }

  public emitRam(x: number, y: number, z: number, scale = 1): void {
    const count = Math.round(8 * Math.min(scale, 1.8));
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4.0 + Math.random() * 6.5;
      this.spawn(
        x,
        y,
        z,
        Math.cos(a) * spd,
        2.5 + Math.random() * 4.5,
        Math.sin(a) * spd,
        0.24 + Math.random() * 0.18,
        0.22 * scale,
        15,
        2.4,
        1.3,
        0.35,
      );
    }
  }

  public emitSlam(x: number, y: number, z: number, scale = 1): void {
    const count = 22;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.2;
      const spd = (5.0 + Math.random() * 7.0) * Math.min(scale, 2);
      this.spawn(
        x,
        y,
        z,
        Math.cos(a) * spd,
        3.5 + Math.random() * 4.5,
        Math.sin(a) * spd,
        0.38 + Math.random() * 0.25,
        0.34 * Math.min(scale * 0.65, 1.4),
        14,
        2.4,
        0.65,
        0.22,
      );
    }
  }

  public emitXpPickup(x: number, y: number, z: number): void {
    for (let i = 0; i < 4; i += 1) {
      const a = Math.random() * Math.PI * 2;
      this.spawn(
        x,
        y,
        z,
        Math.cos(a) * 1.8,
        2.8 + Math.random() * 2.2,
        Math.sin(a) * 1.8,
        0.22 + Math.random() * 0.12,
        0.16,
        3,
        0.3,
        2.2,
        2.4,
      );
    }
  }

  public emitBoostDust(x: number, y: number, z: number): void {
    this.spawn(
      x + (Math.random() - 0.5) * 0.5,
      y,
      z + (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 1.8,
      0.8 + Math.random() * 1.2,
      (Math.random() - 0.5) * 1.8,
      0.28 + Math.random() * 0.16,
      0.28 + Math.random() * 0.14,
      1.5,
      0.38,
      0.85,
      1.4,
    );
  }

  public emitEmber(
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    size = 0.15,
  ): void {
    this.spawn(
      x + (Math.random() - 0.5) * 0.25,
      y,
      z + (Math.random() - 0.5) * 0.25,
      (Math.random() - 0.5) * 1.2,
      1.2 + Math.random() * 1.5,
      (Math.random() - 0.5) * 1.2,
      0.22 + Math.random() * 0.18,
      size,
      -0.8,
      r,
      g,
      b,
    );
  }

  public emitWaterSplash(x: number, y: number, z: number): void {
    for (let i = 0; i < 3; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 3.8;
      this.spawn(
        x + (Math.random() - 0.5) * 0.7,
        y + 0.12,
        z + (Math.random() - 0.5) * 0.7,
        Math.cos(a) * spd,
        2.6 + Math.random() * 2.8,
        Math.sin(a) * spd,
        0.26 + Math.random() * 0.16,
        0.19 + Math.random() * 0.09,
        11,
        0.55,
        1.25,
        1.55,
      );
    }
  }

  public emitMudSplash(x: number, y: number, z: number): void {
    for (let i = 0; i < 2; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.2;
      this.spawn(
        x + (Math.random() - 0.5) * 0.65,
        y + 0.08,
        z + (Math.random() - 0.5) * 0.65,
        Math.cos(a) * spd,
        1.8 + Math.random() * 2.0,
        Math.sin(a) * spd,
        0.22 + Math.random() * 0.14,
        0.17 + Math.random() * 0.08,
        13,
        0.38,
        0.24,
        0.13,
      );
    }
  }

  public emitHeal(x: number, y: number, z: number): void {
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 1.6 + Math.random() * 2.8;
      const isGold = i % 3 === 0;
      this.spawn(
        x + Math.cos(a) * 0.35,
        y + 0.15,
        z + Math.sin(a) * 0.35,
        Math.cos(a) * spd * 0.6,
        2.6 + Math.random() * 2.6,
        Math.sin(a) * spd * 0.6,
        0.55 + Math.random() * 0.28,
        isGold ? 0.22 : 0.2,
        -2.2,
        isGold ? 2.4 : 0.25,
        isGold ? 2.0 : 2.35,
        isGold ? 0.55 : 1.1,
      );
    }
  }

  public emitTreeBreak(x: number, y: number, z: number, scale = 1): void {
    const count = 14;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 2.8 + Math.random() * 5.2;
      const isLeaf = i % 2 === 0;
      this.spawn(
        x + Math.cos(a) * 0.55,
        y + (isLeaf ? 1.4 : 0.5) * Math.min(scale, 1.3),
        z + Math.sin(a) * 0.55,
        Math.cos(a) * spd,
        (isLeaf ? 3.8 : 2.6) + Math.random() * 3.4,
        Math.sin(a) * spd,
        0.55 + Math.random() * 0.32,
        (isLeaf ? 0.26 : 0.22) * Math.min(scale, 1.25),
        isLeaf ? 6.5 : 15,
        isLeaf ? 0.18 : 0.42,
        isLeaf ? 0.48 : 0.27,
        isLeaf ? 0.2 : 0.14,
      );
    }
  }

  public emitLightningSparks(x: number, y: number, z: number, level = 1): void {
    const count = level >= 5 ? 11 : level >= 3 ? 9 : 7;
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 6.5;
      const alt = i % 2 === 0;
      let r = alt ? 0.12 : 0.55;
      let g = alt ? 1.45 : 1.85;
      let b = alt ? 2.2 : 2.35;
      if (level >= 5) {
        r = alt ? 2.2 : 2.35;
        g = alt ? 1.38 : 1.78;
        b = alt ? 0.18 : 0.45;
      } else if (level >= 3) {
        r = alt ? 1.25 : 1.65;
        g = alt ? 0.38 : 0.72;
        b = alt ? 2.2 : 2.35;
      }
      this.spawn(
        x + (Math.random() - 0.5) * 0.4,
        y + (Math.random() - 0.5) * 0.3,
        z + (Math.random() - 0.5) * 0.4,
        Math.cos(a) * spd,
        2.4 + Math.random() * 4.2,
        Math.sin(a) * spd,
        0.18 + Math.random() * 0.16,
        0.15 + Math.random() * 0.1,
        10,
        r,
        g,
        b,
      );
    }
  }

  public emitCoilCrackle(x: number, y: number, z: number, level = 1): void {
    const count = level >= 5 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.2;
      let r = 0.12;
      let g = 1.4;
      let b = 2.2;
      if (level >= 5) {
        r = 2.2;
        g = 1.4;
        b = 0.2;
      } else if (level >= 3) {
        r = 1.35;
        g = 0.42;
        b = 2.2;
      }
      this.spawn(
        x + (Math.random() - 0.5) * 0.32,
        y + (Math.random() - 0.5) * 0.24,
        z + (Math.random() - 0.5) * 0.32,
        Math.cos(a) * spd,
        0.8 + Math.random() * 1.6,
        Math.sin(a) * spd,
        0.14 + Math.random() * 0.08,
        0.11 + Math.random() * 0.05,
        2.5,
        r,
        g,
        b,
      );
    }
  }

  public emitExplosion(x: number, y: number, z: number, scale = 1): void {
    const count = Math.round(16 * Math.min(scale, 2));
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = (3.5 + Math.random() * 7.5) * Math.min(scale, 1.8);
      const hot = i % 3 === 0;
      this.spawn(
        x + (Math.random() - 0.5) * 0.4,
        y + 0.15,
        z + (Math.random() - 0.5) * 0.4,
        Math.cos(a) * spd,
        3.0 + Math.random() * 5.0,
        Math.sin(a) * spd,
        0.3 + Math.random() * 0.25,
        (0.24 + Math.random() * 0.16) * Math.min(scale, 1.6),
        12,
        hot ? 2.4 : 2.1,
        hot ? 1.85 : 0.65,
        hot ? 0.4 : 0.12,
      );
    }
  }

  public emitShockwaveBurst(x: number, y: number, z: number, isRevive = false): void {
    const count = isRevive ? 20 : 12;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      const spd = isRevive ? 5.5 + Math.random() * 3.5 : 6.0 + Math.random() * 3.0;
      this.spawn(
        x,
        y + 0.2,
        z,
        Math.cos(a) * spd,
        isRevive ? 3.5 : 1.5,
        Math.sin(a) * spd,
        isRevive ? 0.55 : 0.3,
        isRevive ? 0.24 : 0.18,
        isRevive ? 2 : 6,
        isRevive ? 2.4 : 0.35,
        isRevive ? 1.9 : 1.75,
        isRevive ? 0.35 : 2.3,
      );
    }
  }

  public update(
    dt: number,
    elapsed: number,
    focusX: number,
    focusZ: number,
    terrainSeed = 0,
  ): void {
    // Update action particles
    let writeIdx = 0;
    const pool = this.particles;
    for (let i = 0; i < pool.length; i += 1) {
      const p = pool[i];
      if (!p.active) {
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;

      const t = 1 - p.age / p.life;
      const scale = p.size * t;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.age * 7 + i, p.age * 5, 0);
      this.dummy.scale.set(scale, scale, scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(writeIdx, this.dummy.matrix);
      this.colorTmp.setRGB(p.r, p.g, p.b);
      this.mesh.setColorAt(writeIdx, this.colorTmp);
      writeIdx += 1;
    }
    this.mesh.count = writeIdx;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }

    // Drift & wrap ambient fireflies around camera focus
    const pos = this.fireflyPositions;
    const base = this.fireflyBasePos;
    const span = FIREFLY_RADIUS * 2;
    for (let i = 0; i < FIREFLY_COUNT; i += 1) {
      const bi = i * 3;
      const phase = this.fireflyOffsets[i];
      let wx = base[bi] + Math.sin(elapsed * 0.45 + phase) * 2.2;
      let wz = base[bi + 2] + Math.cos(elapsed * 0.38 + phase * 1.3) * 2.2;
      wx = focusX + ((((wx - focusX) + FIREFLY_RADIUS) % span + span) % span) - FIREFLY_RADIUS;
      wz = focusZ + ((((wz - focusZ) + FIREFLY_RADIUS) % span + span) % span) - FIREFLY_RADIUS;
      pos[bi] = wx;
      pos[bi + 1] = base[bi + 1] + Math.sin(elapsed * 1.6 + phase) * 0.45;
      pos[bi + 2] = wz;
    }
    const attr = this.fireflyGeo.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.fireflyMat.opacity = 0.65 + Math.sin(elapsed * 2.2) * 0.18;

    // Update granular sand / dust simulation
    const windX = 2.6 + Math.sin(elapsed * 0.37) * 1.1;
    const windZ = 0.9 + Math.cos(elapsed * 0.29) * 0.85;
    const sPos = this.sandPositions;
    const sCol = this.sandColors;
    const sandSpan = SAND_RADIUS * 2;
    const drag = Math.max(0, 1 - dt * 1.8);

    for (let i = 0; i < SAND_GRAIN_COUNT; i += 1) {
      const g = this.sandGrains[i];
      const bi = i * 3;
      if (g.ambient) {
        g.age += dt;
        const speedMul = 0.65 + (i % 7) * 0.1;
        g.x += windX * speedMul * dt;
        g.z += windZ * speedMul * dt + Math.sin(elapsed * 1.7 + i) * 0.28 * dt;
        g.x = focusX + ((((g.x - focusX) + SAND_RADIUS) % sandSpan + sandSpan) % sandSpan) - SAND_RADIUS;
        g.z = focusZ + ((((g.z - focusZ) + SAND_RADIUS) % sandSpan + sandSpan) % sandSpan) - SAND_RADIUS;

        const floorY = getTerrainHeight(g.x, g.z, terrainSeed);
        g.y = floorY + 0.14 + Math.abs(Math.sin(elapsed * 1.35 + i * 0.67)) * 0.85;

        const shimmer = 0.72 + Math.sin(elapsed * 4.2 + i * 1.7) * 0.22;
        sPos[bi] = g.x;
        sPos[bi + 1] = g.y;
        sPos[bi + 2] = g.z;
        sCol[bi] = g.r * shimmer;
        sCol[bi + 1] = g.g * shimmer;
        sCol[bi + 2] = g.b * shimmer;
      } else {
        if (!g.active) {
          sPos[bi + 1] = -999;
          continue;
        }
        g.age += dt;
        if (g.age >= g.life) {
          g.active = false;
          sPos[bi + 1] = -999;
          continue;
        }
        g.vx = g.vx * drag + windX * 0.25 * dt;
        g.vz = g.vz * drag + windZ * 0.25 * dt;
        g.vy -= 11.5 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.z += g.vz * dt;

        const floorY = getTerrainHeight(g.x, g.z, terrainSeed) + 0.06;
        if (g.y < floorY) {
          g.y = floorY;
          g.vy = Math.abs(g.vy) * 0.34;
          g.vx *= 0.78;
          g.vz *= 0.78;
        }

        const fade = 1 - g.age / g.life;
        sPos[bi] = g.x;
        sPos[bi + 1] = g.y;
        sPos[bi + 2] = g.z;
        sCol[bi] = g.r * fade;
        sCol[bi + 1] = g.g * fade;
        sCol[bi + 2] = g.b * fade;
      }
    }
    const sPosAttr = this.sandGeo.getAttribute('position') as THREE.BufferAttribute;
    const sColAttr = this.sandGeo.getAttribute('color') as THREE.BufferAttribute;
    sPosAttr.needsUpdate = true;
    sColAttr.needsUpdate = true;
  }

  public clear(): void {
    for (let i = 0; i < this.particles.length; i += 1) {
      this.particles[i].active = false;
    }
    this.mesh.count = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (let i = SAND_AMBIENT_COUNT; i < SAND_GRAIN_COUNT; i += 1) {
      this.sandGrains[i].active = false;
      this.sandPositions[i * 3 + 1] = -999;
    }
  }

  public setAmbientVisible(visible: boolean): void {
    this.fireflies.visible = visible;
    this.sandPoints.visible = visible;
  }

  public dispose(): void {
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
  }
}
