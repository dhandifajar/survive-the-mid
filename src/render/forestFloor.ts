import * as THREE from 'three';

export interface ForestFloorAssets {
  material: THREE.MeshStandardMaterial;
  textures: THREE.CanvasTexture[];
  tileStride: number;
}

function hash2D(x: number, y: number, period: number, seed: number): number {
  const xi = ((x % period) + period) % period;
  const yi = ((y % period) + period) % period;
  let h = (Math.imul(xi, 374761393) + Math.imul(yi, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function tileableValueNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2D(x0, y0, period, seed);
  const n10 = hash2D(x0 + 1, y0, period, seed);
  const n01 = hash2D(x0, y0 + 1, period, seed);
  const n11 = hash2D(x0 + 1, y0 + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbmTileable(u: number, v: number, seed: number): number {
  let sum = 0;
  sum += tileableValueNoise(u, v, 8, seed) * 0.48;
  sum += tileableValueNoise(u, v, 16, seed + 17) * 0.27;
  sum += tileableValueNoise(u, v, 32, seed + 53) * 0.15;
  sum += tileableValueNoise(u, v, 64, seed + 97) * 0.07;
  sum += tileableValueNoise(u, v, 128, seed + 149) * 0.03;
  return sum;
}

function domainWarpedFbm(u: number, v: number, seed: number): number {
  const warpX = (tileableValueNoise(u, v, 4, seed + 19) - 0.5) * 0.14;
  const warpY = (tileableValueNoise(u, v, 4, seed + 71) - 0.5) * 0.14;
  const warpX2 = (tileableValueNoise(u + warpX, v + warpY, 8, seed + 131) - 0.5) * 0.05;
  const warpY2 = (tileableValueNoise(u - warpY, v + warpX, 8, seed + 193) - 0.5) * 0.05;
  return fbmTileable(u + warpX + warpX2, v + warpY + warpY2, seed);
}

export function createForestFloor(floorSize: number): ForestFloorAssets {
  const size = 512;
  const repeats = 20;
  const tileStride = floorSize / repeats; // 8m for 160m floor

  const heightField = new Float32Array(size * size);
  const dispField = new Float32Array(size * size);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const dispCanvas = document.createElement('canvas');
  dispCanvas.width = size;
  dispCanvas.height = size;
  const dCtx = dispCanvas.getContext('2d')!;
  const dImg = dCtx.createImageData(size, size);

  const TWO_PI = Math.PI * 2;

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;

      // Multi-octave domain-warped procedural noise
      const h = domainWarpedFbm(u, v, 101);
      const moss = domainWarpedFbm(u, v, 313);
      const damp = domainWarpedFbm(u, v, 709);
      const sandPatch = domainWarpedFbm(u, v, 467);
      const pebble = tileableValueNoise(u, v, 96, 823);
      const microGrit = hash2D(x, y, size, 991);

      // Subtle wind-swept sand ripple wave detail (periodic on 0..1)
      const ripplePhase = (u * 10 + v * 4 + (h - 0.5) * 1.4) * TWO_PI;
      const sandRipple = Math.sin(ripplePhase) * 0.5 + 0.5;
      const sandMask = Math.max(0, Math.min(1, (sandPatch - 0.5) * 2.6));

      // Combined height field for crisp Sobel normals + smoother GPU displacement
      const smoothH = h * 0.72 + sandRipple * sandMask * 0.16 + pebble * 0.12;
      dispField[idx] = smoothH;
      heightField[idx] = smoothH * 0.8 + microGrit * 0.2;

      // Dark misty Nusantara forest soil + damp moss + warm sandy gravel patches
      let r = 23 + h * 20 + microGrit * 6;
      let g = 33 + h * 21 + moss * 16 + microGrit * 5;
      let b = 27 + h * 13 + (1 - moss) * 14 + microGrit * 4;

      // Warm sandy / gravelly pockets breaking up green monotony
      if (sandMask > 0.02) {
        const sr = 58 + sandRipple * 18 + microGrit * 14;
        const sg = 52 + sandRipple * 14 + microGrit * 11;
        const sb = 36 + sandRipple * 9 + microGrit * 8;
        const sm = sandMask * 0.52;
        r = r * (1 - sm) + sr * sm;
        g = g * (1 - sm) + sg * sm;
        b = b * (1 - sm) + sb * sm;
      }

      // Exposed tiny pebble highlights
      if (pebble > 0.82) {
        const pt = (pebble - 0.82) / 0.18;
        r += pt * 22;
        g += pt * 20;
        b += pt * 16;
      }

      // Cool moonlit tint in damp hollows / shallow puddles
      if (damp < 0.43) {
        const t = (0.43 - damp) / 0.43;
        r = r * (1 - t * 0.3) + 16 * t * 0.3;
        g = g * (1 - t * 0.25) + 27 * t * 0.25;
        b = b * (1 - t * 0.16) + 40 * t * 0.16;
      }

      // Rare tiny dry leaf flecks
      if (microGrit > 0.986 && moss > 0.4) {
        r += 38;
        g += 22;
        b += 6;
      }

      cImg.data[p] = Math.min(255, Math.max(0, r));
      cImg.data[p + 1] = Math.min(255, Math.max(0, g));
      cImg.data[p + 2] = Math.min(255, Math.max(0, b));
      cImg.data[p + 3] = 255;

      // Physically varied roughness map:
      // damp hollows = glossy (0.24 - 0.44)
      // quartz sand grains = sparkling mid-rough (0.48 - 0.65)
      // matte humus soil = rough (0.85 - 0.96)
      let rough: number;
      if (damp < 0.43) {
        rough = 62 + (damp / 0.43) * 50;
      } else if (sandMask > 0.35 && microGrit > 0.72) {
        rough = 122 + (1 - microGrit) * 145;
      } else if (pebble > 0.82) {
        rough = 148 + (1 - pebble) * 90;
      } else {
        rough = 216 + h * 29;
      }
      const roughByte = Math.min(255, Math.max(0, Math.round(rough)));
      rImg.data[p] = roughByte;
      rImg.data[p + 1] = roughByte;
      rImg.data[p + 2] = roughByte;
      rImg.data[p + 3] = 255;

      const dispByte = Math.min(255, Math.max(0, Math.round(smoothH * 255)));
      dImg.data[p] = dispByte;
      dImg.data[p + 1] = dispByte;
      dImg.data[p + 2] = dispByte;
      dImg.data[p + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  dCtx.putImageData(dImg, 0, 0);

  // Crisp 512x512 tileable Sobel normal map
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const strength = 4.6;

  const sampleH = (x: number, y: number): number => {
    const xi = ((x % size) + size) % size;
    const yi = ((y % size) + size) % size;
    return heightField[yi * size + xi];
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx =
        (sampleH(x + 1, y - 1) + 2 * sampleH(x + 1, y) + sampleH(x + 1, y + 1) -
          (sampleH(x - 1, y - 1) + 2 * sampleH(x - 1, y) + sampleH(x - 1, y + 1))) *
        (strength * 0.25);
      const dy =
        (sampleH(x - 1, y + 1) + 2 * sampleH(x, y + 1) + sampleH(x + 1, y + 1) -
          (sampleH(x - 1, y - 1) + 2 * sampleH(x, y - 1) + sampleH(x + 1, y - 1))) *
        (strength * 0.25);
      const len = Math.hypot(dx, dy, 1);
      const p = (y * size + x) * 4;
      nImg.data[p] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  const normalMap = new THREE.CanvasTexture(normCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const displacementMap = new THREE.CanvasTexture(dispCanvas);
  map.colorSpace = THREE.SRGBColorSpace;

  const textures = [map, normalMap, roughnessMap, displacementMap];
  for (const tex of textures) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeats, repeats);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
  }

  const material = new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    displacementMap,
    displacementScale: 0.16,
    displacementBias: -0.08,
    vertexColors: true,
  });

  return { material, textures, tileStride };
}

export interface RiverWaterAssets {
  material: THREE.MeshPhysicalMaterial;
  normalTex: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
}

export function createRiverWaterAssets(): RiverWaterAssets {
  const size = 256;
  const hField = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const w1 = Math.sin(u * Math.PI * 6 + v * Math.PI * 4) * 0.3;
      const w2 = Math.cos(u * Math.PI * 10 - v * Math.PI * 8) * 0.2;
      const w3 = Math.sin(u * Math.PI * 18 + v * Math.PI * 12) * 0.11;
      const w4 = Math.cos(u * Math.PI * 24 - v * Math.PI * 20) * 0.07;
      const w5 = domainWarpedFbm(u, v, 521) * 0.42;
      hField[y * size + x] = w1 + w2 + w3 + w4 + w5;
    }
  }

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const strength = 2.15;

  const sample = (x: number, y: number): number => {
    const xi = ((x % size) + size) % size;
    const yi = ((y % size) + size) % size;
    return hField[yi * size + xi];
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const p = (y * size + x) * 4;
      nImg.data[p] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const normalTex = new THREE.CanvasTexture(normCanvas);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(18, 18);
  normalTex.anisotropy = 4;
  normalTex.needsUpdate = true;

  // Glossy dark obsidian mirror puddle with clearcoat reflecting procedural HDRI
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0x020508,
    emissiveIntensity: 0.14,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughness: 0.1,
    metalness: 0.04,
    clearcoat: 0.86,
    clearcoatRoughness: 0.07,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });

  return { material, normalTex, textures: [normalTex] };
}
