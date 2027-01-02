import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  BOSS_MODELS,
  MONSTER_MODELS,
  PROP_PACKS,
  VEHICLE_MODELS,
  WEAPON_PACKS,
} from '../data/assets';
import { CAMERA_CONFIG } from '../data/camera';
import { COOP_CONFIG, DIFFICULTIES } from '../data/gameConfig';
import {
  HEALTH_PICKUP_CONFIG,
  MAP_CONFIG,
  MAP_PROPS,
  MAP_PROP_IDS,
  POI_CONFIGS,
  POI_IDS,
  type MapPropTypeId,
  type PoiTypeId,
} from '../data/map';
import {
  ELITE_CONFIG,
  ENEMY_POOL_SIZE,
  ENEMY_PROJECTILE_POOL_SIZE,
  MONSTERS,
  TELEGRAPH_POOL_SIZE,
  type MonsterTypeId,
} from '../data/monsters';
import type { QualityPreset } from '../data/settings';
import {
  AUTO_WEAPON_STATS,
  LIGHTNING_POOL_SIZE,
  MAX_ORBIT_TORCHES,
  MAX_WEAPON_LEVEL,
  XP_ORB_POOL_SIZE,
} from '../data/upgrades';
import { VEHICLE_ORDER, VEHICLES, type VehicleTypeId } from '../data/vehicles';
import {
  PRIMARY_WEAPONS,
  PRIMARY_WEAPON_ORDER,
  type PrimaryWeaponId,
} from '../data/weapons';
import {
  TERRAIN_WATER_LEVEL,
  getTerrainHeight,
  sampleTerrain,
  type TerrainSample,
} from '../simulation/terrain';
import type { SimulationState, Vec2, VehicleState } from '../simulation/types';
import { createMoonlitHdriEnvironment } from './environmentHdri';
import { createForestFloor, createRiverWaterAssets } from './forestFloor';
import { ParticleSystem } from './particleSystem';
import {
  applyStylizedMaterialFX,
  createCinematicMotionBlurPass,
  updateStylizedFxUniforms,
} from './shaderEffects';
import { TireTrackSystem } from './tireTrackSystem';
import { VolumetricFogSystem } from './volumetricFog';
import { WeaponVfxSystem } from './weaponVfxSystem';

const CAMERA_PITCH_RAD = (CAMERA_CONFIG.pitchDeg * Math.PI) / 180;
const CAMERA_SIN_PITCH = Math.sin(CAMERA_PITCH_RAD);
const CAMERA_COS_PITCH = Math.cos(CAMERA_PITCH_RAD);

const FLOOR_SIZE = 160;
const FLOOR_SEGMENTS = 112;
const RETICLE_COLOR_MANUAL = 0x38bdf8;
const RETICLE_COLOR_AUTO = 0xfacc15;
const MUZZLE_PLANE_Y = PRIMARY_WEAPONS.machine_gun.muzzleOffsetY;
const LIGHTNING_SUB_SEGMENTS = 6;
// Per bolt worst-case ribbon quads: outer+core main (2) + twin arc (1) + Lv5 sky outer+core (2) = 5, use 6 headroom
const LIGHTNING_MAX_RIBBON_QUADS = LIGHTNING_POOL_SIZE * 6 * LIGHTNING_SUB_SEGMENTS * 2;
const LIGHTNING_FORK_MAX_SEGMENTS = LIGHTNING_POOL_SIZE * 8;

