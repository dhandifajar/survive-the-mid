import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  MONSTER_MODELS,
  PROP_PACKS,
  VEHICLE_MODELS,
  WEAPON_PACKS,
} from '../data/assets';
import { CAMERA_CONFIG } from '../data/camera';
import { ENEMY_POOL_SIZE, MONSTERS } from '../data/monsters';
import {
  LIGHTNING_POOL_SIZE,
  MAX_ORBIT_TORCHES,
  XP_ORB_POOL_SIZE,
} from '../data/upgrades';
import { VEHICLES } from '../data/vehicles';
import { BULLET_POOL_SIZE, PRIMARY_WEAPONS } from '../data/weapons';
import type { SimulationState, Vec2, VehicleState } from '../simulation/types';

const CAMERA_PITCH_RAD = (CAMERA_CONFIG.pitchDeg * Math.PI) / 180;
const CAMERA_SIN_PITCH = Math.sin(CAMERA_PITCH_RAD);
const CAMERA_COS_PITCH = Math.cos(CAMERA_PITCH_RAD);

const FLOOR_SIZE = 160;
const MINOR_GRID_DIVISIONS = 80;
const MINOR_GRID_CELL_SIZE = FLOOR_SIZE / MINOR_GRID_DIVISIONS; // 2
const MAJOR_GRID_DIVISIONS = 16;
const MAJOR_GRID_CELL_SIZE = FLOOR_SIZE / MAJOR_GRID_DIVISIONS; // 10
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

export class GameRenderer {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly vehicleVisuals = new Map<string, VehicleVisual>();
  private readonly activeVehicleIds = new Set<string>();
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
  private readonly enemyNormalColor = new THREE.Color(1, 1, 1);
  private readonly enemyHitColor = new THREE.Color(2.8, 2.8, 2.8);

  private vanTemplate: THREE.Group | null = null;
  private sideSawTemplate: THREE.Object3D | null = null;
  private teslaTemplate: THREE.Object3D | null = null;
  private torchTemplate: THREE.Object3D | null = null;
  private floorMesh!: THREE.Mesh;
  private minorGrid!: THREE.GridHelper;
  private majorGrid!: THREE.GridHelper;
  private bulletInstances!: THREE.InstancedMesh;
  private enemyShadowInstances!: THREE.InstancedMesh;
  private enemyFallbackInstances!: THREE.InstancedMesh;
  private tuyulBodyInstances: THREE.InstancedMesh | null = null;
  private tuyulEyesInstances: THREE.InstancedMesh | null = null;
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

  private cameraInitialized = false;
  private cameraTargetX = 0;
  private cameraTargetZ = 0;
  private currentCameraDistance = CAMERA_CONFIG.baseDistance;
  private currentAimShiftX = 0;
  private currentAimShiftZ = 0;
  private flamePulseTime = 0;
  private disposed = false;

