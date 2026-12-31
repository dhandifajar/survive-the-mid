import * as THREE from 'three';
import { VEHICLES } from '../data/vehicles';
import type { SimulationState, VehicleState } from '../simulation/types';

const CAMERA_PITCH_RAD = (65 * Math.PI) / 180;
const CAMERA_DISTANCE = 24;
const CAMERA_OFFSET_Y = CAMERA_DISTANCE * Math.sin(CAMERA_PITCH_RAD);
const CAMERA_OFFSET_Z = CAMERA_DISTANCE * Math.cos(CAMERA_PITCH_RAD);

export class GameRenderer {
  private readonly container: HTMLElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly vehicleMeshes = new Map<string, THREE.Group>();
  private readonly activeVehicleIds = new Set<string>();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly onResizeBound: () => void;

  constructor(container: HTMLElement) {
    this.container = container;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 30, 85);

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    this.camera.position.set(0, CAMERA_OFFSET_Y, CAMERA_OFFSET_Z);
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
    const floorGeometry = new THREE.PlaneGeometry(160, 160);
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a2634,
      roughness: 0.92,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(160, 80, 0x334155, 0x223042);
    grid.position.y = 0.01;
    this.scene.add(grid);

    this.disposables.push(floorGeometry, floorMaterial, grid);
  }

  private createVehicleMesh(vehicle: VehicleState): THREE.Group {
    const group = new THREE.Group();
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
    group.add(body);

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
    group.add(windshield);

    const headlightGeometry = new THREE.BoxGeometry(
      vehicle.width * 0.72,
      0.16,
      0.1,
    );
    const headlightMaterial = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const headlights = new THREE.Mesh(headlightGeometry, headlightMaterial);
    headlights.position.set(0, vehicle.height * 0.28, -vehicle.length / 2 - 0.05);
    group.add(headlights);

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
    group.add(shadow);

    this.disposables.push(
      bodyGeometry,
      bodyMaterial,
      windshieldGeometry,
      windshieldMaterial,
      headlightGeometry,
      headlightMaterial,
      shadowGeometry,
      shadowMaterial,
    );

    return group;
  }

  public render(state: Readonly<SimulationState>): void {
    this.activeVehicleIds.clear();

    for (let i = 0; i < state.vehicles.length; i += 1) {
      const vehicle = state.vehicles[i];
      this.activeVehicleIds.add(vehicle.id);

      let mesh = this.vehicleMeshes.get(vehicle.id);
      if (!mesh) {
        mesh = this.createVehicleMesh(vehicle);
        this.vehicleMeshes.set(vehicle.id, mesh);
        this.scene.add(mesh);
      }

      mesh.position.set(vehicle.position.x, 0, vehicle.position.z);
      mesh.rotation.y = vehicle.heading;
    }

    for (const [id, mesh] of this.vehicleMeshes) {
      if (!this.activeVehicleIds.has(id)) {
        this.scene.remove(mesh);
        this.vehicleMeshes.delete(id);
      }
    }

    const primary = state.vehicles[0];
    if (primary) {
      this.camera.position.set(
        primary.position.x,
        CAMERA_OFFSET_Y,
        primary.position.z + CAMERA_OFFSET_Z,
      );
      this.camera.lookAt(primary.position.x, 0, primary.position.z);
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
    this.vehicleMeshes.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
