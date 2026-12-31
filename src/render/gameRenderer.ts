import * as THREE from 'three';
import { CAMERA_CONFIG } from '../data/camera';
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

interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  boostFlame: THREE.Mesh;
  turretGroup: THREE.Group;
  muzzleFlash: THREE.Mesh;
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

  private floorMesh!: THREE.Mesh;
  private minorGrid!: THREE.GridHelper;
  private majorGrid!: THREE.GridHelper;
  private bulletInstances!: THREE.InstancedMesh;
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
    this.renderer.toneMappingExposure = 1.0;

    container.appendChild(this.renderer.domElement);

    this.setupLights();
    this.setupFloor();
    this.setupBullets();
    this.setupReticle();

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
    const hemiLight = new THREE.HemisphereLight(0x94b8e8, 0x1e293b, 0.95);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xe2ecff, 1.15);
    dirLight.position.set(12, 24, 10);
    this.scene.add(dirLight);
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

    // Uniform-color dual-scale grids avoid jumping center axis lines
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

  private createVehicleVisual(vehicle: VehicleState): VehicleVisual {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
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
    bodyGroup.add(body);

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
    bodyGroup.add(windshield);

    const headlightGeometry = new THREE.BoxGeometry(
      vehicle.width * 0.72,
      0.16,
      0.1,
    );
    const headlightMaterial = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const headlights = new THREE.Mesh(headlightGeometry, headlightMaterial);
    headlights.position.set(0, vehicle.height * 0.28, -vehicle.length / 2 - 0.05);
    bodyGroup.add(headlights);

    const flameGeometry = new THREE.ConeGeometry(vehicle.width * 0.3, 1.4, 8);
    flameGeometry.rotateX(Math.PI / 2);
    const flameMaterial = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const boostFlame = new THREE.Mesh(flameGeometry, flameMaterial);
    boostFlame.position.set(0, vehicle.height * 0.26, vehicle.length / 2 + 0.65);
    boostFlame.visible = false;
    bodyGroup.add(boostFlame);

    // Roof turret & muzzle flash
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

    const flashGeo = new THREE.OctahedronGeometry(0.26, 0);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlash.position.set(0, 0.02, -1.25);
    muzzleFlash.visible = false;
    turretGroup.add(muzzleFlash);

    bodyGroup.add(turretGroup);
    root.add(bodyGroup);

    const shadowRadius = Math.max(vehicle.width, vehicle.length) * 0.62;
    const shadowGeometry = new THREE.CircleGeometry(shadowRadius, 24);
    const shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    root.add(shadow);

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
    );

    return { root, bodyGroup, boostFlame, turretGroup, muzzleFlash };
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

      visual.turretGroup.rotation.y = vehicle.aimAngle - vehicle.heading;
      visual.muzzleFlash.visible = vehicle.muzzleFlashTimer > 0;
      if (visual.muzzleFlash.visible) {
        const s = 0.8 + ((this.flamePulseTime * 40) % 0.55);
        visual.muzzleFlash.scale.setScalar(s);
      }

      visual.boostFlame.visible = vehicle.isBoosting;
      if (vehicle.isBoosting) {
        const pulse = 0.88 + Math.sin(this.flamePulseTime * 38) * 0.18;
        visual.boostFlame.scale.set(1, 1, pulse);
      }
    }

    for (const [id, visual] of this.vehicleVisuals) {
      if (!this.activeVehicleIds.has(id)) {
        this.scene.remove(visual.root);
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

      const focusX = this.cameraTargetX + this.currentAimShiftX;
      const focusZ = this.cameraTargetZ + this.currentAimShiftZ;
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

      if (!primary.autoMode && aimWorldPoint) {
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

  private handleResize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public dispose(): void {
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
