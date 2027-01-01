import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  BOSS_MODELS,
  MONSTER_MODELS,
  PROP_PACKS,
  VEHICLE_MODELS,
  WEAPON_PACKS,
} from '../data/assets';
import { CAMERA_CONFIG } from '../data/camera';
import {
  MAP_CONFIG,
  MAP_PROPS,
  MAP_PROP_IDS,
  type MapPropTypeId,
} from '../data/map';
import {
  ENEMY_POOL_SIZE,
  MONSTERS,
  TELEGRAPH_POOL_SIZE,
  type MonsterTypeId,
} from '../data/monsters';
import {
  LIGHTNING_POOL_SIZE,
  MAX_ORBIT_TORCHES,
  XP_ORB_POOL_SIZE,
} from '../data/upgrades';
import { VEHICLES } from '../data/vehicles';
import { BULLET_POOL_SIZE, PRIMARY_WEAPONS } from '../data/weapons';
import type { SimulationState, Vec2, VehicleState } from '../simulation/types';
import { createForestFloor } from './forestFloor';
import { ParticleSystem } from './particleSystem';

const CAMERA_PITCH_RAD = (CAMERA_CONFIG.pitchDeg * Math.PI) / 180;
const CAMERA_SIN_PITCH = Math.sin(CAMERA_PITCH_RAD);
const CAMERA_COS_PITCH = Math.cos(CAMERA_PITCH_RAD);

const FLOOR_SIZE = 160;
const RETICLE_COLOR_MANUAL = 0x38bdf8;
const RETICLE_COLOR_AUTO = 0xfacc15;
const MUZZLE_PLANE_Y = PRIMARY_WEAPONS.machine_gun.muzzleOffsetY;
const VAN_WHEEL_RADIUS = 0.38;
const LIGHTNING_SUB_SEGMENTS = 4;

interface VehicleVisual {
  typeId: VehicleState['typeId'];
  root: THREE.Group;
  bodyGroup: THREE.Group;
  placeholderGroup: THREE.Group;
  modelGroup: THREE.Group | null;
  turretPivot: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  boostFlames: THREE.Mesh[];
  frontWheelPivots: THREE.Object3D[];
  wheelMeshes: THREE.Object3D[];
  wheelSpin: number;
  sideSawGroup: THREE.Group;
  sideSawSpinners: THREE.Object3D[];
  teslaGroup: THREE.Group;
  sideSawModelAttached: boolean;
  teslaModelAttached: boolean;
  torchVisuals: THREE.Group[];
  torchModelsAttached: boolean;
}

interface MonsterInstanceGroup {
  typeId: MonsterTypeId;
  capacity: number;
  body: THREE.InstancedMesh;
  glow: THREE.InstancedMesh | null;
  writeCount: number;
}

interface TelegraphVisual {
  group: THREE.Group;
  border: THREE.Mesh;
  fill: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  borderMat: THREE.MeshBasicMaterial;
}

interface PropInstanceGroup {
  typeId: MapPropTypeId;
  capacity: number;
  opaque: THREE.InstancedMesh;
  secondary?: THREE.InstancedMesh;
  faded?: THREE.InstancedMesh;
  fadedCapacity: number;
}

function applyFresnelRim(
  material: THREE.MeshStandardMaterial,
  rimHex: number,
  strength: number,
): void {
  const rimColor = new THREE.Color(rimHex);
  material.customProgramCacheKey = () => `fresnel-${rimHex}-${strength}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimColor };
    shader.uniforms.uRimStrength = { value: strength };
    shader.fragmentShader =
      `uniform vec3 uRimColor;\nuniform float uRimStrength;\n` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 _viewDir = normalize(vViewPosition);
        float _fresnel = pow(1.0 - clamp(abs(dot(normalize(normal), _viewDir)), 0.0, 1.0), 2.6);
        totalEmissiveRadiance += uRimColor * (_fresnel * uRimStrength);`,
      );
  };
  material.needsUpdate = true;
}

function createHeadlightConeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(254, 249, 195, 0.42)');
  grad.addColorStop(0.35, 'rgba(254, 240, 138, 0.16)');
  grad.addColorStop(1, 'rgba(254, 240, 138, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const MONSTER_GLB_SPECS: ReadonlyArray<{
  typeId: MonsterTypeId;
  url: string;
  bodyName: string;
  glowName: string;
  capacity: number;
}> = [
  {
    typeId: 'tuyul',
    url: MONSTER_MODELS.tuyul,
    bodyName: 'TuyulBody',
    glowName: 'TuyulEyes',
    capacity: ENEMY_POOL_SIZE,
  },
  {
    typeId: 'pocong',
    url: MONSTER_MODELS.pocong,
    bodyName: 'PocongBody',
    glowName: 'PocongGlow',
    capacity: ENEMY_POOL_SIZE,
  },
  {
    typeId: 'genderuwo',
    url: MONSTER_MODELS.genderuwo,
    bodyName: 'GenderuwoBody',
    glowName: 'GenderuwoGlow',
    capacity: 120,
  },
  {
    typeId: 'raja_genderuwo',
    url: BOSS_MODELS.raja_genderuwo,
    bodyName: 'RajaGenderuwoBody',
    glowName: 'RajaGenderuwoGlow',
    capacity: 8,
  },
];

export class GameRenderer {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly particles: ParticleSystem;

  private readonly vehicleVisuals = new Map<string, VehicleVisual>();
  private readonly activeVehicleIds = new Set<string>();
  private readonly monsterGroups = new Map<MonsterTypeId, MonsterInstanceGroup>();
  private readonly propGroups = new Map<MapPropTypeId, PropInstanceGroup>();
  private readonly telegraphs: TelegraphVisual[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly onResizeBound: () => void;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly aimPlane = new THREE.Plane(
    new THREE.Vector3(0, 1, 0),
    -MUZZLE_PLANE_Y,
  );
  private readonly rayHit = new THREE.Vector3();
  private readonly bulletDummy = new THREE.Object3D();
  private readonly enemyDummy = new THREE.Object3D();
  private readonly shadowDummy = new THREE.Object3D();
  private readonly orbDummy = new THREE.Object3D();
  private readonly propDummy = new THREE.Object3D();
  private readonly enemyNormalColor = new THREE.Color(1, 1, 1);
  private readonly enemyHitColor = new THREE.Color(2.8, 2.8, 2.8);

  private vanTemplate: THREE.Group | null = null;
  private sideSawTemplate: THREE.Object3D | null = null;
  private teslaTemplate: THREE.Object3D | null = null;
  private torchTemplate: THREE.Object3D | null = null;
  private propShadowInstances!: THREE.InstancedMesh;
  private lastChunkVersion = -1;
  private lastOccludedKey = '';
  private forestPropsLoaded = false;
  private floorMesh!: THREE.Mesh;
  private floorTileStride = 8;
  private faintGrid!: THREE.GridHelper;
  private bulletInstances!: THREE.InstancedMesh;
  private enemyShadowInstances!: THREE.InstancedMesh;
  private enemyFallbackInstances!: THREE.InstancedMesh;
  private fallbackWriteCount = 0;
  private xpSmallFallbackInstances!: THREE.InstancedMesh;
  private xpLargeFallbackInstances!: THREE.InstancedMesh;
  private xpSmallInstances: THREE.InstancedMesh | null = null;
  private xpLargeBodyInstances: THREE.InstancedMesh | null = null;
  private xpLargeGlowInstances: THREE.InstancedMesh | null = null;
  private lightningLines!: THREE.LineSegments;
  private lightningPositions!: Float32Array;
  private reticleMesh!: THREE.Mesh;
  private reticleMaterial!: THREE.MeshBasicMaterial;
  private reticleAutoActive = false;
  private headlightTex!: THREE.CanvasTexture;

  private cameraInitialized = false;
  private cameraTargetX = 0;
  private cameraTargetZ = 0;
  private currentCameraDistance = CAMERA_CONFIG.baseDistance;
  private currentAimShiftX = 0;
  private currentAimShiftZ = 0;
  private flamePulseTime = 0;
  private lastVfxSeq = 0;
  private boostDustTimer = 0;
  private highVfxEnabled = true;
  private disposed = false;

  constructor(container: HTMLElement) {
    this.container = container;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1220);
    this.scene.fog = new THREE.FogExp2(0x0b1220, 0.0175);

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    this.camera.position.set(
      0,
      this.currentCameraDistance * CAMERA_SIN_PITCH,
      this.currentCameraDistance * CAMERA_COS_PITCH,
    );
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    container.appendChild(this.renderer.domElement);

    // Lightweight HDR/IBL environment lighting
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.36;
    roomEnv.dispose();

    // Post-processing: selective emissive bloom + ACES output pass
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.52,
      0.42,
      0.86,
    );
    const outputPass = new OutputPass();
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    this.particles = new ParticleSystem(this.scene);

