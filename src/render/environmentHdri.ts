import * as THREE from 'three';

/**
 * Generates a procedural 360° Moonlit Nusantara Forest HDRI environment map
 * and bakes it through PMREMGenerator with zero external network downloads.
 */
export function createMoonlitHdriEnvironment(
  pmremGenerator: THREE.PMREMGenerator,
): THREE.WebGLRenderTarget {
  const hdriScene = new THREE.Scene();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Inverted sky dome shader: deep starry indigo zenith, misty teal mid-sky,
  // faint warm lantern/torch horizon bounce, and dark emerald-brown forest ground bounce
  const domeGeo = new THREE.SphereGeometry(50, 32, 24);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {},
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;

        vec3 ground = vec3(0.04, 0.07, 0.05);
        vec3 horizonWarm = vec3(0.55, 0.30, 0.14);
        vec3 midSky = vec3(0.14, 0.24, 0.36);
        vec3 zenith = vec3(0.05, 0.09, 0.22);

        vec3 col;
        if (h < 0.0) {
          float g = smoothstep(-0.35, 0.0, h);
          col = mix(ground, horizonWarm * 0.42, g);
        } else {
          float lowMix = smoothstep(0.0, 0.22, h);
          float highMix = smoothstep(0.18, 0.85, h);
          col = mix(horizonWarm * 0.65, midSky, lowMix);
          col = mix(col, zenith, highMix);
        }

        // Subtle warm directional kampung glow band on one side of the horizon
        float warmLobe = pow(max(0.0, dot(normalize(vec2(d.x, d.z)), normalize(vec2(-0.85, 0.52)))), 4.0);
        float horizonBand = exp(-abs(h - 0.03) * 8.5);
        col += vec3(0.75, 0.36, 0.14) * warmLobe * horizonBand * 0.7;

        // Subtle cool misty glow band opposite
        float coolBand = exp(-abs(h - 0.08) * 6.0);
        col += vec3(0.12, 0.28, 0.42) * coolBand * 0.45;

        // Faint HDR stars in the upper canopy clearing
        if (h > 0.28) {
          vec2 starUv = floor(d.xz / (h + 0.1) * 90.0);
          float s = hash(starUv);
          if (s > 0.9965) {
            col += vec3(2.8, 3.2, 4.2) * smoothstep(0.28, 0.55, h);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  hdriScene.add(dome);
  disposables.push(domeGeo, domeMat);

  // 2. Bright HDR emissive Moon Disk + soft cyan-silver halo ring matching moonLight (14, 28, 12)
  const moonDir = new THREE.Vector3(14, 28, 12).normalize();
  const moonPos = moonDir.clone().multiplyScalar(42);

  const moonGeo = new THREE.SphereGeometry(3.1, 20, 16);
  const moonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(9.5, 11.0, 14.5),
    toneMapped: false,
  });
  const moon = new THREE.Mesh(moonGeo, moonMat);
  moon.position.copy(moonPos);
  hdriScene.add(moon);
  disposables.push(moonGeo, moonMat);

  const haloGeo = new THREE.RingGeometry(3.15, 7.6, 32);
  const haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.8, 2.4, 3.4),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.45,
    toneMapped: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.copy(moonPos);
  halo.lookAt(0, 0, 0);
  hdriScene.add(halo);
  disposables.push(haloGeo, haloMat);

  // 3. Three subtle warm distant kampung / torch horizon bounce cards
  const cardGeo = new THREE.PlaneGeometry(14, 6);
  const warmMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.6, 1.15, 0.42),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const warmAngles = [2.25, 2.9, 4.1];
  for (let i = 0; i < warmAngles.length; i += 1) {
    const a = warmAngles[i];
    const card = new THREE.Mesh(cardGeo, warmMat);
    card.position.set(Math.cos(a) * 38, 2.8 + (i % 2) * 1.4, Math.sin(a) * 38);
    card.lookAt(0, 1, 0);
    hdriScene.add(card);
  }
  disposables.push(cardGeo, warmMat);

  // 4. Cool cyan forest mist bounce opposite the moon
  const mistCardGeo = new THREE.PlaneGeometry(24, 12);
  const mistCardMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.65, 1.35, 1.95),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mistCard = new THREE.Mesh(mistCardGeo, mistCardMat);
  mistCard.position.set(-moonDir.x * 36, 9, -moonDir.z * 36);
  mistCard.lookAt(0, 0, 0);
  hdriScene.add(mistCard);
  disposables.push(mistCardGeo, mistCardMat);

  const envRT = pmremGenerator.fromScene(hdriScene, 0.03);

  for (let i = 0; i < disposables.length; i += 1) {
    disposables[i].dispose();
  }
  return envRT;
}
