import * as THREE from 'three';
import { CAMERA_PRESETS, type CameraMode } from '../data/camera';
import { VEHICLES } from '../data/vehicles';
import type { SimulationState, VehicleState } from '../simulation/types';

const FLOOR_SIZE = 160;
const MINOR_GRID_DIVISIONS = 80;
const MINOR_GRID_CELL_SIZE = FLOOR_SIZE / MINOR_GRID_DIVISIONS; // 2
const MAJOR_GRID_DIVISIONS = 16;
const MAJOR_GRID_CELL_SIZE = FLOOR_SIZE / MAJOR_GRID_DIVISIONS; // 10

function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = (angle + Math.PI) % twoPi;
  if (wrapped < 0) {
    wrapped += twoPi;
  }
  return wrapped - Math.PI;
}

function shortestAngleDiff(current: number, target: number): number {
  return normalizeAngle(target - current);
}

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
  private minorGrid!: THREE.GridHelper;
  private majorGrid!: THREE.GridHelper;

  private cameraMode: CameraMode = 'fixed';
  private cameraInitialized = false;
  private cameraTargetX = 0;
  private cameraTargetZ = 0;
  private currentCameraYaw = 0;
  private currentCameraPitch = (CAMERA_PRESETS.fixed.pitchDeg * Math.PI) / 180;
  private currentCameraDistance = CAMERA_PRESETS.fixed.baseDistance;
  private currentLookAhead = CAMERA_PRESETS.fixed.lookAhead;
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
      this.currentCameraDistance * Math.sin(this.currentCameraPitch),
      this.currentCameraDistance * Math.cos(this.currentCameraPitch),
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

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public toggleCameraMode(): CameraMode {
    this.cameraMode = this.cameraMode === 'fixed' ? 'follow' : 'fixed';
    return this.cameraMode;
  }

  public getCameraYaw(): number {
    return this.currentCameraYaw;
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
      const preset = CAMERA_PRESETS[this.cameraMode];
      const targetPitch = (preset.pitchDeg * Math.PI) / 180;
      const targetYaw = this.cameraMode === 'follow' ? primary.heading : 0;
      const targetDistance =
        preset.baseDistance +
        Math.min(primary.speed / config.maxSpeed, 1.8) * preset.speedZoomFactor;
      const targetLookAhead = preset.lookAhead;

      if (!this.cameraInitialized) {
        this.cameraInitialized = true;
        this.cameraTargetX = primary.position.x;
        this.cameraTargetZ = primary.position.z;
        this.currentCameraYaw = targetYaw;
        this.currentCameraPitch = targetPitch;
        this.currentCameraDistance = targetDistance;
        this.currentLookAhead = targetLookAhead;
      } else {
        const followBlend = 1 - Math.exp(-preset.followDamping * dt);
        const zoomBlend = 1 - Math.exp(-preset.zoomDamping * dt);
        const yawBlend = 1 - Math.exp(-preset.yawDamping * dt);
        const pitchBlend = 1 - Math.exp(-preset.pitchDamping * dt);

        this.cameraTargetX +=
          (primary.position.x - this.cameraTargetX) * followBlend;
        this.cameraTargetZ +=
          (primary.position.z - this.cameraTargetZ) * followBlend;
        this.currentCameraDistance +=
          (targetDistance - this.currentCameraDistance) * zoomBlend;
        this.currentCameraPitch +=
          (targetPitch - this.currentCameraPitch) * pitchBlend;
        this.currentLookAhead +=
          (targetLookAhead - this.currentLookAhead) * pitchBlend;

        const yawDiff = shortestAngleDiff(this.currentCameraYaw, targetYaw);
        this.currentCameraYaw = normalizeAngle(
          this.currentCameraYaw + yawDiff * yawBlend,
        );
        if (
          this.cameraMode === 'fixed' &&
          Math.abs(this.currentCameraYaw) < 0.0005
        ) {
          this.currentCameraYaw = 0;
        }
      }

      const sinYaw = Math.sin(this.currentCameraYaw);
      const cosYaw = Math.cos(this.currentCameraYaw);
      const focusX = this.cameraTargetX - sinYaw * this.currentLookAhead;
      const focusZ = this.cameraTargetZ - cosYaw * this.currentLookAhead;
      const horizDist =
        this.currentCameraDistance * Math.cos(this.currentCameraPitch);
      const offsetY =
        this.currentCameraDistance * Math.sin(this.currentCameraPitch);

      this.camera.position.set(
        focusX + sinYaw * horizDist,
        offsetY,
        focusZ + cosYaw * horizDist,
      );
      this.camera.lookAt(focusX, 0, focusZ);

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
