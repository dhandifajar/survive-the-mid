import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VEHICLE_MODELS, WEAPON_PACKS } from '../data/assets';
import { VEHICLES, VEHICLE_ORDER, type VehicleTypeId } from '../data/vehicles';
import {
  DEFAULT_PRIMARY_WEAPON,
  PRIMARY_WEAPONS,
  PRIMARY_WEAPON_ORDER,
  type PrimaryWeaponId,
} from '../data/weapons';

// Lightweight 3D showroom turntable for the Home Menu vehicle selector.
// Auto-pauses requestAnimationFrame when hidden so gameplay pays zero CPU/GPU cost.
export class VehiclePreview3D {
  private readonly hostEl: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly turntable = new THREE.Group();
  private readonly vehicleHolder = new THREE.Group();
  private readonly models = new Map<VehicleTypeId, THREE.Group>();
  private readonly weaponTemplates = new Map<PrimaryWeaponId, THREE.Object3D>();
  private previewWeaponObj: THREE.Object3D | null = null;
  private currentWeapon: PrimaryWeaponId = DEFAULT_PRIMARY_WEAPON;
  private readonly resizeObserver: ResizeObserver | null = null;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private currentType: VehicleTypeId;
  private active = false;
  private disposed = false;
  private rafId = 0;
  private lastTime = 0;
  private popScale = 1;
  private dragging = false;
  private dragLastX = 0;
  private dragResumeDelay = 0;
  private targetCamPos = new THREE.Vector3(4.8, 2.7, 5.2);

  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: () => void;

  constructor(hostEl: HTMLElement, initialVehicle: VehicleTypeId) {
    this.hostEl = hostEl;
    this.currentType = initialVehicle;
    this.camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.2, 40);
    this.camera.position.copy(this.targetCamPos);
    this.camera.lookAt(0, 0.95, 0);

    try {
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.className = 'comic-veh-preview-canvas';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      this.hostEl.appendChild(renderer.domElement);
      this.renderer = renderer;
    } catch {
      this.onPointerDownBound = () => {};
      this.onPointerMoveBound = () => {};
      this.onPointerUpBound = () => {};
      return;
    }

