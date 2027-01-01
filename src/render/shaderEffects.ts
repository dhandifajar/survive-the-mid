import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export interface StylizedMaterialFXOptions {
  rimColor?: number;
  rimStrength?: number;
  sssColor?: number;
  sssScale?: number;
  sssPower?: number;
  windStrength?: number;
  windSpeed?: number;
  windMinY?: number;
}

const WORLD_MOON_DIR = new THREE.Vector3(14, 28, 12).normalize();
const sharedWindTime = { value: 0 };
const sharedWindEnabled = { value: 1 };
const sharedSssStrength = { value: 1 };

export function updateStylizedFxUniforms(
  time: number,
  windEnabled: boolean,
  sssMultiplier: number,
): void {
  sharedWindTime.value = time;
  sharedWindEnabled.value = windEnabled ? 1 : 0;
  sharedSssStrength.value = sssMultiplier;
}

/**
 * Unified onBeforeCompile shader hook combining Fresnel rim lighting,
 * view-dependent Subsurface Scattering (SSS), and GPU vertex wind sway
 * so foliage and ghostly fabrics share one clean hook without clobbering.
 */
export function applyStylizedMaterialFX(
  material: THREE.MeshStandardMaterial,
  opts: StylizedMaterialFXOptions,
): void {
  const rimStrength = opts.rimStrength ?? 0;
  const sssScale = opts.sssScale ?? 0;
  const windStrength = opts.windStrength ?? 0;
  const windSpeed = opts.windSpeed ?? 1.85;
  const windMinY = opts.windMinY ?? 1.0;
  if (rimStrength <= 0 && sssScale <= 0 && windStrength <= 0) {
    return;
  }

  const rimColor = new THREE.Color(opts.rimColor ?? 0x38bdf8);
  const sssColor = new THREE.Color(opts.sssColor ?? 0x2f854b);
  const sssPower = opts.sssPower ?? 2.3;

  const key = `fx-r${opts.rimColor ?? 0}-${rimStrength.toFixed(2)}-s${opts.sssColor ?? 0}-${sssScale.toFixed(2)}-${sssPower.toFixed(1)}-w${windStrength.toFixed(2)}-${windSpeed.toFixed(2)}-${windMinY.toFixed(2)}`;
  material.customProgramCacheKey = () => key;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssScale = { value: sssScale };
    shader.uniforms.uSssPower = { value: sssPower };
    shader.uniforms.uSssGlobal = sharedSssStrength;
    shader.uniforms.uMoonDirWorld = { value: WORLD_MOON_DIR };
    shader.uniforms.uWindTime = sharedWindTime;
    shader.uniforms.uWindEnabled = sharedWindEnabled;
    shader.uniforms.uWindStrength = { value: windStrength };
    shader.uniforms.uWindSpeed = { value: windSpeed };
    shader.uniforms.uWindMinY = { value: windMinY };

    // Transform fixed world-space moonlight direction into view space + apply lightweight wind sway
    shader.vertexShader =
      `uniform vec3 uMoonDirWorld;\nuniform float uWindTime;\nuniform float uWindEnabled;\nuniform float uWindStrength;\nuniform float uWindSpeed;\nuniform float uWindMinY;\nvarying vec3 vMoonDirView;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMoonDirView = normalize((viewMatrix * vec4(uMoonDirWorld, 0.0)).xyz);
        if (uWindStrength > 0.001 && uWindEnabled > 0.5) {
          vec2 _windSeed = vec2(0.0);
          #ifdef USE_INSTANCING
            _windSeed = instanceMatrix[3].xz;
          #endif
          float _hMask = smoothstep(uWindMinY, uWindMinY + 2.4, position.y);
          float _phase = _windSeed.x * 0.23 + _windSeed.y * 0.19 + position.y * 0.35;
          float _sway = sin(uWindTime * uWindSpeed + _phase) + 0.38 * sin(uWindTime * (uWindSpeed * 1.93) + _phase * 1.7);
          transformed.x += _sway * uWindStrength * _hMask;
          transformed.z += cos(uWindTime * (uWindSpeed * 0.87) + _phase * 1.3) * uWindStrength * 0.55 * _hMask;
        }`,
      );

    shader.fragmentShader =
      `uniform vec3 uRimColor;
uniform float uRimStrength;
uniform vec3 uSssColor;
uniform float uSssScale;
uniform float uSssPower;
uniform float uSssGlobal;
varying vec3 vMoonDirView;
` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 _fxN = normalize(normal);
        vec3 _fxV = normalize(vViewPosition);
        if (uRimStrength > 0.001) {
          float _fresnel = pow(1.0 - clamp(abs(dot(_fxN, _fxV)), 0.0, 1.0), 2.6);
          totalEmissiveRadiance += uRimColor * (_fresnel * uRimStrength);
        }
        float _effSss = uSssScale * uSssGlobal;
        if (_effSss > 0.001) {
          vec3 _fxL = normalize(vMoonDirView);
          float _wrapDiff = clamp((dot(_fxN, _fxL) + 0.55) / 1.55, 0.0, 1.0);
          vec3 _halfBack = -normalize(_fxL + _fxN * 0.45);
          float _backScatter = pow(clamp(dot(_fxV, _halfBack), 0.0, 1.0), uSssPower);
          totalEmissiveRadiance += uSssColor * ((_backScatter + _wrapDiff * 0.25) * _effSss);
        }`,
      );
  };
  material.needsUpdate = true;
}

const CinematicMotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBlurStrength: { value: 0.0 },
    uBlurCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uVignette: { value: 0.26 },
    uContrast: { value: 1.06 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uBlurStrength;
    uniform vec2 uBlurCenter;
    uniform float uVignette;
    uniform float uContrast;
    varying vec2 vUv;

    void main() {
      vec2 toCenter = vUv - uBlurCenter;
      float dist = length(toCenter);

      vec4 col;
      if (uBlurStrength > 0.0005) {
        // 7-tap radial speed blur keeping focus vehicle crisp while edges streak
        float weight = pow(clamp(dist * 1.45, 0.0, 1.0), 1.5) * uBlurStrength;
        vec2 stepUv = toCenter * weight;
        vec3 acc = vec3(0.0);
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 0.0, 0.0, 1.0)).rgb * 0.24;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 0.35, 0.0, 1.0)).rgb * 0.18;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 0.70, 0.0, 1.0)).rgb * 0.15;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 1.05, 0.0, 1.0)).rgb * 0.13;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 1.40, 0.0, 1.0)).rgb * 0.11;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 1.75, 0.0, 1.0)).rgb * 0.10;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 2.15, 0.0, 1.0)).rgb * 0.09;
        col = vec4(acc, 1.0);
      } else {
        col = texture2D(tDiffuse, vUv);
      }

      // Subtle night-forest linear HDR grading prior to ACES OutputPass
      vec3 c = max(vec3(0.0), col.rgb);
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Gentle cool shadows + warm highlight kiss
      c += mix(vec3(-0.004, 0.001, 0.009), vec3(0.012, 0.005, -0.006), smoothstep(0.08, 0.75, lum)) * 0.45;
      // Mild S-curve contrast around mid-point
      c = pow(max(c, vec3(0.0001)), vec3(uContrast));

      // Gentle radial vignette framing the dark forest
      float vig = 1.0 - smoothstep(0.38, 0.96, dist) * uVignette;
      c *= vig;

      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export function createCinematicMotionBlurPass(): ShaderPass {
  return new ShaderPass(CinematicMotionBlurShader);
}
