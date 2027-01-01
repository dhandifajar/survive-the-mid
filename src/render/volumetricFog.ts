import * as THREE from 'three';

const MIST_SIZE = 115;
const BEAM_COUNT = 14;
const BEAM_SPAN = 76;

function seededRand(i: number, salt: number): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export class VolumetricFogSystem {
  private readonly lowMist: THREE.Mesh;
  private readonly highMist: THREE.Mesh;
  private readonly mistUniforms: {
    uTime: { value: number };
    uFocus: { value: THREE.Vector2 };
    uHeadlightOrigin: { value: THREE.Vector2 };
    uHeadlightDir: { value: THREE.Vector2 };
    uFogProgress: { value: number };
    uIsHard: { value: number };
    uLayerOffset: { value: number };
    uBaseOpacity: { value: number };
  };
  private readonly highMistMat: THREE.ShaderMaterial;
  private readonly lowMistMat: THREE.ShaderMaterial;

  private readonly beams: THREE.InstancedMesh;
  private readonly beamMat: THREE.ShaderMaterial;
  private readonly beamBaseX = new Float32Array(BEAM_COUNT);
  private readonly beamBaseZ = new Float32Array(BEAM_COUNT);
  private readonly beamScale = new Float32Array(BEAM_COUNT);
  private readonly beamPhase = new Float32Array(BEAM_COUNT);
  private readonly beamDummy = new THREE.Object3D();
  private readonly beamTiltQuat = new THREE.Quaternion();

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    // Shared uniforms updated in-place every frame (zero allocations)
    const sharedFocus = { value: new THREE.Vector2(0, 0) };
    const sharedTime = { value: 0 };
    const sharedHeadlightOrigin = { value: new THREE.Vector2(0, 0) };
    const sharedHeadlightDir = { value: new THREE.Vector2(0, -1) };
    const sharedFogProgress = { value: 0 };
    const sharedIsHard = { value: 0 };

    const makeMistMat = (layerOffset: number, baseOpacity: number): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: sharedTime,
          uFocus: sharedFocus,
          uHeadlightOrigin: sharedHeadlightOrigin,
          uHeadlightDir: sharedHeadlightDir,
          uFogProgress: sharedFogProgress,
          uIsHard: sharedIsHard,
          uLayerOffset: { value: layerOffset },
          uBaseOpacity: { value: baseOpacity },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec2 uFocus;
          uniform vec2 uHeadlightOrigin;
          uniform vec2 uHeadlightDir;
          uniform float uFogProgress;
          uniform float uIsHard;
          uniform float uLayerOffset;
          uniform float uBaseOpacity;
          varying vec3 vWorldPos;

          float hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }

          float vnoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            float a = hash21(i);
            float b = hash21(i + vec2(1.0, 0.0));
            float c = hash21(i + vec2(0.0, 1.0));
            float d = hash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
          }

          float fbm3(vec2 p) {
            float v = 0.0;
            v += vnoise(p) * 0.54;
            v += vnoise(p * 2.07 + vec2(4.1, -2.7)) * 0.30;
            v += vnoise(p * 4.13 + vec2(-3.3, 5.2)) * 0.16;
            return v;
          }

          void main() {
            vec2 wp = vWorldPos.xz;
            float distFromFocus = length(wp - uFocus);
            float edgeFade = smoothstep(54.0, 18.0, distFromFocus);
            if (edgeFade <= 0.002) discard;

            // Scrolling world-space mist banks
            vec2 driftA = vec2(uTime * 0.048, uTime * 0.022) + vec2(uLayerOffset * 3.1, -uLayerOffset * 1.9);
            vec2 driftB = vec2(-uTime * 0.031, uTime * 0.039);
            float n1 = fbm3(wp * 0.048 + driftA);
            float n2 = fbm3(wp * 0.095 + driftB);
            float density = smoothstep(0.30, 0.80, n1 * 0.65 + n2 * 0.45);

            // Soft volumetric headlight scattering cone in front of the vehicle
            vec2 toP = wp - uHeadlightOrigin;
            float fwd = dot(toP, uHeadlightDir);
            float side = abs(toP.x * -uHeadlightDir.y + toP.y * uHeadlightDir.x);
            float coneW = mix(1.0, 5.8, clamp(fwd / 18.0, 0.0, 1.0));
            float scatter = smoothstep(0.0, 2.2, fwd)
                          * smoothstep(19.0, 2.5, fwd)
                          * smoothstep(coneW, 0.1, side);

            vec3 baseMistCol = mix(vec3(0.09, 0.16, 0.23), vec3(0.14, 0.16, 0.20), uIsHard);
            vec3 warmScatterCol = vec3(0.68, 0.56, 0.36);
            vec3 col = mix(baseMistCol, warmScatterCol, scatter * 0.62);

            float ramp = mix(1.0, 2.15, uFogProgress);
            float alpha = density * edgeFade * (uBaseOpacity * ramp + scatter * 0.11);
            // Keep vehicle center slightly clearer so gameplay stays ultra-readable
            float centerClear = smoothstep(1.8, 7.5, distFromFocus);
            alpha *= mix(0.35, 1.0, centerClear);

            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.42));
          }
        `,
      });

    const mistGeo = new THREE.PlaneGeometry(MIST_SIZE, MIST_SIZE, 1, 1);
    mistGeo.rotateX(-Math.PI / 2);

    this.lowMistMat = makeMistMat(0.0, 0.115);
    this.highMistMat = makeMistMat(1.7, 0.075);

    this.mistUniforms = {
      uTime: sharedTime,
      uFocus: sharedFocus,
      uHeadlightOrigin: sharedHeadlightOrigin,
      uHeadlightDir: sharedHeadlightDir,
      uFogProgress: sharedFogProgress,
      uIsHard: sharedIsHard,
      uLayerOffset: this.lowMistMat.uniforms.uLayerOffset,
      uBaseOpacity: this.lowMistMat.uniforms.uBaseOpacity,
    };

    this.lowMist = new THREE.Mesh(mistGeo, this.lowMistMat);
    this.lowMist.position.y = 0.72;
    this.lowMist.renderOrder = 4;
    this.lowMist.frustumCulled = false;

    this.highMist = new THREE.Mesh(mistGeo, this.highMistMat);
    this.highMist.position.y = 2.25;
    this.highMist.renderOrder = 5;
    this.highMist.frustumCulled = false;

    scene.add(this.lowMist);
    scene.add(this.highMist);
    this.disposables.push(mistGeo, this.lowMistMat, this.highMistMat);

    // Volumetric Moonbeam God-Ray Shafts (1 InstancedMesh draw call)
    const beamGeo = new THREE.CylinderGeometry(0.9, 3.6, 20, 12, 1, true);
    const moonDir = new THREE.Vector3(14, 28, 12).normalize();
    this.beamTiltQuat.setFromUnitVectors(new THREE.Vector3(0, 1, 0), moonDir);

    this.beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uOpacity: { value: 0.085 },
        uColor: { value: new THREE.Color(0x93c5fd) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          // Soft Fresnel edge fade so beams feel wispy and volumetric
          float ndv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
          float softEdge = pow(ndv, 1.85);
          // Fade cleanly at top canopy & bottom ground
          float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
          float alpha = softEdge * vFade * uOpacity;
          if (alpha <= 0.002) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    this.beams = new THREE.InstancedMesh(beamGeo, this.beamMat, BEAM_COUNT);
    this.beams.frustumCulled = false;
    this.beams.renderOrder = 6;
    this.beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < BEAM_COUNT; i += 1) {
      this.beamBaseX[i] = (seededRand(i, 1) - 0.5) * BEAM_SPAN;
      this.beamBaseZ[i] = (seededRand(i, 2) - 0.5) * BEAM_SPAN;
      this.beamScale[i] = 0.78 + seededRand(i, 3) * 0.55;
      this.beamPhase[i] = seededRand(i, 4) * Math.PI * 2;
    }

    scene.add(this.beams);
    this.disposables.push(beamGeo, this.beamMat);
  }

  public update(
    elapsed: number,
    focusX: number,
    focusZ: number,
    headlightX: number,
    headlightZ: number,
    headingRad: number,
    fogProgress: number,
    isHard: boolean,
  ): void {
    this.mistUniforms.uTime.value = elapsed;
    this.mistUniforms.uFocus.value.set(focusX, focusZ);
    const fwdX = -Math.sin(headingRad);
    const fwdZ = -Math.cos(headingRad);
    this.mistUniforms.uHeadlightOrigin.value.set(headlightX + fwdX * 1.4, headlightZ + fwdZ * 1.4);
    this.mistUniforms.uHeadlightDir.value.set(fwdX, fwdZ);
    this.mistUniforms.uFogProgress.value = fogProgress;
    this.mistUniforms.uIsHard.value = isHard ? 1.0 : 0.0;

    this.lowMist.position.set(focusX, 0.72, focusZ);
    this.highMist.position.set(focusX, 2.25, focusZ);

    // Moonbeams softly brighten slightly in misty air, fade slightly in very thick hard fog
    this.beamMat.uniforms.uOpacity.value = isHard
      ? 0.075 - fogProgress * 0.025
      : 0.085 + fogProgress * 0.02;

    const half = BEAM_SPAN * 0.5;
    for (let i = 0; i < BEAM_COUNT; i += 1) {
      const ph = this.beamPhase[i];
      let wx = this.beamBaseX[i] + Math.sin(elapsed * 0.09 + ph) * 3.0;
      let wz = this.beamBaseZ[i] + Math.cos(elapsed * 0.07 + ph) * 2.4;
      wx = focusX + ((((wx - focusX) + half) % BEAM_SPAN + BEAM_SPAN) % BEAM_SPAN) - half;
      wz = focusZ + ((((wz - focusZ) + half) % BEAM_SPAN + BEAM_SPAN) % BEAM_SPAN) - half;

      const s = this.beamScale[i];
      this.beamDummy.position.set(wx, 8.8, wz);
      this.beamDummy.quaternion.copy(this.beamTiltQuat);
      this.beamDummy.scale.set(s, 1.0, s);
      this.beamDummy.updateMatrix();
      this.beams.setMatrixAt(i, this.beamDummy.matrix);
    }
    this.beams.instanceMatrix.needsUpdate = true;
  }

  public setVisible(visible: boolean): void {
    this.lowMist.visible = visible;
    this.highMist.visible = visible;
    this.beams.visible = visible;
  }

  public dispose(): void {
    this.lowMist.removeFromParent();
    this.highMist.removeFromParent();
    this.beams.removeFromParent();
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
  }
}
