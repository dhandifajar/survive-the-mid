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
  sum += tileableValueNoise(u, v, 8, seed) * 0.5;
  sum += tileableValueNoise(u, v, 16, seed + 17) * 0.28;
  sum += tileableValueNoise(u, v, 32, seed + 53) * 0.14;
  sum += tileableValueNoise(u, v, 64, seed + 97) * 0.08;
  return sum;
}

export function createForestFloor(floorSize: number): ForestFloorAssets {
  const size = 256;
  const repeats = 20;
  const tileStride = floorSize / repeats; // 8m for 160m floor

  const heightField = new Float32Array(size * size);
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

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;

      const h = fbmTileable(u, v, 101);
      const moss = fbmTileable(u, v, 313);
      const damp = fbmTileable(u, v, 709);
      const grit = hash2D(x, y, size, 991);
      heightField[idx] = h * 0.8 + grit * 0.2;

      // Dark misty Nusantara soil + damp mossy patches + subtle fallen leaf specks
      let r = 24 + h * 18 + grit * 6;
      let g = 33 + h * 20 + moss * 14 + grit * 5;
      let b = 28 + h * 14 + (1 - moss) * 14 + grit * 4;

      // Subtle cool moonlit tint in puddles / damp hollows
      if (damp < 0.42) {
        const t = (0.42 - damp) / 0.42;
        r = r * (1 - t * 0.28) + 18 * t * 0.28;
        g = g * (1 - t * 0.24) + 28 * t * 0.24;
        b = b * (1 - t * 0.16) + 38 * t * 0.16;
      }

      // Rare tiny dry leaf flecks
      if (grit > 0.985 && moss > 0.42) {
        r += 34;
        g += 20;
        b += 6;
      }

      cImg.data[p] = Math.min(255, Math.max(0, r));
      cImg.data[p + 1] = Math.min(255, Math.max(0, g));
      cImg.data[p + 2] = Math.min(255, Math.max(0, b));
      cImg.data[p + 3] = 255;

      // Damp hollows are glossier (lower roughness) so headlights glint nicely
      const rough =
        damp < 0.42
          ? Math.round(92 + (damp / 0.42) * 110)
          : Math.round(205 + h * 36);
      rImg.data[p] = rough;
      rImg.data[p + 1] = rough;
      rImg.data[p + 2] = rough;
      rImg.data[p + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Tileable Sobel normal map
  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const strength = 3.2;

  const sampleH = (x: number, y: number): number => {
    const xi = ((x % size) + size) % size;
    const yi = ((y % size) + size) % size;
    return heightField[yi * size + xi];
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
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
  map.colorSpace = THREE.SRGBColorSpace;

  const textures = [map, normalMap, roughnessMap];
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
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    vertexColors: true,
  });

  return { material, textures, tileStride };
}

export interface RiverWaterAssets {
  material: THREE.MeshStandardMaterial;
  mapTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
}

export function createRiverWaterAssets(): RiverWaterAssets {
  const size = 128;
  const hField = new Float32Array(size * size);
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(size, size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const w1 = Math.sin(u * Math.PI * 6 + v * Math.PI * 4) * 0.42;
      const w2 = Math.cos(u * Math.PI * 10 - v * Math.PI * 8) * 0.28;
      const w3 = fbmTileable(u, v, 521) * 0.52;
      const streak = Math.max(0, Math.sin(u * Math.PI * 14 + fbmTileable(u, v, 811) * 3.8));
      const h = w1 + w2 + w3;
      hField[y * size + x] = h;

      // Dark teal-indigo forest water with subtle pale moonlit flow streaks
      const sheen = Math.pow(streak, 3.2) * 0.5 + Math.max(0, h) * 0.16;
      const p = (y * size + x) * 4;
      cImg.data[p] = Math.min(255, Math.round(145 + sheen * 110));
      cImg.data[p + 1] = Math.min(255, Math.round(175 + sheen * 80));
      cImg.data[p + 2] = Math.min(255, Math.round(188 + sheen * 67));
      cImg.data[p + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const strength = 2.8;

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

  const mapTex = new THREE.CanvasTexture(colorCanvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.RepeatWrapping;
  mapTex.repeat.set(14, 14);
  mapTex.needsUpdate = true;

  const normalTex = new THREE.CanvasTexture(normCanvas);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(18, 18);
  normalTex.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    map: mapTex,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: 0xffffff,
    emissive: 0x061b26,
    emissiveIntensity: 0.25,
    roughness: 0.1,
    metalness: 0.35,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });

  return { material, mapTex, normalTex, textures: [mapTex, normalTex] };
}