    // 3-point moonlit showroom lighting
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.1);
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
    keyLight.position.set(5.5, 7.5, 6.0);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.45);
    rimLight.position.set(-5.0, 4.0, -5.5);
    const warmBounce = new THREE.PointLight(0xf59e0b, 1.2, 12, 1.5);
    warmBounce.position.set(2.5, 1.2, 3.2);
    this.scene.add(hemi, keyLight, rimLight, warmBounce);

    // Metallic pedestal + glowing accent ring
    const baseGeo = new THREE.CylinderGeometry(2.65, 2.85, 0.24, 36);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.65,
    });
    const pedestal = new THREE.Mesh(baseGeo, baseMat);
    pedestal.position.y = -0.12;
    this.turntable.add(pedestal);

    const ringGeo = new THREE.RingGeometry(2.56, 2.68, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf5be3b,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.01;
    this.turntable.add(ring);

    const innerRingGeo = new THREE.RingGeometry(1.75, 1.82, 36);
    innerRingGeo.rotateX(-Math.PI / 2);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.position.y = 0.012;
    this.turntable.add(innerRing);

    this.turntable.add(this.vehicleHolder);
    this.turntable.rotation.y = -0.58;
    this.scene.add(this.turntable);
    this.disposables.push(baseGeo, baseMat, ringGeo, ringMat, innerRingGeo, innerRingMat);

    this.onPointerDownBound = (e) => {
      this.dragging = true;
      this.dragLastX = e.clientX;
      this.dragResumeDelay = 1.6;
      e.stopPropagation();
    };
    this.onPointerMoveBound = (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragLastX;
      this.dragLastX = e.clientX;
      this.turntable.rotation.y += dx * 0.012;
      this.dragResumeDelay = 1.6;
    };
    this.onPointerUpBound = () => {
      this.dragging = false;
    };

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
    window.addEventListener('pointerup', this.onPointerUpBound);

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.resize())
        : null;
    this.resizeObserver?.observe(this.hostEl);
    this.resize();

    this.updateCameraForVehicle(initialVehicle);
    this.loadModels();
  }

  private loadModels(): void {
    const loader = new GLTFLoader();
    for (const typeId of VEHICLE_ORDER) {
      const url = VEHICLE_MODELS[typeId];
      loader.load(
        url,
        (gltf) => {
          if (this.disposed) return;
          const cfg = VEHICLES[typeId];
          const root = gltf.scene.clone(true);
          root.scale.setScalar(cfg.visualScale);

          // Mirror Truk's twin-barrel automated cab roof turret inside preview
          if (cfg.hasAuxRoofTurret) {
            const aux = new THREE.Group();
            aux.position.set(0, cfg.roofMountPos.y, cfg.roofMountPos.z);
            const baseGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.22, 10);
            const baseMat = new THREE.MeshStandardMaterial({
              color: 0x334155,
              metalness: 0.72,
              roughness: 0.35,
            });
            aux.add(new THREE.Mesh(baseGeo, baseMat));
            const housingGeo = new THREE.BoxGeometry(0.48, 0.26, 0.56);
            const housing = new THREE.Mesh(housingGeo, baseMat);
            housing.position.set(0, 0.18, 0);
            aux.add(housing);
            const barrelGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.05, 8);
            barrelGeo.rotateX(Math.PI / 2);
            const barrelMat = new THREE.MeshStandardMaterial({
              color: 0x1e293b,
              metalness: 0.85,
              roughness: 0.25,
            });
            for (const bx of [-0.14, 0.14]) {
              const b = new THREE.Mesh(barrelGeo, barrelMat);
              b.position.set(bx, 0.18, -0.62);
              aux.add(b);
            }
            root.add(aux);
            this.disposables.push(baseGeo, baseMat, housingGeo, barrelGeo, barrelMat);
          }

          this.models.set(typeId, root);
          if (this.currentType === typeId) {
            this.mountCurrentModel();
          }
        },
        undefined,
        () => {
          // Non-fatal: GameRenderer already reports missing GLB assets
        },
      );
    }

    loader.load(
      WEAPON_PACKS.primary,
      (gltf) => {
        if (this.disposed) return;
        for (const wId of PRIMARY_WEAPON_ORDER) {
          const obj = gltf.scene.getObjectByName(PRIMARY_WEAPONS[wId].glbNode);
          if (obj) this.weaponTemplates.set(wId, obj);
        }
        this.mountWeaponOverlay();
      },
      undefined,
      () => {},
    );
  }

  private mountWeaponOverlay(): void {
    if (this.previewWeaponObj) {
      this.previewWeaponObj.removeFromParent();
      this.previewWeaponObj = null;
    }
    if (this.currentWeapon === 'machine_gun') return;
    const model = this.models.get(this.currentType);
    const tpl = this.weaponTemplates.get(this.currentWeapon);
    if (!model || !tpl) return;
    const pivot = model.getObjectByName('TurretPivot') ?? model;
    const clone = tpl.clone(true);
    clone.position.set(0, 0.42, -0.35);
    clone.scale.setScalar(1.35);
    pivot.add(clone);
    this.previewWeaponObj = clone;
  }

  public setWeapon(weaponId: PrimaryWeaponId): void {
    if (this.currentWeapon === weaponId) return;
    this.currentWeapon = weaponId;
    this.mountWeaponOverlay();
  }

  private updateCameraForVehicle(typeId: VehicleTypeId): void {
    if (typeId === 'truk') {
      this.targetCamPos.set(5.9, 3.25, 6.4);
    } else if (typeId === 'pikap') {
      this.targetCamPos.set(4.65, 2.55, 5.0);
    } else {
      this.targetCamPos.set(4.85, 2.75, 5.25);
    }
  }

  private mountCurrentModel(): void {
    this.vehicleHolder.clear();
    const model = this.models.get(this.currentType);
    if (model) {
      this.vehicleHolder.add(model);
      this.popScale = 0.84;
      this.mountWeaponOverlay();
    }
  }

  public setVehicle(typeId: VehicleTypeId): void {
    if (this.currentType === typeId && this.vehicleHolder.children.length > 0) {
      return;
    }
    this.currentType = typeId;
    this.updateCameraForVehicle(typeId);
    this.mountCurrentModel();
  }

  private resize(): void {
    if (!this.renderer) return;
    const rect = this.hostEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public setActive(active: boolean): void {
    if (this.disposed || !this.renderer || this.active === active) {
      return;
    }
    this.active = active;
    if (active) {
      this.resize();
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private readonly tick = (now: number): void => {
    if (!this.active || this.disposed || !this.renderer) {
      return;
    }
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (!this.dragging) {
      if (this.dragResumeDelay > 0) {
        this.dragResumeDelay -= dt;
      } else {
        this.turntable.rotation.y += dt * 0.52;
      }
    }

    if (this.popScale < 1) {
      this.popScale = Math.min(1, this.popScale + (1 - this.popScale) * Math.min(1, dt * 12) + dt * 0.15);
      this.vehicleHolder.scale.setScalar(this.popScale);
    }

    const camBlend = Math.min(1, dt * 6);
    this.camera.position.lerp(this.targetCamPos, camBlend);
    this.camera.lookAt(0, this.currentType === 'truk' ? 1.15 : 0.85, 0);

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
      this.renderer.forceContextLoss();
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    for (let i = 0; i < this.disposables.length; i += 1) {
      this.disposables[i].dispose();
    }
    this.disposables.length = 0;
    this.models.clear();
  }
}
