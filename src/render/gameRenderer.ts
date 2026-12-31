import * as THREE from 'three';
import { VEHICLES } from '../data/vehicles';
import type { SimulationState, VehicleState } from '../simulation/types';

const CAMERA_PITCH_RAD = (65 * Math.PI) / 180;
const CAMERA_SIN_PITCH = Math.sin(CAMERA_PITCH_RAD);
const CAMERA_COS_PITCH = Math.cos(CAMERA_PITCH_RAD);
const CAMERA_BASE_DISTANCE = 24;
const CAMERA_SPEED_ZOOM_FACTOR = 3.2;
const FLOOR_SIZE = 160;
const GRID_DIVISIONS = 80;
const GRID_CELL_SIZE = FLOOR_SIZE / GRID_DIVISIONS;

interface VehicleVisual {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  boostFlame: THREE.Mesh;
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

  private floorMesh!: THREE.Mesh;
  private gridHelper!: THREE.GridHelper;
  private cameraInitialized = false;
  private cameraTargetX = 0;
  private cameraTargetZ = 0;
  private currentCameraDistance = CAMERA_BASE_DISTANCE;
  private flamePulseTime = 0;

  constructor(container: HTMLElement) {
    this.container = container;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 32, 88);

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    this.camera.position.set(
      0,
      CAMERA_BASE_DISTANCE * CAMERA_SIN_PITCH,
      CAMERA_BASE_DISTANCE * CAMERA_COS_PITCH,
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

    this.onResizeBound = () => this.handleResize();
    window.addEventListener('resize', this.onResizeBound);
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

    this.gridHelper = new THREE.GridHelper(
      FLOOR_SIZE,
      GRID_DIVISIONS,
      0x334155,
      0x223042,
    );
    this.gridHelper.position.y = 0.01;
    this.scene.add(this.gridHelper);

    this.disposables.push(floorGeometry, floorMaterial, this.gridHelper);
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
      shadowGeometry,
      shadowMaterial,
    );

    return { root, bodyGroup, boostFlame };
  }

  public render(state: Readonly<SimulationState>, dt: number): void {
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

    const primary = state.vehicles[0];
    if (primary) {
      const config = VEHICLES[primary.typeId];
      const targetDistance =
        CAMERA_BASE_DISTANCE +
        Math.min(primary.speed / config.maxSpeed, 1.8) * CAMERA_SPEED_ZOOM_FACTOR;

      if (!this.cameraInitialized) {
        this.cameraInitialized = true;
        this.cameraTargetX = primary.position.x;
        this.cameraTargetZ = primary.position.z;
        this.currentCameraDistance = targetDistance;
      } else {
        const followBlend = 1 - Math.exp(-10 * dt);
        const zoomBlend = 1 - Math.exp(-5 * dt);
        this.cameraTargetX += (primary.position.x - this.cameraTargetX) * followBlend;
        this.cameraTargetZ += (primary.position.z - this.cameraTargetZ) * followBlend;
        this.currentCameraDistance +=
          (targetDistance - this.currentCameraDistance) * zoomBlend;
      }

      const offsetY = this.currentCameraDistance * CAMERA_SIN_PITCH;
      const offsetZ = this.currentCameraDistance * CAMERA_COS_PITCH;
      this.camera.position.set(
        this.cameraTargetX,
        offsetY,
        this.cameraTargetZ + offsetZ,
      );
      this.camera.lookAt(this.cameraTargetX, 0, this.cameraTargetZ);

      // Snap floor & grid to cell boundaries for seamless infinite driving
      const snapX =
        Math.round(primary.position.x / GRID_CELL_SIZE) * GRID_CELL_SIZE;
      const snapZ =
        Math.round(primary.position.z / GRID_CELL_SIZE) * GRID_CELL_SIZE;
      this.floorMesh.position.set(snapX, 0, snapZ);
      this.gridHelper.position.set(snapX, 0.01, snapZ);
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