    this.setupLights();
    this.setupFloor();
    this.setupPropShadows();
    this.setupBullets();
    this.setupEnemies();
    this.setupTelegraphs();
    this.setupXpOrbs();
    this.setupLightning();
    this.setupReticle();
    this.headlightTex = createHeadlightConeTexture();
    this.disposables.push(this.headlightTex);

    this.loadVanModel();
    this.loadMonsterModels();
    this.loadForestPropsModel();
    this.loadPickupsModel();
    this.loadAutoWeaponsModel();

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);
  }

  public setHighVfx(enabled: boolean): void {
    this.highVfxEnabled = enabled;
    this.bloomPass.enabled = enabled;
    this.particles.setAmbientVisible(enabled);
  }

  public isHighVfx(): boolean {
    return this.highVfxEnabled;
  }

  public screenToAimPlane(
    clientX: number,
    clientY: number,
    out: Vec2,
  ): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }

    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const hit = this.raycaster.ray.intersectPlane(this.aimPlane, this.rayHit);
    if (!hit) {
      return false;
    }

    out.x = this.rayHit.x;
    out.z = this.rayHit.z;
    return true;
  }

  private setupLights(): void {
    const hemiLight = new THREE.HemisphereLight(0x8fb4e8, 0x16221b, 0.92);
    this.scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight(0xdbeafe, 1.3);
    moonLight.position.set(14, 28, 12);
    this.scene.add(moonLight);

    // Cool rim directional light opposite the moon for dramatic contour separation
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    rimLight.position.set(-16, 14, -14);
    this.scene.add(rimLight);
  }

  private setupFloor(): void {
    const floorAssets = createForestFloor(FLOOR_SIZE);
    this.floorTileStride = floorAssets.tileStride;

    const floorGeometry = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
    this.floorMesh = new THREE.Mesh(floorGeometry, floorAssets.material);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.scene.add(this.floorMesh);

    // Subtle tactical reference grid blended very softly over forest soil
    this.faintGrid = new THREE.GridHelper(FLOOR_SIZE, 20, 0x334155, 0x1e293b);
    this.faintGrid.position.y = 0.01;
    const gridMats = Array.isArray(this.faintGrid.material)
      ? this.faintGrid.material
      : [this.faintGrid.material];
    for (const gm of gridMats) {
      gm.transparent = true;
      gm.opacity = 0.08;
      gm.depthWrite = false;
    }
    this.scene.add(this.faintGrid);

    this.disposables.push(
      floorGeometry,
      floorAssets.material,
      ...floorAssets.textures,
      this.faintGrid,
    );
  }

  private setupPropShadows(): void {
    const shadowGeo = new THREE.CircleGeometry(1, 16);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.propShadowInstances = new THREE.InstancedMesh(
      shadowGeo,
      shadowMat,
      MAP_CONFIG.propShadowCapacity,
    );
    this.propShadowInstances.count = 0;
    this.propShadowInstances.frustumCulled = false;
    this.propShadowInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.propShadowInstances);
    this.disposables.push(shadowGeo, shadowMat);
  }

  private loadForestPropsModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      PROP_PACKS.forest,
      (gltf) => {
        if (this.disposed) {
          return;
        }
        for (const id of MAP_PROP_IDS) {
          const cfg = MAP_PROPS[id];
          const primaryObj = gltf.scene.getObjectByName(cfg.meshName);
          if (!(primaryObj instanceof THREE.Mesh)) {
            console.warn(`Mesh ${cfg.meshName} tidak ditemukan di ${PROP_PACKS.forest}`);
            continue;
          }

          const geo = primaryObj.geometry.clone();
          const rawMat = Array.isArray(primaryObj.material)
            ? primaryObj.material[0]
            : primaryObj.material;
          const mat = rawMat.clone() as THREE.MeshStandardMaterial;
          if (geo.getAttribute('color')) {
            mat.vertexColors = true;
          }
          const opaque = new THREE.InstancedMesh(geo, mat, cfg.instanceCapacity);
          opaque.count = 0;
          opaque.frustumCulled = false;
          opaque.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.scene.add(opaque);
          this.disposables.push(geo, mat);

          let secondary: THREE.InstancedMesh | undefined;
          if (cfg.secondaryMeshName) {
            const secObj = gltf.scene.getObjectByName(cfg.secondaryMeshName);
            if (secObj instanceof THREE.Mesh) {
              const sGeo = secObj.geometry.clone();
              const sRawMat = Array.isArray(secObj.material)
                ? secObj.material[0]
                : secObj.material;
              const sMat = sRawMat.clone() as THREE.MeshStandardMaterial;
              if (sGeo.getAttribute('color')) {
                sMat.vertexColors = true;
              }
              secondary = new THREE.InstancedMesh(sGeo, sMat, cfg.instanceCapacity);
              secondary.count = 0;
              secondary.frustumCulled = false;
              secondary.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
              this.scene.add(secondary);
              this.disposables.push(sGeo, sMat);
            }
          }

          let faded: THREE.InstancedMesh | undefined;
          if (cfg.isTree) {
            const fMat = mat.clone();
            fMat.transparent = true;
            fMat.opacity = 0.28;
            fMat.depthWrite = false;
            faded = new THREE.InstancedMesh(geo, fMat, MAP_CONFIG.treeFadeCapacity);
            faded.count = 0;
            faded.frustumCulled = false;
            faded.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.scene.add(faded);
            this.disposables.push(fMat);
          }

          this.propGroups.set(id, {
            typeId: id,
            capacity: cfg.instanceCapacity,
            opaque,
            secondary,
            faded,
            fadedCapacity: MAP_CONFIG.treeFadeCapacity,
          });
        }

        this.forestPropsLoaded = true;
        this.lastChunkVersion = -1;
      },
      undefined,
      (error) => {
        console.warn(`Gagal memuat ${PROP_PACKS.forest}:`, error);
      },
    );
  }

  private updateForestProps(
    state: Readonly<SimulationState>,
    focusX: number,
    focusZ: number,
  ): void {
    if (!this.forestPropsLoaded) {
      return;
    }

    const props = state.chunkMap.activeProps;
    const camX = this.camera.position.x;
    const camY = this.camera.position.y;
    const camZ = this.camera.position.z;
    const vehY = 1.1;

    const segX = focusX - camX;
    const segY = vehY - camY;
    const segZ = focusZ - camZ;
    const segLenSq = segX * segX + segY * segY + segZ * segZ || 1;

    // Identify trees whose canopy blocks the camera -> vehicle line of sight
    const occludedIds = new Set<number>();
    let occludedKey = '';
    for (let i = 0; i < props.length; i += 1) {
      const p = props[i];
      if (!p.isTree) continue;
      const cfg = MAP_PROPS[p.typeId];
      const cy = cfg.canopyHeight * p.scale;
      const t = Math.max(
        0,
        Math.min(
          1,
          ((p.x - camX) * segX + (cy - camY) * segY + (p.z - camZ) * segZ) /
            segLenSq,
        ),
      );
      const px = camX + segX * t - p.x;
      const py = camY + segY * t - cy;
      const pz = camZ + segZ * t - p.z;
      const hitR = cfg.canopyRadius * p.scale + 1.1;
      if (px * px + py * py + pz * pz <= hitR * hitR) {
        occludedIds.add(p.id);
        occludedKey += `${p.id},`;
      }
    }

    const chunksDirty = state.chunkMap.version !== this.lastChunkVersion;
    const treesDirty = occludedKey !== this.lastOccludedKey;
    if (!chunksDirty && !treesDirty) {
      return;
    }

    this.lastChunkVersion = state.chunkMap.version;
    this.lastOccludedKey = occludedKey;

    const opaqueCounts = new Map<MapPropTypeId, number>();
    const fadedCounts = new Map<MapPropTypeId, number>();
    for (const id of MAP_PROP_IDS) {
      opaqueCounts.set(id, 0);
      fadedCounts.set(id, 0);
    }

    let shadowIdx = 0;
    for (let i = 0; i < props.length; i += 1) {
      const p = props[i];
      const cfg = MAP_PROPS[p.typeId];
      const group = this.propGroups.get(p.typeId);
      if (!group) continue;

      if (!chunksDirty && !cfg.isTree) {
        continue;
      }

      this.propDummy.position.set(p.x, 0, p.z);
      this.propDummy.rotation.set(0, p.rotY, 0);
      this.propDummy.scale.setScalar(p.scale);
      this.propDummy.updateMatrix();

      if (cfg.isTree && group.faded && occludedIds.has(p.id)) {
        const fi = fadedCounts.get(p.typeId) ?? 0;
        if (fi < group.fadedCapacity) {
          group.faded.setMatrixAt(fi, this.propDummy.matrix);
          fadedCounts.set(p.typeId, fi + 1);
        }
      } else {
        const oi = opaqueCounts.get(p.typeId) ?? 0;
        if (oi < group.capacity) {
          group.opaque.setMatrixAt(oi, this.propDummy.matrix);
          if (group.secondary) {
            group.secondary.setMatrixAt(oi, this.propDummy.matrix);
          }
          opaqueCounts.set(p.typeId, oi + 1);
        }
      }

      if (chunksDirty && cfg.shadowRadius > 0 && shadowIdx < MAP_CONFIG.propShadowCapacity) {
        const sr = cfg.shadowRadius * p.scale;
        this.shadowDummy.position.set(p.x, 0.02, p.z);
        this.shadowDummy.rotation.set(0, 0, 0);
        this.shadowDummy.scale.set(sr, 1, sr);
        this.shadowDummy.updateMatrix();
        this.propShadowInstances.setMatrixAt(shadowIdx, this.shadowDummy.matrix);
        shadowIdx += 1;
      }
    }

    for (const [id, group] of this.propGroups) {
      const cfg = MAP_PROPS[id];
      if (!chunksDirty && !cfg.isTree) continue;
      const oc = opaqueCounts.get(id) ?? 0;
      group.opaque.count = oc;
      group.opaque.instanceMatrix.needsUpdate = true;
      if (group.secondary) {
        group.secondary.count = oc;
        group.secondary.instanceMatrix.needsUpdate = true;
      }
      if (group.faded) {
        group.faded.count = fadedCounts.get(id) ?? 0;
        group.faded.instanceMatrix.needsUpdate = true;
      }
    }

    if (chunksDirty) {
      this.propShadowInstances.count = shadowIdx;
      this.propShadowInstances.instanceMatrix.needsUpdate = true;
    }
  }

  private setupBullets(): void {
    const bulletGeometry = new THREE.BoxGeometry(0.18, 0.18, 0.95);
    // HDR-bright yellow so selective bloom gives bullets crisp tracer glow
    const bulletMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 2.0, 0.7),
      toneMapped: false,
    });
    this.bulletInstances = new THREE.InstancedMesh(
      bulletGeometry,
      bulletMaterial,
      BULLET_POOL_SIZE,
    );
    this.bulletInstances.count = 0;
    this.bulletInstances.frustumCulled = false;
    this.bulletInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.bulletInstances);

    this.disposables.push(bulletGeometry, bulletMaterial);
  }

  private setupEnemies(): void {
    const shadowGeo = new THREE.CircleGeometry(1, 14);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.enemyShadowInstances = new THREE.InstancedMesh(
      shadowGeo,
      shadowMat,
      ENEMY_POOL_SIZE,
    );
    this.enemyShadowInstances.count = 0;
    this.enemyShadowInstances.frustumCulled = false;
    this.enemyShadowInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.enemyShadowInstances);

    // Fallback mesh for any monster whose GLB hasn't finished loading yet
    const fallbackGeo = new THREE.ConeGeometry(0.45, 1.25, 8);
    fallbackGeo.translate(0, 0.625, 0);
    const fallbackMat = new THREE.MeshStandardMaterial({
      color: 0x6b8e5a,
      roughness: 0.72,
    });
    this.enemyFallbackInstances = new THREE.InstancedMesh(
      fallbackGeo,
      fallbackMat,
      ENEMY_POOL_SIZE,
    );
    this.enemyFallbackInstances.count = 0;
    this.enemyFallbackInstances.frustumCulled = false;
    this.enemyFallbackInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < ENEMY_POOL_SIZE; i += 1) {
      this.enemyFallbackInstances.setColorAt(i, this.enemyNormalColor);
    }
    if (this.enemyFallbackInstances.instanceColor) {
      this.enemyFallbackInstances.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.scene.add(this.enemyFallbackInstances);

    this.disposables.push(shadowGeo, shadowMat, fallbackGeo, fallbackMat);
  }

  private loadMonsterModels(): void {
    const loader = new GLTFLoader();
    for (const spec of MONSTER_GLB_SPECS) {
      loader.load(
        spec.url,
        (gltf) => {
          if (this.disposed) {
            return;
          }
          const bodyObj = gltf.scene.getObjectByName(spec.bodyName);
          if (!(bodyObj instanceof THREE.Mesh)) {
            console.warn(`Mesh ${spec.bodyName} tidak ditemukan di ${spec.url}`);
            return;
          }

          const bodyGeo = bodyObj.geometry.clone();
          const rawBodyMat = Array.isArray(bodyObj.material)
            ? bodyObj.material[0]
            : bodyObj.material;
          const bodyMat = rawBodyMat.clone() as THREE.MeshStandardMaterial;
          if (bodyGeo.getAttribute('color')) {
            bodyMat.vertexColors = true;
          }
          const mCfg = MONSTERS[spec.typeId];
          applyFresnelRim(bodyMat, mCfg.rimColor, mCfg.rimStrength);

          const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, spec.capacity);
          bodyInst.count = 0;
          bodyInst.frustumCulled = false;
          bodyInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          for (let i = 0; i < spec.capacity; i += 1) {
            bodyInst.setColorAt(i, this.enemyNormalColor);
          }
          if (bodyInst.instanceColor) {
            bodyInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
          }
          this.scene.add(bodyInst);
          this.disposables.push(bodyGeo, bodyMat);

          let glowInst: THREE.InstancedMesh | null = null;
          const glowObj = gltf.scene.getObjectByName(spec.glowName);
          if (glowObj instanceof THREE.Mesh) {
            const glowGeo = glowObj.geometry.clone();
            const rawGlowMat = Array.isArray(glowObj.material)
              ? glowObj.material[0]
              : glowObj.material;
            const glowMat = rawGlowMat.clone();
            glowInst = new THREE.InstancedMesh(glowGeo, glowMat, spec.capacity);
            glowInst.count = 0;
            glowInst.frustumCulled = false;
            glowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.scene.add(glowInst);
            this.disposables.push(glowGeo, glowMat);
          }

          this.monsterGroups.set(spec.typeId, {
            typeId: spec.typeId,
            capacity: spec.capacity,
            body: bodyInst,
            glow: glowInst,
            writeCount: 0,
          });
        },
        undefined,
        (error) => {
          console.warn(`Gagal memuat ${spec.url}:`, error);
        },
      );
    }
  }

  private setupTelegraphs(): void {
    const borderGeo = new THREE.RingGeometry(0.92, 1.0, 40);
    borderGeo.rotateX(-Math.PI / 2);
    const fillGeo = new THREE.CircleGeometry(1, 36);
    fillGeo.rotateX(-Math.PI / 2);
    this.disposables.push(borderGeo, fillGeo);

    for (let i = 0; i < TELEGRAPH_POOL_SIZE; i += 1) {
      const group = new THREE.Group();
      group.visible = false;

      const borderMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.2, 0.35, 0.25),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false,
      });
      const fillMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const border = new THREE.Mesh(borderGeo, borderMat);
      border.position.y = 0.06;
      const fill = new THREE.Mesh(fillGeo, fillMat);
      fill.position.y = 0.045;

      group.add(fill);
      group.add(border);
      this.scene.add(group);
      this.telegraphs.push({ group, border, fill, fillMat, borderMat });
      this.disposables.push(borderMat, fillMat);
    }
  }

  private setupXpOrbs(): void {
    const smallGeo = new THREE.OctahedronGeometry(0.22, 0);
    const smallMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.2, 1.6, 1.8),
      toneMapped: false,
    });
    this.xpSmallFallbackInstances = new THREE.InstancedMesh(
      smallGeo,
      smallMat,
      XP_ORB_POOL_SIZE,
    );
    this.xpSmallFallbackInstances.count = 0;
    this.xpSmallFallbackInstances.frustumCulled = false;
    this.xpSmallFallbackInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.xpSmallFallbackInstances);

    const largeGeo = new THREE.OctahedronGeometry(0.34, 0);
    const largeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.0, 1.5, 0.3),
      toneMapped: false,
    });
    this.xpLargeFallbackInstances = new THREE.InstancedMesh(
      largeGeo,
      largeMat,
      XP_ORB_POOL_SIZE,
    );
    this.xpLargeFallbackInstances.count = 0;
    this.xpLargeFallbackInstances.frustumCulled = false;
    this.xpLargeFallbackInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.xpLargeFallbackInstances);

    this.disposables.push(smallGeo, smallMat, largeGeo, largeMat);
  }

  private loadPickupsModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      PROP_PACKS.pickups,
      (gltf) => {
        if (this.disposed) {
          return;
        }
        const smallObj = gltf.scene.getObjectByName('Orb_XP_SmallGlow');
        const largeBodyObj = gltf.scene.getObjectByName('Orb_XP_LargeBody');
        const largeGlowObj = gltf.scene.getObjectByName('Orb_XP_LargeGlow');

        if (smallObj instanceof THREE.Mesh) {
          const sGeo = smallObj.geometry.clone();
          const sMat = (
            Array.isArray(smallObj.material)
              ? smallObj.material[0]
              : smallObj.material
          ).clone();
          const sInst = new THREE.InstancedMesh(sGeo, sMat, XP_ORB_POOL_SIZE);
          sInst.count = 0;
          sInst.frustumCulled = false;
          sInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.xpSmallInstances = sInst;
          this.scene.add(sInst);
          this.xpSmallFallbackInstances.visible = false;
          this.xpSmallFallbackInstances.count = 0;
          this.disposables.push(sGeo, sMat);
        }

        if (
          largeBodyObj instanceof THREE.Mesh &&
          largeGlowObj instanceof THREE.Mesh
        ) {
          const lbGeo = largeBodyObj.geometry.clone();
          const lbMat = (
            Array.isArray(largeBodyObj.material)
              ? largeBodyObj.material[0]
              : largeBodyObj.material
          ).clone() as THREE.MeshStandardMaterial;
          if (lbGeo.getAttribute('color')) lbMat.vertexColors = true;
          const lbInst = new THREE.InstancedMesh(lbGeo, lbMat, XP_ORB_POOL_SIZE);
          lbInst.count = 0;
          lbInst.frustumCulled = false;
          lbInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

          const lgGeo = largeGlowObj.geometry.clone();
          const lgMat = (
            Array.isArray(largeGlowObj.material)
              ? largeGlowObj.material[0]
              : largeGlowObj.material
          ).clone();
          const lgInst = new THREE.InstancedMesh(lgGeo, lgMat, XP_ORB_POOL_SIZE);
          lgInst.count = 0;
          lgInst.frustumCulled = false;
          lgInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

          this.xpLargeBodyInstances = lbInst;
          this.xpLargeGlowInstances = lgInst;
          this.scene.add(lbInst);
          this.scene.add(lgInst);
          this.xpLargeFallbackInstances.visible = false;
          this.xpLargeFallbackInstances.count = 0;
          this.disposables.push(lbGeo, lbMat, lgGeo, lgMat);
        }
      },
      undefined,
      (error) => {
        console.warn(`Gagal memuat ${PROP_PACKS.pickups}:`, error);
      },
    );
  }

  private setupLightning(): void {
    const vertexCount = LIGHTNING_POOL_SIZE * LIGHTNING_SUB_SEGMENTS * 2;
    this.lightningPositions = new Float32Array(vertexCount * 3);
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(this.lightningPositions, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    geo.setDrawRange(0, 0);

    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(0.5, 2.0, 2.8),
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });
    this.lightningLines = new THREE.LineSegments(geo, mat);
    this.lightningLines.frustumCulled = false;
    this.scene.add(this.lightningLines);

    this.disposables.push(geo, mat);
  }

  private loadAutoWeaponsModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      WEAPON_PACKS.auto,
      (gltf) => {
        if (this.disposed) {
          return;
        }
        this.sideSawTemplate = gltf.scene.getObjectByName('Auto_SideSaw') ?? null;
        this.teslaTemplate = gltf.scene.getObjectByName('Auto_TeslaCoil') ?? null;
        this.torchTemplate = gltf.scene.getObjectByName('Auto_Torch') ?? null;

        for (const visual of this.vehicleVisuals.values()) {
          this.attachAutoWeaponModels(visual);
        }
      },
      undefined,
      (error) => {
        console.warn(`Gagal memuat ${WEAPON_PACKS.auto}:`, error);
      },
    );
  }

  private attachAutoWeaponModels(visual: VehicleVisual): void {
    if (this.sideSawTemplate && !visual.sideSawModelAttached) {
      visual.sideSawGroup.clear();
      visual.sideSawSpinners.length = 0;
      for (const sx of [-1, 1]) {
        const saw = this.sideSawTemplate.clone(true);
        saw.position.set(sx * 1.18, 0.55, 0);
        saw.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
        saw.scale.setScalar(1.35);
        visual.sideSawGroup.add(saw);
        visual.sideSawSpinners.push(saw);
      }
      visual.sideSawModelAttached = true;
    }

    if (this.teslaTemplate && !visual.teslaModelAttached) {
      visual.teslaGroup.clear();
      const coil = this.teslaTemplate.clone(true);
      coil.position.set(0, 1.56, 1.12);
      coil.scale.setScalar(1.15);
      visual.teslaGroup.add(coil);
      visual.teslaModelAttached = true;
    }

    if (this.torchTemplate && !visual.torchModelsAttached) {
      for (let i = 0; i < visual.torchVisuals.length; i += 1) {
        const holder = visual.torchVisuals[i];
        holder.clear();
        const torch = this.torchTemplate.clone(true);
        torch.scale.setScalar(1.25);
        holder.add(torch);
      }
      visual.torchModelsAttached = true;
    }
  }

  private setupReticle(): void {
    const reticleGeometry = new THREE.RingGeometry(0.38, 0.56, 20);
    reticleGeometry.rotateX(-Math.PI / 2);
    this.reticleMaterial = new THREE.MeshBasicMaterial({
      color: RETICLE_COLOR_MANUAL,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.reticleMesh = new THREE.Mesh(reticleGeometry, this.reticleMaterial);
    this.reticleMesh.position.y = 0.05;
    this.scene.add(this.reticleMesh);

    this.disposables.push(reticleGeometry, this.reticleMaterial);
  }

  private loadVanModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      VEHICLE_MODELS.van,
      (gltf) => {
        if (this.disposed) {
          return;
        }
        this.vanTemplate = gltf.scene;
        for (const visual of this.vehicleVisuals.values()) {
          if (visual.typeId === 'van' && !visual.modelGroup) {
            this.attachVanModel(visual);
          }
        }
      },
      undefined,
      (error) => {
        console.warn(`Gagal memuat ${VEHICLE_MODELS.van}:`, error);
      },
    );
  }

  private attachVanModel(visual: VehicleVisual): void {
    if (!this.vanTemplate) {
      return;
    }

    const model = this.vanTemplate.clone(true);
    visual.modelGroup = model;
    visual.placeholderGroup.visible = false;
    visual.bodyGroup.add(model);

    const turretPivot = model.getObjectByName('TurretPivot');
    if (turretPivot) {
      visual.turretPivot = turretPivot;
      turretPivot.add(visual.muzzleFlash);
      const muzzlePoint = model.getObjectByName('MuzzlePoint');
      if (muzzlePoint) {
        visual.muzzleFlash.position.copy(muzzlePoint.position);
      } else {
        visual.muzzleFlash.position.set(0, 0.32, -1.46);
      }
    }

    visual.frontWheelPivots.length = 0;
    const pivotFL = model.getObjectByName('WheelPivot_FL');
    const pivotFR = model.getObjectByName('WheelPivot_FR');
    if (pivotFL) visual.frontWheelPivots.push(pivotFL);
    if (pivotFR) visual.frontWheelPivots.push(pivotFR);

    visual.wheelMeshes.length = 0;
    for (const name of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
      const wheel = model.getObjectByName(name);
      if (wheel) visual.wheelMeshes.push(wheel);
    }
  }

  private createVehicleVisual(vehicle: VehicleState): VehicleVisual {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const placeholderGroup = new THREE.Group();
    const config = VEHICLES[vehicle.typeId];

    const bodyGeometry = new THREE.BoxGeometry(
      vehicle.width,
      vehicle.height,
      vehicle.length,
    );
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: config.color,
      roughness: 0.55,
      metalness: 0.15,
    });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = vehicle.height / 2;
    placeholderGroup.add(body);

    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, vehicle.height + 0.14, 0);
    const flashGeo = new THREE.OctahedronGeometry(0.28, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.8, 2.2, 0.7),
      toneMapped: false,
    });
    const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.02, -1.25);
    muzzleFlash.visible = false;
    turretGroup.add(muzzleFlash);
    placeholderGroup.add(turretGroup);
    bodyGroup.add(placeholderGroup);

    // Volumetric fake headlight cones + local point light illuminating misty ground
    const coneGeo = new THREE.PlaneGeometry(2.6, 12.0);
    coneGeo.rotateX(-Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      map: this.headlightTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const sx of [-0.62, 0.62]) {
      const beam = new THREE.Mesh(coneGeo, coneMat);
      beam.position.set(sx, 0.24, -vehicle.length / 2 - 6.0);
      bodyGroup.add(beam);
    }
    const headlightPoint = new THREE.PointLight(0xfef3c7, 3.0, 20, 1.4);
    headlightPoint.position.set(0, 1.6, -vehicle.length / 2 - 3.8);
    bodyGroup.add(headlightPoint);

    // Twin boost flames (HDR-bright so bloom lights up exhaust!)
    const flameGeometry = new THREE.ConeGeometry(0.14, 1.05, 8);
    flameGeometry.rotateX(Math.PI / 2);
    const flameMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.5, 1.8, 2.8),
      toneMapped: false,
    });
    const flameLeft = new THREE.Mesh(flameGeometry, flameMaterial);
    flameLeft.position.set(-0.42, 0.34, 2.38);
    flameLeft.visible = false;
    const flameRight = new THREE.Mesh(flameGeometry, flameMaterial);
    flameRight.position.set(0.42, 0.34, 2.38);
    flameRight.visible = false;
    bodyGroup.add(flameLeft);
    bodyGroup.add(flameRight);

    root.add(bodyGroup);

    const shadowRadius = Math.max(vehicle.width, vehicle.length) * 0.66;
    const shadowGeometry = new THREE.CircleGeometry(shadowRadius, 24);
    const shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    root.add(shadow);

    // Auto weapon visual mounts
    const sideSawGroup = new THREE.Group();
    sideSawGroup.visible = false;
    const sawFallbackGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.08, 12);
    const sawFallbackMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.7,
      roughness: 0.3,
    });
    const sideSawSpinners: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      const saw = new THREE.Mesh(sawFallbackGeo, sawFallbackMat);
      saw.position.set(sx * 1.28, 0.58, 0);
      sideSawGroup.add(saw);
      sideSawSpinners.push(saw);
    }
    bodyGroup.add(sideSawGroup);

    const teslaGroup = new THREE.Group();
    teslaGroup.visible = false;
    const teslaFallbackGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const teslaFallbackMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.5, 1.8, 2.8),
      toneMapped: false,
    });
    const teslaFallback = new THREE.Mesh(teslaFallbackGeo, teslaFallbackMat);
    teslaFallback.position.set(0, 1.85, 1.12);
    teslaGroup.add(teslaFallback);
    bodyGroup.add(teslaGroup);

    const torchFallbackGeo = new THREE.ConeGeometry(0.22, 0.65, 7);
    const torchFallbackMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.0, 0.25),
      toneMapped: false,
    });
    const torchVisuals: THREE.Group[] = [];
    for (let t = 0; t < MAX_ORBIT_TORCHES; t += 1) {
      const holder = new THREE.Group();
      holder.visible = false;
      const flame = new THREE.Mesh(torchFallbackGeo, torchFallbackMat);
      flame.position.y = 0.32;
      holder.add(flame);
      this.scene.add(holder);
      torchVisuals.push(holder);
    }

    this.disposables.push(
      bodyGeometry,
      bodyMaterial,
      flashGeo,
      flashMat,
      coneGeo,
      coneMat,
      flameGeometry,
      flameMaterial,
      shadowGeometry,
      shadowMaterial,
      sawFallbackGeo,
      sawFallbackMat,
      teslaFallbackGeo,
      teslaFallbackMat,
      torchFallbackGeo,
      torchFallbackMat,
    );

    const visual: VehicleVisual = {
      typeId: vehicle.typeId,
      root,
      bodyGroup,
      placeholderGroup,
      modelGroup: null,
      turretPivot: turretGroup,
      muzzleFlash,
      boostFlames: [flameLeft, flameRight],
      frontWheelPivots: [],
      wheelMeshes: [],
      wheelSpin: 0,
      sideSawGroup,
      sideSawSpinners,
      teslaGroup,
      sideSawModelAttached: false,
      teslaModelAttached: false,
      torchVisuals,
      torchModelsAttached: false,
    };

    if (vehicle.typeId === 'van' && this.vanTemplate) {
      this.attachVanModel(visual);
    }
    this.attachAutoWeaponModels(visual);

    return visual;
  }

  private consumeVfxEvents(state: Readonly<SimulationState>): void {
    const latestSeq = state.vfxSeq;
    if (latestSeq <= this.lastVfxSeq) {
      return;
    }
    const pool = state.vfxEvents;
    const poolLen = pool.length;
    const startSeq = Math.max(this.lastVfxSeq + 1, latestSeq - poolLen + 1);
    for (let seq = startSeq; seq <= latestSeq; seq += 1) {
      const ev = pool[(seq - 1) & (poolLen - 1)];
      if (ev.seq !== seq) {
        continue;
      }
      if (ev.kind === 'hit') {
        this.particles.emitHit(ev.x, ev.y, ev.z);
      } else if (ev.kind === 'kill') {
        this.particles.emitKill(ev.x, ev.y, ev.z, ev.scale);
      } else if (ev.kind === 'ram') {
        this.particles.emitRam(ev.x, ev.y, ev.z, ev.scale);
      } else if (ev.kind === 'slam') {
        this.particles.emitSlam(ev.x, ev.y, ev.z, ev.scale);
      } else if (ev.kind === 'xp') {
        this.particles.emitXpPickup(ev.x, ev.y, ev.z);
      }
    }
    this.lastVfxSeq = latestSeq;
  }

  public render(
    state: Readonly<SimulationState>,
    dt: number,
    aimWorldPoint: Readonly<Vec2> | null = null,
  ): void {
    this.activeVehicleIds.clear();
    this.flamePulseTime += dt;

    // Reset last VFX cursor if run was reset
    if (state.vfxSeq < this.lastVfxSeq) {
      this.lastVfxSeq = 0;
    }
    this.consumeVfxEvents(state);

    for (let i = 0; i < state.vehicles.length; i += 1) {
      const vehicle = state.vehicles[i];
      const config = VEHICLES[vehicle.typeId];
      this.activeVehicleIds.add(vehicle.id);

      let visual = this.vehicleVisuals.get(vehicle.id);
      if (!visual) {
        visual = this.createVehicleVisual(vehicle);
        this.vehicleVisuals.set(vehicle.id, visual);
        this.scene.add(visual.root);
      }

      visual.root.position.set(vehicle.position.x, 0, vehicle.position.z);
      visual.root.rotation.y = vehicle.heading;

      const speedRatio = Math.min(vehicle.speed / config.maxSpeed, 1);
      visual.bodyGroup.rotation.z = vehicle.steerAngle * speedRatio * 0.14;

      visual.turretPivot.rotation.y = vehicle.aimAngle - vehicle.heading;
      visual.muzzleFlash.visible = vehicle.muzzleFlashTimer > 0;
      if (visual.muzzleFlash.visible) {
        const s = 0.8 + ((this.flamePulseTime * 40) % 0.55);
        visual.muzzleFlash.scale.setScalar(s);
      }

      const fwdX = -Math.sin(vehicle.heading);
      const fwdZ = -Math.cos(vehicle.heading);
      const fwdSpeed = vehicle.velocity.x * fwdX + vehicle.velocity.z * fwdZ;
      visual.wheelSpin -= (fwdSpeed / VAN_WHEEL_RADIUS) * dt;
      for (let w = 0; w < visual.wheelMeshes.length; w += 1) {
        visual.wheelMeshes[w].rotation.x = visual.wheelSpin;
      }

      const steerVisualAngle = vehicle.steerAngle * 0.42;
      for (let p = 0; p < visual.frontWheelPivots.length; p += 1) {
        visual.frontWheelPivots[p].rotation.y = steerVisualAngle;
      }

      const flamePulse = 0.86 + Math.sin(this.flamePulseTime * 38) * 0.2;
      for (let f = 0; f < visual.boostFlames.length; f += 1) {
        const flame = visual.boostFlames[f];
        flame.visible = vehicle.isBoosting;
        if (vehicle.isBoosting) {
          flame.scale.set(1, 1, flamePulse);
        }
      }

      if (vehicle.isBoosting && dt > 0) {
        this.boostDustTimer -= dt;
        if (this.boostDustTimer <= 0) {
          this.boostDustTimer = 0.035;
          const bx = vehicle.position.x - fwdX * 2.1;
          const bz = vehicle.position.z - fwdZ * 2.1;
          this.particles.emitBoostDust(bx, 0.35, bz);
        }
      }

      const sawActive = !vehicle.destroyed && vehicle.autoWeaponLevels.side_saw > 0;
      visual.sideSawGroup.visible = sawActive;
      if (sawActive) {
        const swing = Math.sin(this.flamePulseTime * 14) * 0.22;
        for (let s = 0; s < visual.sideSawSpinners.length; s += 1) {
          const sawObj = visual.sideSawSpinners[s];
          const sideSign = s === 0 ? 1 : -1;
          if (visual.sideSawModelAttached) {
            sawObj.rotation.y = sideSign * (Math.PI / 2) + swing * sideSign;
          } else {
            sawObj.rotation.y += dt * 16 * sideSign;
          }
        }
      }

      visual.teslaGroup.visible =
        !vehicle.destroyed && vehicle.autoWeaponLevels.tesla_coil > 0;

      for (let t = 0; t < visual.torchVisuals.length; t += 1) {
        const holder = visual.torchVisuals[t];
        const pos = vehicle.orbitTorches[t];
        if (!vehicle.destroyed && pos && pos.active) {
          holder.visible = true;
          holder.position.set(pos.x, 0.42, pos.z);
          holder.rotation.y = this.flamePulseTime * 6 + t;
        } else {
          holder.visible = false;
        }
      }
    }

    for (const [id, visual] of this.vehicleVisuals) {
      if (!this.activeVehicleIds.has(id)) {
        this.scene.remove(visual.root);
        for (let t = 0; t < visual.torchVisuals.length; t += 1) {
          this.scene.remove(visual.torchVisuals[t]);
        }
        this.vehicleVisuals.delete(id);
      }
    }

    // Update instanced bullets (1 draw call)
    let writeIdx = 0;
    const bullets = state.bullets;
    for (let i = 0; i < bullets.length; i += 1) {
      const bullet = bullets[i];
      if (!bullet.active) continue;
      this.bulletDummy.position.set(
        bullet.position.x,
        MUZZLE_PLANE_Y,
        bullet.position.z,
      );
      this.bulletDummy.rotation.set(0, bullet.heading, 0);
      this.bulletDummy.updateMatrix();
      this.bulletInstances.setMatrixAt(writeIdx, this.bulletDummy.matrix);
      writeIdx += 1;
    }
    this.bulletInstances.count = writeIdx;
    this.bulletInstances.instanceMatrix.needsUpdate = true;

    // Reset monster group write counters
    for (const group of this.monsterGroups.values()) {
      group.writeCount = 0;
    }
    this.fallbackWriteCount = 0;
    let shadowWriteIdx = 0;

    const enemies = state.enemies;
    const elapsed = state.elapsedTime;
    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i];
      if (!enemy.active) continue;

      const cfg = MONSTERS[enemy.typeId];
      let yOffset = 0;
      let sx = cfg.visualScale;
      let sy = cfg.visualScale;
      let sz = cfg.visualScale;
      let wobble = 0;

      if (cfg.behavior === 'hop') {
        // Pocong jump + squash & stretch!
        const hp = enemy.hopProgress;
        yOffset = hp * 1.45;
        if (hp > 0.02) {
          sy *= 1 + hp * 0.24;
          const thin = 1 - hp * 0.12;
          sx *= thin;
          sz *= thin;
        } else {
          sy *= 0.88;
          sx *= 1.1;
          sz *= 1.1;
        }
      } else if (cfg.behavior === 'boss_slam') {
        if (enemy.slamWindup > 0) {
          const t = 1 - enemy.slamWindup / (cfg.slamTelegraphDuration ?? 1.15);
          sy *= 1 - t * 0.18;
          sx *= 1 + t * 0.12;
          sz *= 1 + t * 0.12;
        } else {
          const stride = elapsed * 6 + enemy.animPhase;
          yOffset = Math.abs(Math.sin(stride)) * 0.14;
          wobble = Math.sin(stride) * 0.05;
        }
      } else {
        const wave = elapsed * (cfg.mass >= 4 ? 7.5 : 11) + enemy.animPhase;
        yOffset = Math.abs(Math.sin(wave)) * (cfg.mass >= 4 ? 0.08 : 0.12);
        wobble = Math.sin(wave) * (cfg.mass >= 4 ? 0.05 : 0.08);
      }

      // Impact squash on hit flash
      if (enemy.hitFlashTimer > 0) {
        sy *= 0.88;
        sx *= 1.12;
        sz *= 1.12;
      }

      this.enemyDummy.position.set(enemy.position.x, yOffset, enemy.position.z);
      this.enemyDummy.rotation.set(0, enemy.heading, wobble);
      this.enemyDummy.scale.set(sx, sy, sz);
      this.enemyDummy.updateMatrix();

      const group = this.monsterGroups.get(enemy.typeId);
      if (group && group.writeCount < group.capacity) {
        const idx = group.writeCount;
        group.body.setMatrixAt(idx, this.enemyDummy.matrix);
        group.body.setColorAt(
          idx,
          enemy.hitFlashTimer > 0 ? this.enemyHitColor : this.enemyNormalColor,
        );
        if (group.glow) {
          group.glow.setMatrixAt(idx, this.enemyDummy.matrix);
        }
        group.writeCount += 1;
      } else if (this.fallbackWriteCount < ENEMY_POOL_SIZE) {
        this.enemyFallbackInstances.setMatrixAt(
          this.fallbackWriteCount,
          this.enemyDummy.matrix,
        );
        this.enemyFallbackInstances.setColorAt(
          this.fallbackWriteCount,
          enemy.hitFlashTimer > 0 ? this.enemyHitColor : this.enemyNormalColor,
        );
        this.fallbackWriteCount += 1;
      }

      const shadowScale = cfg.shadowRadius * (1 - Math.min(yOffset * 0.28, 0.45));
      this.shadowDummy.position.set(enemy.position.x, 0.03, enemy.position.z);
      this.shadowDummy.rotation.set(0, 0, 0);
      this.shadowDummy.scale.set(shadowScale, 1, shadowScale);
      this.shadowDummy.updateMatrix();
      this.enemyShadowInstances.setMatrixAt(shadowWriteIdx, this.shadowDummy.matrix);
      shadowWriteIdx += 1;
    }

    for (const group of this.monsterGroups.values()) {
      group.body.count = group.writeCount;
      group.body.instanceMatrix.needsUpdate = true;
      if (group.body.instanceColor) group.body.instanceColor.needsUpdate = true;
      if (group.glow) {
        group.glow.count = group.writeCount;
        group.glow.instanceMatrix.needsUpdate = true;
      }
    }
    this.enemyFallbackInstances.count = this.fallbackWriteCount;
    this.enemyFallbackInstances.instanceMatrix.needsUpdate = true;
    if (this.enemyFallbackInstances.instanceColor) {
      this.enemyFallbackInstances.instanceColor.needsUpdate = true;
    }
    this.enemyShadowInstances.count = shadowWriteIdx;
    this.enemyShadowInstances.instanceMatrix.needsUpdate = true;

    // Update boss ground telegraph warning rings
    for (let i = 0; i < this.telegraphs.length; i += 1) {
      const simT = state.telegraphs[i];
      const visT = this.telegraphs[i];
      if (simT && simT.active) {
        visT.group.visible = true;
        visT.group.position.set(simT.x, 0, simT.z);
        visT.border.scale.setScalar(simT.radius);
        const fillScale = Math.max(0.1, simT.radius * simT.progress);
        visT.fill.scale.setScalar(fillScale);
        visT.fillMat.opacity = 0.16 + simT.progress * 0.34;
        visT.borderMat.opacity = 0.72 + Math.sin(elapsed * 22) * 0.25;
      } else if (simT && simT.burstTimer > 0) {
        const b = simT.burstTimer / 0.35;
        visT.group.visible = true;
        visT.group.position.set(simT.x, 0, simT.z);
        visT.border.scale.setScalar(simT.radius * (1.28 - b * 0.28));
        visT.fill.scale.setScalar(simT.radius);
        visT.fillMat.opacity = b * 0.48;
        visT.borderMat.opacity = b;
      } else {
        visT.group.visible = false;
      }
    }

    // Update instanced XP orbs
    const orbs = state.xpOrbs;
    const useSmallModel = this.xpSmallInstances !== null;
    const useLargeModel =
      this.xpLargeBodyInstances !== null && this.xpLargeGlowInstances !== null;
    const smallInst = useSmallModel
      ? this.xpSmallInstances!
      : this.xpSmallFallbackInstances;
    const largePrimaryInst = useLargeModel
      ? this.xpLargeBodyInstances!
      : this.xpLargeFallbackInstances;
    const largeGlowInst = this.xpLargeGlowInstances;

    let smallIdx = 0;
    let largeIdx = 0;
    for (let i = 0; i < orbs.length; i += 1) {
      const orb = orbs[i];
      if (!orb.active) continue;
      const bob = Math.sin(elapsed * 4.5 + i * 0.7) * 0.1 + 0.22;
      this.orbDummy.position.set(orb.position.x, bob, orb.position.z);
      this.orbDummy.rotation.set(0, elapsed * 2.4 + i, 0);
      const scale = orb.isLarge ? 1.35 : 1.15;
      this.orbDummy.scale.set(scale, scale, scale);
      this.orbDummy.updateMatrix();

      if (orb.isLarge) {
        largePrimaryInst.setMatrixAt(largeIdx, this.orbDummy.matrix);
        if (useLargeModel && largeGlowInst) {
          largeGlowInst.setMatrixAt(largeIdx, this.orbDummy.matrix);
        }
        largeIdx += 1;
      } else {
        smallInst.setMatrixAt(smallIdx, this.orbDummy.matrix);
        smallIdx += 1;
      }
    }
    smallInst.count = smallIdx;
    smallInst.instanceMatrix.needsUpdate = true;
    largePrimaryInst.count = largeIdx;
    largePrimaryInst.instanceMatrix.needsUpdate = true;
    if (useLargeModel && largeGlowInst) {
      largeGlowInst.count = largeIdx;
      largeGlowInst.instanceMatrix.needsUpdate = true;
    }

    // Update chain lightning segments (1 draw call)
    const bolts = state.lightningBolts;
    const pos = this.lightningPositions;
    let floatCursor = 0;
    for (let i = 0; i < bolts.length; i += 1) {
      const bolt = bolts[i];
      if (!bolt.active) continue;
      const dx = bolt.x2 - bolt.x1;
      const dz = bolt.z2 - bolt.z1;
      const len = Math.hypot(dx, dz) || 1;
      const perpX = -dz / len;
      const perpZ = dx / len;

      let prevX = bolt.x1;
      let prevY = 1.65;
      let prevZ = bolt.z1;
      for (let s = 1; s <= LIGHTNING_SUB_SEGMENTS; s += 1) {
        const t = s / LIGHTNING_SUB_SEGMENTS;
        const jitter =
          s < LIGHTNING_SUB_SEGMENTS
            ? Math.sin(elapsed * 90 + i * 7.3 + s * 11.7) * 0.45
            : 0;
        const nx = bolt.x1 + dx * t + perpX * jitter;
        const ny = 1.65 - t * 0.7 + (s < LIGHTNING_SUB_SEGMENTS ? jitter * 0.3 : 0);
        const nz = bolt.z1 + dz * t + perpZ * jitter;

        pos[floatCursor] = prevX;
        pos[floatCursor + 1] = prevY;
        pos[floatCursor + 2] = prevZ;
        pos[floatCursor + 3] = nx;
        pos[floatCursor + 4] = ny;
        pos[floatCursor + 5] = nz;
        floatCursor += 6;

        prevX = nx;
        prevY = ny;
        prevZ = nz;
      }
    }
    const lineAttr = this.lightningLines.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    lineAttr.needsUpdate = true;
    this.lightningLines.geometry.setDrawRange(0, floatCursor / 3);

    const primary = state.vehicles[0];
    let focusX = 0;
    let focusZ = 0;
    if (primary) {
      const config = VEHICLES[primary.typeId];
      const targetDistance =
        CAMERA_CONFIG.baseDistance +
        Math.min(primary.speed / config.maxSpeed, 1.8) *
          CAMERA_CONFIG.speedZoomFactor;
      const targetAimShiftX = primary.aimDir.x * CAMERA_CONFIG.aimShiftDistance;
      const targetAimShiftZ = primary.aimDir.z * CAMERA_CONFIG.aimShiftDistance;

      if (!this.cameraInitialized) {
        this.cameraInitialized = true;
        this.cameraTargetX = primary.position.x;
        this.cameraTargetZ = primary.position.z;
        this.currentCameraDistance = targetDistance;
        this.currentAimShiftX = targetAimShiftX;
        this.currentAimShiftZ = targetAimShiftZ;
      } else {
        const followBlend = 1 - Math.exp(-CAMERA_CONFIG.followDamping * dt);
        const zoomBlend = 1 - Math.exp(-CAMERA_CONFIG.zoomDamping * dt);
        const aimShiftBlend = 1 - Math.exp(-CAMERA_CONFIG.aimShiftDamping * dt);

        this.cameraTargetX +=
          (primary.position.x - this.cameraTargetX) * followBlend;
        this.cameraTargetZ +=
          (primary.position.z - this.cameraTargetZ) * followBlend;
        this.currentCameraDistance +=
          (targetDistance - this.currentCameraDistance) * zoomBlend;
        this.currentAimShiftX +=
          (targetAimShiftX - this.currentAimShiftX) * aimShiftBlend;
        this.currentAimShiftZ +=
          (targetAimShiftZ - this.currentAimShiftZ) * aimShiftBlend;
      }

      let shakeX = 0;
      let shakeZ = 0;
      if (state.screenShake > 0.005) {
        shakeX = Math.sin(elapsed * 95) * state.screenShake;
        shakeZ = Math.cos(elapsed * 83) * state.screenShake;
      }

      focusX = this.cameraTargetX + this.currentAimShiftX + shakeX;
      focusZ = this.cameraTargetZ + this.currentAimShiftZ + shakeZ;
      const offsetY = this.currentCameraDistance * CAMERA_SIN_PITCH;
      const offsetZ = this.currentCameraDistance * CAMERA_COS_PITCH;
      this.camera.position.set(focusX, offsetY, focusZ + offsetZ);
      this.camera.lookAt(focusX, 0, focusZ);

      if (this.reticleAutoActive !== primary.autoMode) {
        this.reticleAutoActive = primary.autoMode;
        this.reticleMaterial.color.setHex(
          primary.autoMode ? RETICLE_COLOR_AUTO : RETICLE_COLOR_MANUAL,
        );
      }

      if (primary.autoMode && primary.autoTargetActive) {
        this.reticleMesh.position.set(
          primary.autoTargetPos.x,
          0.05,
          primary.autoTargetPos.z,
        );
      } else if (!primary.autoMode && aimWorldPoint) {
        this.reticleMesh.position.set(aimWorldPoint.x, 0.05, aimWorldPoint.z);
      } else {
        this.reticleMesh.position.set(
          primary.position.x + primary.aimDir.x * 8,
          0.05,
          primary.position.z + primary.aimDir.z * 8,
        );
      }

      // Snap floor seamlessly to its texture repeat stride (no texture swimming!)
      const snapX =
        Math.round(primary.position.x / this.floorTileStride) *
        this.floorTileStride;
      const snapZ =
        Math.round(primary.position.z / this.floorTileStride) *
        this.floorTileStride;
      this.floorMesh.position.set(snapX, 0, snapZ);
      this.faintGrid.position.set(snapX, 0.01, snapZ);

      this.updateForestProps(state, primary.position.x, primary.position.z);
    }

    this.particles.update(dt, elapsed, focusX, focusZ);

    if (this.highVfxEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public getDrawCalls(): number {
    return this.renderer.info.render.calls;
  }

  public getRendererInfo(): string {
    const gl = this.renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const unmasked = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
      if (typeof unmasked === 'string' && unmasked.length > 0) {
        return unmasked;
      }
    }
    const fallback = gl.getParameter(gl.RENDERER);
    return typeof fallback === 'string' ? fallback : '';
  }

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(
      Math.max(1, Math.floor(width / 2)),
      Math.max(1, Math.floor(height / 2)),
    );
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('resize', this.onResizeBound);
    this.particles.dispose();
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
    this.monsterGroups.clear();
    this.propGroups.clear();
    this.vehicleVisuals.clear();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
