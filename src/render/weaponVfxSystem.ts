import * as THREE from 'three';
import {
  HAZARD_POOL_SIZE,
  MINE_POOL_SIZE,
  SHOCKWAVE_POOL_SIZE,
} from '../data/upgrades';
import { BULLET_POOL_SIZE } from '../data/weapons';
import { TERRAIN_WATER_LEVEL, getTerrainHeight } from '../simulation/terrain';
import type { SimulationState } from '../simulation/types';
import type { ParticleSystem } from './particleSystem';

const FIRE_PLUME_CAPACITY = 240;
const THROW_BOTTLE_CAPACITY = 16;
const NET_ANCHOR_CAPACITY = HAZARD_POOL_SIZE * 4;
const BULLET_SUB_CAP = BULLET_POOL_SIZE;
const SCORCH_CAPACITY = 36;
const SCORCH_LIFETIME = 14.0;

function setInstanceVec4(
  attr: THREE.InstancedBufferAttribute,
  idx: number,
  x: number,
  y: number,
  z: number,
  w: number,
): void {
  const o = idx * 4;
  attr.array[o] = x;
  attr.array[o + 1] = y;
  attr.array[o + 2] = z;
  attr.array[o + 3] = w;
}

function setInstanceVec3(
  attr: THREE.InstancedBufferAttribute,
  idx: number,
  x: number,
  y: number,
  z: number,
): void {
  const o = idx * 3;
  attr.array[o] = x;
  attr.array[o + 1] = y;
  attr.array[o + 2] = z;
}

/** Merges multiple indexed or non-indexed geometries sharing position + normal + color. */
function buildColoredPartGeometry(
  parts: Array<{ geo: THREE.BufferGeometry; r: number; g: number; b: number }>,
): THREE.BufferGeometry {
  let totalVerts = 0;
  const nonIndexedParts: Array<{ pos: Float32Array; norm: Float32Array; r: number; g: number; b: number }> = [];

  for (let p = 0; p < parts.length; p += 1) {
    const src = parts[p].geo.index ? parts[p].geo.toNonIndexed() : parts[p].geo;
    if (!src.getAttribute('normal')) {
      src.computeVertexNormals();
    }
    const posAttr = src.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = src.getAttribute('normal') as THREE.BufferAttribute;
    const posArr = new Float32Array(posAttr.array.length);
    posArr.set(posAttr.array);
    const normArr = new Float32Array(normAttr.array.length);
    normArr.set(normAttr.array);
    nonIndexedParts.push({
      pos: posArr,
      norm: normArr,
      r: parts[p].r,
      g: parts[p].g,
      b: parts[p].b,
    });
    totalVerts += posAttr.count;
    if (parts[p].geo.index) {
      src.dispose();
    }
    parts[p].geo.dispose();
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);
  let cursor = 0;

  for (let i = 0; i < nonIndexedParts.length; i += 1) {
    const part = nonIndexedParts[i];
    positions.set(part.pos, cursor * 3);
    normals.set(part.norm, cursor * 3);
    const count = part.pos.length / 3;
    for (let v = 0; v < count; v += 1) {
      const ci = (cursor + v) * 3;
      colors[ci] = part.r;
      colors[ci + 1] = part.g;
      colors[ci + 2] = part.b;
    }
    cursor += count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return out;
}

function createSpikedMineFallbackGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; r: number; g: number; b: number }> = [];
  const body = new THREE.CylinderGeometry(0.42, 0.56, 0.28, 10);
  body.translate(0, 0.14, 0);
  parts.push({ geo: body, r: 0.16, g: 0.19, b: 0.24 });

  const dome = new THREE.SphereGeometry(0.38, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  dome.translate(0, 0.26, 0);
  parts.push({ geo: dome, r: 0.22, g: 0.26, b: 0.32 });

  const ring = new THREE.TorusGeometry(0.44, 0.045, 6, 12);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.22, 0);
  parts.push({ geo: ring, r: 0.52, g: 0.42, b: 0.2 });

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const horn = new THREE.ConeGeometry(0.085, 0.28, 6);
    horn.rotateZ(-0.9);
    horn.rotateY(a);
    horn.translate(Math.cos(a) * 0.46, 0.32, Math.sin(a) * 0.46);
    parts.push({ geo: horn, r: 0.72, g: 0.22, b: 0.12 });
  }
  return buildColoredPartGeometry(parts);
}

function createMolotovBottleGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; r: number; g: number; b: number }> = [];
  const body = new THREE.CylinderGeometry(0.16, 0.17, 0.44, 8);
  parts.push({ geo: body, r: 0.62, g: 0.38, b: 0.1 });

  const neck = new THREE.CylinderGeometry(0.065, 0.12, 0.22, 8);
  neck.translate(0, 0.31, 0);
  parts.push({ geo: neck, r: 0.28, g: 0.45, b: 0.18 });

  const rag = new THREE.ConeGeometry(0.13, 0.34, 6);
  rag.translate(0, 0.56, 0);
  parts.push({ geo: rag, r: 2.2, g: 0.75, b: 0.12 });

  return buildColoredPartGeometry(parts);
}

function createSpearGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; r: number; g: number; b: number }> = [];
  const shaft = new THREE.CylinderGeometry(0.055, 0.065, 1.55, 7);
  shaft.rotateX(Math.PI / 2);
  shaft.translate(0, 0, 0.15);
  parts.push({ geo: shaft, r: 0.62, g: 0.54, b: 0.28 });

  const tip = new THREE.ConeGeometry(0.15, 0.52, 5);
  tip.rotateX(-Math.PI / 2);
  tip.translate(0, 0, -0.85);
  parts.push({ geo: tip, r: 1.55, g: 1.75, b: 1.85 });

  return buildColoredPartGeometry(parts);
}

function createArrowGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; r: number; g: number; b: number }> = [];
  const shaft = new THREE.CylinderGeometry(0.036, 0.036, 1.12, 6);
  shaft.rotateX(Math.PI / 2);
  parts.push({ geo: shaft, r: 0.55, g: 0.85, b: 0.22 });

  const tip = new THREE.ConeGeometry(0.09, 0.28, 4);
  tip.rotateX(-Math.PI / 2);
  tip.translate(0, 0, -0.68);
  parts.push({ geo: tip, r: 1.65, g: 1.55, b: 0.7 });

  const fletchA = new THREE.BoxGeometry(0.24, 0.025, 0.26);
  fletchA.translate(0, 0, 0.45);
  parts.push({ geo: fletchA, r: 1.4, g: 1.15, b: 0.35 });

  return buildColoredPartGeometry(parts);
}

function createCrackerGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; r: number; g: number; b: number }> = [];
  const body = new THREE.CylinderGeometry(0.18, 0.18, 0.62, 10);
  body.rotateX(Math.PI / 2);
  parts.push({ geo: body, r: 1.45, g: 0.18, b: 0.14 });

  const bandA = new THREE.CylinderGeometry(0.195, 0.195, 0.09, 10);
  bandA.rotateX(Math.PI / 2);
  bandA.translate(0, 0, -0.14);
  parts.push({ geo: bandA, r: 1.65, g: 1.25, b: 0.2 });

  const fuse = new THREE.OctahedronGeometry(0.14, 0);
  fuse.translate(0, 0, 0.42);
  parts.push({ geo: fuse, r: 2.5, g: 1.6, b: 0.35 });

  return buildColoredPartGeometry(parts);
}

function createFlamePlumeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.32, 1.28, 6, 3);
  geo.translate(0, 0.64, 0);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / 1.28));
    // Hot golden-yellow base -> vivid orange -> deep crimson tip
    if (t < 0.35) {
      const k = t / 0.35;
      colors[i * 3] = 2.4;
      colors[i * 3 + 1] = 1.65 - k * 0.55;
      colors[i * 3 + 2] = 0.35 - k * 0.22;
    } else {
      const k = (t - 0.35) / 0.65;
      colors[i * 3] = 2.4 - k * 0.7;
      colors[i * 3 + 1] = 1.1 - k * 0.88;
      colors[i * 3 + 2] = 0.13 - k * 0.08;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

const COMMON_INST_VERT = /* glsl */ `
  attribute vec4 aFx;
  attribute vec3 aColor;
  varying vec2 vUv;
  varying vec4 vFx;
  varying vec3 vColor;
  void main() {
    vUv = uv;
    vFx = aFx;
    vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm3(vec2 p) {
    float s = 0.0;
    s += vnoise(p) * 0.55;
    s += vnoise(p * 2.13 + vec2(3.7, -1.9)) * 0.30;
    s += vnoise(p * 4.31 + vec2(-2.4, 4.3)) * 0.15;
    return s;
  }
`;

export class WeaponVfxSystem {
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();
  private readonly whiteTmp = new THREE.Color(0xffffff);
  private emberTimer = 0;

  // 1. Fire / Molotov animated shader pools + 3D flame tongues + flying bottles
  private readonly firePoolMesh: THREE.InstancedMesh;
  private readonly firePoolFx: THREE.InstancedBufferAttribute;
  private readonly firePoolCol: THREE.InstancedBufferAttribute;
  private readonly firePoolMat: THREE.ShaderMaterial;

  private readonly firePlumeMesh: THREE.InstancedMesh;
  private readonly throwBottleMesh: THREE.InstancedMesh;

  // 2. Armed mines (spiked fallback -> real Blender Auto_RearMineBody) + beacons + rings + vortex
  private readonly mineBodyMesh: THREE.InstancedMesh;
  private readonly mineBeaconMesh: THREE.InstancedMesh;
  private readonly mineRingMesh: THREE.InstancedMesh;
  private readonly mineRingFx: THREE.InstancedBufferAttribute;
  private readonly mineRingCol: THREE.InstancedBufferAttribute;
  private readonly mineRingMat: THREE.ShaderMaterial;
  private readonly mineVortexMesh: THREE.InstancedMesh;
  private readonly mineVortexFx: THREE.InstancedBufferAttribute;
  private readonly mineVortexCol: THREE.InstancedBufferAttribute;
  private readonly mineVortexMat: THREE.ShaderMaterial;

  // 3. Expanding 3D fireball explosion domes
  private readonly blastDomeMesh: THREE.InstancedMesh;
  private readonly blastDomeFx: THREE.InstancedBufferAttribute;
  private readonly blastDomeCol: THREE.InstancedBufferAttribute;
  private readonly blastDomeMat: THREE.ShaderMaterial;

  // 4. Woven rope / electrified diamond nets + perimeter anchor weights
  private readonly netPoolMesh: THREE.InstancedMesh;
  private readonly netPoolFx: THREE.InstancedBufferAttribute;
  private readonly netPoolCol: THREE.InstancedBufferAttribute;
  private readonly netPoolMat: THREE.ShaderMaterial;
  private readonly netAnchorMesh: THREE.InstancedMesh;

  // 5. Granular mystic salt rings
  private readonly saltPoolMesh: THREE.InstancedMesh;
  private readonly saltPoolFx: THREE.InstancedBufferAttribute;
  private readonly saltPoolCol: THREE.InstancedBufferAttribute;
  private readonly saltPoolMat: THREE.ShaderMaterial;

  // 6. Sweeping chain whip crescents
  private readonly whipArcMesh: THREE.InstancedMesh;
  private readonly whipArcFx: THREE.InstancedBufferAttribute;
  private readonly whipArcCol: THREE.InstancedBufferAttribute;
  private readonly whipArcMat: THREE.ShaderMaterial;

  // 7. Multi-ring acoustic/energy waves (kentongan, horn, shield_break, revive) + revive pillar
  private readonly sonicWaveMesh: THREE.InstancedMesh;
  private readonly sonicWaveFx: THREE.InstancedBufferAttribute;
  private readonly sonicWaveCol: THREE.InstancedBufferAttribute;
  private readonly sonicWaveMat: THREE.ShaderMaterial;
  private readonly revivePillarMesh: THREE.InstancedMesh;

  // 8. Distinct 3D projectile pools per visualKind
  private readonly bulletMesh: THREE.InstancedMesh;
  private readonly flameProjMesh: THREE.InstancedMesh;
  private readonly spearProjMesh: THREE.InstancedMesh;
  private readonly arrowProjMesh: THREE.InstancedMesh;
  private readonly crackerProjMesh: THREE.InstancedMesh;
  private readonly waterProjMesh: THREE.InstancedMesh;

  // 9. Persistent ground scorch crater decals stamped by explosions
  private readonly scorchMesh: THREE.InstancedMesh;
  private readonly scorchFx: THREE.InstancedBufferAttribute;
  private readonly scorchActive = new Uint8Array(SCORCH_CAPACITY);
  private readonly scorchX = new Float32Array(SCORCH_CAPACITY);
  private readonly scorchY = new Float32Array(SCORCH_CAPACITY);
  private readonly scorchZ = new Float32Array(SCORCH_CAPACITY);
  private readonly scorchRad = new Float32Array(SCORCH_CAPACITY);
  private readonly scorchAge = new Float32Array(SCORCH_CAPACITY);
  private readonly scorchRot = new Float32Array(SCORCH_CAPACITY);
  private scorchHead = 0;
  private readonly prevWaveActive = new Uint8Array(SHOCKWAVE_POOL_SIZE);
  private readonly prevWaveAge = new Float32Array(SHOCKWAVE_POOL_SIZE);

  constructor(scene: THREE.Scene) {
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    quadGeo.rotateX(-Math.PI / 2);
    this.disposables.push(quadGeo);

    const makePool = (
      baseGeo: THREE.BufferGeometry,
      mat: THREE.ShaderMaterial,
      cap: number,
      order: number,
    ) => {
      const geo = baseGeo.clone();
      const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      fx.setUsage(THREE.DynamicDrawUsage);
      const col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      col.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aFx', fx);
      geo.setAttribute('aColor', col);
      const mesh = new THREE.InstancedMesh(geo, mat, cap);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      this.disposables.push(geo, mat);
      return { mesh, fx, col };
    };

    // 1. Animated organic fire / Molotov pool shader
    this.firePoolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float ang = atan(p.y, p.x);
          float seed = vFx.z;
          float life = vFx.x;
          float n = fbm3(p * 2.8 + vec2(uTime * 1.1 + seed, -uTime * 1.6 + seed * 0.7));
          float n2 = fbm3(p * 4.5 + vec2(cos(ang) * 0.8 - uTime * 0.7, sin(ang) * 0.8 - uTime * 2.1));
          float edgeR = 0.76 + (n - 0.5) * 0.42;
          if (r > edgeR + 0.14) discard;

          float mask = smoothstep(edgeR + 0.08, edgeR - 0.24, r);
          float rimMask = smoothstep(edgeR + 0.08, edgeR - 0.05, r) * smoothstep(edgeR - 0.28, edgeR - 0.08, r);
          float hot = clamp((1.0 - r / max(edgeR, 0.2)) * 0.75 + n2 * 0.75, 0.0, 1.0);

          vec3 charCol = vec3(0.11, 0.04, 0.02);
          vec3 crimson = vec3(1.15, 0.16, 0.03);
          vec3 orange = vec3(1.85, 0.62, 0.06);
          vec3 gold = vec3(2.3, 1.55, 0.35);

          vec3 col = mix(crimson, orange, smoothstep(0.28, 0.68, hot));
          col = mix(col, gold, smoothstep(0.68, 0.96, hot));
          col = mix(charCol, col, smoothstep(0.05, 0.55, mask));
          col += vColor * 0.15;

          float alpha = clamp((mask * 0.82 + rimMask * 0.35) * life, 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const fp = makePool(quadGeo, this.firePoolMat, HAZARD_POOL_SIZE, 2);
    this.firePoolMesh = fp.mesh;
    this.firePoolFx = fp.fx;
    this.firePoolCol = fp.col;

    // 3D flickering rising fire tongues on top of fire & Molotov pools
    const plumeGeo = createFlamePlumeGeometry();
    const plumeMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.firePlumeMesh = new THREE.InstancedMesh(plumeGeo, plumeMat, FIRE_PLUME_CAPACITY);
    this.firePlumeMesh.count = 0;
    this.firePlumeMesh.frustumCulled = false;
    this.firePlumeMesh.renderOrder = 3;
    this.firePlumeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.firePlumeMesh);
    this.disposables.push(plumeGeo, plumeMat);

    // Parabolic thrown Molotov bottles
    const bottleGeo = createMolotovBottleGeometry();
    const bottleMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.throwBottleMesh = new THREE.InstancedMesh(bottleGeo, bottleMat, THROW_BOTTLE_CAPACITY);
    this.throwBottleMesh.count = 0;
    this.throwBottleMesh.frustumCulled = false;
    this.throwBottleMesh.renderOrder = 4;
    this.throwBottleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.throwBottleMesh);
    this.disposables.push(bottleGeo, bottleMat);

    // 2. Spiked naval mines + blinking beacons + tactical armed rings + vortex spirals
    const mineGeo = createSpikedMineFallbackGeometry();
    const mineMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.72,
    });
    this.mineBodyMesh = new THREE.InstancedMesh(mineGeo, mineMat, MINE_POOL_SIZE);
    this.mineBodyMesh.count = 0;
    this.mineBodyMesh.frustumCulled = false;
    this.mineBodyMesh.castShadow = true;
    this.mineBodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mineBodyMesh);
    this.disposables.push(mineGeo, mineMat);

    const beaconGeo = new THREE.OctahedronGeometry(0.14, 0);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.mineBeaconMesh = new THREE.InstancedMesh(beaconGeo, beaconMat, MINE_POOL_SIZE);
    this.mineBeaconMesh.count = 0;
    this.mineBeaconMesh.frustumCulled = false;
    this.mineBeaconMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MINE_POOL_SIZE; i += 1) {
      this.mineBeaconMesh.setColorAt(i, this.colorTmp.setHex(0xff3300));
    }
    scene.add(this.mineBeaconMesh);
    this.disposables.push(beaconGeo, beaconMat);

    this.mineRingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0 || r < 0.72) discard;
          float ang = atan(p.y, p.x);
          float dash = step(0.15, sin(ang * 12.0 + uTime * 2.4));
          float ring = smoothstep(0.98, 0.90, r) * smoothstep(0.74, 0.84, r);
          float pulse = 0.55 + 0.45 * sin(uTime * 11.0 + vFx.z);
          float alpha = ring * (0.28 + dash * 0.65) * pulse * vFx.x;
          gl_FragColor = vec4(vColor * 1.4, alpha);
        }
      `,
    });
    const mr = makePool(quadGeo, this.mineRingMat, MINE_POOL_SIZE, 2);
    this.mineRingMesh = mr.mesh;
    this.mineRingFx = mr.fx;
    this.mineRingCol = mr.col;

    this.mineVortexMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float swirl = sin(ang * 4.0 + r * 14.0 - uTime * 6.5);
          float arm = smoothstep(0.15, 0.92, swirl);
          float core = smoothstep(0.32, 0.0, r);
          float fade = smoothstep(1.0, 0.25, r);
          vec3 col = mix(vColor * 1.35, vec3(1.9, 1.3, 0.35), core * 0.7 + arm * 0.25);
          float alpha = (arm * fade * 0.62 + core * 0.75) * vFx.x;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mv = makePool(quadGeo, this.mineVortexMat, MINE_POOL_SIZE, 2);
    this.mineVortexMesh = mv.mesh;
    this.mineVortexFx = mv.fx;
    this.mineVortexCol = mv.col;

    // 3. Expanding 3D turbulent explosion fireball dome
    const domeGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
    this.blastDomeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        ${NOISE_GLSL}
        void main() {
          float p = vFx.x; // 0..1 age
          float n = fbm3(vUv * vec2(7.0, 4.0) + vec2(vFx.z, -p * 2.5));
          float fade = pow(1.0 - p, 1.35);
          float crack = smoothstep(0.28, 0.78, n);
          vec3 smoke = vColor * 0.35;
          vec3 hot = mix(vColor * 1.8, vec3(2.8, 2.1, 0.8), (1.0 - p) * 0.85);
          vec3 col = mix(smoke, hot, crack);
          float rim = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float alpha = clamp((0.35 + crack * 0.72) * fade * (0.55 + rim * 0.65), 0.0, 0.96);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const bd = makePool(domeGeo, this.blastDomeMat, SHOCKWAVE_POOL_SIZE, 4);
    this.blastDomeMesh = bd.mesh;
    this.blastDomeFx = bd.fx;
    this.blastDomeCol = bd.col;
    domeGeo.dispose();

    // 4. Woven diamond rope / electric chain net shader (holes are truly transparent!)
    this.netPoolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.02) discard;

          // Diagonal woven rope grid
          vec2 rotUv = vec2(p.x + p.y, p.x - p.y) * 3.8;
          vec2 cell = abs(fract(rotUv) - 0.5);
          float strand = smoothstep(0.41, 0.49, max(cell.x, cell.y));
          float knot = smoothstep(0.22, 0.08, length(fract(rotUv + 0.5) - 0.5));
          float border = smoothstep(0.84, 0.93, r) * smoothstep(1.02, 0.95, r);
          float mask = max(max(strand * step(r, 0.95), knot * step(r, 0.92)), border);
          if (mask <= 0.04) discard;

          float isShock = vFx.y; // 1 = shock_net, 0 = rope net
          vec3 col = vColor;
          if (isShock > 0.5) {
            float spark = 0.5 + 0.5 * sin(uTime * 28.0 + (p.x + p.y) * 14.0 + vFx.z);
            col = mix(vec3(0.15, 0.72, 1.35), vec3(1.2, 2.2, 2.8), spark * 0.75);
          }
          float alpha = mask * (0.85 + isShock * 0.15) * vFx.x;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const np = makePool(quadGeo, this.netPoolMat, HAZARD_POOL_SIZE, 2);
    this.netPoolMesh = np.mesh;
    this.netPoolFx = np.fx;
    this.netPoolCol = np.col;

    // Iron anchor weights around net perimeter
    const anchorGeo = new THREE.SphereGeometry(0.16, 7, 5);
    const anchorMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.75,
      roughness: 0.35,
    });
    this.netAnchorMesh = new THREE.InstancedMesh(anchorGeo, anchorMat, NET_ANCHOR_CAPACITY);
    this.netAnchorMesh.count = 0;
    this.netAnchorMesh.frustumCulled = false;
    this.netAnchorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.netAnchorMesh);
    this.disposables.push(anchorGeo, anchorMat);

    // 5. Granular mystic white salt ring shader
    this.saltPoolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.02 || r < 0.56) discard;
          float ang = atan(p.y, p.x);
          float grit = vnoise(p * 26.0 + vFx.z);
          float lump = fbm3(p * 6.0 + vFx.z);
          float bandR = 0.84 + (lump - 0.5) * 0.14;
          float mound = smoothstep(0.13 + grit * 0.05, 0.02, abs(r - bandR));
          float runes = step(0.55, sin(ang * 16.0 - uTime * 0.8))
                      * smoothstep(0.73, 0.69, r) * smoothstep(0.62, 0.66, r);
          float sparkle = smoothstep(0.88, 0.99, grit) * mound;
          vec3 col = mix(vec3(0.92, 0.93, 0.90), vec3(1.45, 1.32, 0.95), runes * 0.85 + sparkle);
          float alpha = clamp((mound * (0.68 + grit * 0.28) + runes * 0.45) * vFx.x, 0.0, 0.94);
          if (alpha <= 0.03) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const sp = makePool(quadGeo, this.saltPoolMat, HAZARD_POOL_SIZE, 2);
    this.saltPoolMesh = sp.mesh;
    this.saltPoolFx = sp.fx;
    this.saltPoolCol = sp.col;

    // 6. Sweeping chain whip slash crescent shader
    this.whipArcMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {},
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0 || r < 0.48) discard;
          float ang = atan(p.y, p.x); // -pi..pi
          float progress = vFx.x;
          float halfSpan = 1.45; // ~166 deg sweep
          if (abs(ang) > halfSpan) discard;
          float along = (ang + halfSpan) / (halfSpan * 2.0);
          float trail = smoothstep(progress - 0.55, progress, along) * smoothstep(progress + 0.14, progress, along);
          float link = 0.55 + 0.45 * sin(ang * 26.0);
          float edge = smoothstep(0.98, 0.82, r) * smoothstep(0.50, 0.72, r);
          float tipHot = smoothstep(0.88, 0.98, along);
          vec3 col = mix(vec3(0.95, 0.35, 0.35), vec3(2.2, 1.5, 0.7), link * 0.45 + tipHot * 0.55);
          float alpha = edge * (0.28 + trail * 0.9) * link * (1.0 - progress * 0.65);
          if (alpha <= 0.03) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const wa = makePool(quadGeo, this.whipArcMat, SHOCKWAVE_POOL_SIZE, 3);
    this.whipArcMesh = wa.mesh;
    this.whipArcFx = wa.fx;
    this.whipArcCol = wa.col;

    // 7. Multi-ring acoustic / energy wave shader (kentongan, horn, shield_break, revive)
    this.sonicWaveMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {},
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float prog = vFx.x;
          float ang = atan(p.y, p.x);
          float wave1 = smoothstep(0.085, 0.015, abs(r - 0.92));
          float wave2 = smoothstep(0.075, 0.015, abs(r - 0.66)) * 0.65;
          float wave3 = smoothstep(0.065, 0.015, abs(r - 0.40)) * 0.38;
          // Radial modulation makes kentongan & sonic horn feel genuinely acoustic
          float mod = 0.78 + 0.22 * sin(ang * 12.0 + vFx.z * 5.0);
          float mask = (wave1 + wave2 + wave3) * mod;
          if (mask <= 0.03) discard;
          float alpha = mask * pow(1.0 - prog, 1.15) * 0.95;
          gl_FragColor = vec4(vColor * 1.65, alpha);
        }
      `,
    });
    const sw = makePool(quadGeo, this.sonicWaveMat, SHOCKWAVE_POOL_SIZE, 3);
    this.sonicWaveMesh = sw.mesh;
    this.sonicWaveFx = sw.fx;
    this.sonicWaveCol = sw.col;

    const pillarGeo = new THREE.CylinderGeometry(1.1, 1.65, 13, 18, 1, true);
    pillarGeo.translate(0, 6.5, 0);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 2.2, 1.1),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.revivePillarMesh = new THREE.InstancedMesh(pillarGeo, pillarMat, 4);
    this.revivePillarMesh.count = 0;
    this.revivePillarMesh.frustumCulled = false;
    this.revivePillarMesh.renderOrder = 4;
    this.revivePillarMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.revivePillarMesh);
    this.disposables.push(pillarGeo, pillarMat);

    // 8. Distinct 3D projectile pools
    const makeProjPool = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      cap: number,
    ) => {
      const m = new THREE.InstancedMesh(geo, mat, cap);
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < cap; i += 1) {
        m.setColorAt(i, this.colorTmp.setRGB(1, 1, 1));
      }
      if (m.instanceColor) {
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      scene.add(m);
      this.disposables.push(geo, mat);
      return m;
    };

    this.bulletMesh = makeProjPool(
      new THREE.BoxGeometry(0.16, 0.16, 0.92),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      BULLET_SUB_CAP,
    );

    this.flameProjMesh = makeProjPool(
      new THREE.IcosahedronGeometry(0.42, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
      BULLET_SUB_CAP,
    );

    this.spearProjMesh = makeProjPool(
      createSpearGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      BULLET_SUB_CAP,
    );

    this.arrowProjMesh = makeProjPool(
      createArrowGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      BULLET_SUB_CAP,
    );

    this.crackerProjMesh = makeProjPool(
      createCrackerGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      BULLET_SUB_CAP,
    );

    const waterGeo = new THREE.RingGeometry(0.38, 0.96, 16, 1, Math.PI * 0.12, Math.PI * 0.76);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterProjMesh = makeProjPool(
      waterGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      BULLET_SUB_CAP,
    );

    // 9. Explosion ground scorch decals (charred soot crater + fading ember cracks)
    const scorchMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {},
      vertexShader: COMMON_INST_VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec4 vFx;
        varying vec3 vColor;
        ${NOISE_GLSL}
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ageNorm = vFx.x;
          float seed = vFx.y;
          float n = fbm3(p * 3.1 + vec2(seed, -seed * 0.7));
          float edge = 0.78 + n * 0.34;
          float soot = smoothstep(edge, edge * 0.42, r);
          if (soot < 0.02) discard;
          float fade = 1.0 - smoothstep(0.62, 1.0, ageNorm);
          // Brief cooling orange embers inside blast cracks right after detonation
          float emberMask = smoothstep(0.18, 0.0, ageNorm) * smoothstep(0.55, 0.78, n) * smoothstep(0.72, 0.15, r);
          vec3 col = mix(vec3(0.035, 0.028, 0.022), vec3(1.15, 0.36, 0.06), emberMask);
          gl_FragColor = vec4(col, soot * fade * 0.72);
        }
      `,
    });
    const sc = makePool(quadGeo, scorchMat, SCORCH_CAPACITY, 1);
    this.scorchMesh = sc.mesh;
    this.scorchFx = sc.fx;
  }

  public clearDecals(): void {
    this.scorchActive.fill(0);
    this.scorchHead = 0;
    this.prevWaveActive.fill(0);
    this.prevWaveAge.fill(0);
    this.scorchMesh.count = 0;
    this.scorchMesh.instanceMatrix.needsUpdate = true;
  }

  public setMineGeometry(blenderGeo: THREE.BufferGeometry): void {
    const old = this.mineBodyMesh.geometry;
    this.mineBodyMesh.geometry = blenderGeo;
    const mat = this.mineBodyMesh.material as THREE.MeshStandardMaterial;
    mat.vertexColors = Boolean(blenderGeo.getAttribute('color'));
    mat.needsUpdate = true;
    old.dispose();
  }

  public update(
    state: Readonly<SimulationState>,
    dt: number,
    time: number,
    seed: number,
    particles: ParticleSystem,
  ): void {
    this.firePoolMat.uniforms.uTime.value = time;
    this.mineRingMat.uniforms.uTime.value = time;
    this.mineVortexMat.uniforms.uTime.value = time;
    this.blastDomeMat.uniforms.uTime.value = time;
    this.netPoolMat.uniforms.uTime.value = time;
    this.saltPoolMat.uniforms.uTime.value = time;

    if (dt > 0) {
      this.emberTimer -= dt;
    }
    const emitFireEmber = this.emberTimer <= 0;
    if (emitFireEmber) {
      this.emberTimer = 0.085;
    }

    // ---- Ground Hazard Zones ----
    let fireWrite = 0;
    let plumeWrite = 0;
    let bottleWrite = 0;
    let netWrite = 0;
    let anchorWrite = 0;
    let saltWrite = 0;

    const hazards = state.hazardZones;
    for (let i = 0; i < hazards.length; i += 1) {
      const hz = hazards[i];
      if (!hz.active) continue;
      const age = Math.max(0, hz.maxTtl - hz.ttl);
      const fade = Math.max(0, Math.min(1, hz.ttl < 0.75 ? hz.ttl / 0.75 : 1));
      const hgy = Math.max(getTerrainHeight(hz.x, hz.z, seed), TERRAIN_WATER_LEVEL);

      if (hz.kind === 'molotov' || hz.kind === 'fire') {
        const isMolotov = hz.kind === 'molotov';
        const flightDur = 0.28;
        let poolScale = hz.radius;

        if (isMolotov && age < flightDur && bottleWrite < THROW_BOTTLE_CAPACITY) {
          const t = age / flightDur;
          const bx = hz.originX + (hz.x - hz.originX) * t;
          const bz = hz.originZ + (hz.z - hz.originZ) * t;
          const arcY = 1.55 * (1 - t) + (hgy + 0.12) * t + Math.sin(t * Math.PI) * 3.1;
          this.dummy.position.set(bx, arcY, bz);
          this.dummy.rotation.set(t * Math.PI * 5, i * 1.1, t * Math.PI * 3);
          this.dummy.scale.setScalar(1.05);
          this.dummy.updateMatrix();
          this.throwBottleMesh.setMatrixAt(bottleWrite, this.dummy.matrix);
          bottleWrite += 1;
          if (emitFireEmber) {
            particles.emitEmber(bx, arcY + 0.2, bz, 2.3, 0.72, 0.12, 0.14);
          }
          // Hold fire pool tiny until bottle lands
          poolScale = hz.radius * Math.max(0.08, (t - 0.7) * 3.3);
        }

        if ((!isMolotov || age >= 0.21) && fireWrite < HAZARD_POOL_SIZE) {
          const grow = Math.min(1, (isMolotov ? age - 0.21 : age) * 6.5);
          const rad = Math.max(0.25, poolScale * grow);
          this.dummy.position.set(hz.x, hgy + 0.08, hz.z);
          this.dummy.rotation.set(0, i * 0.9, 0);
          this.dummy.scale.set(rad, 1, rad);
          this.dummy.updateMatrix();
          this.firePoolMesh.setMatrixAt(fireWrite, this.dummy.matrix);
          setInstanceVec4(this.firePoolFx, fireWrite, fade, isMolotov ? 1 : 0, i * 2.13, rad);
          setInstanceVec3(this.firePoolCol, fireWrite, 1.0, isMolotov ? 0.35 : 0.22, 0.04);
          fireWrite += 1;

          // 3D swaying flickering flame tongues rising across the burning pool
          const tongues = isMolotov ? 5 : 4;
          for (let f = 0; f < tongues && plumeWrite < FIRE_PLUME_CAPACITY; f += 1) {
            const ang = (f / tongues) * Math.PI * 2 + i * 1.37;
            const distFrac = f === 0 ? 0.08 : 0.42 + ((f * 37) % 10) * 0.032;
            const fx = hz.x + Math.cos(ang) * rad * distFrac;
            const fz = hz.z + Math.sin(ang) * rad * distFrac;
            const flick = 0.72 + Math.sin(time * (14 + f * 2.1) + i + f * 1.9) * 0.32;
            const baseW = Math.min(1.45, Math.max(0.55, rad * (f === 0 ? 0.56 : 0.42)));
            const baseH = Math.min(1.85, Math.max(0.6, rad * (f === 0 ? 0.85 : 0.62))) * flick * fade;
            this.dummy.position.set(fx, hgy + 0.06, fz);
            this.dummy.rotation.set(
              Math.sin(time * 9 + f + i) * 0.14,
              ang + time * 0.8,
              Math.cos(time * 11 + f * 2 + i) * 0.14,
            );
            this.dummy.scale.set(baseW, baseH, baseW);
            this.dummy.updateMatrix();
            this.firePlumeMesh.setMatrixAt(plumeWrite, this.dummy.matrix);
            plumeWrite += 1;
          }

          if (emitFireEmber) {
            const ea = Math.random() * Math.PI * 2;
            const er = Math.random() * rad * 0.65;
            particles.emitEmber(
              hz.x + Math.cos(ea) * er,
              hgy + 0.55,
              hz.z + Math.sin(ea) * er,
              2.4,
              0.68,
              0.12,
              0.13,
            );
          }
        }
      } else if (hz.kind === 'net' || hz.kind === 'shock_net') {
        const isShock = hz.kind === 'shock_net';
        const throwDur = 0.2;
        const t = Math.min(1, age / throwDur);
        const nx = hz.originX + (hz.x - hz.originX) * t;
        const nz = hz.originZ + (hz.z - hz.originZ) * t;
        const ny = (1 - t) * 1.4 + t * (hgy + 0.1) + Math.sin(t * Math.PI) * 1.4;
        const rad = hz.radius * (0.28 + 0.72 * t);

        if (netWrite < HAZARD_POOL_SIZE) {
          this.dummy.position.set(nx, ny, nz);
          this.dummy.rotation.set(0, i * 0.55 + (1 - t) * 1.8, 0);
          this.dummy.scale.set(rad, 1, rad);
          this.dummy.updateMatrix();
          this.netPoolMesh.setMatrixAt(netWrite, this.dummy.matrix);
          setInstanceVec4(this.netPoolFx, netWrite, fade, isShock ? 1 : 0, i * 1.7, rad);
          if (isShock) {
            setInstanceVec3(this.netPoolCol, netWrite, 0.28, 0.85, 1.45);
          } else {
            setInstanceVec3(this.netPoolCol, netWrite, 0.78, 0.66, 0.36);
          }
          netWrite += 1;

          // 4 heavy perimeter iron weights after net unfolds
          if (t > 0.65) {
            for (let aIdx = 0; aIdx < 4 && anchorWrite < NET_ANCHOR_CAPACITY; aIdx += 1) {
              const aa = (aIdx / 4) * Math.PI * 2 + i * 0.55;
              this.dummy.position.set(nx + Math.cos(aa) * rad * 0.94, hgy + 0.14, nz + Math.sin(aa) * rad * 0.94);
              this.dummy.rotation.set(0, 0, 0);
              this.dummy.scale.setScalar(0.95);
              this.dummy.updateMatrix();
              this.netAnchorMesh.setMatrixAt(anchorWrite, this.dummy.matrix);
              anchorWrite += 1;
            }
          }
        }
      } else if (hz.kind === 'salt' && saltWrite < HAZARD_POOL_SIZE) {
        this.dummy.position.set(hz.x, hgy + 0.09, hz.z);
        this.dummy.rotation.set(0, i * 1.1, 0);
        this.dummy.scale.set(hz.radius, 1, hz.radius);
        this.dummy.updateMatrix();
        this.saltPoolMesh.setMatrixAt(saltWrite, this.dummy.matrix);
        setInstanceVec4(this.saltPoolFx, saltWrite, fade, 0, i * 3.1, hz.radius);
        setInstanceVec3(this.saltPoolCol, saltWrite, 0.95, 0.95, 0.9);
        saltWrite += 1;
      }
    }

    this.firePoolMesh.count = fireWrite;
    this.firePoolMesh.instanceMatrix.needsUpdate = true;
    this.firePoolFx.needsUpdate = true;
    this.firePoolCol.needsUpdate = true;

    this.firePlumeMesh.count = plumeWrite;
    this.firePlumeMesh.instanceMatrix.needsUpdate = true;

    this.throwBottleMesh.count = bottleWrite;
    this.throwBottleMesh.instanceMatrix.needsUpdate = true;

    this.netPoolMesh.count = netWrite;
    this.netPoolMesh.instanceMatrix.needsUpdate = true;
    this.netPoolFx.needsUpdate = true;
    this.netPoolCol.needsUpdate = true;

    this.netAnchorMesh.count = anchorWrite;
    this.netAnchorMesh.instanceMatrix.needsUpdate = true;

    this.saltPoolMesh.count = saltWrite;
    this.saltPoolMesh.instanceMatrix.needsUpdate = true;
    this.saltPoolFx.needsUpdate = true;
    this.saltPoolCol.needsUpdate = true;

    // ---- Armed Mines & Pusaran Vortex ----
    let mWrite = 0;
    let mrWrite = 0;
    let mvWrite = 0;
    const mines = state.mines;
    for (let i = 0; i < mines.length; i += 1) {
      const m = mines[i];
      if (!m.active || mWrite >= MINE_POOL_SIZE) continue;
      const mgy = Math.max(getTerrainHeight(m.x, m.z, seed), TERRAIN_WATER_LEVEL);
      const isArmed = m.armedTimer <= 0;
      const blinkOn = Math.sin(time * (m.vortex ? 16 : 10) + i * 2.1) > 0;
      const mineScale = m.vortex ? 1.28 : 1.0;

      this.dummy.position.set(m.x, mgy + 0.05, m.z);
      this.dummy.rotation.set(0, m.vortex ? time * 1.4 + i : i * 0.8, 0);
      this.dummy.scale.setScalar(mineScale);
      this.dummy.updateMatrix();
      this.mineBodyMesh.setMatrixAt(mWrite, this.dummy.matrix);

      // Armed glowing beacon on top of mine
      this.dummy.position.set(m.x, mgy + 0.42 * mineScale + 0.08, m.z);
      this.dummy.rotation.set(0, time * 4, 0);
      this.dummy.scale.setScalar((blinkOn ? 1.25 : 0.72) * mineScale);
      this.dummy.updateMatrix();
      this.mineBeaconMesh.setMatrixAt(mWrite, this.dummy.matrix);
      if (m.vortex) {
        this.colorTmp.setHex(blinkOn ? 0xe879f9 : 0x9333ea).multiplyScalar(1.65);
      } else {
        this.colorTmp.setHex(isArmed && blinkOn ? 0xff4500 : 0x7f1d1d).multiplyScalar(blinkOn ? 2.1 : 0.9);
      }
      this.mineBeaconMesh.setColorAt(mWrite, this.colorTmp);
      mWrite += 1;

      if (m.vortex && mvWrite < MINE_POOL_SIZE) {
        const vr = m.radius * 1.35;
        this.dummy.position.set(m.x, mgy + 0.09, m.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(vr, 1, vr);
        this.dummy.updateMatrix();
        this.mineVortexMesh.setMatrixAt(mvWrite, this.dummy.matrix);
        setInstanceVec4(this.mineVortexFx, mvWrite, isArmed ? 1 : 0.4, 1, i, vr);
        setInstanceVec3(this.mineVortexCol, mvWrite, 0.72, 0.24, 1.35);
        mvWrite += 1;
      } else if (!m.vortex && mrWrite < MINE_POOL_SIZE) {
        const rr = Math.max(1.8, m.radius * 0.62);
        this.dummy.position.set(m.x, mgy + 0.09, m.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(rr, 1, rr);
        this.dummy.updateMatrix();
        this.mineRingMesh.setMatrixAt(mrWrite, this.dummy.matrix);
        setInstanceVec4(this.mineRingFx, mrWrite, isArmed ? 0.92 : 0.35, 0, i * 1.5, rr);
        setInstanceVec3(this.mineRingCol, mrWrite, 1.15, 0.36, 0.08);
        mrWrite += 1;
      }
    }

    this.mineBodyMesh.count = mWrite;
    this.mineBodyMesh.instanceMatrix.needsUpdate = true;
    this.mineBeaconMesh.count = mWrite;
    this.mineBeaconMesh.instanceMatrix.needsUpdate = true;
    if (this.mineBeaconMesh.instanceColor) {
      this.mineBeaconMesh.instanceColor.needsUpdate = true;
    }
    this.mineRingMesh.count = mrWrite;
    this.mineRingMesh.instanceMatrix.needsUpdate = true;
    this.mineRingFx.needsUpdate = true;
    this.mineRingCol.needsUpdate = true;
    this.mineVortexMesh.count = mvWrite;
    this.mineVortexMesh.instanceMatrix.needsUpdate = true;
    this.mineVortexFx.needsUpdate = true;
    this.mineVortexCol.needsUpdate = true;

    // ---- Shockwaves: Fireball Explosions, Chain Whip Arcs, Acoustic Waves, Revive Pillars ----
    let bdWrite = 0;
    let waWrite = 0;
    let swWrite = 0;
    let rpWrite = 0;

    const waves = state.shockwaves;
    for (let i = 0; i < waves.length; i += 1) {
      const sw = waves[i];
      if (!sw.active) continue;
      const p = Math.min(1, sw.age / Math.max(0.01, sw.duration));
      const wgy = Math.max(getTerrainHeight(sw.x, sw.z, seed), TERRAIN_WATER_LEVEL);

      if (sw.kind === 'explosion') {
        const isFreshExplosion =
          !this.prevWaveActive[i] || sw.age < this.prevWaveAge[i];
        if (isFreshExplosion) {
          const sIdx = this.scorchHead;
          this.scorchHead = (this.scorchHead + 1) % SCORCH_CAPACITY;
          this.scorchActive[sIdx] = 1;
          this.scorchX[sIdx] = sw.x;
          this.scorchY[sIdx] = wgy + 0.06;
          this.scorchZ[sIdx] = sw.z;
          this.scorchRad[sIdx] = Math.min(5.2, Math.max(1.5, sw.radius * 0.72));
          this.scorchAge[sIdx] = 0;
          this.scorchRot[sIdx] = (sw.x * 1.37 + sw.z * 2.13) % (Math.PI * 2);
        }
        if (bdWrite < SHOCKWAVE_POOL_SIZE) {
          const ease = 1 - Math.pow(1 - p, 2.2);
          const rad = Math.max(0.35, sw.radius * ease * 0.85);
          this.dummy.position.set(sw.x, wgy + 0.04, sw.z);
          this.dummy.rotation.set(0, i * 1.4, 0);
          this.dummy.scale.set(rad, rad * 0.92, rad);
          this.dummy.updateMatrix();
          this.blastDomeMesh.setMatrixAt(bdWrite, this.dummy.matrix);
          setInstanceVec4(this.blastDomeFx, bdWrite, p, 0, i * 2.7, rad);
          this.colorTmp.setHex(sw.colorHex);
          setInstanceVec3(this.blastDomeCol, bdWrite, this.colorTmp.r, this.colorTmp.g, this.colorTmp.b);
          bdWrite += 1;
        }
        if (swWrite < SHOCKWAVE_POOL_SIZE) {
          const rad = Math.max(0.4, sw.radius * (0.28 + 0.72 * p));
          this.dummy.position.set(sw.x, wgy + 0.1, sw.z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(rad, 1, rad);
          this.dummy.updateMatrix();
          this.sonicWaveMesh.setMatrixAt(swWrite, this.dummy.matrix);
          setInstanceVec4(this.sonicWaveFx, swWrite, p, 0, i, rad);
          this.colorTmp.setHex(sw.colorHex);
          setInstanceVec3(this.sonicWaveCol, swWrite, this.colorTmp.r, this.colorTmp.g, this.colorTmp.b);
          swWrite += 1;
        }
      } else if (sw.kind === 'whip' && waWrite < SHOCKWAVE_POOL_SIZE) {
        const rad = Math.max(0.8, sw.radius * 1.15);
        this.dummy.position.set(sw.x, wgy + 0.65, sw.z);
        this.dummy.rotation.set(0, sw.angle - Math.PI / 2, 0);
        this.dummy.scale.set(rad, 1, rad);
        this.dummy.updateMatrix();
        this.whipArcMesh.setMatrixAt(waWrite, this.dummy.matrix);
        setInstanceVec4(this.whipArcFx, waWrite, p, 0, i, rad);
        setInstanceVec3(this.whipArcCol, waWrite, 1.0, 0.3, 0.35);
        waWrite += 1;
      } else {
        if (swWrite < SHOCKWAVE_POOL_SIZE) {
          const rad = Math.max(0.4, sw.radius * (0.18 + 0.82 * p));
          this.dummy.position.set(sw.x, wgy + 0.14, sw.z);
          this.dummy.rotation.set(0, i * 0.7, 0);
          this.dummy.scale.set(rad, 1, rad);
          this.dummy.updateMatrix();
          this.sonicWaveMesh.setMatrixAt(swWrite, this.dummy.matrix);
          setInstanceVec4(this.sonicWaveFx, swWrite, p, 0, i * 1.9, rad);
          this.colorTmp.setHex(sw.colorHex);
          setInstanceVec3(this.sonicWaveCol, swWrite, this.colorTmp.r, this.colorTmp.g, this.colorTmp.b);
          swWrite += 1;
        }
        if (sw.kind === 'revive' && rpWrite < 4) {
          const shrink = 1 - p * 0.65;
          this.dummy.position.set(sw.x, wgy, sw.z);
          this.dummy.rotation.set(0, time * 2, 0);
          this.dummy.scale.set(shrink, 1 + p * 0.35, shrink);
          this.dummy.updateMatrix();
          this.revivePillarMesh.setMatrixAt(rpWrite, this.dummy.matrix);
          rpWrite += 1;
        }
      }
    }

    this.blastDomeMesh.count = bdWrite;
    this.blastDomeMesh.instanceMatrix.needsUpdate = true;
    this.blastDomeFx.needsUpdate = true;
    this.blastDomeCol.needsUpdate = true;

    this.whipArcMesh.count = waWrite;
    this.whipArcMesh.instanceMatrix.needsUpdate = true;
    this.whipArcFx.needsUpdate = true;
    this.whipArcCol.needsUpdate = true;

    this.sonicWaveMesh.count = swWrite;
    this.sonicWaveMesh.instanceMatrix.needsUpdate = true;
    this.sonicWaveFx.needsUpdate = true;
    this.sonicWaveCol.needsUpdate = true;

    this.revivePillarMesh.count = rpWrite;
    this.revivePillarMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i += 1) {
      const sw = waves[i];
      if (sw && sw.active) {
        this.prevWaveActive[i] = 1;
        this.prevWaveAge[i] = sw.age;
      } else {
        this.prevWaveActive[i] = 0;
        this.prevWaveAge[i] = 0;
      }
    }

    // ---- Ground Scorch Decals ----
    let scWrite = 0;
    for (let i = 0; i < SCORCH_CAPACITY; i += 1) {
      if (!this.scorchActive[i]) continue;
      if (dt > 0) {
        this.scorchAge[i] += dt;
      }
      const age = this.scorchAge[i];
      if (age >= SCORCH_LIFETIME) {
        this.scorchActive[i] = 0;
        continue;
      }
      const rad = this.scorchRad[i];
      this.dummy.position.set(this.scorchX[i], this.scorchY[i], this.scorchZ[i]);
      this.dummy.rotation.set(0, this.scorchRot[i], 0);
      this.dummy.scale.set(rad, 1, rad);
      this.dummy.updateMatrix();
      this.scorchMesh.setMatrixAt(scWrite, this.dummy.matrix);
      setInstanceVec4(this.scorchFx, scWrite, age / SCORCH_LIFETIME, i * 3.17, rad, 0);
      scWrite += 1;
    }
    this.scorchMesh.count = scWrite;
    this.scorchMesh.instanceMatrix.needsUpdate = true;
    this.scorchFx.needsUpdate = true;

    // ---- Distinct 3D Weapon Projectiles ----
    let bCnt = 0;
    let fCnt = 0;
    let sCnt = 0;
    let aCnt = 0;
    let cCnt = 0;
    let wCnt = 0;

    const bullets = state.bullets;
    for (let i = 0; i < bullets.length; i += 1) {
      const b = bullets[i];
      if (!b.active) continue;
      const bgy = Math.max(getTerrainHeight(b.position.x, b.position.z, seed), TERRAIN_WATER_LEVEL);
      const y = bgy + 1.42;

      if (b.visualKind === 'flame' && fCnt < BULLET_SUB_CAP) {
        const lifeT = Math.max(0.25, Math.min(1.5, (11 - b.remainingRange) * 0.14 + 0.45));
        const sc = b.scale * 0.68 * lifeT;
        this.dummy.position.set(b.position.x, y - 0.12 + lifeT * 0.12, b.position.z);
        this.dummy.rotation.set(time * 9 + i, b.heading + time * 5, i * 0.7);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.flameProjMesh.setMatrixAt(fCnt, this.dummy.matrix);
        const hot = lifeT < 0.75;
        this.colorTmp.setRGB(hot ? 2.6 : 2.1, hot ? 1.55 : 0.42, hot ? 0.25 : 0.08);
        this.flameProjMesh.setColorAt(fCnt, this.colorTmp);
        fCnt += 1;
      } else if (b.visualKind === 'spear' && sCnt < BULLET_SUB_CAP) {
        this.dummy.position.set(b.position.x, y, b.position.z);
        this.dummy.rotation.set(0, b.heading, 0);
        this.dummy.scale.setScalar(b.scale * 0.85);
        this.dummy.updateMatrix();
        this.spearProjMesh.setMatrixAt(sCnt, this.dummy.matrix);
        this.colorTmp.setHex(b.colorHex).lerp(this.whiteTmp, 0.35);
        this.spearProjMesh.setColorAt(sCnt, this.colorTmp);
        sCnt += 1;
      } else if (b.visualKind === 'arrow' && aCnt < BULLET_SUB_CAP) {
        this.dummy.position.set(b.position.x, y, b.position.z);
        this.dummy.rotation.set(0, b.heading, 0);
        this.dummy.scale.setScalar(b.scale);
        this.dummy.updateMatrix();
        this.arrowProjMesh.setMatrixAt(aCnt, this.dummy.matrix);
        this.colorTmp.setHex(0xffffff);
        this.arrowProjMesh.setColorAt(aCnt, this.colorTmp);
        aCnt += 1;
      } else if (b.visualKind === 'cracker' && cCnt < BULLET_SUB_CAP) {
        this.dummy.position.set(b.position.x, y, b.position.z);
        this.dummy.rotation.set(time * 12 + i, b.heading, time * 6);
        this.dummy.scale.setScalar(b.scale * 0.82);
        this.dummy.updateMatrix();
        this.crackerProjMesh.setMatrixAt(cCnt, this.dummy.matrix);
        this.colorTmp.setHex(0xffffff);
        this.crackerProjMesh.setColorAt(cCnt, this.colorTmp);
        cCnt += 1;
        if (emitFireEmber) {
          particles.emitEmber(b.position.x, y, b.position.z, 2.4, 1.4, 0.25, 0.11);
        }
      } else if (b.visualKind === 'water' && wCnt < BULLET_SUB_CAP) {
        this.dummy.position.set(b.position.x, y - 0.1, b.position.z);
        this.dummy.rotation.set(0, b.heading, 0);
        const expand = b.scale * (0.72 + Math.max(0, 15 - b.remainingRange) * 0.055);
        this.dummy.scale.set(expand, 1, expand * 0.85);
        this.dummy.updateMatrix();
        this.waterProjMesh.setMatrixAt(wCnt, this.dummy.matrix);
        this.colorTmp.setHex(b.colorHex).multiplyScalar(1.35);
        this.waterProjMesh.setColorAt(wCnt, this.colorTmp);
        wCnt += 1;
      } else if (bCnt < BULLET_SUB_CAP) {
        this.dummy.position.set(b.position.x, y, b.position.z);
        this.dummy.rotation.set(0, b.heading, 0);
        this.dummy.scale.setScalar(b.scale);
        this.dummy.updateMatrix();
        this.bulletMesh.setMatrixAt(bCnt, this.dummy.matrix);
        this.colorTmp.setHex(b.colorHex).multiplyScalar(1.35);
        this.bulletMesh.setColorAt(bCnt, this.colorTmp);
        bCnt += 1;
      }
    }

    const syncProj = (m: THREE.InstancedMesh, count: number) => {
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    };
    syncProj(this.bulletMesh, bCnt);
    syncProj(this.flameProjMesh, fCnt);
    syncProj(this.spearProjMesh, sCnt);
    syncProj(this.arrowProjMesh, aCnt);
    syncProj(this.crackerProjMesh, cCnt);
    syncProj(this.waterProjMesh, wCnt);
  }

  public dispose(): void {
    const meshes = [
      this.firePoolMesh,
      this.firePlumeMesh,
      this.throwBottleMesh,
      this.mineBodyMesh,
      this.mineBeaconMesh,
      this.mineRingMesh,
      this.mineVortexMesh,
      this.blastDomeMesh,
      this.netPoolMesh,
      this.netAnchorMesh,
      this.saltPoolMesh,
      this.whipArcMesh,
      this.sonicWaveMesh,
      this.revivePillarMesh,
      this.bulletMesh,
      this.flameProjMesh,
      this.spearProjMesh,
      this.arrowProjMesh,
      this.crackerProjMesh,
      this.waterProjMesh,
      this.scorchMesh,
    ];
    for (let i = 0; i < meshes.length; i += 1) {
      meshes[i].removeFromParent();
    }
    this.mineBodyMesh.geometry.dispose();
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
  }
}