interface VehicleVisual {
  typeId: VehicleState['typeId'];
  root: THREE.Group;
  bodyGroup: THREE.Group;
  placeholderGroup: THREE.Group;
  modelGroup: THREE.Group | null;
  turretPivot: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  auxTurretPivot: THREE.Group | null;
  auxMuzzleFlash: THREE.Mesh | null;
  boostFlames: THREE.Mesh[];
  frontWheelPivots: THREE.Object3D[];
  wheelMeshes: THREE.Object3D[];
  wheelSpin: number;
  sideSawGroup: THREE.Group;
  sideSawBlades: THREE.Mesh[];
  sideSawBladeMat: THREE.MeshStandardMaterial;
  teslaGroup: THREE.Group;
  teslaCoilObj: THREE.Object3D | null;
  teslaGlowMat: THREE.MeshStandardMaterial;
  teslaFallbackMat: THREE.MeshBasicMaterial;
  teslaLight: THREE.PointLight;
  teslaModelAttached: boolean;
  playerRing: THREE.Mesh;
  playerRingMat: THREE.MeshBasicMaterial;
  torchRing: THREE.Mesh;
  torchRingMat: THREE.MeshBasicMaterial;
  torchVisuals: THREE.Group[];
  torchFlameMat: THREE.MeshStandardMaterial;
  torchOuterFlameMat: THREE.MeshBasicMaterial;
  torchInnerFlameMat: THREE.MeshBasicMaterial;
  torchFlameCones: THREE.Mesh[];
  torchLight: THREE.PointLight;
  torchModelsAttached: boolean;
  shadow: THREE.Mesh;
  lastSawLevel: number;
  lastTorchLevel: number;
  lastTeslaLevel: number;
  primaryWeaponId: PrimaryWeaponId;
  primaryWeaponObj: THREE.Object3D | null;
  autoMountObjs: Map<string, THREE.Object3D>;
  lampDroneObj: THREE.Group;
  shieldDome: THREE.Mesh;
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

interface PoiInstanceGroup {
  typeId: PoiTypeId;
  capacity: number;
  body: THREE.InstancedMesh;
  glow: THREE.InstancedMesh | null;
}

const MONSTER_SSS_COLORS: Partial<Record<MonsterTypeId, number>> = {
  tuyul: 0x84cc16,
  pocong: 0x7dd3fc,
  suster_ngesot: 0x94a3b8,
  jerangkong: 0xfde68a,
  leak: 0xf97316,
  babi_ngepet: 0xf87171,
  banaspati: 0xff6b00,
  kuntilanak: 0xc4b5fd,
  kuyang: 0xfb7185,
  sundel_bolong: 0xc084fc,
  genderuwo: 0xef4444,
  siluman_ular: 0x4ade80,
  wewe_gombel: 0xfacc15,
  jelangkung: 0x34d399,
  raja_genderuwo: 0xf97316,
  ratu_kuntilanak: 0xe879f9,
  banaspati_agung: 0xff5500,
  ular_raksasa: 0x34d399,
  buto_ijo: 0x84cc16,
};

function createHeadlightConeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 192);
  for (let y = 0; y < 192; y += 1) {
    const v = y / 191;
    const distFade = Math.pow(v, 1.85);
    for (let x = 0; x < 128; x += 1) {
      const nx = (x / 127) * 2 - 1;
      const sideFade = Math.exp(-nx * nx * 4.2);
      const alpha = Math.max(0, Math.min(1, sideFade * distFade * 0.34));
      const p = (y * 128 + x) * 4;
      img.data[p] = 255;
      img.data[p + 1] = Math.round(240 - (1 - v) * 24);
      img.data[p + 2] = Math.round(196 - (1 - v) * 58);
      img.data[p + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createTaperedBeamGeometry(
  nearWidth: number,
  farWidth: number,
  length: number,
): THREE.BufferGeometry {
  const nw = nearWidth * 0.5;
  const fw = farWidth * 0.5;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    -fw, 0, -length,
     fw, 0, -length,
    -nw, 0,  0,
     nw, 0,  0,
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0, 1,
    1, 1,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex([0, 2, 1, 1, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

function createSpinningSawBladeGeometry(
  radius: number,
  teeth = 12,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const innerR = radius * 0.72;
  const steps = teeth * 2;
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const isTip = i % 2 === 1;
    const r = isTip ? radius : innerR;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, radius * 0.18, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -0.03, 0);
  return geo;
}

const MONSTER_GLB_SPECS: ReadonlyArray<{
  typeId: MonsterTypeId;
  url: string;
  bodyName: string;
  glowName: string;
  capacity: number;
}> = [
  { typeId: 'tuyul', url: MONSTER_MODELS.tuyul, bodyName: 'TuyulBody', glowName: 'TuyulEyes', capacity: ENEMY_POOL_SIZE },
  { typeId: 'pocong', url: MONSTER_MODELS.pocong, bodyName: 'PocongBody', glowName: 'PocongGlow', capacity: 200 },
  { typeId: 'suster_ngesot', url: MONSTER_MODELS.suster_ngesot, bodyName: 'SusterNgesotBody', glowName: 'SusterNgesotGlow', capacity: 140 },
  { typeId: 'jerangkong', url: MONSTER_MODELS.jerangkong, bodyName: 'JerangkongBody', glowName: 'JerangkongGlow', capacity: 140 },
  { typeId: 'leak', url: MONSTER_MODELS.leak, bodyName: 'LeakBody', glowName: 'LeakGlow', capacity: 120 },
  { typeId: 'babi_ngepet', url: MONSTER_MODELS.babi_ngepet, bodyName: 'BabiNgepetBody', glowName: 'BabiNgepetGlow', capacity: 120 },
  { typeId: 'banaspati', url: MONSTER_MODELS.banaspati, bodyName: 'BanaspatiBody', glowName: 'BanaspatiGlow', capacity: 120 },
  { typeId: 'kuntilanak', url: MONSTER_MODELS.kuntilanak, bodyName: 'KuntilanakBody', glowName: 'KuntilanakGlow', capacity: 120 },
  { typeId: 'kuyang', url: MONSTER_MODELS.kuyang, bodyName: 'KuyangBody', glowName: 'KuyangGlow', capacity: 100 },
  { typeId: 'sundel_bolong', url: MONSTER_MODELS.sundel_bolong, bodyName: 'SundelBolongBody', glowName: 'SundelBolongGlow', capacity: 100 },
  { typeId: 'genderuwo', url: MONSTER_MODELS.genderuwo, bodyName: 'GenderuwoBody', glowName: 'GenderuwoGlow', capacity: 120 },
  { typeId: 'siluman_ular', url: MONSTER_MODELS.siluman_ular, bodyName: 'SilumanUlarBody', glowName: 'SilumanUlarGlow', capacity: 120 },
  { typeId: 'wewe_gombel', url: MONSTER_MODELS.wewe_gombel, bodyName: 'WeweGombelBody', glowName: 'WeweGombelGlow', capacity: 80 },
  { typeId: 'jelangkung', url: MONSTER_MODELS.jelangkung, bodyName: 'JelangkungBody', glowName: 'JelangkungGlow', capacity: 80 },
  { typeId: 'raja_genderuwo', url: BOSS_MODELS.raja_genderuwo, bodyName: 'RajaGenderuwoBody', glowName: 'RajaGenderuwoGlow', capacity: 4 },
  { typeId: 'ratu_kuntilanak', url: BOSS_MODELS.ratu_kuntilanak, bodyName: 'RatuKuntilanakBody', glowName: 'RatuKuntilanakGlow', capacity: 6 },
  { typeId: 'banaspati_agung', url: BOSS_MODELS.banaspati_agung, bodyName: 'BanaspatiAgungBody', glowName: 'BanaspatiAgungGlow', capacity: 4 },
  { typeId: 'ular_raksasa', url: BOSS_MODELS.ular_raksasa, bodyName: 'UlarRaksasaBody', glowName: 'UlarRaksasaGlow', capacity: 4 },
  { typeId: 'buto_ijo', url: BOSS_MODELS.buto_ijo, bodyName: 'ButoIjoBody', glowName: 'ButoIjoGlow', capacity: 4 },
];

export class GameRenderer {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly motionBlurPass: ShaderPass;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly particles: ParticleSystem;
  private readonly volumetricFog: VolumetricFogSystem;
  private readonly weaponVfx: WeaponVfxSystem;
  private readonly tireTracks: TireTrackSystem;
  private readonly sceneFog: THREE.FogExp2;
  private readonly baseBgColor = new THREE.Color(0x0b1220);
  private readonly mistBgColor = new THREE.Color(0x0e1824);
  private readonly hardMistBgColor = new THREE.Color(0x11151d);
  private readonly activeBgColor = new THREE.Color(0x0b1220);
  private hemiLight!: THREE.HemisphereLight;
  private moonLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private giBounceLight!: THREE.PointLight;

  private readonly vehicleVisuals = new Map<string, VehicleVisual>();
  private readonly activeVehicleIds = new Set<string>();
  private readonly monsterGroups = new Map<MonsterTypeId, MonsterInstanceGroup>();
  private readonly propGroups = new Map<MapPropTypeId, PropInstanceGroup>();
  private readonly poiGroups = new Map<PoiTypeId, PoiInstanceGroup>();
  private poiRingInstances!: THREE.InstancedMesh;
  private poiBeaconInstances!: THREE.InstancedMesh;
  private readonly poiColorTmp = new THREE.Color();
  private readonly projTmp = new THREE.Vector3();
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
  private readonly enemyDummy = new THREE.Object3D();
  private readonly shadowDummy = new THREE.Object3D();
  private readonly orbDummy = new THREE.Object3D();
  private readonly propDummy = new THREE.Object3D();
  private readonly enemyNormalColor = new THREE.Color(1, 1, 1);
  private readonly enemyHitColor = new THREE.Color(2.8, 2.8, 2.8);
  private readonly enemyTintTmp = new THREE.Color(1, 1, 1);
  private readonly cloneTintColor = new THREE.Color(0.85, 0.52, 1.35);

  private readonly vehicleTemplates = new Map<VehicleTypeId, THREE.Group>();
  private teslaTemplate: THREE.Object3D | null = null;
  private torchTemplate: THREE.Object3D | null = null;
  private readonly primaryWeaponTemplates = new Map<PrimaryWeaponId, THREE.Object3D>();
  private readonly autoWeaponTemplates = new Map<string, THREE.Object3D>();
  private propShadowInstances!: THREE.InstancedMesh;
  private lastChunkVersion = -1;
  private lastOccludedKey = '';
  private forestPropsLoaded = false;
  private floorMesh!: THREE.Mesh;
  private floorGeo!: THREE.PlaneGeometry;
  private floorColorAttr!: THREE.BufferAttribute;
  private waterMesh!: THREE.Mesh;
  private waterGeo!: THREE.PlaneGeometry;
  private waterColorAttr!: THREE.BufferAttribute;
  private waterNormalTex!: THREE.CanvasTexture;
  private healthCrossInstances!: THREE.InstancedMesh;
  private healthHaloInstances!: THREE.InstancedMesh;
  private readonly pickupDummy = new THREE.Object3D();
  private floorTileStride = 8;
  private lastFloorSnapX = NaN;
  private lastFloorSnapZ = NaN;
  private lastHealSeed: number = MAP_CONFIG.defaultSeed;
  private terrainSplashTimer = 0;
  private readonly terrainTmp: TerrainSample = {
    height: 0,
    riverFactor: 0,
    roadFactor: 0,
    mudFactor: 0,
    slopeX: 0,
    slopeZ: 0,
  };
  private enemyProjectileInstances!: THREE.InstancedMesh;
  private enemyShadowInstances!: THREE.InstancedMesh;
  private eliteRingInstances!: THREE.InstancedMesh;
  private enemyFallbackInstances!: THREE.InstancedMesh;
  private fallbackWriteCount = 0;
  private xpSmallFallbackInstances!: THREE.InstancedMesh;
  private xpLargeFallbackInstances!: THREE.InstancedMesh;
  private xpSmallInstances: THREE.InstancedMesh | null = null;
  private xpLargeBodyInstances: THREE.InstancedMesh | null = null;
  private xpLargeGlowInstances: THREE.InstancedMesh | null = null;
  private lightningLines!: THREE.LineSegments;
  private lightningPositions!: Float32Array;
  private lightningColors!: Float32Array;
  private lightningRibbonMesh!: THREE.Mesh;
  private lightningRibbonPos!: Float32Array;
  private lightningRibbonColors!: Float32Array;
  private lightningRingInstances!: THREE.InstancedMesh;
  private lightningOrbInstances!: THREE.InstancedMesh;
  private lightningFlashLight!: THREE.PointLight;
  private readonly lightningColorTmp = new THREE.Color();
  private readonly lightningDummy = new THREE.Object3D();
  private coilSparkTimer = 0;
  private reticleMesh!: THREE.Mesh;
  private reticleMaterial!: THREE.MeshBasicMaterial;
  private reticleAutoActive = false;
  private headlightTex!: THREE.CanvasTexture;
  private emberTimer = 0;

  private cameraInitialized = false;
  private cameraTargetX = 0;
  private cameraTargetZ = 0;
  private currentCameraDistance = CAMERA_CONFIG.baseDistance;
  private currentAimShiftX = 0;
  private currentAimShiftZ = 0;
  private flamePulseTime = 0;
  private lastVfxSeq = 0;
  private lastRenderedElapsed = 0;
  private boostDustTimer = 0;
  private sandEmitTimer = 0;
  private currentBlurStrength = 0;
  private qualityPreset: QualityPreset = 'tinggi';
  private focusVehicleId: string | null = null;
  private disposed = false;

  public setFocusVehicleId(id: string | null): void {
    this.focusVehicleId = id;
    this.cameraInitialized = false;
  }

  constructor(container: HTMLElement) {
    this.container = container;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = this.activeBgColor;
    this.sceneFog = new THREE.FogExp2(0x0b1220, 0.0165);
    this.scene.fog = this.sceneFog;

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
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;

    container.appendChild(this.renderer.domElement);

    // Procedural 360° moonlit Nusantara HDRI lighting
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = createMoonlitHdriEnvironment(this.pmremGenerator);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.68;

    // Post-processing: selective emissive bloom + radial speed motion blur/grading + ACES output pass
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
      0.48,
      0.45,
      0.88,
    );
    this.motionBlurPass = createCinematicMotionBlurPass();
    const outputPass = new OutputPass();
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.motionBlurPass);
    this.composer.addPass(outputPass);

    this.particles = new ParticleSystem(this.scene);
    this.volumetricFog = new VolumetricFogSystem(this.scene);
    this.weaponVfx = new WeaponVfxSystem(this.scene);
    this.tireTracks = new TireTrackSystem(this.scene);

    this.setupLights();
    this.setupFloor();
    this.setupHealthPickups();
    this.setupPropShadows();
    this.setupEnemyProjectiles();
    this.setupEnemies();
    this.setupTelegraphs();
    this.setupXpOrbs();
    this.setupLightning();
    this.setupReticle();
    this.headlightTex = createHeadlightConeTexture();
    this.disposables.push(this.headlightTex);
    this.renderer.compile(this.scene, this.camera);

    this.loadVehicleModels();
    this.loadMonsterModels();
    this.loadForestPropsModel();
    this.loadPoiModels();
    this.loadPickupsModel();
    this.loadAutoWeaponsModel();

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.qualityPreset = preset;
    const isLow = preset === 'rendah';
    const isHigh = preset === 'tinggi';
    const dpr = isLow
      ? 1
      : isHigh
        ? Math.min(window.devicePixelRatio, 2)
        : Math.min(window.devicePixelRatio, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = !isLow;
    this.moonLight.castShadow = !isLow;
    this.renderer.shadowMap.needsUpdate = true;

    this.bloomPass.enabled = !isLow;
    this.bloomPass.strength = isHigh ? 0.48 : 0.4;
    this.motionBlurPass.enabled = isHigh;
    if (!isHigh) {
      this.currentBlurStrength = 0;
      this.motionBlurPass.uniforms.uBlurStrength.value = 0;
    }

    this.volumetricFog.setVisible(!isLow);
    this.particles.setAmbientVisible(!isLow);
    if (!isHigh) {
      this.giBounceLight.intensity = 0;
    }
    this.scene.environmentIntensity = isLow ? 0.45 : isHigh ? 0.72 : 0.62;
    this.handleResize();
  }

  public getQualityPreset(): QualityPreset {
    return this.qualityPreset;
  }

  public setHighVfx(enabled: boolean): void {
    this.setQualityPreset(enabled ? 'tinggi' : 'rendah');
  }

  public isHighVfx(): boolean {
    return this.qualityPreset !== 'rendah';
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
    this.hemiLight = new THREE.HemisphereLight(0x8fb4e8, 0x16221b, 0.92);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xdbeafe, 1.3);
    this.moonLight.position.set(14, 28, 12);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(1024, 1024);
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 75;
    this.moonLight.shadow.camera.left = -28;
    this.moonLight.shadow.camera.right = 28;
    this.moonLight.shadow.camera.top = 28;
    this.moonLight.shadow.camera.bottom = -28;
    this.moonLight.shadow.bias = -0.0008;
    this.moonLight.shadow.normalBias = 0.045;
    this.moonLight.shadow.radius = 3.5;
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);

    // Cool rim directional light opposite the moon for dramatic contour separation
    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    this.rimLight.position.set(-16, 14, -14);
    this.scene.add(this.rimLight);

    // Subtle secondary GI bounce fill light active exclusively in 'tinggi' preset
    this.giBounceLight = new THREE.PointLight(0x22c55e, 2.2, 22, 1.6);
    this.giBounceLight.position.set(0, 2.2, 0);
    this.giBounceLight.castShadow = false;
    this.scene.add(this.giBounceLight);
  }

  private setupFloor(): void {
    const floorAssets = createForestFloor(FLOOR_SIZE);
    this.floorTileStride = floorAssets.tileStride;

    // Subdivided terrain mesh rotated into X-Z plane so vertex Y is world height directly
    this.floorGeo = new THREE.PlaneGeometry(
      FLOOR_SIZE,
      FLOOR_SIZE,
      FLOOR_SEGMENTS,
      FLOOR_SEGMENTS,
    );
    this.floorGeo.rotateX(-Math.PI / 2);
    const vCount = this.floorGeo.attributes.position.count;
    const colors = new Float32Array(vCount * 3);
    colors.fill(1);
    this.floorColorAttr = new THREE.BufferAttribute(colors, 3);
    this.floorGeo.setAttribute('color', this.floorColorAttr);

    this.floorMesh = new THREE.Mesh(this.floorGeo, floorAssets.material);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Translucent dark mirror-gloss puddle water plane (matches Mud_PuddleWet)
    const waterAssets = createRiverWaterAssets();
    this.waterNormalTex = waterAssets.normalTex;
    this.waterGeo = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE, 64, 64);
    this.waterGeo.rotateX(-Math.PI / 2);
    const wCount = this.waterGeo.attributes.position.count;
    const wColors = new Float32Array(wCount * 4);
    this.waterColorAttr = new THREE.BufferAttribute(wColors, 4);
    this.waterGeo.setAttribute('color', this.waterColorAttr);
    this.waterMesh = new THREE.Mesh(this.waterGeo, waterAssets.material);
    this.waterMesh.position.y = TERRAIN_WATER_LEVEL;
    this.waterMesh.renderOrder = 2;
    this.scene.add(this.waterMesh);

    this.disposables.push(
      this.floorGeo,
      floorAssets.material,
      ...floorAssets.textures,
      this.waterGeo,
      waterAssets.material,
      ...waterAssets.textures,
    );
  }

  private setupHealthPickups(): void {
    const crossShape = new THREE.Shape();
    const w = 0.19;
    const arm = 0.56;
    crossShape.moveTo(-w, arm);
    crossShape.lineTo(w, arm);
    crossShape.lineTo(w, w);
    crossShape.lineTo(arm, w);
    crossShape.lineTo(arm, -w);
    crossShape.lineTo(w, -w);
    crossShape.lineTo(w, -arm);
    crossShape.lineTo(-w, -arm);
    crossShape.lineTo(-w, -w);
    crossShape.lineTo(-arm, -w);
    crossShape.lineTo(-arm, w);
    crossShape.lineTo(-w, w);
    crossShape.closePath();

    const crossGeo = new THREE.ExtrudeGeometry(crossShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    crossGeo.center();

    const crossMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x34d399,
      emissiveIntensity: 1.15,
      roughness: 0.25,
      metalness: 0.18,
    });

    this.healthCrossInstances = new THREE.InstancedMesh(
      crossGeo,
      crossMat,
      HEALTH_PICKUP_CONFIG.instanceCapacity,
    );
    this.healthCrossInstances.count = 0;
    this.healthCrossInstances.frustumCulled = false;
    this.healthCrossInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.healthCrossInstances);

    const haloGeo = new THREE.RingGeometry(0.62, 0.88, 24);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.healthHaloInstances = new THREE.InstancedMesh(
      haloGeo,
      haloMat,
      HEALTH_PICKUP_CONFIG.instanceCapacity,
    );
    this.healthHaloInstances.count = 0;
    this.healthHaloInstances.frustumCulled = false;
    this.healthHaloInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.healthHaloInstances);

    // POI luminous ground ring + tall skyward mist beacon for visibility
    const poiRingGeo = new THREE.RingGeometry(1.9, 2.32, 28);
    poiRingGeo.rotateX(-Math.PI / 2);
    const poiRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.poiRingInstances = new THREE.InstancedMesh(poiRingGeo, poiRingMat, 24);
    this.poiRingInstances.count = 0;
    this.poiRingInstances.frustumCulled = false;
    this.poiRingInstances.renderOrder = 2;
    this.poiRingInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 24; i += 1) {
      this.poiRingInstances.setColorAt(i, this.poiColorTmp.setHex(0xffffff));
    }
    if (this.poiRingInstances.instanceColor) {
      this.poiRingInstances.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.scene.add(this.poiRingInstances);

    const poiBeaconGeo = new THREE.CylinderGeometry(0.18, 0.72, 10.0, 12, 1, true);
    poiBeaconGeo.translate(0, 5.0, 0);
    const poiBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.poiBeaconInstances = new THREE.InstancedMesh(poiBeaconGeo, poiBeaconMat, 24);
    this.poiBeaconInstances.count = 0;
    this.poiBeaconInstances.frustumCulled = false;
    this.poiBeaconInstances.renderOrder = 4;
    this.poiBeaconInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 24; i += 1) {
      this.poiBeaconInstances.setColorAt(i, this.poiColorTmp.setHex(0xffffff));
    }
    if (this.poiBeaconInstances.instanceColor) {
      this.poiBeaconInstances.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.scene.add(this.poiBeaconInstances);

    this.disposables.push(crossGeo, crossMat, haloGeo, haloMat, poiRingGeo, poiRingMat, poiBeaconGeo, poiBeaconMat);
  }

  private updateTerrainGeometry(snapX: number, snapZ: number, seed: number): void {
    const pos = this.floorGeo.attributes.position as THREE.BufferAttribute;
    const col = this.floorColorAttr;
    const t = this.terrainTmp;

    for (let i = 0; i < pos.count; i += 1) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = snapX + lx;
      const wz = snapZ + lz;
      sampleTerrain(wx, wz, seed, t);
      pos.setY(i, t.height);

      // Rich organic Nusantara terrain tinting over PBR soil map
      // Base forest soil/moss
      const hillTint = Math.max(0, Math.min(1, (t.height + 0.2) / 1.8));
      let r = 0.72 + hillTint * 0.24;
      let g = 0.88 + hillTint * 0.26;
      let b = 0.72 + hillTint * 0.08;

      // Muddy forestry dirt road (warm brown clay)
      if (t.roadFactor > 0.01) {
        const rf = t.roadFactor;
        r = r * (1 - rf) + 1.28 * rf;
        g = g * (1 - rf) + 0.96 * rf;
        b = b * (1 - rf) + 0.66 * rf;
      }

      // Slick dark wet mud stretches along road & riverbanks
      if (t.mudFactor > 0.01) {
        const mf = t.mudFactor * 0.85;
        r = r * (1 - mf) + 0.56 * mf;
        g = g * (1 - mf) + 0.42 * mf;
        b = b * (1 - mf) + 0.28 * mf;
      }

      // Riverbank dark muddy rim matching Mud_PuddleBank
      if (t.riverFactor > 0.05) {
        const rv = Math.min(1, t.riverFactor);
        r = r * (1 - rv) + 0.28 * rv;
        g = g * (1 - rv) + 0.23 * rv;
        b = b * (1 - rv) + 0.19 * rv;
      }

      col.setXYZ(i, r, g, b);
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.floorGeo.computeVertexNormals();

    // Update RGBA depth on water mesh to match Mud_PuddleWet dark mirror water
    const wPos = this.waterGeo.attributes.position as THREE.BufferAttribute;
    const wCol = this.waterColorAttr;
    for (let i = 0; i < wPos.count; i += 1) {
      const wx = snapX + wPos.getX(i);
      const wz = snapZ + wPos.getZ(i);
      const depth = TERRAIN_WATER_LEVEL - getTerrainHeight(wx, wz, seed);
      if (depth <= -0.02) {
        wCol.setXYZW(i, 0.05, 0.06, 0.08, 0);
      } else if (depth < 0.12) {
        const s = Math.max(0, Math.min(1, (depth + 0.02) / 0.14));
        wCol.setXYZW(i, 0.08, 0.08, 0.09, s * 0.96);
      } else {
        wCol.setXYZW(i, 0.03, 0.05, 0.08, 0.99);
      }
    }
    wCol.needsUpdate = true;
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
          if (cfg.isTree) {
            applyStylizedMaterialFX(mat, {
              sssColor: 0x2f854b,
              sssScale: 0.45,
              sssPower: 2.2,
              windStrength: 0.24,
              windSpeed: 1.85,
              windMinY: 1.15,
            });
          }
          const opaque = new THREE.InstancedMesh(geo, mat, cfg.instanceCapacity);
          opaque.count = 0;
          opaque.frustumCulled = false;
          opaque.castShadow = cfg.isTree || cfg.isSolid;
          opaque.receiveShadow = cfg.isTree;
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

  private loadPoiModels(): void {
    const loader = new GLTFLoader();
    loader.load(
      PROP_PACKS.poi,
      (gltf) => {
        if (this.disposed) return;
        for (const id of POI_IDS) {
          const cfg = POI_CONFIGS[id];
          const bodyObj = gltf.scene.getObjectByName(cfg.bodyMeshName);
          if (!(bodyObj instanceof THREE.Mesh)) {
            console.warn(`Mesh ${cfg.bodyMeshName} tidak ditemukan di ${PROP_PACKS.poi}`);
            continue;
          }
          const bGeo = bodyObj.geometry.clone();
          const bRaw = Array.isArray(bodyObj.material) ? bodyObj.material[0] : bodyObj.material;
          const bMat = bRaw.clone() as THREE.MeshStandardMaterial;
          if (bGeo.getAttribute('color')) bMat.vertexColors = true;
          const body = new THREE.InstancedMesh(bGeo, bMat, cfg.instanceCapacity);
          body.count = 0;
          body.frustumCulled = false;
          body.castShadow = true;
          body.receiveShadow = true;
          body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.scene.add(body);
          this.disposables.push(bGeo, bMat);

          let glow: THREE.InstancedMesh | null = null;
          const glowObj = gltf.scene.getObjectByName(cfg.glowMeshName);
          if (glowObj instanceof THREE.Mesh) {
            const gGeo = glowObj.geometry.clone();
            const gMat = new THREE.MeshStandardMaterial({
              color: cfg.accentHex,
              emissive: cfg.accentHex,
              emissiveIntensity: 1.55,
              roughness: 0.25,
              metalness: 0.1,
            });
            glow = new THREE.InstancedMesh(gGeo, gMat, cfg.instanceCapacity);
            glow.count = 0;
            glow.frustumCulled = false;
            glow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.scene.add(glow);
            this.disposables.push(gGeo, gMat);
          }

          this.poiGroups.set(id, {
            typeId: id,
            capacity: cfg.instanceCapacity,
            body,
            glow,
          });
        }
      },
      undefined,
      (error) => {
        console.warn(`Gagal memuat ${PROP_PACKS.poi}:`, error);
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
    const seed = state.chunkMap.seed;
    for (let i = 0; i < props.length; i += 1) {
      const p = props[i];
      if (p.destroyed) continue;
      const cfg = MAP_PROPS[p.typeId];
      const group = this.propGroups.get(p.typeId);
      if (!group) continue;

      if (!chunksDirty && !cfg.isTree) {
        continue;
      }

      const gy = getTerrainHeight(p.x, p.z, seed);
      const ySink = cfg.isTree ? 0.14 : cfg.isMud ? -0.02 : 0.06;
      this.propDummy.position.set(p.x, gy - ySink, p.z);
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
        this.shadowDummy.position.set(p.x, gy + 0.03, p.z);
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

  private setupEnemyProjectiles(): void {
    const eProjGeo = new THREE.OctahedronGeometry(1, 1);
    const eProjMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 0.35, 0.9),
      toneMapped: false,
    });
    this.enemyProjectileInstances = new THREE.InstancedMesh(
      eProjGeo,
      eProjMat,
      ENEMY_PROJECTILE_POOL_SIZE,
    );
    this.enemyProjectileInstances.count = 0;
    this.enemyProjectileInstances.frustumCulled = false;
    this.enemyProjectileInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.enemyProjectileInstances);

    this.disposables.push(eProjGeo, eProjMat);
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

    const eliteRingGeo = new THREE.RingGeometry(0.82, 1.05, 24);
    eliteRingGeo.rotateX(-Math.PI / 2);
    const eliteRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.eliteRingInstances = new THREE.InstancedMesh(eliteRingGeo, eliteRingMat, 48);
    this.eliteRingInstances.count = 0;
    this.eliteRingInstances.frustumCulled = false;
    this.eliteRingInstances.renderOrder = 2;
    this.eliteRingInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 48; i += 1) {
      this.eliteRingInstances.setColorAt(i, this.enemyNormalColor);
    }
    if (this.eliteRingInstances.instanceColor) {
      this.eliteRingInstances.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.scene.add(this.eliteRingInstances);
    this.disposables.push(eliteRingGeo, eliteRingMat);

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
          const isShroudGhost =
            spec.typeId === 'pocong' ||
            spec.typeId === 'kuntilanak' ||
            spec.typeId === 'sundel_bolong' ||
            spec.typeId === 'wewe_gombel' ||
            spec.typeId === 'ratu_kuntilanak';
          applyStylizedMaterialFX(bodyMat, {
            rimColor: mCfg.rimColor,
            rimStrength: mCfg.rimStrength,
            sssColor: MONSTER_SSS_COLORS[spec.typeId] ?? 0x7dd3fc,
            sssScale: 0.36,
            sssPower: 2.4,
            windStrength: isShroudGhost ? 0.09 : 0,
            windSpeed: 3.1,
            windMinY: 0.35,
          });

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
    const smallGeo = new THREE.OctahedronGeometry(0.14, 0);
    const smallMat = new THREE.MeshStandardMaterial({
      color: 0x0e7490,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.62,
      roughness: 0.3,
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

    const largeGeo = new THREE.OctahedronGeometry(0.22, 0);
    const largeMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.28,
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
          ).clone() as THREE.MeshStandardMaterial;
          if ('emissiveIntensity' in sMat) {
            sMat.emissiveIntensity = 0.72;
          }
          sMat.color.setHex(0x22b8cf);
          if (sMat.emissive) sMat.emissive.setHex(0x0ea5e9);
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
          ).clone() as THREE.MeshStandardMaterial;
          if ('emissiveIntensity' in lgMat) {
            lgMat.emissiveIntensity = 0.95;
          }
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
    // 1. Thick volumetric cross-ribbon mesh for main bolts, twin arcs & Lv5 sky thunderbolt
    const totalRibbonVerts = LIGHTNING_MAX_RIBBON_QUADS * 6;
    this.lightningRibbonPos = new Float32Array(totalRibbonVerts * 3);
    this.lightningRibbonColors = new Float32Array(totalRibbonVerts * 4);
    const ribbonGeo = new THREE.BufferGeometry();
    const rPosAttr = new THREE.BufferAttribute(this.lightningRibbonPos, 3);
    rPosAttr.setUsage(THREE.DynamicDrawUsage);
    const rColAttr = new THREE.BufferAttribute(this.lightningRibbonColors, 4);
    rColAttr.setUsage(THREE.DynamicDrawUsage);
    ribbonGeo.setAttribute('position', rPosAttr);
    ribbonGeo.setAttribute('color', rColAttr);
    ribbonGeo.setDrawRange(0, 0);

    const ribbonMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.lightningRibbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    this.lightningRibbonMesh.frustumCulled = false;
    this.lightningRibbonMesh.renderOrder = 3;
    this.scene.add(this.lightningRibbonMesh);

    // 2. Sharp crackle side-fork branches sprouting from mid-segments
    const vertexCount = LIGHTNING_FORK_MAX_SEGMENTS * 2;
    this.lightningPositions = new Float32Array(vertexCount * 3);
    this.lightningColors = new Float32Array(vertexCount * 3);
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.lightningPositions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.lightningColors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', colAttr);
    geo.setDrawRange(0, 0);

    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.lightningLines = new THREE.LineSegments(geo, mat);
    this.lightningLines.frustumCulled = false;
    this.lightningLines.renderOrder = 3;
    this.scene.add(this.lightningLines);

    // 3. Expanding ground shock rings at each lightning impact target
    const ringGeo = new THREE.RingGeometry(0.62, 1.0, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.lightningRingInstances = new THREE.InstancedMesh(
      ringGeo,
      ringMat,
      LIGHTNING_POOL_SIZE,
    );
    this.lightningRingInstances.count = 0;
    this.lightningRingInstances.frustumCulled = false;
    this.lightningRingInstances.renderOrder = 2;
    this.lightningRingInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < LIGHTNING_POOL_SIZE; i += 1) {
      this.lightningRingInstances.setColorAt(i, this.lightningColorTmp.setRGB(1, 1, 1));
    }
    if (this.lightningRingInstances.instanceColor) {
      this.lightningRingInstances.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.scene.add(this.lightningRingInstances);

    // 4. Plasma flash cores at strike targets & roof coil discharge tip
    const orbCap = LIGHTNING_POOL_SIZE * 2;
    const orbGeo = new THREE.OctahedronGeometry(0.42, 1);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.lightningOrbInstances = new THREE.InstancedMesh(orbGeo, orbMat, orbCap);
    this.lightningOrbInstances.count = 0;
    this.lightningOrbInstances.frustumCulled = false;
    this.lightningOrbInstances.renderOrder = 3;
    this.lightningOrbInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < orbCap; i += 1) {
      this.lightningOrbInstances.setColorAt(i, this.lightningColorTmp.setRGB(1, 1, 1));
    }
    if (this.lightningOrbInstances.instanceColor) {
      this.lightningOrbInstances.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.scene.add(this.lightningOrbInstances);

    // 5. Dynamic strike flash point light illuminating ground & nearby monsters
    this.lightningFlashLight = new THREE.PointLight(0x06b6d4, 0, 15, 1.5);
    this.scene.add(this.lightningFlashLight);

    this.disposables.push(ribbonGeo, ribbonMat, geo, mat, ringGeo, ringMat, orbGeo, orbMat);
  }

  private loadAutoWeaponsModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      WEAPON_PACKS.auto,
      (gltf) => {
        if (this.disposed) {
          return;
        }
        this.teslaTemplate = gltf.scene.getObjectByName('Auto_TeslaCoil') ?? null;
        this.torchTemplate = gltf.scene.getObjectByName('Auto_Torch') ?? null;
        const mineBodyObj = gltf.scene.getObjectByName('Auto_RearMineBody');
        if (mineBodyObj instanceof THREE.Mesh) {
          const mineGeo = mineBodyObj.geometry.clone();
          this.weaponVfx.setMineGeometry(mineGeo);
        }
        const mountNames = [
          'Auto_RoofTurret',
          'Auto_RearMine',
          'Auto_LampDrone',
          'Auto_FlameExhaust',
          'Auto_Kentongan',
          'Auto_NetLauncher',
          'Auto_MolotovRack',
          'Auto_SonicHorn',
          'Auto_ChainWhip',
          'Auto_BambuRuncing',
          'Auto_SaltDispenser',
          'Auto_SpikeBumper',
        ];
        for (const name of mountNames) {
          const obj = gltf.scene.getObjectByName(name);
          if (obj) {
            this.autoWeaponTemplates.set(name, obj);
          }
        }
        for (const visual of this.vehicleVisuals.values()) {
          this.attachAutoWeaponModels(visual);
        }
      },
      undefined,
      (error) => {
        console.warn(`Gagal memuat ${WEAPON_PACKS.auto}:`, error);
      },
    );

    loader.load(
      WEAPON_PACKS.primary,
      (gltf) => {
        if (this.disposed) return;
        for (const wId of PRIMARY_WEAPON_ORDER) {
          const obj = gltf.scene.getObjectByName(PRIMARY_WEAPONS[wId].glbNode);
          if (obj) {
            this.primaryWeaponTemplates.set(wId, obj);
          }
        }
        for (const visual of this.vehicleVisuals.values()) {
          this.attachPrimaryWeaponOverlay(visual);
        }
      },
      undefined,
      (error) => {
        console.warn(`Gagal memuat ${WEAPON_PACKS.primary}:`, error);
      },
    );
  }

  private attachPrimaryWeaponOverlay(visual: VehicleVisual): void {
    if (visual.primaryWeaponObj) {
      visual.primaryWeaponObj.removeFromParent();
      visual.primaryWeaponObj = null;
    }
    if (visual.primaryWeaponId === 'machine_gun') {
      return; // GLB vehicle already includes the default roof machine gun mesh
    }
    const tpl = this.primaryWeaponTemplates.get(visual.primaryWeaponId);
    if (!tpl || !visual.turretPivot) {
      return;
    }
    const clone = tpl.clone(true);
    clone.position.set(0, 0.42, -0.35);
    clone.scale.setScalar(1.35);
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const matName = Array.isArray(child.material)
          ? child.material[0]?.name ?? ''
          : child.material?.name ?? '';
        if (child.name.includes('Glow') || matName.includes('Glow')) {
          const m = new THREE.MeshStandardMaterial({
            color: PRIMARY_WEAPONS[visual.primaryWeaponId].bulletColorHex,
            emissive: PRIMARY_WEAPONS[visual.primaryWeaponId].bulletColorHex,
            emissiveIntensity: 1.35,
            roughness: 0.3,
          });
          child.material = m;
          this.disposables.push(m);
        }
      }
    });
    visual.turretPivot.add(clone);
    visual.primaryWeaponObj = clone;
  }

  private attachAutoWeaponModels(visual: VehicleVisual): void {
    if (this.teslaTemplate && !visual.teslaModelAttached) {
      const mount = VEHICLES[visual.typeId].roofMountPos;
      visual.teslaGroup.clear();
      const coil = this.teslaTemplate.clone(true);
      coil.position.set(0, mount.y, mount.z);
      coil.scale.setScalar(visual.typeId === 'truk' ? 1.28 : 1.15);
      // Replace pure-white GLB AutoWepGlowMat on Tesla Coil with saturated electric glow material
      coil.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const matName = Array.isArray(child.material)
            ? child.material[0]?.name ?? ''
            : child.material?.name ?? '';
          if (child.name.includes('Glow') || matName.includes('Glow')) {
            child.material = visual.teslaGlowMat;
          }
        }
      });
      visual.teslaLight.position.set(0, mount.y + 0.55, mount.z);
      visual.teslaGroup.add(coil);
      visual.teslaCoilObj = coil;
      visual.teslaModelAttached = true;
    }

    if (this.torchTemplate && !visual.torchModelsAttached) {
      for (let i = 0; i < visual.torchVisuals.length; i += 1) {
        const holder = visual.torchVisuals[i];
        holder.clear();
        const torch = this.torchTemplate.clone(true);
        torch.scale.setScalar(1.25);
        // Replace pure-white GLB emissive material on torch flame with vivid red-orange fire!
        torch.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const matName = Array.isArray(child.material)
              ? child.material[0]?.name ?? ''
              : child.material?.name ?? '';
            if (child.name.includes('Glow') || matName.includes('Glow')) {
              child.material = visual.torchFlameMat;
            }
          }
        });
        holder.add(torch);

        // Attach 2-layer flickering fire tongue so orbiting torches burn vivid red-orange
        const outerCone = visual.torchFlameCones[i * 2];
        const innerCone = visual.torchFlameCones[i * 2 + 1];
        if (outerCone && innerCone) {
          holder.add(outerCone);
          holder.add(innerCone);
        }
      }
      visual.torchModelsAttached = true;
    }

    // Mount compact visual attachments on the vehicle body for all remaining auto weapons + Spike Bumper
    const cfg = VEHICLES[visual.typeId];
    const hw = cfg.width * 0.5;
    const hl = cfg.length * 0.5;
    const slots: Array<{ key: string; node: string; x: number; y: number; z: number; scale: number; glowHex?: number }> = [
      { key: 'spike_bumper', node: 'Auto_SpikeBumper', x: 0, y: 0.45, z: -hl - 0.12, scale: cfg.visualScale * 1.05 },
      { key: 'roof_turret', node: 'Auto_RoofTurret', x: 0, y: cfg.height + 0.18, z: -hl * 0.25, scale: 1.0, glowHex: 0x38bdf8 },
      { key: 'rear_mine', node: 'Auto_RearMine', x: 0, y: 0.55, z: hl + 0.08, scale: 0.95, glowHex: 0xef4444 },
      { key: 'flame_exhaust', node: 'Auto_FlameExhaust', x: -hw * 0.55, y: 0.42, z: hl + 0.05, scale: 1.0, glowHex: 0xf97316 },
      { key: 'kentongan', node: 'Auto_Kentongan', x: -hw - 0.05, y: 1.15, z: 0.25, scale: 1.0, glowHex: 0xfbbf24 },
      { key: 'net_launcher', node: 'Auto_NetLauncher', x: hw * 0.55, y: cfg.height + 0.08, z: hl * 0.35, scale: 0.9 },
      { key: 'molotov', node: 'Auto_MolotovRack', x: hw + 0.04, y: 0.95, z: 0.4, scale: 0.95, glowHex: 0xf97316 },
      { key: 'sonic_horn', node: 'Auto_SonicHorn', x: 0, y: cfg.height + 0.08, z: -hl * 0.55, scale: 1.05 },
      { key: 'chain_whip', node: 'Auto_ChainWhip', x: hw + 0.08, y: 0.78, z: -0.2, scale: 0.95 },
      { key: 'bambu_runcing', node: 'Auto_BambuRuncing', x: -hw * 0.6, y: cfg.height + 0.06, z: hl * 0.2, scale: 1.0 },
      { key: 'salt_ring', node: 'Auto_SaltDispenser', x: 0, y: 0.62, z: hl * 0.72, scale: 0.95, glowHex: 0xe2e8f0 },
    ];
    for (const s of slots) {
      if (visual.autoMountObjs.has(s.key)) continue;
      const tpl = this.autoWeaponTemplates.get(s.node);
      if (!tpl) continue;
      const clone = tpl.clone(true);
      clone.position.set(s.x, s.y, s.z);
      clone.scale.setScalar(s.scale);
      if (s.glowHex !== undefined) {
        clone.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const matName = Array.isArray(child.material)
              ? child.material[0]?.name ?? ''
              : child.material?.name ?? '';
            if (child.name.includes('Glow') || matName.includes('Glow')) {
              const m = new THREE.MeshStandardMaterial({
                color: s.glowHex,
                emissive: s.glowHex,
                emissiveIntensity: 1.25,
                roughness: 0.35,
              });
              child.material = m;
              this.disposables.push(m);
            }
          }
        });
      }
      clone.visible = false;
      visual.bodyGroup.add(clone);
      visual.autoMountObjs.set(s.key, clone);
    }

    // Orbiting Lamp Drone visual
    if (visual.lampDroneObj.children.length === 0) {
      const droneTpl = this.autoWeaponTemplates.get('Auto_LampDrone');
      if (droneTpl) {
        const dClone = droneTpl.clone(true);
        dClone.scale.setScalar(1.25);
        visual.lampDroneObj.add(dClone);
      } else {
        const dGeo = new THREE.OctahedronGeometry(0.32, 0);
        const dMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
        visual.lampDroneObj.add(new THREE.Mesh(dGeo, dMat));
        this.disposables.push(dGeo, dMat);
      }
      // Volumetric downward spotlight cone beam + soft radial ground halo
      const coneGeo = new THREE.CylinderGeometry(0.22, 2.85, 2.35, 20, 1, true);
      const coneMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(0xfde047) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            float ndv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
            float softEdge = pow(ndv, 1.65);
            float vFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
            float topBright = mix(0.14, 0.34, vUv.y);
            float alpha = softEdge * vFade * topBright;
            if (alpha <= 0.002) discard;
            gl_FragColor = vec4(uColor * 1.25, alpha);
          }
        `,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.y = -1.18;
      cone.renderOrder = 4;
      visual.lampDroneObj.add(cone);

      const spotGeo = new THREE.CircleGeometry(2.95, 28);
      spotGeo.rotateX(-Math.PI / 2);
      const spotMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(0xfef08a) },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float r = length(vUv * 2.0 - 1.0);
            float alpha = smoothstep(1.0, 0.12, r) * 0.28;
            if (alpha <= 0.003) discard;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });
      const spot = new THREE.Mesh(spotGeo, spotMat);
      spot.position.y = -2.25;
      spot.renderOrder = 2;
      visual.lampDroneObj.add(spot);
      this.disposables.push(coneGeo, coneMat, spotGeo, spotMat);
    }
    this.attachPrimaryWeaponOverlay(visual);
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

  private loadVehicleModels(): void {
    const loader = new GLTFLoader();
    for (const typeId of VEHICLE_ORDER) {
      const url = VEHICLE_MODELS[typeId];
      loader.load(
        url,
        (gltf) => {
          if (this.disposed) {
            return;
          }
          this.vehicleTemplates.set(typeId, gltf.scene);
          for (const visual of this.vehicleVisuals.values()) {
            if (visual.typeId === typeId && !visual.modelGroup) {
              this.attachVehicleModel(visual);
            }
          }
        },
        undefined,
        (error) => {
          console.warn(`Gagal memuat ${url}:`, error);
        },
      );
    }
  }

  private attachVehicleModel(visual: VehicleVisual): void {
    const template = this.vehicleTemplates.get(visual.typeId);
    if (!template) {
      return;
    }

    const config = VEHICLES[visual.typeId];
    const model = template.clone(true);
    model.scale.setScalar(config.visualScale);
    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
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
    body.castShadow = true;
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

    // Realistic tapered headlight fan beams + real SpotLight illuminating terrain & monsters!
    const beamGeo = createTaperedBeamGeometry(0.36, 5.2, 14.5);
    const beamMat = new THREE.MeshBasicMaterial({
      map: this.headlightTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const sx of [-vehicle.width * 0.33, vehicle.width * 0.33]) {
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(sx, 0.52 + (vehicle.height - 1.5) * 0.16, -vehicle.length / 2 - 0.15);
      beam.rotation.x = -0.025;
      bodyGroup.add(beam);
    }

    const spotLight = new THREE.SpotLight(0xfff1cc, 24, 34, Math.PI / 4.8, 0.85, 1.25);
    spotLight.position.set(0, 1.15, -vehicle.length / 2 - 0.1);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 0.0, -vehicle.length / 2 - 15.0);
    bodyGroup.add(spotTarget);
    spotLight.target = spotTarget;
    bodyGroup.add(spotLight);

    const localFill = new THREE.PointLight(0xfef3c7, 1.1, 8, 1.6);
    localFill.position.set(0, 1.4, -vehicle.length / 2 - 1.5);
    bodyGroup.add(localFill);

    // Twin boost flames (HDR-bright so bloom lights up exhaust!)
    const flameGeometry = new THREE.ConeGeometry(0.14, 1.05, 8);
    flameGeometry.rotateX(Math.PI / 2);
    const flameMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.5, 1.8, 2.8),
      toneMapped: false,
    });
    const flameLeft = new THREE.Mesh(flameGeometry, flameMaterial);
    flameLeft.position.set(-vehicle.width * 0.22, 0.34, vehicle.length / 2 + 0.55);
    flameLeft.visible = false;
    const flameRight = new THREE.Mesh(flameGeometry, flameMaterial);
    flameRight.position.set(vehicle.width * 0.22, 0.34, vehicle.length / 2 + 0.55);
    flameRight.visible = false;
    bodyGroup.add(flameLeft);
    bodyGroup.add(flameRight);

    root.add(bodyGroup);

    const shadowRadius = Math.max(vehicle.width, vehicle.length) * 0.66;
    const shadowGeometry = new THREE.CircleGeometry(shadowRadius, 24);
    const shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    root.add(shadow);

    // Auto weapon visual mounts: true 360° spinning buzzsaws on steel arms!
    const sideSawGroup = new THREE.Group();
    sideSawGroup.visible = false;
    const armGeo = new THREE.BoxGeometry(0.56, 0.12, 0.18);
    const armMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.72,
      roughness: 0.38,
    });
    const sawBladeGeo = createSpinningSawBladeGeometry(0.56, 12);
    const sideSawBladeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.85,
      roughness: 0.25,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const sideSawBlades: THREE.Mesh[] = [];
    const armOffsetX = vehicle.width * 0.5 + 0.16;
    const bladeOffsetX = armOffsetX + 0.32;
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(armGeo, armMat);
      arm.position.set(sx * armOffsetX, 0.56, 0);
      sideSawGroup.add(arm);

      const blade = new THREE.Mesh(sawBladeGeo, sideSawBladeMat);
      blade.position.set(sx * bladeOffsetX, 0.56, 0);
      sideSawGroup.add(blade);
      sideSawBlades.push(blade);
    }
    bodyGroup.add(sideSawGroup);

    // Optional automated twin-barrel roof turret on Truk's cab
    let auxTurretPivot: THREE.Group | null = null;
    let auxMuzzleFlash: THREE.Mesh | null = null;
    if (config.hasAuxRoofTurret) {
      auxTurretPivot = new THREE.Group();
      auxTurretPivot.position.set(0, config.roofMountPos.y, config.roofMountPos.z);

      const baseGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.22, 10);
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.72,
        roughness: 0.35,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      auxTurretPivot.add(baseMesh);

      const housingGeo = new THREE.BoxGeometry(0.48, 0.26, 0.56);
      const housingMesh = new THREE.Mesh(housingGeo, baseMat);
      housingMesh.position.set(0, 0.18, 0);
      auxTurretPivot.add(housingMesh);

      const barrelGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.05, 8);
      barrelGeo.rotateX(Math.PI / 2);
      const barrelMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.85,
        roughness: 0.25,
      });
      for (const bx of [-0.14, 0.14]) {
        const barrel = new THREE.Mesh(barrelGeo, barrelMat);
        barrel.position.set(bx, 0.18, -0.62);
        auxTurretPivot.add(barrel);
      }

      const auxFlashGeo = new THREE.OctahedronGeometry(0.24, 0);
      const auxFlashMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 1.8, 0.45),
        toneMapped: false,
      });
      auxMuzzleFlash = new THREE.Mesh(auxFlashGeo, auxFlashMat);
      auxMuzzleFlash.position.set(0, 0.18, -1.2);
      auxMuzzleFlash.visible = false;
      auxTurretPivot.add(auxMuzzleFlash);

      bodyGroup.add(auxTurretPivot);
      this.disposables.push(baseGeo, baseMat, housingGeo, barrelGeo, barrelMat, auxFlashGeo, auxFlashMat);
    }

    const teslaGroup = new THREE.Group();
    teslaGroup.visible = false;
    const teslaGlowMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.1,
      vertexColors: false,
    });
    const teslaFallbackGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const teslaFallbackMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.08, 0.85, 1.45),
      toneMapped: false,
    });
    const teslaFallback = new THREE.Mesh(teslaFallbackGeo, teslaFallbackMat);
    teslaFallback.position.set(0, config.roofMountPos.y + 0.3, config.roofMountPos.z);
    const teslaLight = new THREE.PointLight(0x06b6d4, 0, 7.5, 1.6);
    teslaLight.position.set(0, config.roofMountPos.y + 0.6, config.roofMountPos.z);
    teslaGroup.add(teslaFallback);
    // Keep teslaLight permanently attached to bodyGroup (intensity 0 when inactive)
    // so toggling teslaGroup.visible never changes NUM_POINT_LIGHTS and recompiles scene shaders
    bodyGroup.add(teslaLight);
    bodyGroup.add(teslaGroup);

    // Subtle ground ring shown only when multiple vehicles share the session (mabar spike)
    const ringInner = Math.max(vehicle.width, vehicle.length) * 0.49;
    const playerRingGeo = new THREE.RingGeometry(ringInner, ringInner + 0.28, 32);
    playerRingGeo.rotateX(-Math.PI / 2);
    const playerRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const playerRing = new THREE.Mesh(playerRingGeo, playerRingMat);
    playerRing.position.y = 0.06;
    playerRing.visible = false;
    root.add(playerRing);

    const lampDroneObj = new THREE.Group();
    lampDroneObj.visible = false;
    this.scene.add(lampDroneObj);

    const shieldGeo = new THREE.SphereGeometry(Math.max(vehicle.width, vehicle.length) * 0.56, 20, 14);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      wireframe: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const shieldDome = new THREE.Mesh(shieldGeo, shieldMat);
    shieldDome.position.y = vehicle.height * 0.55;
    shieldDome.visible = false;
    bodyGroup.add(shieldDome);
    this.disposables.push(shieldGeo, shieldMat);

    const torchRingGeo = new THREE.RingGeometry(0.94, 1.0, 48);
    torchRingGeo.rotateX(-Math.PI / 2);
    const torchRingMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const torchRing = new THREE.Mesh(torchRingGeo, torchRingMat);
    torchRing.position.y = 0.08;
    torchRing.visible = false;
    this.scene.add(torchRing);

    const torchFlameMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xff2200,
      emissiveIntensity: 1.45,
      roughness: 0.35,
      vertexColors: false,
    });

    const outerFlameGeo = new THREE.ConeGeometry(0.24, 0.88, 7);
    const innerFlameGeo = new THREE.ConeGeometry(0.13, 0.54, 6);
    const torchOuterFlameMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const torchInnerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    const torchLight = new THREE.PointLight(0xff3b00, 0, 11, 1.5);
    torchLight.position.set(0, 1.35, 0);
    root.add(torchLight);

    const torchVisuals: THREE.Group[] = [];
    const torchFlameCones: THREE.Mesh[] = [];
    for (let t = 0; t < MAX_ORBIT_TORCHES; t += 1) {
      const holder = new THREE.Group();
      holder.visible = false;

      const outerFlame = new THREE.Mesh(outerFlameGeo, torchOuterFlameMat);
      outerFlame.position.set(0, 0.72, 0);
      const innerFlame = new THREE.Mesh(innerFlameGeo, torchInnerFlameMat);
      innerFlame.position.set(0, 0.62, 0);

      holder.add(outerFlame);
      holder.add(innerFlame);
      this.scene.add(holder);
      torchVisuals.push(holder);
      torchFlameCones.push(outerFlame, innerFlame);
    }

    this.disposables.push(
      bodyGeometry,
      bodyMaterial,
      flashGeo,
      flashMat,
      beamGeo,
      beamMat,
      flameGeometry,
      flameMaterial,
      shadowGeometry,
      shadowMaterial,
      armGeo,
      armMat,
      sawBladeGeo,
      sideSawBladeMat,
      teslaGlowMat,
      teslaFallbackGeo,
      teslaFallbackMat,
      playerRingGeo,
      playerRingMat,
      torchRingGeo,
      torchRingMat,
      torchFlameMat,
      outerFlameGeo,
      innerFlameGeo,
      torchOuterFlameMat,
      torchInnerFlameMat,
    );

    const visual: VehicleVisual = {
      typeId: vehicle.typeId,
      root,
      bodyGroup,
      placeholderGroup,
      modelGroup: null,
      turretPivot: turretGroup,
      muzzleFlash,
      auxTurretPivot,
      auxMuzzleFlash,
      boostFlames: [flameLeft, flameRight],
      frontWheelPivots: [],
      wheelMeshes: [],
      wheelSpin: 0,
      sideSawGroup,
      sideSawBlades,
      sideSawBladeMat,
      teslaGroup,
      teslaCoilObj: null,
      teslaGlowMat,
      teslaFallbackMat,
      teslaLight,
      teslaModelAttached: false,
      playerRing,
      playerRingMat,
      torchRing,
      torchRingMat,
      torchVisuals,
      torchFlameMat,
      torchOuterFlameMat,
      torchInnerFlameMat,
      torchFlameCones,
      torchLight,
      torchModelsAttached: false,
      shadow,
      lastSawLevel: 0,
      lastTorchLevel: 0,
      lastTeslaLevel: 0,
      primaryWeaponId: vehicle.weaponId,
      primaryWeaponObj: null,
      autoMountObjs: new Map<string, THREE.Object3D>(),
      lampDroneObj,
      shieldDome,
    };

    if (this.vehicleTemplates.has(vehicle.typeId)) {
      this.attachVehicleModel(visual);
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
      } else if (ev.kind === 'heal') {
        this.particles.emitHeal(
          ev.x,
          ev.y + getTerrainHeight(ev.x, ev.z, this.lastHealSeed),
          ev.z,
        );
      } else if (ev.kind === 'tree_break') {
        this.particles.emitTreeBreak(
          ev.x,
          ev.y + getTerrainHeight(ev.x, ev.z, this.lastHealSeed),
          ev.z,
          ev.scale,
        );
      } else if (ev.kind === 'lightning') {
        this.particles.emitLightningSparks(
          ev.x,
          ev.y + getTerrainHeight(ev.x, ev.z, this.lastHealSeed),
          ev.z,
          Math.round(ev.scale),
        );
      } else if (ev.kind === 'explosion') {
        this.particles.emitExplosion(
          ev.x,
          ev.y + getTerrainHeight(ev.x, ev.z, this.lastHealSeed),
          ev.z,
          ev.scale,
        );
      } else if (ev.kind === 'shockwave' || ev.kind === 'revive') {
        this.particles.emitShockwaveBurst(
          ev.x,
          ev.y + getTerrainHeight(ev.x, ev.z, this.lastHealSeed),
          ev.z,
          ev.kind === 'revive',
        );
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

    // Reset last VFX cursor & transient visuals when run resets (elapsedTime drops)
    if (state.elapsedTime < this.lastRenderedElapsed) {
      this.particles.clear();
      this.tireTracks.clear();
      this.weaponVfx.clearDecals();
      this.cameraInitialized = false;
      this.lastVfxSeq = state.vfxSeq;
      this.boostDustTimer = 0;
      for (const visual of this.vehicleVisuals.values()) {
        visual.lastSawLevel = 0;
        visual.lastTorchLevel = 0;
        visual.lastTeslaLevel = 0;
      }
    } else if (state.vfxSeq < this.lastVfxSeq) {
      this.lastVfxSeq = 0;
    }
    this.lastRenderedElapsed = state.elapsedTime;
    this.lastHealSeed = state.chunkMap.seed;
    this.consumeVfxEvents(state);
    const seed = state.chunkMap.seed;

    // Update shared vertex wind & SSS scale uniforms in O(1)
    updateStylizedFxUniforms(
      this.flamePulseTime,
      this.qualityPreset !== 'rendah',
      this.qualityPreset === 'tinggi' ? 1.0 : this.qualityPreset === 'sedang' ? 0.45 : 0.0,
    );

    // Progressive thickening fog over time (dramatic in Sulit / Hard mode!)
    let fogProgress = 0;
    let targetFogDensity = 0.016;
    if (state.phase !== 'menu') {
      const diff = DIFFICULTIES[state.difficulty];
      const span = Math.max(1, diff.fogRampEndSec - diff.fogRampStartSec);
      const raw = Math.max(
        0,
        Math.min(1, (state.elapsedTime - diff.fogRampStartSec) / span),
      );
      fogProgress = raw * raw * (3 - 2 * raw);
      targetFogDensity =
        diff.fogBaseDensity +
        (diff.fogMaxDensity - diff.fogBaseDensity) * fogProgress;
    }
    const fogBlend = dt > 0 ? Math.min(1, dt * 1.8) : 1;
    this.sceneFog.density += (targetFogDensity - this.sceneFog.density) * fogBlend;
    const targetMist =
      state.difficulty === 'sulit' ? this.hardMistBgColor : this.mistBgColor;
    this.activeBgColor.copy(this.baseBgColor).lerp(targetMist, fogProgress);
    this.sceneFog.color.copy(this.activeBgColor);
    const isHard = state.difficulty === 'sulit';
    this.moonLight.intensity = 1.3 - fogProgress * (isHard ? 0.45 : 0.22);
    this.hemiLight.intensity = 0.92 - fogProgress * (isHard ? 0.3 : 0.14);

    // Animate flowing forest puddle-mirror river ripples
    if (dt > 0) {
      this.waterNormalTex.offset.y -= dt * 0.18;
      this.waterNormalTex.offset.x += dt * 0.04;
    }

    for (let i = 0; i < state.vehicles.length; i += 1) {
      const vehicle = state.vehicles[i];
      const config = VEHICLES[vehicle.typeId];
      this.activeVehicleIds.add(vehicle.id);

      let visual = this.vehicleVisuals.get(vehicle.id);
      if (visual && visual.typeId !== vehicle.typeId) {
        this.scene.remove(visual.root);
        this.scene.remove(visual.torchRing);
        this.scene.remove(visual.lampDroneObj);
        for (let t = 0; t < visual.torchVisuals.length; t += 1) {
          this.scene.remove(visual.torchVisuals[t]);
        }
        this.vehicleVisuals.delete(vehicle.id);
        visual = undefined;
      }
      if (!visual) {
        visual = this.createVehicleVisual(vehicle);
        this.vehicleVisuals.set(vehicle.id, visual);
        this.scene.add(visual.root);
      }
      if (visual.primaryWeaponId !== vehicle.weaponId) {
        visual.primaryWeaponId = vehicle.weaponId;
        this.attachPrimaryWeaponOverlay(visual);
      }
      // Show/hide owned weapon & bumper meshes on the vehicle body
      for (const [k, obj] of visual.autoMountObjs) {
        if (k === 'spike_bumper') {
          obj.visible = !vehicle.destroyed && vehicle.passiveLevels.spike_bumper > 0;
        } else {
          const lvl = vehicle.autoWeaponLevels[k as keyof VehicleState['autoWeaponLevels']] ?? 0;
          obj.visible = !vehicle.destroyed && lvl > 0;
        }
      }
      visual.shieldDome.visible =
        !vehicle.destroyed &&
        ((vehicle.passiveLevels.energy_shield > 0 && vehicle.shieldReady) ||
          vehicle.disconnected);
      if (visual.shieldDome.visible) {
        visual.shieldDome.rotation.y += dt * 0.6;
      }
      const droneLvl = vehicle.autoWeaponLevels.lamp_drone;
      visual.lampDroneObj.visible = !vehicle.destroyed && droneLvl > 0;
      if (visual.lampDroneObj.visible) {
        const dgy = Math.max(getTerrainHeight(vehicle.lampDronePos.x, vehicle.lampDronePos.z, seed), TERRAIN_WATER_LEVEL);
        visual.lampDroneObj.position.set(vehicle.lampDronePos.x, dgy + 2.35, vehicle.lampDronePos.z);
        visual.lampDroneObj.rotation.y = -vehicle.lampDroneAngle;
      }

      sampleTerrain(vehicle.position.x, vehicle.position.z, seed, this.terrainTmp);
      const vehGroundY = this.terrainTmp.height;
      const inWater = vehicle.inRiver || (TERRAIN_WATER_LEVEL - vehGroundY) > 0.14;
      const vehRideY = Math.max(vehGroundY, TERRAIN_WATER_LEVEL - 0.34);
      visual.root.position.set(vehicle.position.x, vehRideY, vehicle.position.z);
      visual.root.rotation.y = vehicle.heading;
      visual.shadow.visible = !inWater;
      visual.shadow.position.y = Math.max(vehGroundY, TERRAIN_WATER_LEVEL) - vehRideY + 0.03;

      if (state.vehicles.length > 1) {
        const isLocal = this.focusVehicleId
          ? vehicle.id === this.focusVehicleId
          : i === 0;
        const ringPalette = [0x22c55e, 0xf59e0b, 0xe879f9];
        visual.playerRing.visible = true;
        visual.playerRing.position.y =
          Math.max(vehGroundY, TERRAIN_WATER_LEVEL) - vehRideY + 0.06;
        if (vehicle.destroyed) {
          const baseOuter = Math.max(vehicle.width, vehicle.length) * 0.49 + 0.28;
          const reviveScale = COOP_CONFIG.reviveRadius / baseOuter;
          const pulse = 0.96 + Math.sin(this.flamePulseTime * (vehicle.beingRevived ? 12 : 5)) * 0.04;
          visual.playerRing.scale.setScalar(reviveScale * pulse);
          visual.playerRingMat.color.setHex(
            vehicle.beingRevived ? 0x34d399 : 0xef4444,
          );
          visual.playerRingMat.opacity = vehicle.beingRevived
            ? 0.55 + vehicle.reviveProgress * 0.4
            : 0.72;
          if (dt > 0 && Math.random() < dt * 8) {
            this.particles.emitBoostDust(
              vehicle.position.x + (Math.random() - 0.5) * 1.2,
              vehRideY + 1.0,
              vehicle.position.z + (Math.random() - 0.5) * 1.2,
            );
          }
        } else {
          visual.playerRing.scale.setScalar(1);
          visual.playerRingMat.color.setHex(
            vehicle.disconnected
              ? 0xfbbf24
              : isLocal
                ? 0x38bdf8
                : ringPalette[i % ringPalette.length],
          );
          visual.playerRingMat.opacity = vehicle.disconnected ? 0.88 : 0.72;
        }
      } else {
        visual.playerRing.visible = false;
      }

      const fwdX = -Math.sin(vehicle.heading);
      const fwdZ = -Math.cos(vehicle.heading);
      const rightX = Math.cos(vehicle.heading);
      const rightZ = -Math.sin(vehicle.heading);

      // Conform vehicle chassis pitch/roll smoothly to hills & slopes + dynamic body lean
      const slopeFwd = this.terrainTmp.slopeX * fwdX + this.terrainTmp.slopeZ * fwdZ;
      const slopeRight = this.terrainTmp.slopeX * rightX + this.terrainTmp.slopeZ * rightZ;
      const speedRatio = Math.min(vehicle.speed / config.maxSpeed, 1);
      const targetPitch = Math.atan(slopeFwd) + (vehicle.isBoosting ? 0.045 : 0);
      const targetRoll = vehicle.destroyed
        ? 0.2
        : -Math.atan(slopeRight) + vehicle.steerAngle * speedRatio * 0.16;
      const leanBlend = dt > 0 ? Math.min(1, dt * 10) : 1;
      visual.bodyGroup.rotation.x += (targetPitch - visual.bodyGroup.rotation.x) * leanBlend;
      visual.bodyGroup.rotation.z += (targetRoll - visual.bodyGroup.rotation.z) * leanBlend;

      visual.turretPivot.rotation.y = vehicle.aimAngle - vehicle.heading;
      visual.muzzleFlash.visible = vehicle.muzzleFlashTimer > 0;
      if (visual.muzzleFlash.visible) {
        const s = 0.8 + ((this.flamePulseTime * 40) % 0.55);
        visual.muzzleFlash.scale.setScalar(s);
      }

      if (visual.auxTurretPivot && visual.auxMuzzleFlash) {
        visual.auxTurretPivot.rotation.y = vehicle.auxTurretAngle - vehicle.heading;
        visual.auxMuzzleFlash.visible = vehicle.auxTurretFlashTimer > 0;
        if (visual.auxMuzzleFlash.visible) {
          const s = 0.82 + ((this.flamePulseTime * 48) % 0.5);
          visual.auxMuzzleFlash.scale.setScalar(s);
        }
      }

      const fwdSpeed = vehicle.velocity.x * fwdX + vehicle.velocity.z * fwdZ;
      visual.wheelSpin -= (fwdSpeed / config.wheelRadius) * dt;
      for (let w = 0; w < visual.wheelMeshes.length; w += 1) {
        visual.wheelMeshes[w].visible = !inWater;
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
          this.particles.emitBoostDust(bx, vehRideY + 0.35, bz);
        }
      }

      // Granular sand / dust simulation kicked up by both rear wheels when moving fast, drifting, or boosting
      if (
        dt > 0 &&
        !vehicle.destroyed &&
        !inWater &&
        (vehicle.speed > 5.0 || vehicle.isBoosting || Math.abs(vehicle.steerAngle) > 0.32)
      ) {
        this.sandEmitTimer -= dt;
        if (this.sandEmitTimer <= 0) {
          this.sandEmitTimer = vehicle.isBoosting ? 0.022 : 0.032;
          const intensity =
            (vehicle.speed / config.maxSpeed) *
            (vehicle.isBoosting ? 1.65 : Math.abs(vehicle.steerAngle) > 0.35 ? 1.35 : 0.9);
          const rearX = vehicle.position.x - fwdX * (vehicle.length * 0.34);
          const rearZ = vehicle.position.z - fwdZ * (vehicle.length * 0.34);
          const halfTrack = vehicle.width * 0.42;
          const isRoad = this.terrainTmp.roadFactor > 0.25;
          this.particles.emitWheelSand(
            rearX - rightX * halfTrack,
            vehGroundY,
            rearZ - rightZ * halfTrack,
            vehicle.velocity.x,
            vehicle.velocity.z,
            intensity,
            isRoad,
          );
          this.particles.emitWheelSand(
            rearX + rightX * halfTrack,
            vehGroundY,
            rearZ + rightZ * halfTrack,
            vehicle.velocity.x,
            vehicle.velocity.z,
            intensity,
            isRoad,
          );
        }
      }

      // Splash droplets when speeding through river, mud, or hard cornering
      if (dt > 0 && vehicle.speed > 4.5 && (vehicle.inRiver || vehicle.inMud)) {
        this.terrainSplashTimer -= dt;
        if (this.terrainSplashTimer <= 0) {
          this.terrainSplashTimer = vehicle.inRiver ? 0.05 : 0.07;
          const sideOff = (Math.random() < 0.5 ? -1 : 1) * 0.95;
          const sx = vehicle.position.x + rightX * sideOff - fwdX * 0.8;
          const sz = vehicle.position.z + rightZ * sideOff - fwdZ * 0.8;
          if (vehicle.inRiver) {
            this.particles.emitWaterSplash(sx, TERRAIN_WATER_LEVEL, sz);
          } else {
            this.particles.emitMudSplash(sx, vehGroundY, sz);
          }
        }
      }

      const sawLvl = vehicle.autoWeaponLevels.side_saw;
      const sawActive = !vehicle.destroyed && sawLvl > 0;
      visual.sideSawGroup.visible = sawActive;
      if (sawActive) {
        if (sawLvl !== visual.lastSawLevel) {
          visual.lastSawLevel = sawLvl;
          const sawScale = 0.92 + Math.min(sawLvl - 1, 7) * 0.085;
          for (let s = 0; s < visual.sideSawBlades.length; s += 1) {
            visual.sideSawBlades[s].scale.setScalar(sawScale);
          }
          if (sawLvl === 1) {
            visual.sideSawBladeMat.color.setHex(0xcbd5e1);
            visual.sideSawBladeMat.emissive.setHex(0x000000);
            visual.sideSawBladeMat.emissiveIntensity = 0;
          } else if (sawLvl <= 3) {
            visual.sideSawBladeMat.color.setHex(0xfde68a);
            visual.sideSawBladeMat.emissive.setHex(0xf97316);
            visual.sideSawBladeMat.emissiveIntensity = 0.35 + (sawLvl - 2) * 0.25;
          } else if (sawLvl <= 5) {
            visual.sideSawBladeMat.color.setHex(0xffedd5);
            visual.sideSawBladeMat.emissive.setHex(0xef4444);
            visual.sideSawBladeMat.emissiveIntensity = 0.8 + (sawLvl - 4) * 0.35;
          } else {
            visual.sideSawBladeMat.color.setHex(0xfff7ed);
            visual.sideSawBladeMat.emissive.setHex(0xff6b00);
            visual.sideSawBladeMat.emissiveIntensity = 1.45 + (sawLvl - 6) * 0.22;
          }
        }
        const spinSpeed = 18 + sawLvl * 4.5;
        visual.sideSawBlades[0].rotation.y += dt * spinSpeed;
        visual.sideSawBlades[1].rotation.y -= dt * spinSpeed;
      }

      const teslaLvl = vehicle.autoWeaponLevels.tesla_coil;
      const teslaActive = !vehicle.destroyed && teslaLvl > 0;
      visual.teslaGroup.visible = teslaActive;
      if (teslaLvl !== visual.lastTeslaLevel) {
        visual.lastTeslaLevel = teslaLvl;
        if (teslaLvl <= 2) {
          visual.teslaGlowMat.color.setHex(0x0284c7);
          visual.teslaGlowMat.emissive.setHex(0x06b6d4);
          visual.teslaGlowMat.emissiveIntensity = 1.45;
          visual.teslaFallbackMat.color.setRGB(0.08, 0.85, 1.45);
          visual.teslaLight.color.setHex(0x06b6d4);
        } else if (teslaLvl <= 4) {
          visual.teslaGlowMat.color.setHex(0x7c3aed);
          visual.teslaGlowMat.emissive.setHex(0xa855f7);
          visual.teslaGlowMat.emissiveIntensity = 1.65;
          visual.teslaFallbackMat.color.setRGB(0.85, 0.3, 1.55);
          visual.teslaLight.color.setHex(0xa855f7);
        } else if (teslaLvl <= 5) {
          visual.teslaGlowMat.color.setHex(0xd97706);
          visual.teslaGlowMat.emissive.setHex(0xf59e0b);
          visual.teslaGlowMat.emissiveIntensity = 1.8;
          visual.teslaFallbackMat.color.setRGB(1.55, 1.05, 0.15);
          visual.teslaLight.color.setHex(0xf59e0b);
        } else {
          visual.teslaGlowMat.color.setHex(0xfbbf24);
          visual.teslaGlowMat.emissive.setHex(0xfde047);
          visual.teslaGlowMat.emissiveIntensity = 2.05;
          visual.teslaFallbackMat.color.setRGB(1.85, 1.45, 0.32);
          visual.teslaLight.color.setHex(0xfde047);
        }
      }
      if (teslaActive) {
        const baseIntensity =
          teslaLvl >= 6 ? 2.05 : teslaLvl >= 5 ? 1.8 : teslaLvl >= 3 ? 1.65 : 1.45;
        visual.teslaGlowMat.emissiveIntensity =
          baseIntensity + Math.sin(this.flamePulseTime * 24 + i) * 0.22;
        visual.teslaLight.intensity =
          (teslaLvl >= 6 ? 3.4 : 2.6) + Math.sin(this.flamePulseTime * 28 + i) * 0.8;
        if (visual.teslaCoilObj) {
          visual.teslaCoilObj.scale.setScalar(1.0 + Math.min(teslaLvl, 8) * 0.065);
        }
        if (dt > 0) {
          this.coilSparkTimer -= dt;
          if (this.coilSparkTimer <= 0) {
            this.coilSparkTimer = teslaLvl >= 6 ? 0.06 : teslaLvl >= 5 ? 0.08 : 0.14;
            const coilWorldX = vehicle.position.x - fwdX * config.roofMountPos.z;
            const coilWorldZ = vehicle.position.z - fwdZ * config.roofMountPos.z;
            this.particles.emitCoilCrackle(
              coilWorldX,
              vehRideY + config.roofMountPos.y + 0.5,
              coilWorldZ,
              teslaLvl,
            );
          }
        }
      } else {
        visual.teslaLight.intensity = 0;
      }

      const torchLvl = vehicle.autoWeaponLevels.orbit_torch;
      const torchActive = !vehicle.destroyed && torchLvl > 0;
      if (torchLvl !== visual.lastTorchLevel) {
        visual.lastTorchLevel = torchLvl;
        // Vivid fiery crimson-red -> scarlet-orange -> blazing red-gold evolution (never white/cyan!)
        if (torchLvl <= 2) {
          visual.torchRingMat.color.setHex(0xdc2626);
          visual.torchFlameMat.color.setHex(0xdc2626);
          visual.torchFlameMat.emissive.setHex(0xff1e00);
          visual.torchFlameMat.emissiveIntensity = 1.45;
          visual.torchOuterFlameMat.color.setHex(0xdc2626);
          visual.torchInnerFlameMat.color.setHex(0xf97316);
          visual.torchLight.color.setHex(0xff3300);
        } else if (torchLvl <= 4) {
          visual.torchRingMat.color.setHex(0xea580c);
          visual.torchFlameMat.color.setHex(0xef4444);
          visual.torchFlameMat.emissive.setHex(0xff3b00);
          visual.torchFlameMat.emissiveIntensity = 1.65;
          visual.torchOuterFlameMat.color.setHex(0xef4444);
          visual.torchInnerFlameMat.color.setHex(0xfb923c);
          visual.torchLight.color.setHex(0xff4500);
        } else {
          visual.torchRingMat.color.setHex(0xff2a00);
          visual.torchFlameMat.color.setHex(0xff2200);
          visual.torchFlameMat.emissive.setHex(0xff4d00);
          visual.torchFlameMat.emissiveIntensity = 1.9;
          visual.torchOuterFlameMat.color.setHex(0xff2200);
          visual.torchInnerFlameMat.color.setHex(0xfbbf24);
          visual.torchLight.color.setHex(0xff5500);
        }
      }

      visual.torchLight.intensity = torchActive
        ? 5.5 + Math.sin(this.flamePulseTime * 19 + i) * 1.4 + Math.cos(this.flamePulseTime * 31) * 0.6
        : 0;

      visual.torchRing.visible = torchActive && torchLvl >= 3;
      if (visual.torchRing.visible) {
        const torchIdx = Math.max(0, Math.min(torchLvl - 1, MAX_WEAPON_LEVEL - 1));
        const ringR =
          AUTO_WEAPON_STATS.orbit_torch.orbitRadius[torchIdx] *
          (vehicle.evolutions.cincin_api ? 1.16 : 1);
        visual.torchRing.position.set(
          vehicle.position.x,
          Math.max(vehGroundY, TERRAIN_WATER_LEVEL) + 0.12,
          vehicle.position.z,
        );
        visual.torchRing.scale.setScalar(ringR);
        visual.torchRingMat.opacity =
          torchLvl >= 6 || vehicle.evolutions.cincin_api ? 0.68 : torchLvl >= 5 ? 0.55 : 0.3;
      }

      if (dt > 0) {
        this.emberTimer -= dt;
      }
      const emitEmbers = torchActive && this.emberTimer <= 0;
      if (emitEmbers) {
        this.emberTimer = 0.065;
      }

      for (let t = 0; t < visual.torchVisuals.length; t += 1) {
        const holder = visual.torchVisuals[t];
        const pos = vehicle.orbitTorches[t];
        if (!vehicle.destroyed && pos && pos.active) {
          const tgy = Math.max(getTerrainHeight(pos.x, pos.z, seed), TERRAIN_WATER_LEVEL);
          holder.visible = true;
          holder.position.set(pos.x, tgy + 0.35, pos.z);
          holder.rotation.y = this.flamePulseTime * 7 + t;
          holder.scale.setScalar(0.95 + torchLvl * 0.1);

          // Flicker & trail-tilt the 2-layer red-orange flame tongues
          const outerCone = visual.torchFlameCones[t * 2];
          const innerCone = visual.torchFlameCones[t * 2 + 1];
          const flick = 0.84 + Math.sin(this.flamePulseTime * 28 + t * 2.3) * 0.24;
          if (outerCone) {
            outerCone.scale.set(0.95 + (flick - 0.84) * 0.4, flick * 1.12, 0.95 + (flick - 0.84) * 0.4);
            outerCone.rotation.z = Math.sin(this.flamePulseTime * 17 + t) * 0.14;
          }
          if (innerCone) {
            const innerFlick = 0.8 + Math.cos(this.flamePulseTime * 34 + t * 1.7) * 0.26;
            innerCone.scale.set(1, innerFlick * 1.08, 1);
            innerCone.rotation.z = -Math.sin(this.flamePulseTime * 21 + t) * 0.1;
          }

          if (emitEmbers) {
            if (torchLvl >= 5) {
              this.particles.emitEmber(pos.x, tgy + 0.95, pos.z, 2.3, 0.55, 0.12, 0.16);
            } else if (torchLvl >= 3) {
              this.particles.emitEmber(pos.x, tgy + 0.9, pos.z, 2.2, 0.38, 0.08, 0.15);
            } else {
              this.particles.emitEmber(pos.x, tgy + 0.85, pos.z, 2.0, 0.22, 0.05, 0.14);
            }
          }
        } else {
          holder.visible = false;
        }
      }
    }

    for (const [id, visual] of this.vehicleVisuals) {
      if (!this.activeVehicleIds.has(id)) {
        this.scene.remove(visual.root);
        this.scene.remove(visual.torchRing);
        this.scene.remove(visual.lampDroneObj);
        for (let t = 0; t < visual.torchVisuals.length; t += 1) {
          this.scene.remove(visual.torchVisuals[t]);
        }
        this.vehicleVisuals.delete(id);
      }
    }

    this.weaponVfx.update(state, dt, this.flamePulseTime, seed, this.particles);

    const elapsed = state.elapsedTime;
    let eProjWrite = 0;
    const eProj = state.enemyProjectiles;
    for (let i = 0; i < eProj.length; i += 1) {
      const p = eProj[i];
      if (!p.active) continue;
      const pgy = Math.max(getTerrainHeight(p.position.x, p.position.z, seed), TERRAIN_WATER_LEVEL);
      this.orbDummy.position.set(p.position.x, pgy + 1.05, p.position.z);
      this.orbDummy.rotation.set(elapsed * 5 + i, elapsed * 4, 0);
      this.orbDummy.scale.setScalar(p.radius * (p.isBossShot ? 1.1 : 0.92));
      this.orbDummy.updateMatrix();
      this.enemyProjectileInstances.setMatrixAt(eProjWrite, this.orbDummy.matrix);
      eProjWrite += 1;
    }
    this.enemyProjectileInstances.count = eProjWrite;
    this.enemyProjectileInstances.instanceMatrix.needsUpdate = true;

    // Reset monster group write counters
    for (const group of this.monsterGroups.values()) {
      group.writeCount = 0;
    }
    this.fallbackWriteCount = 0;
    let shadowWriteIdx = 0;
    let eliteWriteIdx = 0;

    const enemies = state.enemies;
    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i];
      if (!enemy.active) continue;

      const cfg = MONSTERS[enemy.typeId];
      const isElite = enemy.eliteTrait !== 'none';
      const eliteMul = isElite ? ELITE_CONFIG.visualScaleMul : 1;
      let yOffset = 0;
      let sx = cfg.visualScale * eliteMul;
      let sy = cfg.visualScale * eliteMul;
      let sz = cfg.visualScale * eliteMul;
      let wobble = 0;

      if (cfg.behavior === 'hop') {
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
      } else if (cfg.behavior === 'crawl') {
        yOffset = 0.02;
        wobble = Math.sin(elapsed * 9.5 + enemy.animPhase) * 0.14;
      } else if (cfg.behavior === 'charge') {
        if (enemy.chargeWindup > 0) {
          sy *= 0.82;
          sx *= 1.14;
          sz *= 1.14;
          wobble = Math.sin(elapsed * 42 + i) * 0.08;
        } else if (enemy.chargeActiveTimer > 0) {
          yOffset = Math.abs(Math.sin(elapsed * 20 + i)) * 0.16;
          sx *= 0.94;
          sz *= 1.12;
        } else {
          wobble = Math.sin(elapsed * 9 + enemy.animPhase) * 0.06;
        }
      } else if (cfg.behavior === 'exploder') {
        const pulse = 1 + Math.sin(elapsed * 12 + enemy.animPhase) * 0.12;
        yOffset = 0.65 + Math.sin(elapsed * 5 + enemy.animPhase) * 0.2;
        sx *= pulse;
        sy *= pulse;
        sz *= pulse;
      } else if (
        cfg.behavior === 'fly' ||
        cfg.behavior === 'orb_thief' ||
        cfg.behavior === 'summoner' ||
        cfg.behavior === 'healer' ||
        cfg.behavior === 'ranged' ||
        cfg.behavior === 'boss_shriek' ||
        cfg.behavior === 'boss_meteor'
      ) {
        const baseFloat = cfg.behavior === 'fly' || cfg.behavior === 'orb_thief' ? 1.05 : cfg.isBoss ? 0.55 : 0.3;
        yOffset = baseFloat + Math.sin(elapsed * 3.6 + enemy.animPhase) * 0.2;
        wobble = Math.sin(elapsed * 2.4 + enemy.animPhase) * 0.07;
      } else if (cfg.behavior === 'mud_ambush' || cfg.behavior === 'boss_coil') {
        wobble = Math.sin(elapsed * (cfg.isBoss ? 6.5 : 10.5) + enemy.animPhase) * 0.11;
        yOffset = cfg.isBoss ? 0.08 : 0.04;
      } else if (cfg.behavior === 'boss_slam' || cfg.behavior === 'boss_buto_ijo') {
        if (enemy.slamWindup > 0) {
          const t = 1 - enemy.slamWindup / (cfg.slamTelegraphDuration ?? 1.1);
          sy *= 1 - t * 0.2;
          sx *= 1 + t * 0.14;
          sz *= 1 + t * 0.14;
        } else {
          const stride = elapsed * (enemy.enraged ? 8.5 : 5.8) + enemy.animPhase;
          yOffset = Math.abs(Math.sin(stride)) * (cfg.behavior === 'boss_buto_ijo' ? 0.22 : 0.14);
          wobble = Math.sin(stride) * 0.06;
        }
      } else {
        const wave = elapsed * (cfg.mass >= 4 ? 7.5 : 11) + enemy.animPhase;
        yOffset = Math.abs(Math.sin(wave)) * (cfg.mass >= 4 ? 0.08 : 0.12);
        wobble = Math.sin(wave) * (cfg.mass >= 4 ? 0.05 : 0.08);
      }

      if (enemy.hitFlashTimer > 0) {
        sy *= 0.88;
        sx *= 1.12;
        sz *= 1.12;
      }

      const egy = Math.max(getTerrainHeight(enemy.position.x, enemy.position.z, seed), TERRAIN_WATER_LEVEL - 0.14);
      this.enemyDummy.position.set(enemy.position.x, egy + yOffset, enemy.position.z);
      this.enemyDummy.rotation.set(0, enemy.heading, wobble);
      this.enemyDummy.scale.set(sx, sy, sz);
      this.enemyDummy.updateMatrix();

      let tint = this.enemyNormalColor;
      if (enemy.hitFlashTimer > 0) {
        tint = this.enemyHitColor;
      } else if (enemy.isShadowClone) {
        tint = this.cloneTintColor;
      } else if (isElite) {
        this.enemyTintTmp
          .setHex(ELITE_CONFIG.traitColors[enemy.eliteTrait])
          .lerp(this.enemyNormalColor, 0.35)
          .multiplyScalar(1.22);
        tint = this.enemyTintTmp;
      }

      const group = this.monsterGroups.get(enemy.typeId);
      if (group && group.writeCount < group.capacity) {
        const idx = group.writeCount;
        group.body.setMatrixAt(idx, this.enemyDummy.matrix);
        group.body.setColorAt(idx, tint);
        if (group.glow) {
          group.glow.setMatrixAt(idx, this.enemyDummy.matrix);
        }
        group.writeCount += 1;
      } else if (this.fallbackWriteCount < ENEMY_POOL_SIZE) {
        this.enemyFallbackInstances.setMatrixAt(
          this.fallbackWriteCount,
          this.enemyDummy.matrix,
        );
        this.enemyFallbackInstances.setColorAt(this.fallbackWriteCount, tint);
        this.fallbackWriteCount += 1;
      }

      if (isElite && eliteWriteIdx < 48) {
        const ringPulse =
          enemy.eliteShield > 0
            ? 1.15 + Math.sin(elapsed * 10 + i) * 0.12
            : 1.0 + Math.sin(elapsed * 6 + i) * 0.08;
        const rr = enemy.radius * 1.32 * ringPulse;
        this.shadowDummy.position.set(
          enemy.position.x,
          Math.max(egy, TERRAIN_WATER_LEVEL) + 0.07,
          enemy.position.z,
        );
        this.shadowDummy.rotation.set(0, elapsed * 1.8 + i, 0);
        this.shadowDummy.scale.set(rr, 1, rr);
        this.shadowDummy.updateMatrix();
        this.eliteRingInstances.setMatrixAt(eliteWriteIdx, this.shadowDummy.matrix);
        this.enemyTintTmp
          .setHex(ELITE_CONFIG.traitColors[enemy.eliteTrait])
          .multiplyScalar(enemy.eliteShield > 0 ? 1.85 : 1.35);
        this.eliteRingInstances.setColorAt(eliteWriteIdx, this.enemyTintTmp);
        eliteWriteIdx += 1;
      }

      const shadowScale = cfg.shadowRadius * eliteMul * (1 - Math.min(yOffset * 0.28, 0.45));
      this.shadowDummy.position.set(
        enemy.position.x,
        Math.max(egy, TERRAIN_WATER_LEVEL) + 0.03,
        enemy.position.z,
      );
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
    this.eliteRingInstances.count = eliteWriteIdx;
    this.eliteRingInstances.instanceMatrix.needsUpdate = true;
    if (this.eliteRingInstances.instanceColor) {
      this.eliteRingInstances.instanceColor.needsUpdate = true;
    }

    // Update boss ground telegraph warning rings
    for (let i = 0; i < this.telegraphs.length; i += 1) {
      const simT = state.telegraphs[i];
      const visT = this.telegraphs[i];
      if (simT && simT.active) {
        const telY = Math.max(getTerrainHeight(simT.x, simT.z, seed), TERRAIN_WATER_LEVEL) + 0.06;
        visT.group.visible = true;
        visT.group.position.set(simT.x, telY, simT.z);
        visT.border.scale.setScalar(simT.radius);
        const fillScale = Math.max(0.1, simT.radius * simT.progress);
        visT.fill.scale.setScalar(fillScale);
        visT.fillMat.opacity = 0.16 + simT.progress * 0.34;
        visT.borderMat.opacity = 0.72 + Math.sin(elapsed * 22) * 0.25;
      } else if (simT && simT.burstTimer > 0) {
        const telY = Math.max(getTerrainHeight(simT.x, simT.z, seed), TERRAIN_WATER_LEVEL) + 0.06;
        const b = simT.burstTimer / 0.35;
        visT.group.visible = true;
        visT.group.position.set(simT.x, telY, simT.z);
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
      const ogy = Math.max(getTerrainHeight(orb.position.x, orb.position.z, seed), TERRAIN_WATER_LEVEL);
      const bob = Math.sin(elapsed * 4.5 + i * 0.7) * 0.06 + 0.18;
      this.orbDummy.position.set(orb.position.x, ogy + bob, orb.position.z);
      this.orbDummy.rotation.set(0, elapsed * 2.0 + i, 0);
      const scale = orb.isLarge ? 0.76 : 0.56;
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

    const bolts = state.lightningBolts;
    const rPos = this.lightningRibbonPos;
    const rCol = this.lightningRibbonColors;
    const rPosMax = rPos.length - 18;
    const rColMax = rCol.length - 24;
    let rPosCur = 0;
    let rColCur = 0;
    let ribbonVertCount = 0;

    const writeCrossQuad = (
      x1: number,
      y1: number,
      z1: number,
      x2: number,
      y2: number,
      z2: number,
      ox: number,
      oy: number,
      oz: number,
      r: number,
      g: number,
      b: number,
      a: number,
    ) => {
      if (rPosCur > rPosMax || rColCur > rColMax) return;
      const x1a = x1 - ox;
      const y1a = y1 - oy;
      const z1a = z1 - oz;
      const x1b = x1 + ox;
      const y1b = y1 + oy;
      const z1b = z1 + oz;
      const x2a = x2 - ox;
      const y2a = y2 - oy;
      const z2a = z2 - oz;
      const x2b = x2 + ox;
      const y2b = y2 + oy;
      const z2b = z2 + oz;

      rPos[rPosCur] = x1a; rPos[rPosCur + 1] = y1a; rPos[rPosCur + 2] = z1a;
      rPos[rPosCur + 3] = x2a; rPos[rPosCur + 4] = y2a; rPos[rPosCur + 5] = z2a;
      rPos[rPosCur + 6] = x1b; rPos[rPosCur + 7] = y1b; rPos[rPosCur + 8] = z1b;
      rPos[rPosCur + 9] = x1b; rPos[rPosCur + 10] = y1b; rPos[rPosCur + 11] = z1b;
      rPos[rPosCur + 12] = x2a; rPos[rPosCur + 13] = y2a; rPos[rPosCur + 14] = z2a;
      rPos[rPosCur + 15] = x2b; rPos[rPosCur + 16] = y2b; rPos[rPosCur + 17] = z2b;
      rPosCur += 18;

      for (let k = 0; k < 6; k += 1) {
        const ci = rColCur + k * 4;
        rCol[ci] = r; rCol[ci + 1] = g; rCol[ci + 2] = b; rCol[ci + 3] = a;
      }
      rColCur += 24;
      ribbonVertCount += 6;
    };

    const pos = this.lightningPositions;
    const cols = this.lightningColors;
    const lineMax = pos.length - 6;
    let floatCursor = 0;

    let ringIdx = 0;
    let orbIdx = 0;
    const maxOrbs = LIGHTNING_POOL_SIZE * 2;
    let bestFlashLife = 0;
    let bestFlashX = 0;
    let bestFlashY = 0;
    let bestFlashZ = 0;
    let bestFlashHex = 0x06b6d4;
    let bestFlashLevel = 1;

    const flickerTick = Math.floor(elapsed * 42) * 13.7;

    for (let i = 0; i < bolts.length; i += 1) {
      const bolt = bolts[i];
      if (!bolt.active) continue;

      const lifeRatio = Math.max(0, Math.min(1, bolt.ttl / Math.max(0.01, bolt.maxTtl)));
      const stepSeed = flickerTick + i * 7.3;

      const dx = bolt.x2 - bolt.x1;
      const dz = bolt.z2 - bolt.z1;
      const len = Math.hypot(dx, dz) || 1;
      const perpX = -dz / len;
      const perpZ = dx / len;

      let auraR = 0.06;
      let auraG = 0.95;
      let auraB = 1.75;
      let coreR = 0.65;
      let coreG = 1.55;
      let coreB = 2.15;
      let lightHex = 0x06b6d4;
      if (bolt.level >= 5) {
        auraR = 1.75; auraG = 0.98; auraB = 0.1;
        coreR = 2.15; coreG = 1.65; coreB = 0.45;
        lightHex = 0xf59e0b;
      } else if (bolt.level >= 3) {
        auraR = 0.95; auraG = 0.25; auraB = 1.75;
        coreR = 1.45; coreG = 0.78; coreB = 2.15;
        lightHex = 0xa855f7;
      }

      const gy1 = Math.max(getTerrainHeight(bolt.x1, bolt.z1, seed), TERRAIN_WATER_LEVEL);
      const gy2 = Math.max(getTerrainHeight(bolt.x2, bolt.z2, seed), TERRAIN_WATER_LEVEL);
      const startY = bolt.hopIndex === 0 ? gy1 + 2.0 : gy1 + 0.95;
      const endY = gy2 + 0.95;

      const outerHalfW = (0.22 + (bolt.level - 1) * 0.03) * (0.55 + lifeRatio * 0.65);
      const coreHalfW = (0.075 + (bolt.level - 1) * 0.012) * (0.6 + lifeRatio * 0.5);
      const outerAlpha = 0.72 * lifeRatio;
      const coreAlpha = 0.95 * lifeRatio;

      // Primary volumetric cross-ribbon (outer aura + hot core)
      let prevX = bolt.x1;
      let prevY = startY;
      let prevZ = bolt.z1;
      for (let s = 1; s <= LIGHTNING_SUB_SEGMENTS; s += 1) {
        const t = s / LIGHTNING_SUB_SEGMENTS;
        const isMid = s < LIGHTNING_SUB_SEGMENTS;
        const jag = isMid ? Math.sin(stepSeed + s * 11.7) * 0.62 : 0;
        const jagY = isMid ? Math.cos(stepSeed * 0.8 + s * 9.1) * 0.34 : 0;
        const nx = bolt.x1 + dx * t + perpX * jag;
        const ny = startY + (endY - startY) * t + jagY;
        const nz = bolt.z1 + dz * t + perpZ * jag;

        // Horizontal + vertical crossed quads so bolts stay thick from any angle
        writeCrossQuad(prevX, prevY, prevZ, nx, ny, nz, perpX * outerHalfW, 0, perpZ * outerHalfW, auraR, auraG, auraB, outerAlpha);
        writeCrossQuad(prevX, prevY, prevZ, nx, ny, nz, 0, outerHalfW * 0.9, 0, auraR, auraG, auraB, outerAlpha * 0.8);
        writeCrossQuad(prevX, prevY, prevZ, nx, ny, nz, perpX * coreHalfW, 0, perpZ * coreHalfW, coreR, coreG, coreB, coreAlpha);
        writeCrossQuad(prevX, prevY, prevZ, nx, ny, nz, 0, coreHalfW * 0.9, 0, coreR, coreG, coreB, coreAlpha);

        // Crackle side-fork lines sprouting from mid-points (s = 2, 4)
        if ((s === 2 || s === 4) && floatCursor <= lineMax - 6) {
          const sideSign = ((i + s) & 1) === 0 ? 1 : -1;
          const forkLen = 0.95 + Math.abs(Math.sin(stepSeed + s * 5.3)) * 1.1;
          const mx = nx + (perpX * sideSign * 0.85 + (dx / len) * 0.35) * forkLen * 0.5;
          const my = ny + Math.sin(stepSeed + s * 4.1) * 0.5;
          const mz = nz + (perpZ * sideSign * 0.85 + (dz / len) * 0.35) * forkLen * 0.5;
          const fx = mx + (perpX * sideSign * 0.7 - (dx / len) * 0.25) * forkLen * 0.55;
          const fy = my - 0.25 + Math.cos(stepSeed + s * 3.7) * 0.45;
          const fz = mz + (perpZ * sideSign * 0.7 - (dz / len) * 0.25) * forkLen * 0.55;

          const lr = coreR * lifeRatio;
          const lg = coreG * lifeRatio;
          const lb = coreB * lifeRatio;
          pos[floatCursor] = nx; pos[floatCursor + 1] = ny; pos[floatCursor + 2] = nz;
          pos[floatCursor + 3] = mx; pos[floatCursor + 4] = my; pos[floatCursor + 5] = mz;
          cols[floatCursor] = lr; cols[floatCursor + 1] = lg; cols[floatCursor + 2] = lb;
          cols[floatCursor + 3] = lr; cols[floatCursor + 4] = lg; cols[floatCursor + 5] = lb;
          floatCursor += 6;

          pos[floatCursor] = mx; pos[floatCursor + 1] = my; pos[floatCursor + 2] = mz;
          pos[floatCursor + 3] = fx; pos[floatCursor + 4] = fy; pos[floatCursor + 5] = fz;
          cols[floatCursor] = lr; cols[floatCursor + 1] = lg; cols[floatCursor + 2] = lb;
          cols[floatCursor + 3] = auraR * lifeRatio * 0.5; cols[floatCursor + 4] = auraG * lifeRatio * 0.5; cols[floatCursor + 5] = auraB * lifeRatio * 0.5;
          floatCursor += 6;
        }

        prevX = nx;
        prevY = ny;
        prevZ = nz;
      }

      // Twin intertwining arc for Lv 3+
      if (bolt.level >= 3) {
        let tx = bolt.x1;
        let ty = startY;
        let tz = bolt.z1;
        const twinW = outerHalfW * 0.58;
        for (let s = 1; s <= LIGHTNING_SUB_SEGMENTS; s += 1) {
          const t = s / LIGHTNING_SUB_SEGMENTS;
          const isMid = s < LIGHTNING_SUB_SEGMENTS;
          const jag2 = isMid ? Math.sin(stepSeed + s * 11.7 + 2.85) * 0.85 : 0;
          const jagY2 = isMid ? Math.sin(stepSeed * 0.9 + s * 8.3 + 1.9) * 0.42 : 0;
          const nx = bolt.x1 + dx * t + perpX * jag2;
          const ny = startY + (endY - startY) * t + jagY2;
          const nz = bolt.z1 + dz * t + perpZ * jag2;
          writeCrossQuad(tx, ty, tz, nx, ny, nz, perpX * twinW, 0, perpZ * twinW, auraR, auraG, auraB, outerAlpha * 0.85);
          writeCrossQuad(tx, ty, tz, nx, ny, nz, 0, twinW, 0, coreR, coreG, coreB, coreAlpha * 0.65);
          tx = nx; ty = ny; tz = nz;
        }
      }

      // Lv 5 MAX dramatic Sky Thunderbolt Pillar slamming down onto first target
      if (bolt.level >= 5 && bolt.hopIndex === 0) {
        let sx = bolt.x2;
        let sy = gy2 + 15.0;
        let sz = bolt.z2;
        const pillarOuter = 0.38 * (0.55 + lifeRatio * 0.65);
        const pillarCore = 0.14 * (0.6 + lifeRatio * 0.5);
        for (let s = 1; s <= LIGHTNING_SUB_SEGMENTS; s += 1) {
          const t = s / LIGHTNING_SUB_SEGMENTS;
          const isMid = s < LIGHTNING_SUB_SEGMENTS;
          const jx = isMid ? Math.sin(stepSeed * 1.1 + s * 9.7) * 0.72 : 0;
          const jz = isMid ? Math.cos(stepSeed * 1.3 + s * 11.3) * 0.72 : 0;
          const nx = bolt.x2 + jx;
          const ny = gy2 + 15.0 - 14.6 * t;
          const nz = bolt.z2 + jz;
          writeCrossQuad(sx, sy, sz, nx, ny, nz, pillarOuter, 0, 0, auraR, auraG, auraB, outerAlpha * 0.9);
          writeCrossQuad(sx, sy, sz, nx, ny, nz, 0, 0, pillarOuter, auraR, auraG, auraB, outerAlpha * 0.9);
          writeCrossQuad(sx, sy, sz, nx, ny, nz, pillarCore, 0, 0, coreR, coreG, coreB, coreAlpha);
          writeCrossQuad(sx, sy, sz, nx, ny, nz, 0, 0, pillarCore, coreR, coreG, coreB, coreAlpha);
          sx = nx; sy = ny; sz = nz;
        }
      }

      // Expanding ground shock ring at target
      if (ringIdx < LIGHTNING_POOL_SIZE) {
        const ringScale =
          0.45 + (1 - lifeRatio) * (1.2 + (bolt.level - 1) * 0.15);
        this.lightningDummy.position.set(bolt.x2, gy2 + 0.09, bolt.z2);
        this.lightningDummy.rotation.set(0, elapsed * 3 + i, 0);
        this.lightningDummy.scale.set(ringScale, 1, ringScale);
        this.lightningDummy.updateMatrix();
        this.lightningRingInstances.setMatrixAt(ringIdx, this.lightningDummy.matrix);
        this.lightningColorTmp.setRGB(
          auraR * lifeRatio,
          auraG * lifeRatio,
          auraB * lifeRatio,
        );
        this.lightningRingInstances.setColorAt(ringIdx, this.lightningColorTmp);
        ringIdx += 1;
      }

      // Plasma flash core at impact target
      if (orbIdx < maxOrbs) {
        const oScale = (0.55 + bolt.level * 0.08) * lifeRatio;
        this.lightningDummy.position.set(bolt.x2, endY, bolt.z2);
        this.lightningDummy.rotation.set(elapsed * 22 + i, elapsed * 18, i);
        this.lightningDummy.scale.setScalar(oScale);
        this.lightningDummy.updateMatrix();
        this.lightningOrbInstances.setMatrixAt(orbIdx, this.lightningDummy.matrix);
        this.lightningColorTmp.setRGB(
          coreR * lifeRatio,
          coreG * lifeRatio,
          coreB * lifeRatio,
        );
        this.lightningOrbInstances.setColorAt(orbIdx, this.lightningColorTmp);
        orbIdx += 1;
      }

      // Coil discharge flash orb on roof mount for hop 0
      if (bolt.hopIndex === 0 && orbIdx < maxOrbs) {
        const cScale = (0.48 + bolt.level * 0.07) * lifeRatio;
        this.lightningDummy.position.set(bolt.x1, startY, bolt.z1);
        this.lightningDummy.rotation.set(elapsed * 28, elapsed * 16 + i, 0);
        this.lightningDummy.scale.setScalar(cScale);
        this.lightningDummy.updateMatrix();
        this.lightningOrbInstances.setMatrixAt(orbIdx, this.lightningDummy.matrix);
        this.lightningColorTmp.setRGB(
          coreR * lifeRatio,
          coreG * lifeRatio,
          coreB * lifeRatio,
        );
        this.lightningOrbInstances.setColorAt(orbIdx, this.lightningColorTmp);
        orbIdx += 1;
      }

      if (lifeRatio > bestFlashLife) {
        bestFlashLife = lifeRatio;
        bestFlashX = bolt.x2;
        bestFlashY = endY;
        bestFlashZ = bolt.z2;
        bestFlashHex = lightHex;
        bestFlashLevel = bolt.level;
      }
    }

    if (ribbonVertCount > 0) {
      const rPosAttr = this.lightningRibbonMesh.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      const rColAttr = this.lightningRibbonMesh.geometry.getAttribute(
        'color',
      ) as THREE.BufferAttribute;
      rPosAttr.clearUpdateRanges();
      rPosAttr.addUpdateRange(0, ribbonVertCount * 3);
      rPosAttr.needsUpdate = true;
      rColAttr.clearUpdateRanges();
      rColAttr.addUpdateRange(0, ribbonVertCount * 4);
      rColAttr.needsUpdate = true;
    }
    this.lightningRibbonMesh.geometry.setDrawRange(0, ribbonVertCount);

    if (floatCursor > 0) {
      const linePosAttr = this.lightningLines.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      const lineColAttr = this.lightningLines.geometry.getAttribute(
        'color',
      ) as THREE.BufferAttribute;
      linePosAttr.clearUpdateRanges();
      linePosAttr.addUpdateRange(0, floatCursor);
      linePosAttr.needsUpdate = true;
      lineColAttr.clearUpdateRanges();
      lineColAttr.addUpdateRange(0, floatCursor);
      lineColAttr.needsUpdate = true;
    }
    this.lightningLines.geometry.setDrawRange(0, floatCursor / 3);

    this.lightningRingInstances.count = ringIdx;
    if (ringIdx > 0) {
      this.lightningRingInstances.instanceMatrix.needsUpdate = true;
      if (this.lightningRingInstances.instanceColor) {
        this.lightningRingInstances.instanceColor.needsUpdate = true;
      }
    }

    this.lightningOrbInstances.count = orbIdx;
    if (orbIdx > 0) {
      this.lightningOrbInstances.instanceMatrix.needsUpdate = true;
      if (this.lightningOrbInstances.instanceColor) {
        this.lightningOrbInstances.instanceColor.needsUpdate = true;
      }
    }

    if (bestFlashLife > 0.01) {
      this.lightningFlashLight.position.set(bestFlashX, bestFlashY + 1.5, bestFlashZ);
      this.lightningFlashLight.color.setHex(bestFlashHex);
      this.lightningFlashLight.intensity = (8 + bestFlashLevel * 1.4) * bestFlashLife;
    } else {
      this.lightningFlashLight.intensity = 0;
    }

    const primary =
      (this.focusVehicleId
        ? state.vehicles.find((v) => v.id === this.focusVehicleId)
        : undefined) ?? state.vehicles[0];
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

      this.reticleMesh.visible =
        state.phase === 'playing' &&
        !state.isPausedForLevelUp &&
        !primary.destroyed;

      if (this.reticleAutoActive !== primary.autoMode) {
        this.reticleAutoActive = primary.autoMode;
        this.reticleMaterial.color.setHex(
          primary.autoMode ? RETICLE_COLOR_AUTO : RETICLE_COLOR_MANUAL,
        );
      }

      const primGy = Math.max(getTerrainHeight(primary.position.x, primary.position.z, seed), TERRAIN_WATER_LEVEL);
      this.aimPlane.constant = -(primGy + MUZZLE_PLANE_Y);

      if (primary.autoMode && primary.autoTargetActive) {
        const ry = Math.max(getTerrainHeight(primary.autoTargetPos.x, primary.autoTargetPos.z, seed), TERRAIN_WATER_LEVEL);
        this.reticleMesh.position.set(
          primary.autoTargetPos.x,
          ry + 0.08,
          primary.autoTargetPos.z,
        );
      } else if (!primary.autoMode && aimWorldPoint) {
        const ry = Math.max(getTerrainHeight(aimWorldPoint.x, aimWorldPoint.z, seed), TERRAIN_WATER_LEVEL);
        this.reticleMesh.position.set(aimWorldPoint.x, ry + 0.08, aimWorldPoint.z);
      } else {
        const rx = primary.position.x + primary.aimDir.x * 8;
        const rz = primary.position.z + primary.aimDir.z * 8;
        const ry = Math.max(getTerrainHeight(rx, rz, seed), TERRAIN_WATER_LEVEL);
        this.reticleMesh.position.set(rx, ry + 0.08, rz);
      }

      // Snap floor seamlessly to its texture repeat stride (no texture swimming!)
      const snapX =
        Math.round(primary.position.x / this.floorTileStride) *
        this.floorTileStride;
      const snapZ =
        Math.round(primary.position.z / this.floorTileStride) *
        this.floorTileStride;
      this.floorMesh.position.set(snapX, 0, snapZ);
      this.waterMesh.position.set(snapX, TERRAIN_WATER_LEVEL, snapZ);
      if (snapX !== this.lastFloorSnapX || snapZ !== this.lastFloorSnapZ) {
        this.lastFloorSnapX = snapX;
        this.lastFloorSnapZ = snapZ;
        this.updateTerrainGeometry(snapX, snapZ, seed);
      }

      this.updateForestProps(state, primary.position.x, primary.position.z);
    } else {
      this.reticleMesh.visible = false;
    }

    // Update rare scattered terrain Health Buff pickups
    const pickups = state.chunkMap.activeHealthPickups;
    let pWrite = 0;
    for (let i = 0; i < pickups.length; i += 1) {
      const p = pickups[i];
      if (p.collected || pWrite >= HEALTH_PICKUP_CONFIG.instanceCapacity) {
        continue;
      }
      const pgy = Math.max(
        getTerrainHeight(p.x, p.z, seed),
        TERRAIN_WATER_LEVEL,
      );
      const bob = Math.sin(this.flamePulseTime * 3.0 + i * 1.4) * 0.16;
      this.pickupDummy.position.set(p.x, pgy + 0.95 + bob, p.z);
      this.pickupDummy.rotation.set(0, this.flamePulseTime * 1.8 + i, 0);
      this.pickupDummy.scale.setScalar(1.0);
      this.pickupDummy.updateMatrix();
      this.healthCrossInstances.setMatrixAt(pWrite, this.pickupDummy.matrix);

      const haloPulse = 0.88 + Math.sin(this.flamePulseTime * 4.2 + i) * 0.16;
      this.pickupDummy.position.set(p.x, pgy + 0.08, p.z);
      this.pickupDummy.rotation.set(0, 0, 0);
      this.pickupDummy.scale.setScalar(haloPulse);
      this.pickupDummy.updateMatrix();
      this.healthHaloInstances.setMatrixAt(pWrite, this.pickupDummy.matrix);
      pWrite += 1;
    }
    this.healthCrossInstances.count = pWrite;
    this.healthCrossInstances.instanceMatrix.needsUpdate = true;
    this.healthHaloInstances.count = pWrite;
    this.healthHaloInstances.instanceMatrix.needsUpdate = true;

    // Update Points of Interest (Peti Suplai, Pos Ronda, Altar Keramat)
    const pois = state.chunkMap.activePois;
    const poiCounts: Record<PoiTypeId, number> = {
      supply_crate: 0,
      pos_ronda: 0,
      altar: 0,
    };
    let poiFxWrite = 0;
    for (let i = 0; i < pois.length; i += 1) {
      const poi = pois[i];
      if (poi.claimed) continue;
      const cfg = POI_CONFIGS[poi.typeId];
      const group = this.poiGroups.get(poi.typeId);
      const pgy = Math.max(getTerrainHeight(poi.x, poi.z, seed), TERRAIN_WATER_LEVEL);

      if (group && poiCounts[poi.typeId] < group.capacity) {
        const idx = poiCounts[poi.typeId];
        this.pickupDummy.position.set(poi.x, pgy + 0.02, poi.z);
        this.pickupDummy.rotation.set(0, poi.rotY, 0);
        this.pickupDummy.scale.setScalar(cfg.visualScale);
        this.pickupDummy.updateMatrix();
        group.body.setMatrixAt(idx, this.pickupDummy.matrix);
        if (group.glow) {
          group.glow.setMatrixAt(idx, this.pickupDummy.matrix);
        }
        poiCounts[poi.typeId] += 1;
      }

      if (poiFxWrite < 24) {
        const pulse = 0.92 + Math.sin(this.flamePulseTime * 3.8 + i * 1.3) * 0.12;
        const rScale = (cfg.triggerRadius * 0.56) * pulse;
        this.pickupDummy.position.set(poi.x, pgy + 0.08, poi.z);
        this.pickupDummy.rotation.set(0, this.flamePulseTime * 0.6 + i, 0);
        this.pickupDummy.scale.set(rScale, 1, rScale);
        this.pickupDummy.updateMatrix();
        this.poiRingInstances.setMatrixAt(poiFxWrite, this.pickupDummy.matrix);
        this.poiColorTmp.setHex(cfg.accentHex).multiplyScalar(1.35);
        this.poiRingInstances.setColorAt(poiFxWrite, this.poiColorTmp);

        this.pickupDummy.position.set(poi.x, pgy, poi.z);
        this.pickupDummy.rotation.set(0, 0, 0);
        this.pickupDummy.scale.set(pulse, 1, pulse);
        this.pickupDummy.updateMatrix();
        this.poiBeaconInstances.setMatrixAt(poiFxWrite, this.pickupDummy.matrix);
        this.poiColorTmp.setHex(cfg.accentHex).multiplyScalar(1.1);
        this.poiBeaconInstances.setColorAt(poiFxWrite, this.poiColorTmp);
        poiFxWrite += 1;
      }
    }
    for (const [id, group] of this.poiGroups) {
      group.body.count = poiCounts[id];
      group.body.instanceMatrix.needsUpdate = true;
      if (group.glow) {
        group.glow.count = poiCounts[id];
        group.glow.instanceMatrix.needsUpdate = true;
      }
    }
    this.poiRingInstances.count = poiFxWrite;
    this.poiRingInstances.instanceMatrix.needsUpdate = true;
    if (this.poiRingInstances.instanceColor) {
      this.poiRingInstances.instanceColor.needsUpdate = true;
    }
    this.poiBeaconInstances.count = poiFxWrite;
    this.poiBeaconInstances.instanceMatrix.needsUpdate = true;
    if (this.poiBeaconInstances.instanceColor) {
      this.poiBeaconInstances.instanceColor.needsUpdate = true;
    }

    this.tireTracks.update(state.vehicles, dt, seed);
    this.particles.update(dt, this.flamePulseTime, focusX, focusZ, seed);

    // Track tight soft shadow frustum snapped to 0.5m texel grid around focus vehicle
    const snapSX = Math.round(focusX * 2) / 2;
    const snapSZ = Math.round(focusZ * 2) / 2;
    this.moonLight.target.position.set(snapSX, 0, snapSZ);
    this.moonLight.position.set(snapSX + 14, 28, snapSZ + 12);

    // Update layered volumetric ground mist & moonbeam shafts
    this.volumetricFog.update(
      this.flamePulseTime,
      focusX,
      focusZ,
      primary ? primary.position.x : focusX,
      primary ? primary.position.z : focusZ,
      primary ? primary.heading : 0,
      fogProgress,
      isHard,
    );

    // Position subtle GI bounce fill light near focus vehicle (keep visible to avoid shader recompile)
    if (this.qualityPreset === 'tinggi') {
      const groundAtFocus = Math.max(getTerrainHeight(focusX, focusZ, seed), TERRAIN_WATER_LEVEL);
      this.giBounceLight.position.set(focusX, groundAtFocus + 2.2, focusZ);
      const hotAction = primary && (primary.isBoosting || primary.muzzleFlashTimer > 0);
      this.giBounceLight.color.setHex(hotAction ? 0xf59e0b : 0x22c55e);
      this.giBounceLight.intensity = hotAction ? 3.1 : 2.1;
    } else {
      this.giBounceLight.intensity = 0;
    }

    // Speed-proportional radial motion blur + subtle drift/boost kick (exclusive to 'tinggi')
    let targetBlur = 0;
    if (
      this.qualityPreset === 'tinggi' &&
      state.phase === 'playing' &&
      !state.isPausedForLevelUp &&
      primary &&
      !primary.destroyed
    ) {
      const vCfg = VEHICLES[primary.typeId];
      const speedNorm = Math.max(
        0,
        Math.min(1, (primary.speed / vCfg.maxSpeed - 0.55) / 0.8),
      );
      targetBlur =
        speedNorm * 0.0075 +
        (primary.isBoosting ? 0.0135 : 0) +
        (Math.abs(primary.steerAngle) > 0.45 && primary.speed > 8 ? 0.0035 : 0);
    }
    const blurBlend = dt > 0 ? Math.min(1, dt * 8) : 1;
    this.currentBlurStrength += (targetBlur - this.currentBlurStrength) * blurBlend;
    this.motionBlurPass.uniforms.uBlurStrength.value = this.currentBlurStrength;

    if (this.qualityPreset !== 'rendah') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public getDrawCalls(): number {
    return this.renderer.info.render.calls;
  }

  public projectWorldToScreen(
    x: number,
    y: number,
    z: number,
    out: { x: number; y: number; inFront: boolean; width: number; height: number },
  ): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.projTmp.set(x, y, z).project(this.camera);
    out.width = width;
    out.height = height;
    out.inFront = this.projTmp.z >= -1 && this.projTmp.z <= 1;
    out.x = (this.projTmp.x * 0.5 + 0.5) * width;
    out.y = (-this.projTmp.y * 0.5 + 0.5) * height;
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
    this.volumetricFog.dispose();
    this.weaponVfx.dispose();
    this.tireTracks.dispose();
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
    this.monsterGroups.clear();
    this.propGroups.clear();
    this.poiGroups.clear();
    this.vehicleVisuals.clear();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.composer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
