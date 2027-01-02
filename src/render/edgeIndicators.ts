import { POI_CONFIGS, type PoiTypeId } from '../data/map';
import { MONSTERS } from '../data/monsters';
import type { SimulationState } from '../simulation/types';

export interface ProjectedScreenPoint {
  x: number;
  y: number;
  inFront: boolean;
  width: number;
  height: number;
}

type IndicatorKind = 'boss' | 'revive' | 'ally' | PoiTypeId;

interface IndicatorTarget {
  kind: IndicatorKind;
  label: string;
  x: number;
  z: number;
  dist: number;
}

const MAX_INDICATORS = 8;

export class EdgeIndicators {
  private readonly root: HTMLDivElement;
  private readonly slots: Array<{
    el: HTMLDivElement;
    arrowEl: HTMLSpanElement;
    labelEl: HTMLSpanElement;
    distEl: HTMLSpanElement;
    lastKind: string;
    lastLabel: string;
    lastDist: string;
  }> = [];
  private readonly targets: IndicatorTarget[] = [];
  private readonly proj: ProjectedScreenPoint = {
    x: 0,
    y: 0,
    inFront: true,
    width: 1,
    height: 1,
  };

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'edge-indicators';

    for (let i = 0; i < MAX_INDICATORS; i += 1) {
      const el = document.createElement('div');
      el.className = 'edge-indicator';
      el.style.display = 'none';

      const arrowEl = document.createElement('span');
      arrowEl.className = 'edge-arrow';
      arrowEl.textContent = '▶';

      const textWrap = document.createElement('span');
      textWrap.className = 'edge-text';

      const labelEl = document.createElement('span');
      labelEl.className = 'edge-label';

      const distEl = document.createElement('span');
      distEl.className = 'edge-dist';

      textWrap.appendChild(labelEl);
      textWrap.appendChild(distEl);
      el.appendChild(arrowEl);
      el.appendChild(textWrap);
      this.root.appendChild(el);

      this.slots.push({
        el,
        arrowEl,
        labelEl,
        distEl,
        lastKind: '',
        lastLabel: '',
        lastDist: '',
      });
    }

    container.appendChild(this.root);
  }

  public update(
    state: Readonly<SimulationState>,
    localVehicleId: string,
    project: (x: number, y: number, z: number, out: ProjectedScreenPoint) => void,
  ): void {
    const visible = state.phase === 'playing' && !state.isPausedForLevelUp;
    if (!visible) {
      for (let i = 0; i < this.slots.length; i += 1) {
        this.slots[i].el.style.display = 'none';
      }
      return;
    }

    const focus =
      state.vehicles.find((v) => v.id === localVehicleId) ?? state.vehicles[0];
    if (!focus) {
      return;
    }

    const targets = this.targets;
    targets.length = 0;

    // 1. Priority: Active Boss
    if (state.activeBossIndex !== -1) {
      const boss = state.enemies[state.activeBossIndex];
      if (boss && boss.active) {
        const d = Math.hypot(
          boss.position.x - focus.position.x,
          boss.position.z - focus.position.z,
        );
        targets.push({
          kind: 'boss',
          label: MONSTERS[boss.typeId].name.toUpperCase(),
          x: boss.position.x,
          z: boss.position.z,
          dist: d,
        });
      }
    }

    // 2. Priority: Co-op Teammates (downed teammates flagged first for urgent REVIVE!)
    if (state.vehicles.length > 1) {
      for (let i = 0; i < state.vehicles.length; i += 1) {
        const v = state.vehicles[i];
        if (v.id === focus.id || !v.destroyed) continue;
        const d = Math.hypot(
          v.position.x - focus.position.x,
          v.position.z - focus.position.z,
        );
        targets.push({
          kind: 'revive',
          label: `${(v.displayName ?? 'REKAN').toUpperCase()} · REVIVE`,
          x: v.position.x,
          z: v.position.z,
          dist: d,
        });
      }
      for (let i = 0; i < state.vehicles.length; i += 1) {
        const v = state.vehicles[i];
        if (v.id === focus.id || v.destroyed) continue;
        const d = Math.hypot(
          v.position.x - focus.position.x,
          v.position.z - focus.position.z,
        );
        targets.push({
          kind: 'ally',
          label: v.disconnected
            ? `${(v.displayName ?? 'REKAN').toUpperCase()} · AUTO`
            : (v.displayName ?? 'REKAN').toUpperCase(),
          x: v.position.x,
          z: v.position.z,
          dist: d,
        });
      }
    }

    // 3. Priority: Up to 4 nearest unclaimed POIs
    const pois = state.chunkMap.activePois;
    const poiCandidates: IndicatorTarget[] = [];
    for (let i = 0; i < pois.length; i += 1) {
      const poi = pois[i];
      if (poi.claimed) continue;
      const d = Math.hypot(poi.x - focus.position.x, poi.z - focus.position.z);
      poiCandidates.push({
        kind: poi.typeId,
        label: POI_CONFIGS[poi.typeId].shortLabel,
        x: poi.x,
        z: poi.z,
        dist: d,
      });
    }
    poiCandidates.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < poiCandidates.length && i < 4 && targets.length < MAX_INDICATORS; i += 1) {
      targets.push(poiCandidates[i]);
    }

    let writeIdx = 0;
    for (let i = 0; i < targets.length && writeIdx < this.slots.length; i += 1) {
      const t = targets[i];
      project(t.x, 1.5, t.z, this.proj);
      const w = this.proj.width;
      const h = this.proj.height;
      let sx = this.proj.x;
      let sy = this.proj.y;

      const onScreen =
        this.proj.inFront &&
        sx >= 44 &&
        sx <= w - 44 &&
        sy >= 52 &&
        sy <= h - 48;
      if (onScreen) {
        continue;
      }

      if (!this.proj.inFront) {
        sx = w - sx;
        sy = h - sy;
      }

      const cx = w * 0.5;
      const cy = h * 0.5;
      let dx = sx - cx;
      let dy = sy - cy;
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        dy = -1;
      }
      const angle = Math.atan2(dy, dx);

      const maxX = Math.max(40, cx - 54);
      const maxY = Math.max(40, cy - 64);
      const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : Infinity;
      const scaleY = Math.abs(dy) > 0.001 ? maxY / Math.abs(dy) : Infinity;
      const s = Math.min(scaleX, scaleY);
      const edgeX = cx + dx * s;
      const edgeY = cy + dy * s;

      const slot = this.slots[writeIdx];
      slot.el.style.display = 'flex';
      slot.el.style.transform = `translate3d(${edgeX.toFixed(1)}px, ${edgeY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      slot.arrowEl.style.transform = `rotate(${((angle * 180) / Math.PI).toFixed(1)}deg)`;

      if (slot.lastKind !== t.kind) {
        slot.lastKind = t.kind;
        slot.el.className = `edge-indicator is-${t.kind}`;
      }
      if (slot.lastLabel !== t.label) {
        slot.lastLabel = t.label;
        slot.labelEl.textContent = t.label;
      }
      const distStr = `${Math.round(t.dist)}m`;
      if (slot.lastDist !== distStr) {
        slot.lastDist = distStr;
        slot.distEl.textContent = distStr;
      }
      writeIdx += 1;
    }

    for (let i = writeIdx; i < this.slots.length; i += 1) {
      this.slots[i].el.style.display = 'none';
    }
  }

  public dispose(): void {
    this.root.remove();
  }
}