  constructor(container: HTMLElement) {
    this.container = container;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 34, 92);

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
    this.renderer.toneMappingExposure = 1.05;

    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.setupFloor();
    this.setupBullets();
    this.setupEnemies();
    this.setupXpOrbs();
    this.setupLightning();
    this.setupReticle();
    this.loadVanModel();
    this.loadTuyulModel();
    this.loadPickupsModel();
    this.loadAutoWeaponsModel();

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);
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
    const hemiLight = new THREE.HemisphereLight(0x94b8e8, 0x1e293b, 1.05);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xe2ecff, 1.25);
    dirLight.position.set(12, 24, 10);
    this.scene.add(dirLight);

    // Subtle cool back-left rim light so metallic PBR contours pop on dark ground
    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rimLight.position.set(-14, 14, -12);
    this.scene.add(rimLight);
  }

  private setupFloor(): void {
    const floorGeometry = new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE);
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a2634,
      roughness: 0.92,
      metalness: 0.05,
    });
    this.floorMesh = new THREE.Mesh(floorGeometry, floorMaterial);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.scene.add(this.floorMesh);

    this.minorGrid = new THREE.GridHelper(
      FLOOR_SIZE,
      MINOR_GRID_DIVISIONS,
      0x223042,
      0x223042,
    );
    this.minorGrid.position.y = 0.01;
    this.scene.add(this.minorGrid);

    this.majorGrid = new THREE.GridHelper(
      FLOOR_SIZE,
      MAJOR_GRID_DIVISIONS,
      0x3b4f68,
      0x3b4f68,
    );
    this.majorGrid.position.y = 0.015;
    this.scene.add(this.majorGrid);

    this.disposables.push(
      floorGeometry,
      floorMaterial,
      this.minorGrid,
      this.majorGrid,
    );
  }

  private setupBullets(): void {
    const bulletGeometry = new THREE.BoxGeometry(0.18, 0.18, 0.85);
    const bulletMaterial = new THREE.MeshBasicMaterial({ color: 0xfef08a });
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
    // 1 draw call for up to 400 blob shadows
    const shadowGeo = new THREE.CircleGeometry(1, 14);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.45,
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

    // Lightweight fallback shown briefly until tuyul.glb finishes loading
    const fallbackGeo = new THREE.ConeGeometry(0.38, 1.15, 8);
    fallbackGeo.translate(0, 0.575, 0);
    const fallbackMat = new THREE.MeshStandardMaterial({
      color: MONSTERS.tuyul.color,
      roughness: 0.72,
      metalness: 0,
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

  private loadTuyulModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      MONSTER_MODELS.tuyul,
      (gltf) => {
        if (this.disposed) {
          return;
        }
        const bodyObj = gltf.scene.getObjectByName('TuyulBody');
        const eyesObj = gltf.scene.getObjectByName('TuyulEyes');
        if (
          !(bodyObj instanceof THREE.Mesh) ||
          !(eyesObj instanceof THREE.Mesh)
        ) {
          console.warn('Mesh TuyulBody/TuyulEyes tidak ditemukan di tuyul.glb');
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

        const bodyInstances = new THREE.InstancedMesh(
          bodyGeo,
          bodyMat,
          ENEMY_POOL_SIZE,
        );
        bodyInstances.count = 0;
        bodyInstances.frustumCulled = false;
        bodyInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < ENEMY_POOL_SIZE; i += 1) {
          bodyInstances.setColorAt(i, this.enemyNormalColor);
        }
        if (bodyInstances.instanceColor) {
          bodyInstances.instanceColor.setUsage(THREE.DynamicDrawUsage);
        }

        const eyesGeo = eyesObj.geometry.clone();
        const rawEyesMat = Array.isArray(eyesObj.material)
          ? eyesObj.material[0]
          : eyesObj.material;
        const eyesMat = rawEyesMat.clone();
        const eyesInstances = new THREE.InstancedMesh(
          eyesGeo,
          eyesMat,
          ENEMY_POOL_SIZE,
        );
        eyesInstances.count = 0;
        eyesInstances.frustumCulled = false;
        eyesInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        this.tuyulBodyInstances = bodyInstances;
        this.tuyulEyesInstances = eyesInstances;
        this.scene.add(bodyInstances);
        this.scene.add(eyesInstances);

        // Hide fallback once real Tuyul InstancedMeshes are ready
        this.enemyFallbackInstances.visible = false;
        this.enemyFallbackInstances.count = 0;

        this.disposables.push(bodyGeo, bodyMat, eyesGeo, eyesMat);
      },
      undefined,
      (error) => {
        console.warn(
          `Gagal memuat ${MONSTER_MODELS.tuyul}, memakai placeholder:`,
          error,
        );
      },
    );
  }

  private setupXpOrbs(): void {
    const smallGeo = new THREE.OctahedronGeometry(0.22, 0);
    const smallMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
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
    const largeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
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
        console.warn(
          `Gagal memuat ${PROP_PACKS.pickups}, memakai orb placeholder:`,
          error,
        );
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
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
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
        console.warn(
          `Gagal memuat ${WEAPON_PACKS.auto}, memakai visual senjata placeholder:`,
          error,
        );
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
      opacity: 0.78,
      depthWrite: false,
    });
    this.reticleMesh = new THREE.Mesh(reticleGeometry, this.reticleMaterial);
    this.reticleMesh.position.y = 0.04;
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
        console.warn(`Gagal memuat ${VEHICLE_MODELS.van}, memakai placeholder:`, error);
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
    const wheelNames = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'];
    for (let i = 0; i < wheelNames.length; i += 1) {
      const wheel = model.getObjectByName(wheelNames[i]);
      if (wheel) {
        visual.wheelMeshes.push(wheel);
      }
    }
  }

  private createVehicleVisual(vehicle: VehicleState): VehicleVisual {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const placeholderGroup = new THREE.Group();
    const config = VEHICLES[vehicle.typeId];

    // Lightweight placeholder shown until /models/van.glb finishes loading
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

    const windshieldGeometry = new THREE.BoxGeometry(
      vehicle.width * 0.84,
      vehicle.height * 0.34,
      0.12,
    );
    const windshieldMaterial = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.5,
    });
    const windshield = new THREE.Mesh(windshieldGeometry, windshieldMaterial);
    windshield.position.set(0, vehicle.height * 0.68, -vehicle.length / 2 - 0.04);
    placeholderGroup.add(windshield);

    const headlightGeometry = new THREE.BoxGeometry(
      vehicle.width * 0.72,
      0.16,
      0.1,
    );
    const headlightMaterial = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const headlights = new THREE.Mesh(headlightGeometry, headlightMaterial);
    headlights.position.set(0, vehicle.height * 0.28, -vehicle.length / 2 - 0.05);
    placeholderGroup.add(headlights);

    const turretGroup = new THREE.Group();
    turretGroup.position.set(0, vehicle.height + 0.14, 0);

    const turretBaseGeo = new THREE.BoxGeometry(0.68, 0.28, 0.72);
    const turretBaseMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.5,
      metalness: 0.4,
    });
    const turretBase = new THREE.Mesh(turretBaseGeo, turretBaseMat);
    turretGroup.add(turretBase);

    const barrelGeo = new THREE.BoxGeometry(0.18, 0.16, 1.15);
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.4,
      metalness: 0.55,
    });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0, 0.02, -0.62);
    turretGroup.add(barrel);

    const flashGeo = new THREE.OctahedronGeometry(0.24, 0);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.02, -1.25);
    muzzleFlash.visible = false;
    turretGroup.add(muzzleFlash);

    placeholderGroup.add(turretGroup);
    bodyGroup.add(placeholderGroup);

    // Twin exhaust boost flames aligned with Blender Van exhausts (±0.42, 0.34, +1.96)
    const flameGeometry = new THREE.ConeGeometry(0.13, 0.95, 8);
    flameGeometry.rotateX(Math.PI / 2);
    const flameMaterial = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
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
      opacity: 0.5,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    root.add(shadow);

    // Auto weapon visual mounts (shown dynamically when item level > 0)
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
    const teslaFallbackMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const teslaFallback = new THREE.Mesh(teslaFallbackGeo, teslaFallbackMat);
    teslaFallback.position.set(0, 1.85, 1.12);
    teslaGroup.add(teslaFallback);
    bodyGroup.add(teslaGroup);

    const torchFallbackGeo = new THREE.ConeGeometry(0.22, 0.65, 7);
    const torchFallbackMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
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
      windshieldGeometry,
      windshieldMaterial,
      headlightGeometry,
      headlightMaterial,
      flameGeometry,
      flameMaterial,
      turretBaseGeo,
      turretBaseMat,
      barrelGeo,
      barrelMat,
      flashGeo,
      flashMat,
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

  public render(
    state: Readonly<SimulationState>,
    dt: number,
    aimWorldPoint: Readonly<Vec2> | null = null,
  ): void {
    this.activeVehicleIds.clear();
    this.flamePulseTime += dt;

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

      // Spin all 4 wheels according to signed forward speed
      const fwdX = -Math.sin(vehicle.heading);
      const fwdZ = -Math.cos(vehicle.heading);
      const fwdSpeed = vehicle.velocity.x * fwdX + vehicle.velocity.z * fwdZ;
      visual.wheelSpin -= (fwdSpeed / VAN_WHEEL_RADIUS) * dt;
      for (let w = 0; w < visual.wheelMeshes.length; w += 1) {
        visual.wheelMeshes[w].rotation.x = visual.wheelSpin;
      }

      // Steer front wheel pivots visually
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

      // Auto weapons visual sync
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

    // Update instanced bullets (1 draw call for all active bullets)
    let writeIdx = 0;
    const bullets = state.bullets;
    for (let i = 0; i < bullets.length; i += 1) {
      const bullet = bullets[i];
      if (!bullet.active) {
        continue;
      }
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

    // Update instanced Tuyul enemies + blob shadows (2 + 1 draw calls total)
    const enemies = state.enemies;
    const elapsed = state.elapsedTime;
    const useModel =
      this.tuyulBodyInstances !== null && this.tuyulEyesInstances !== null;
    const bodyInst = useModel
      ? this.tuyulBodyInstances!
      : this.enemyFallbackInstances;
    const eyesInst = this.tuyulEyesInstances;
    let enemyWriteIdx = 0;

    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i];
      if (!enemy.active) {
        continue;
      }

      const cfg = MONSTERS[enemy.typeId];
      const wave = elapsed * 11 + enemy.animPhase;
      const bobY = Math.abs(Math.sin(wave)) * 0.12;
      const wobble = Math.sin(wave) * 0.08;
      const s = cfg.visualScale;

      this.enemyDummy.position.set(enemy.position.x, bobY, enemy.position.z);
      this.enemyDummy.rotation.set(0, enemy.heading, wobble);
      this.enemyDummy.scale.set(s, s, s);
      this.enemyDummy.updateMatrix();

      bodyInst.setMatrixAt(enemyWriteIdx, this.enemyDummy.matrix);
      bodyInst.setColorAt(
        enemyWriteIdx,
        enemy.hitFlashTimer > 0 ? this.enemyHitColor : this.enemyNormalColor,
      );
      if (useModel && eyesInst) {
        eyesInst.setMatrixAt(enemyWriteIdx, this.enemyDummy.matrix);
      }

      const shadowScale = cfg.shadowRadius * (1 - bobY * 0.5);
      this.shadowDummy.position.set(enemy.position.x, 0.025, enemy.position.z);
      this.shadowDummy.rotation.set(0, 0, 0);
      this.shadowDummy.scale.set(shadowScale, 1, shadowScale);
      this.shadowDummy.updateMatrix();
      this.enemyShadowInstances.setMatrixAt(
        enemyWriteIdx,
        this.shadowDummy.matrix,
      );

      enemyWriteIdx += 1;
    }

    bodyInst.count = enemyWriteIdx;
    bodyInst.instanceMatrix.needsUpdate = true;
    if (bodyInst.instanceColor) {
      bodyInst.instanceColor.needsUpdate = true;
    }
    if (useModel && eyesInst) {
      eyesInst.count = enemyWriteIdx;
      eyesInst.instanceMatrix.needsUpdate = true;
    }
    this.enemyShadowInstances.count = enemyWriteIdx;
    this.enemyShadowInstances.instanceMatrix.needsUpdate = true;

    // Update instanced XP orbs (small + large)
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
      if (!orb.active) {
        continue;
      }
      const bob = Math.sin(elapsed * 4.5 + i * 0.7) * 0.1 + 0.18;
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
      if (!bolt.active) {
        continue;
      }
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

      // Subtle screen shake on vehicle hit
      let shakeX = 0;
      let shakeZ = 0;
      if (primary.hitFlashTimer > 0) {
        const strength = (primary.hitFlashTimer / 0.16) * 0.16;
        shakeX = Math.sin(elapsed * 95) * strength;
        shakeZ = Math.cos(elapsed * 83) * strength;
      }

      const focusX = this.cameraTargetX + this.currentAimShiftX + shakeX;
      const focusZ = this.cameraTargetZ + this.currentAimShiftZ + shakeZ;
      const offsetY = this.currentCameraDistance * CAMERA_SIN_PITCH;
      const offsetZ = this.currentCameraDistance * CAMERA_COS_PITCH;
      this.camera.position.set(focusX, offsetY, focusZ + offsetZ);
      this.camera.lookAt(focusX, 0, focusZ);

      // Update ground reticle
      if (this.reticleAutoActive !== primary.autoMode) {
        this.reticleAutoActive = primary.autoMode;
        this.reticleMaterial.color.setHex(
          primary.autoMode ? RETICLE_COLOR_AUTO : RETICLE_COLOR_MANUAL,
        );
      }

      if (primary.autoMode && primary.autoTargetActive) {
        this.reticleMesh.position.set(
          primary.autoTargetPos.x,
          0.04,
          primary.autoTargetPos.z,
        );
      } else if (!primary.autoMode && aimWorldPoint) {
        this.reticleMesh.position.set(aimWorldPoint.x, 0.04, aimWorldPoint.z);
      } else {
        this.reticleMesh.position.set(
          primary.position.x + primary.aimDir.x * 8,
          0.04,
          primary.position.z + primary.aimDir.z * 8,
        );
      }

      // Snap floor and dual-scale grids to their respective cell boundaries
      const minorSnapX =
        Math.round(primary.position.x / MINOR_GRID_CELL_SIZE) *
        MINOR_GRID_CELL_SIZE;
      const minorSnapZ =
        Math.round(primary.position.z / MINOR_GRID_CELL_SIZE) *
        MINOR_GRID_CELL_SIZE;
      this.floorMesh.position.set(minorSnapX, 0, minorSnapZ);
      this.minorGrid.position.set(minorSnapX, 0.01, minorSnapZ);

      const majorSnapX =
        Math.round(primary.position.x / MAJOR_GRID_CELL_SIZE) *
        MAJOR_GRID_CELL_SIZE;
      const majorSnapZ =
        Math.round(primary.position.z / MAJOR_GRID_CELL_SIZE) *
        MAJOR_GRID_CELL_SIZE;
      this.majorGrid.position.set(majorSnapX, 0.015, majorSnapZ);
    }

    this.renderer.render(this.scene, this.camera);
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
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('resize', this.onResizeBound);
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
    this.vehicleVisuals.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
