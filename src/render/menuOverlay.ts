import {
  DEFAULT_DIFFICULTY,
  DEFAULT_DURATION_MINUTES,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DURATION_OPTIONS,
  type DifficultyId,
  type GamePhase,
} from '../data/gameConfig';
import {
  JOYSTICK_SCALES,
  QUALITY_META,
  QUALITY_ORDER,
  type GameSettings,
  type JoystickScale,
  type QualityPreset,
} from '../data/settings';
import {
  DEFAULT_VEHICLE,
  VEHICLES,
  VEHICLE_ORDER,
  type VehicleTypeId,
} from '../data/vehicles';
import {
  DEFAULT_PRIMARY_WEAPON,
  PRIMARY_WEAPONS,
  PRIMARY_WEAPON_ORDER,
  type PrimaryWeaponId,
} from '../data/weapons';
import type { SimulationState } from '../simulation/types';
import { getUpgradeDisplaySummary } from '../simulation/world';
import { HeroPosterAnimator } from './heroPosterAnimator';
import { VehiclePreview3D } from './vehiclePreview3d';

const ENDLESS_RECORD_KEY = 'survive_the_mid_endless_best_v1';

interface EndlessRecord {
  bestSec: number;
  bestKills: number;
  bestWave: number;
}

function loadEndlessRecord(): EndlessRecord | null {
  try {
    const raw = window.localStorage.getItem(ENDLESS_RECORD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EndlessRecord>;
    if (typeof parsed.bestSec !== 'number' || !Number.isFinite(parsed.bestSec)) {
      return null;
    }
    return {
      bestSec: Math.max(0, parsed.bestSec),
      bestKills: typeof parsed.bestKills === 'number' ? parsed.bestKills : 0,
      bestWave: typeof parsed.bestWave === 'number' ? parsed.bestWave : 1,
    };
  } catch {
    return null;
  }
}

function saveEndlessRecord(rec: EndlessRecord): void {
  try {
    window.localStorage.setItem(ENDLESS_RECORD_KEY, JSON.stringify(rec));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function formatTimeMMSS(
  totalSeconds: number,
  roundMode: 'floor' | 'ceil' = 'floor',
): string {
  const safe = Math.max(0, totalSeconds);
  const clamped = roundMode === 'ceil' ? Math.ceil(safe) : Math.floor(safe);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface MenuOverlayCallbacks {
  onStart: (
    difficulty: DifficultyId,
    durationMinutes: number,
    vehicleType: VehicleTypeId,
    weaponId: PrimaryWeaponId,
  ) => void;
  onSelectVehicle?: (vehicleType: VehicleTypeId) => void;
  onSelectWeapon?: (weaponId: PrimaryWeaponId) => void;
  onStartCoopSpike?: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onSelectQuality: (preset: QualityPreset) => void;
  onToggleAutoQuality: () => boolean;
  onSelectJoystickScale: (scale: JoystickScale) => void;
  onToggleAudio: () => boolean;
  onUiClick?: () => void;
}

const ICONS = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="#141214" stroke-width="1.6" stroke-linejoin="round"><path d="M5 3.5l15 8.5L5 20.5z"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="#141214" stroke-width="1.5" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><circle cx="12" cy="12" r="3.4"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  restart:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  exit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>',
};

const KEYBOARD_DIAGRAM_SVG = `
<svg viewBox="0 0 420 156" class="comic-ctrl-svg" role="img" aria-label="Diagram kontrol keyboard dan mouse">
  <!-- Keyboard base -->
  <rect x="64" y="34" width="212" height="106" rx="8" fill="#4f6d82" stroke="#141214" stroke-width="3.5"/>
  <rect x="64" y="42" width="212" height="98" rx="6" fill="#3c5b6e" stroke="#141214" stroke-width="0"/>
  <!-- Keys -->
  <g font-family="'Segoe UI', system-ui, sans-serif" font-weight="900" text-anchor="middle" fill="#141214">
    <!-- ESC -->
    <rect x="74" y="42" width="32" height="22" rx="4" fill="#d9e4ea" stroke="#141214" stroke-width="2.5"/>
    <text x="90" y="57" font-size="9.5">ESC</text>
    <!-- W -->
    <rect x="122" y="48" width="28" height="24" rx="4" fill="#f5be3b" stroke="#141214" stroke-width="2.5"/>
    <text x="136" y="64" font-size="11">W</text>
    <!-- A S D -->
    <rect x="92" y="76" width="28" height="24" rx="4" fill="#f5be3b" stroke="#141214" stroke-width="2.5"/>
    <text x="106" y="92" font-size="11">A</text>
    <rect x="124" y="76" width="28" height="24" rx="4" fill="#f5be3b" stroke="#141214" stroke-width="2.5"/>
    <text x="138" y="92" font-size="11">S</text>
    <rect x="156" y="76" width="28" height="24" rx="4" fill="#f5be3b" stroke="#141214" stroke-width="2.5"/>
    <text x="170" y="92" font-size="11">D</text>
    <!-- R -->
    <rect x="166" y="44" width="28" height="24" rx="4" fill="#f4ebd0" stroke="#141214" stroke-width="2.5"/>
    <text x="180" y="60" font-size="11">R</text>
    <!-- T -->
    <rect x="200" y="44" width="28" height="24" rx="4" fill="#f4ebd0" stroke="#141214" stroke-width="2.5"/>
    <text x="214" y="60" font-size="11">T</text>
    <!-- SPACE -->
    <rect x="106" y="106" width="122" height="22" rx="4" fill="#d9383a" stroke="#141214" stroke-width="2.5"/>
    <text x="167" y="121" font-size="10" fill="#f4ebd0">SPASI</text>
  </g>
  <!-- Mouse -->
  <g>
    <rect x="314" y="46" width="56" height="84" rx="26" fill="#4f6d82" stroke="#141214" stroke-width="3.5"/>
    <path d="M342 46 V84 M314 84 H370" stroke="#141214" stroke-width="3"/>
    <path d="M316 74 C316 54 328 48 340.5 48 V82 H316 Z" fill="#f5be3b"/>
    <rect x="338" y="57" width="8" height="16" rx="4" fill="#f4ebd0" stroke="#141214" stroke-width="2"/>
  </g>
  <!-- Callout lines -->
  <g stroke="#141214" stroke-width="2" fill="none">
    <polyline points="74,53 56,53 56,22"/>
    <polyline points="180,44 180,22"/>
    <polyline points="214,44 214,26 254,26"/>
    <polyline points="328,58 328,22"/>
    <polyline points="92,88 56,88"/>
    <polyline points="228,117 284,117 284,142"/>
  </g>
  <!-- Callout badges -->
  <g font-family="'Segoe UI', system-ui, sans-serif" font-weight="900" font-size="10" text-anchor="middle">
    <rect x="14" y="6" width="76" height="20" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="52" y="20" fill="#141214">ESC: JEDA</text>

    <rect x="136" y="6" width="88" height="20" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="180" y="20" fill="#141214">R: RELOAD</text>

    <rect x="232" y="16" width="68" height="20" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="266" y="30" fill="#141214">T: AUTO</text>

    <rect x="304" y="6" width="110" height="20" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="359" y="20" fill="#141214">BIDIK &amp; TEMBAK</text>

    <rect x="6" y="78" width="56" height="22" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="34" y="93" fill="#141214">SETIR</text>

    <rect x="242" y="131" width="90" height="20" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="287" y="145" fill="#141214">SPASI: BOOST</text>
  </g>
</svg>
`;

const TOUCH_DIAGRAM_SVG = `
<svg viewBox="0 0 420 124" class="comic-ctrl-svg" role="img" aria-label="Diagram kontrol sentuh HP">
  <!-- Phone frame -->
  <rect x="78" y="16" width="264" height="94" rx="14" fill="#2c3a44" stroke="#141214" stroke-width="3.5"/>
  <rect x="92" y="24" width="236" height="78" rx="6" fill="#3c5b6e" stroke="#141214" stroke-width="2.5"/>
  <!-- Left move stick -->
  <circle cx="128" cy="72" r="22" fill="#f4ebd0" fill-opacity="0.28" stroke="#141214" stroke-width="2.5"/>
  <circle cx="128" cy="72" r="10" fill="#f5be3b" stroke="#141214" stroke-width="2.5"/>
  <!-- Right aim stick -->
  <circle cx="292" cy="72" r="22" fill="#f4ebd0" fill-opacity="0.28" stroke="#141214" stroke-width="2.5"/>
  <circle cx="292" cy="72" r="10" fill="#f4ebd0" stroke="#141214" stroke-width="2.5"/>
  <!-- Boost & Reload buttons -->
  <circle cx="238" cy="80" r="13" fill="#d9383a" stroke="#141214" stroke-width="2.2"/>
  <text x="238" y="83" font-family="'Segoe UI', sans-serif" font-size="6.8" font-weight="900" text-anchor="middle" fill="#f4ebd0">BST</text>
  <circle cx="242" cy="48" r="11" fill="#f5be3b" stroke="#141214" stroke-width="2.2"/>
  <text x="242" y="51" font-family="'Segoe UI', sans-serif" font-size="6.8" font-weight="900" text-anchor="middle" fill="#141214">ISI</text>
  <!-- Callout lines -->
  <g stroke="#141214" stroke-width="2" fill="none">
    <polyline points="106,72 62,72"/>
    <polyline points="314,72 346,72"/>
    <polyline points="238,93 238,110"/>
    <polyline points="242,37 242,14"/>
  </g>
  <!-- Callout badges -->
  <g font-family="'Segoe UI', system-ui, sans-serif" font-weight="900" font-size="10" text-anchor="middle">
    <rect x="6" y="61" width="60" height="22" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="36" y="76" fill="#141214">SETIR</text>

    <rect x="334" y="61" width="80" height="22" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="374" y="76" fill="#141214">BIDIK/TEMBAK</text>

    <rect x="196" y="2" width="92" height="19" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="242" y="15" fill="#141214">ISI PELURU</text>

    <rect x="204" y="102" width="68" height="19" rx="3" fill="#ffffff" stroke="#141214" stroke-width="2.2"/>
    <text x="238" y="115" fill="#141214">BOOST</text>
  </g>
</svg>
`;

export class MenuOverlay {
  private readonly menuEl: HTMLDivElement;
  private readonly homeLayoutEl: HTMLDivElement;
  private readonly dangerBadgeEl: HTMLDivElement;
  private readonly pauseEl: HTMLDivElement;
  private readonly resultEl: HTMLDivElement;
  private readonly onMenuPointerMoveBound: (event: PointerEvent) => void;
  private readonly onMenuPointerLeaveBound: () => void;

  private readonly difficultyBtns = new Map<DifficultyId, HTMLButtonElement>();
  private readonly difficultyHintEl: HTMLDivElement;
  private readonly vehicleBtns = new Map<VehicleTypeId, HTMLButtonElement>();
  private readonly vehicleHintEl: HTMLDivElement;
  private readonly weaponBtns = new Map<PrimaryWeaponId, HTMLButtonElement>();
  private readonly weaponHintEl: HTMLDivElement;
  private readonly issueStampEl: HTMLDivElement;
  private readonly heroAnimator: HeroPosterAnimator;
  private readonly vehiclePreview: VehiclePreview3D;
  private readonly previewCardEl: HTMLDivElement;
  private readonly previewTitleEl: HTMLSpanElement;
  private readonly previewPerkEl: HTMLDivElement;
  private readonly durationBtns = new Map<number, HTMLButtonElement>();
  private readonly durationHintEl: HTMLDivElement;
  private endlessRecord: EndlessRecord | null = loadEndlessRecord();
  private readonly coopBtn: HTMLButtonElement | null = null;
  private readonly coopTitleEl: HTMLSpanElement | null = null;
  private readonly coopStatusEl: HTMLDivElement;

  private readonly pauseStatusEl: HTMLDivElement;
  private readonly pauseAudioBtn: HTMLButtonElement;
  private readonly pauseQualityBtns = new Map<QualityPreset, HTMLButtonElement>();
  private readonly pauseAutoQualityBtn: HTMLButtonElement;
  private readonly pauseQualityHintEl: HTMLDivElement;
  private readonly pauseJoystickBtns = new Map<JoystickScale, HTMLButtonElement>();

  private readonly resultCardEl: HTMLDivElement;
  private readonly resultStampEl: HTMLDivElement;
  private readonly resultTitleEl: HTMLHeadingElement;
  private readonly resultSubtitleEl: HTMLParagraphElement;
  private readonly resultDiffEl: HTMLSpanElement;
  private readonly resultTimeEl: HTMLSpanElement;
  private readonly resultLevelEl: HTMLSpanElement;
  private readonly resultKillsEl: HTMLSpanElement;
  private readonly resultBuildEl: HTMLDivElement;

  private selectedDifficulty: DifficultyId = DEFAULT_DIFFICULTY;
  private selectedVehicle: VehicleTypeId = DEFAULT_VEHICLE;
  private selectedWeapon: PrimaryWeaponId = DEFAULT_PRIMARY_WEAPON;
  private selectedDuration: number = DEFAULT_DURATION_MINUTES;
  private lastPhase: GamePhase | null = null;
  private lastPauseKey = '';
  private lastResultKey = '';

  constructor(
    container: HTMLElement,
    callbacks: MenuOverlayCallbacks,
    initialSettings: GameSettings,
  ) {
    // -------- HOME MENU (COMIC SPLIT: BOXY MENU + ACTION-MOVIE POSTER) --------
    this.menuEl = document.createElement('div');
    this.menuEl.id = 'main-menu-overlay';
    this.menuEl.className = 'comic-overlay is-home-overlay';

    const homeLayout = document.createElement('div');
    homeLayout.className = 'comic-home-layout';
    homeLayout.dataset.difficulty = this.selectedDifficulty;
    this.homeLayoutEl = homeLayout;

    const leftSlab = document.createElement('div');
    leftSlab.className = 'comic-left-slab is-home';

    const topHazard = document.createElement('div');
    topHazard.className = 'comic-hazard-bar is-top';
    topHazard.setAttribute('aria-hidden', 'true');
    const bottomHazard = document.createElement('div');
    bottomHazard.className = 'comic-hazard-bar is-bottom';
    bottomHazard.setAttribute('aria-hidden', 'true');

    const brand = document.createElement('div');
    brand.className = 'comic-brand';
    const brandTag = document.createElement('div');
    brandTag.className = 'comic-brand-tag';
    brandTag.textContent = '◆ HUTAN MISTIS NUSANTARA ◆';
    const title = document.createElement('h1');
    title.className = 'comic-mega-title';
    title.textContent = 'SURVIVE THE-MID!';
    this.dangerBadgeEl = document.createElement('div');
    this.dangerBadgeEl.className = 'comic-danger-badge';
    brand.appendChild(brandTag);
    brand.appendChild(title);
    brand.appendChild(this.dangerBadgeEl);

    const menuStack = document.createElement('div');
    menuStack.className = 'comic-menu-stack';

    // 1. Primary Start Action Button
    const startBtn = this.createComicButton({
      variant: 'is-crimson',
      tilt: 'tilt-a',
      iconSvg: ICONS.play,
      title: 'MULAI AKSI!',
      caption: 'Tancap gas, tabrak gerombolan sampai fajar!',
      withArrows: true,
      stagger: 0,
      onClick: () => {
        callbacks.onStart(
          this.selectedDifficulty,
          this.selectedDuration,
          this.selectedVehicle,
          this.selectedWeapon,
        );
      },
    });

    // 2. Difficulty Box Panel
    const diffPanel = document.createElement('div');
    diffPanel.className = 'comic-box-panel is-gold tilt-b comic-slam-item';
    diffPanel.style.setProperty('--stagger', '1');
    const diffHead = document.createElement('div');
    diffHead.className = 'comic-panel-head';
    diffHead.innerHTML = `<span class="comic-btn-icon">${ICONS.bolt}</span><span class="comic-panel-title">KESULITAN!</span>`;
    const diffRow = document.createElement('div');
    diffRow.className = 'comic-chip-grid';
    for (const diffId of DIFFICULTY_ORDER) {
      const cfg = DIFFICULTIES[diffId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `comic-stamp-chip is-${diffId}`;
      btn.textContent = cfg.label.toUpperCase();
      btn.addEventListener('click', () => {
        this.selectedDifficulty = diffId;
        this.syncSelectors();
        btn.blur();
      });
      this.difficultyBtns.set(diffId, btn);
      diffRow.appendChild(btn);
    }
    this.difficultyHintEl = document.createElement('div');
    this.difficultyHintEl.className = 'comic-panel-caption';
    diffPanel.appendChild(diffHead);
    diffPanel.appendChild(diffRow);
    diffPanel.appendChild(this.difficultyHintEl);

    // 3. Duration Box Panel
    const durPanel = document.createElement('div');
    durPanel.className = 'comic-box-panel is-gold tilt-c comic-slam-item';
    durPanel.style.setProperty('--stagger', '2');
    const durHead = document.createElement('div');
    durHead.className = 'comic-panel-head';
    durHead.innerHTML = `<span class="comic-btn-icon">${ICONS.clock}</span><span class="comic-panel-title">DURASI!</span>`;
    const durRow = document.createElement('div');
    durRow.className = 'comic-chip-grid is-duration-grid';
    for (const opt of DURATION_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `comic-stamp-chip is-duration${opt.isEndless ? ' is-endless' : ''}${opt.unlocked ? '' : ' is-locked'}`;
      btn.disabled = !opt.unlocked;
      btn.textContent = opt.unlocked ? opt.label.toUpperCase() : `${opt.minutes}M 🔒`;
      if (opt.unlocked) {
        btn.addEventListener('click', () => {
          this.selectedDuration = opt.minutes;
          this.syncSelectors();
          btn.blur();
        });
      }
      this.durationBtns.set(opt.minutes, btn);
      durRow.appendChild(btn);
    }
    this.durationHintEl = document.createElement('div');
    this.durationHintEl.className = 'comic-panel-caption';
    durPanel.appendChild(durHead);
    durPanel.appendChild(durRow);
    durPanel.appendChild(this.durationHintEl);

    // 4. Compact Keycap Strip
    const keysPanel = document.createElement('div');
    keysPanel.className = 'comic-box-panel is-cream tilt-d comic-keys-strip comic-slam-item';
    keysPanel.style.setProperty('--stagger', '3');
    keysPanel.innerHTML =
      `<span class="comic-mini-key"><kbd>WASD</kbd> Setir</span>` +
      `<span class="comic-mini-key"><kbd>KLIK</kbd> Tembak</span>` +
      `<span class="comic-mini-key"><kbd>SPASI</kbd> Boost</span>` +
      `<span class="comic-mini-key"><kbd>T</kbd> Auto</span>` +
      `<span class="comic-mini-key"><kbd>ESC</kbd> Jeda</span>`;

    menuStack.appendChild(startBtn);

    if (callbacks.onStartCoopSpike) {
      const coopBtn = this.createComicButton({
        variant: 'is-teal',
        tilt: 'tilt-b',
        iconSvg: ICONS.bolt,
        title: 'UJI MABAR (2 TAB)',
        caption: 'Spike Colyseus · 2+ Van gerak bareng (butuh npm run server)',
        stagger: 1,
        onClick: () => {
          callbacks.onStartCoopSpike?.();
        },
      });
      this.coopBtn = coopBtn;
      this.coopTitleEl = coopBtn.querySelector('.comic-btn-title');
      menuStack.appendChild(coopBtn);
    }

    this.coopStatusEl = document.createElement('div');
    this.coopStatusEl.className = 'comic-coop-status';
    menuStack.appendChild(this.coopStatusEl);

    // 2. Vehicle Selection Box Panel (Van / Pikap / Truk)
    const vehPanel = document.createElement('div');
    vehPanel.className = 'comic-box-panel is-gold tilt-c comic-slam-item';
    vehPanel.style.setProperty('--stagger', '1');
    const vehHead = document.createElement('div');
    vehHead.className = 'comic-panel-head';
    vehHead.innerHTML = `<span class="comic-btn-icon">${ICONS.gear}</span><span class="comic-panel-title">KENDARAAN!</span>`;
    const vehRow = document.createElement('div');
    vehRow.className = 'comic-chip-grid';
    for (const vId of VEHICLE_ORDER) {
      const vCfg = VEHICLES[vId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `comic-stamp-chip is-vehicle is-${vId}`;
      btn.textContent = vCfg.name.toUpperCase();
      btn.addEventListener('click', () => {
        this.selectedVehicle = vId;
        this.syncSelectors();
        callbacks.onSelectVehicle?.(vId);
        btn.blur();
      });
      this.vehicleBtns.set(vId, btn);
      vehRow.appendChild(btn);
    }
    this.vehicleHintEl = document.createElement('div');
    this.vehicleHintEl.className = 'comic-panel-caption';
    vehPanel.appendChild(vehHead);
    vehPanel.appendChild(vehRow);
    vehPanel.appendChild(this.vehicleHintEl);

    menuStack.appendChild(vehPanel);

    // 2b. Primary Weapon Selector Box Panel (all 8 primary weapons!)
    const wepPanel = document.createElement('div');
    wepPanel.className = 'comic-box-panel is-gold tilt-a comic-slam-item';
    wepPanel.style.setProperty('--stagger', '1');
    const wepHead = document.createElement('div');
    wepHead.className = 'comic-panel-head';
    wepHead.innerHTML = `<span class="comic-btn-icon">${ICONS.bolt}</span><span class="comic-panel-title">SENJATA UTAMA!</span>`;
    const wepRow = document.createElement('div');
    wepRow.className = 'comic-chip-grid is-weapon-grid';
    for (const wId of PRIMARY_WEAPON_ORDER) {
      const wCfg = PRIMARY_WEAPONS[wId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'comic-stamp-chip is-weapon';
      btn.textContent = wCfg.shortLabel.toUpperCase();
      btn.title = `${wCfg.name}: ${wCfg.tagline}`;
      btn.addEventListener('click', () => {
        this.selectedWeapon = wId;
        this.syncSelectors();
        callbacks.onSelectWeapon?.(wId);
        btn.blur();
      });
      this.weaponBtns.set(wId, btn);
      wepRow.appendChild(btn);
    }
    this.weaponHintEl = document.createElement('div');
    this.weaponHintEl.className = 'comic-panel-caption';
    wepPanel.appendChild(wepHead);
    wepPanel.appendChild(wepRow);
    wepPanel.appendChild(this.weaponHintEl);

    menuStack.appendChild(wepPanel);
    menuStack.appendChild(diffPanel);
    menuStack.appendChild(durPanel);
    menuStack.appendChild(keysPanel);
    leftSlab.appendChild(topHazard);
    leftSlab.appendChild(brand);
    leftSlab.appendChild(menuStack);
    leftSlab.appendChild(bottomHazard);

    // Right Column: Live Sunburst + Parallax Framed Action-Movie Comic Poster
    const heroStage = document.createElement('div');
    heroStage.className = 'comic-hero-stage';

    const sunburst = document.createElement('div');
    sunburst.className = 'comic-sunburst';
    sunburst.setAttribute('aria-hidden', 'true');

    const posterFrame = document.createElement('div');
    posterFrame.className = 'comic-poster-frame';

    const issueStamp = document.createElement('div');
    issueStamp.className = 'comic-issue-stamp';
    issueStamp.textContent = 'EDISI MALAM #01 · VAN SURVIVOR';
    this.issueStampEl = issueStamp;

    const sfxBadge = document.createElement('div');
    sfxBadge.className = 'comic-sfx-burst';
    sfxBadge.textContent = 'BRAKK!!';

    const sfxGun = document.createElement('div');
    sfxGun.className = 'comic-sfx-burst is-gun';
    sfxGun.textContent = 'DOR! DOR!';

    const muzzleFlare = document.createElement('div');
    muzzleFlare.className = 'comic-muzzle-flare';
    muzzleFlare.setAttribute('aria-hidden', 'true');

    const heroImg = document.createElement('img');
    heroImg.className = 'comic-poster-img';
    heroImg.src = '/images/menu_hero.jpg';
    heroImg.alt = 'Survivor Van menabrak monster sambil menembak di hutan berkabut';
    heroImg.draggable = false;

    const narratorStrip = document.createElement('div');
    narratorStrip.className = 'comic-narrator-strip';
    const tickerTrack = document.createElement('div');
    tickerTrack.className = 'comic-ticker-track';
    const tickerCopy =
      '★ 14 MONSTER NUSANTARA ★ 5 BOSS HINGGA BUTO IJO ★ 10 / 15 / 20 MENIT & TANPA BATAS ∞ ★ GAS POL SAMPAI FAJAR ';
    tickerTrack.innerHTML = `<span>${tickerCopy}</span><span aria-hidden="true">${tickerCopy}</span>`;
    narratorStrip.appendChild(tickerTrack);

    posterFrame.appendChild(issueStamp);
    posterFrame.appendChild(sfxBadge);
    posterFrame.appendChild(sfxGun);
    posterFrame.appendChild(muzzleFlare);
    posterFrame.appendChild(heroImg);
    posterFrame.appendChild(narratorStrip);
    this.heroAnimator = new HeroPosterAnimator(posterFrame);

    // Slow-rotating 3D Vehicle Garage Preview Card (drag to spin + expand toggle)
    this.previewCardEl = document.createElement('div');
    this.previewCardEl.className = 'comic-veh-preview';

    const prevHead = document.createElement('div');
    prevHead.className = 'comic-veh-preview-head';
    this.previewTitleEl = document.createElement('span');
    this.previewTitleEl.className = 'comic-veh-preview-title';
    this.previewTitleEl.textContent = 'GARASI 3D · VAN';
    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'comic-veh-preview-expand-btn';
    expandBtn.title = 'Perbesar / Perkecil Preview 3D';
    expandBtn.textContent = '⛶';
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const expanded = this.previewCardEl.classList.toggle('is-expanded');
      expandBtn.textContent = expanded ? '✕' : '⛶';
      expandBtn.blur();
    });
    prevHead.appendChild(this.previewTitleEl);
    prevHead.appendChild(expandBtn);

    const prevViewport = document.createElement('div');
    prevViewport.className = 'comic-veh-preview-viewport';
    this.vehiclePreview = new VehiclePreview3D(prevViewport, this.selectedVehicle);

    this.previewPerkEl = document.createElement('div');
    this.previewPerkEl.className = 'comic-veh-preview-foot';

    this.previewCardEl.appendChild(prevHead);
    this.previewCardEl.appendChild(prevViewport);
    this.previewCardEl.appendChild(this.previewPerkEl);

    heroStage.appendChild(sunburst);
    heroStage.appendChild(posterFrame);
    heroStage.appendChild(this.previewCardEl);

    homeLayout.appendChild(leftSlab);
    homeLayout.appendChild(heroStage);
    this.menuEl.appendChild(homeLayout);
    container.appendChild(this.menuEl);

    this.onMenuPointerMoveBound = (event) => {
      const rect = this.menuEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const py = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      this.menuEl.style.setProperty('--px', px.toFixed(3));
      this.menuEl.style.setProperty('--py', py.toFixed(3));
    };
    this.onMenuPointerLeaveBound = () => {
      this.menuEl.style.setProperty('--px', '0');
      this.menuEl.style.setProperty('--py', '0');
    };
    this.menuEl.addEventListener('pointermove', this.onMenuPointerMoveBound, {
      passive: true,
    });
    this.menuEl.addEventListener('pointerleave', this.onMenuPointerLeaveBound);

    // -------- PAUSE OVERLAY (MATCHES REFERENCE: LEFT STACK + RIGHT CONTROLS) --------
    this.pauseEl = document.createElement('div');
    this.pauseEl.id = 'pause-overlay';
    this.pauseEl.className = 'comic-overlay is-pause-overlay';

    const pauseLayout = document.createElement('div');
    pauseLayout.className = 'comic-pause-layout';

    const pauseLeft = document.createElement('div');
    pauseLeft.className = 'comic-left-slab is-pause';

    const pauseBrand = document.createElement('div');
    pauseBrand.className = 'comic-brand';
    const pauseTitle = document.createElement('h2');
    pauseTitle.className = 'comic-mega-title is-pause-title';
    pauseTitle.textContent = 'GAME PAUSED';
    const pauseMetaRow = document.createElement('div');
    pauseMetaRow.className = 'comic-pause-meta-row';
    this.pauseStatusEl = document.createElement('div');
    this.pauseStatusEl.className = 'comic-status-tape';
    this.pauseStatusEl.textContent = 'MODE NORMAL · SISA 10:00';
    this.pauseAudioBtn = document.createElement('button');
    this.pauseAudioBtn.type = 'button';
    this.pauseAudioBtn.className = 'comic-mini-toggle';
    this.pauseAudioBtn.addEventListener('click', () => {
      const enabled = callbacks.onToggleAudio();
      this.setAudioEnabled(enabled);
      callbacks.onUiClick?.();
      this.pauseAudioBtn.blur();
    });
    pauseMetaRow.appendChild(this.pauseStatusEl);
    pauseMetaRow.appendChild(this.pauseAudioBtn);
    pauseBrand.appendChild(pauseTitle);
    pauseBrand.appendChild(pauseMetaRow);

    const pauseStack = document.createElement('div');
    pauseStack.className = 'comic-menu-stack';

    const resumeBtn = this.createComicButton({
      variant: 'is-gold',
      tilt: 'tilt-a',
      iconSvg: ICONS.play,
      title: 'LANJUTKAN!',
      caption: 'Ayo tancap gas lagi, malam masih panjang!',
      withArrows: true,
      stagger: 0,
      onClick: () => callbacks.onResume(),
    });

    const settingsBox = document.createElement('div');
    settingsBox.className = 'comic-box-panel is-gold tilt-b is-pause-settings comic-slam-item';
    settingsBox.style.setProperty('--stagger', '1');

    const settingsHead = document.createElement('div');
    settingsHead.className = 'comic-panel-head';
    settingsHead.innerHTML = `<span class="comic-btn-icon">${ICONS.gear}</span><span class="comic-panel-title">PENGATURAN</span>`;
    this.pauseAutoQualityBtn = document.createElement('button');
    this.pauseAutoQualityBtn.type = 'button';
    this.pauseAutoQualityBtn.className = 'comic-mini-toggle is-auto-fps';
    this.pauseAutoQualityBtn.addEventListener('click', () => {
      const enabled = callbacks.onToggleAutoQuality();
      this.setAutoQuality(enabled);
      callbacks.onUiClick?.();
      this.pauseAutoQualityBtn.blur();
    });
    settingsHead.appendChild(this.pauseAutoQualityBtn);

    const gfxRow = document.createElement('div');
    gfxRow.className = 'comic-setting-row';
    const gfxLabel = document.createElement('span');
    gfxLabel.className = 'comic-setting-label';
    gfxLabel.textContent = 'GRAFIS';
    const gfxPills = document.createElement('div');
    gfxPills.className = 'comic-setting-pills';
    for (const preset of QUALITY_ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'comic-setting-pill';
      btn.textContent = QUALITY_META[preset].label;
      btn.addEventListener('click', () => {
        callbacks.onSelectQuality(preset);
        this.setQualityPreset(preset);
        btn.blur();
      });
      this.pauseQualityBtns.set(preset, btn);
      gfxPills.appendChild(btn);
    }
    gfxRow.appendChild(gfxLabel);
    gfxRow.appendChild(gfxPills);

    this.pauseQualityHintEl = document.createElement('div');
    this.pauseQualityHintEl.className = 'comic-setting-hint';

    const joyRow = document.createElement('div');
    joyRow.className = 'comic-setting-row';
    const joyLabel = document.createElement('span');
    joyLabel.className = 'comic-setting-label';
    joyLabel.textContent = 'JOYSTICK';
    const joyPills = document.createElement('div');
    joyPills.className = 'comic-setting-pills';
    for (const entry of JOYSTICK_SCALES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'comic-setting-pill';
      btn.textContent = entry.label;
      btn.title = `Ukuran joystick ${Math.round(entry.scale * 100)}%`;
      btn.addEventListener('click', () => {
        callbacks.onSelectJoystickScale(entry.scale);
        this.setJoystickScale(entry.scale);
        btn.blur();
      });
      this.pauseJoystickBtns.set(entry.scale, btn);
      joyPills.appendChild(btn);
    }
    joyRow.appendChild(joyLabel);
    joyRow.appendChild(joyPills);

    settingsBox.appendChild(settingsHead);
    settingsBox.appendChild(gfxRow);
    settingsBox.appendChild(this.pauseQualityHintEl);
    settingsBox.appendChild(joyRow);

    const restartBtn = this.createComicButton({
      variant: 'is-gold',
      tilt: 'tilt-c',
      iconSvg: ICONS.restart,
      title: 'ULANGI!',
      caption: 'Mulai dari nol dengan tantangan yang sama...',
      stagger: 2,
      onClick: () => callbacks.onRestart(),
    });

    const exitBtn = this.createComicButton({
      variant: 'is-crimson',
      tilt: 'tilt-d',
      iconSvg: ICONS.exit,
      title: 'MENU UTAMA!',
      caption: '...serius? Sudah mau kabur duluan?',
      stagger: 3,
      onClick: () => callbacks.onReturnToMenu(),
    });

    pauseStack.appendChild(resumeBtn);
    pauseStack.appendChild(settingsBox);
    pauseStack.appendChild(restartBtn);
    pauseStack.appendChild(exitBtn);
    pauseLeft.appendChild(pauseBrand);
    pauseLeft.appendChild(pauseStack);

    // Right Column: Comic CONTROLS Board
    const controlsBoard = document.createElement('div');
    controlsBoard.className = 'comic-controls-panel';

    const controlsTitle = document.createElement('div');
    controlsTitle.className = 'comic-controls-title';
    controlsTitle.textContent = 'KONTROL';

    const kbBox = document.createElement('div');
    kbBox.className = 'comic-controls-box';
    kbBox.innerHTML =
      `<div class="comic-controls-sub">KEYBOARD / MOUSE</div>` +
      KEYBOARD_DIAGRAM_SVG;

    const touchBox = document.createElement('div');
    touchBox.className = 'comic-controls-box';
    touchBox.innerHTML =
      `<div class="comic-controls-sub">KONTROL HP / SENTUH</div>` +
      TOUCH_DIAGRAM_SVG;

    controlsBoard.appendChild(controlsTitle);
    controlsBoard.appendChild(kbBox);
    controlsBoard.appendChild(touchBox);

    pauseLayout.appendChild(pauseLeft);
    pauseLayout.appendChild(controlsBoard);
    this.pauseEl.appendChild(pauseLayout);
    container.appendChild(this.pauseEl);

    // -------- RESULT OVERLAY (VICTORY / DEFEAT — COMIC SPLASH CARD) --------
    this.resultEl = document.createElement('div');
    this.resultEl.id = 'result-overlay';
    this.resultEl.className = 'comic-overlay is-result-overlay';

    this.resultCardEl = document.createElement('div');
    this.resultCardEl.className = 'comic-result-card';

    const resultHeader = document.createElement('div');
    resultHeader.className = 'comic-result-header';
    this.resultStampEl = document.createElement('div');
    this.resultStampEl.className = 'comic-result-stamp';
    this.resultTitleEl = document.createElement('h2');
    this.resultTitleEl.className = 'comic-mega-title is-result-title';
    this.resultSubtitleEl = document.createElement('p');
    this.resultSubtitleEl.className = 'comic-result-subtitle';
    resultHeader.appendChild(this.resultStampEl);
    resultHeader.appendChild(this.resultTitleEl);
    resultHeader.appendChild(this.resultSubtitleEl);

    const statsGrid = document.createElement('div');
    statsGrid.className = 'comic-result-stats';
    this.resultDiffEl = this.createStatBox(statsGrid, 'KESULITAN');
    this.resultTimeEl = this.createStatBox(statsGrid, 'WAKTU');
    this.resultLevelEl = this.createStatBox(statsGrid, 'LEVEL');
    this.resultKillsEl = this.createStatBox(statsGrid, 'KILL');

    const buildBox = document.createElement('div');
    buildBox.className = 'comic-result-build';
    const buildLabel = document.createElement('div');
    buildLabel.className = 'comic-controls-sub';
    buildLabel.textContent = 'SUSUNAN PUSAKA';
    this.resultBuildEl = document.createElement('div');
    this.resultBuildEl.className = 'comic-result-build-strip';
    buildBox.appendChild(buildLabel);
    buildBox.appendChild(this.resultBuildEl);

    const resultActions = document.createElement('div');
    resultActions.className = 'comic-result-actions';
    const playAgainBtn = this.createComicButton({
      variant: 'is-crimson',
      tilt: 'tilt-a',
      iconSvg: ICONS.restart,
      title: 'MAIN LAGI!',
      caption: 'Gas lagi dan pecahkan rekor terbaikmu! (Enter)',
      onClick: () => callbacks.onRestart(),
    });
    const resultMenuBtn = this.createComicButton({
      variant: 'is-gold',
      tilt: 'tilt-b',
      iconSvg: ICONS.exit,
      title: 'MENU UTAMA',
      caption: 'Ganti kesulitan atau durasi bertahan',
      onClick: () => callbacks.onReturnToMenu(),
    });
    resultActions.appendChild(playAgainBtn);
    resultActions.appendChild(resultMenuBtn);

    this.resultCardEl.appendChild(resultHeader);
    this.resultCardEl.appendChild(statsGrid);
    this.resultCardEl.appendChild(buildBox);
    this.resultCardEl.appendChild(resultActions);
    this.resultEl.appendChild(this.resultCardEl);
    container.appendChild(this.resultEl);

    this.setQualityPreset(initialSettings.quality);
    this.setAutoQuality(initialSettings.autoQuality);
    this.setJoystickScale(initialSettings.joystickScale);
    this.setAudioEnabled(initialSettings.audioEnabled);
    this.syncSelectors();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.pauseAudioBtn.textContent = enabled ? 'AUDIO: ON' : 'AUDIO: OFF';
    this.pauseAudioBtn.classList.toggle('is-muted', !enabled);
  }

  public setCoopStatus(text: string | null, isError = false): void {
    if (!text) {
      this.coopStatusEl.textContent = '';
      this.coopStatusEl.classList.remove('is-visible', 'is-error');
      return;
    }
    this.coopStatusEl.textContent = text;
    this.coopStatusEl.classList.add('is-visible');
    this.coopStatusEl.classList.toggle('is-error', isError);
  }

  public setCoopBusy(busy: boolean): void {
    if (this.coopBtn) {
      this.coopBtn.disabled = busy;
      this.coopBtn.classList.toggle('is-busy', busy);
    }
    if (this.coopTitleEl) {
      this.coopTitleEl.textContent = busy
        ? 'MENGHUBUNGKAN...'
        : 'UJI MABAR (2 TAB)';
    }
  }

  public setQualityPreset(preset: QualityPreset): void {
    for (const [id, btn] of this.pauseQualityBtns) {
      btn.classList.toggle('is-active', id === preset);
    }
    this.pauseQualityHintEl.textContent = QUALITY_META[preset].description;
  }

  public setAutoQuality(enabled: boolean): void {
    this.pauseAutoQualityBtn.textContent = enabled ? 'AUTO: ON' : 'AUTO: OFF';
    this.pauseAutoQualityBtn.classList.toggle('is-muted', !enabled);
    this.pauseAutoQualityBtn.title = enabled
      ? 'Otomatis turunkan kualitas grafik jika FPS < 28'
      : 'Kualitas grafik dikunci manual';
  }

  public setJoystickScale(scale: JoystickScale): void {
    for (const [s, btn] of this.pauseJoystickBtns) {
      btn.classList.toggle('is-active', s === scale);
    }
  }

  public setVfxEnabled(enabled: boolean): void {
    this.setQualityPreset(enabled ? 'tinggi' : 'rendah');
  }

  public getSelectedDifficulty(): DifficultyId {
    return this.selectedDifficulty;
  }

  public getSelectedVehicle(): VehicleTypeId {
    return this.selectedVehicle;
  }

  public getSelectedWeapon(): PrimaryWeaponId {
    return this.selectedWeapon;
  }

  public getSelectedDuration(): number {
    return this.selectedDuration;
  }

  public update(state: Readonly<SimulationState>): void {
    if (state.phase !== this.lastPhase) {
      this.lastPhase = state.phase;
      this.menuEl.classList.toggle('is-visible', state.phase === 'menu');
      this.heroAnimator.setActive(state.phase === 'menu');
      this.vehiclePreview.setActive(state.phase === 'menu');
      this.pauseEl.classList.toggle('is-visible', state.phase === 'paused');
      this.resultEl.classList.toggle(
        'is-visible',
        state.phase === 'victory' || state.phase === 'defeat',
      );
      if (state.phase === 'menu') {
        this.selectedDifficulty = state.difficulty;
        this.selectedVehicle = state.selectedVehicleType;
        this.selectedWeapon = state.selectedWeaponId;
        this.syncSelectors();
      }
      this.lastPauseKey = '';
      this.lastResultKey = '';
    }

    if (state.phase === 'paused') {
      const key = state.isEndless
        ? `endless:${state.difficulty}:${Math.floor(state.elapsedTime)}:${state.endlessWave}:${state.level}:${state.killCount}`
        : `${state.difficulty}:${Math.ceil(Math.max(0, state.targetDurationSec - state.elapsedTime))}:${state.level}:${state.killCount}`;
      if (key !== this.lastPauseKey) {
        this.lastPauseKey = key;
        const diff = DIFFICULTIES[state.difficulty];
        if (state.isEndless) {
          this.pauseStatusEl.textContent = `TANPA BATAS · BERTAHAN ${formatTimeMMSS(state.elapsedTime, 'floor')} · G${state.endlessWave} · LV ${state.level} · ☠ ${state.killCount}`;
        } else {
          const remSec = Math.ceil(
            Math.max(0, state.targetDurationSec - state.elapsedTime),
          );
          this.pauseStatusEl.textContent = `MODE ${diff.label.toUpperCase()} · SISA ${formatTimeMMSS(remSec, 'floor')} · LV ${state.level} · ☠ ${state.killCount}`;
        }
      }
    } else if (state.phase === 'victory' || state.phase === 'defeat') {
      const isWin = state.phase === 'victory';
      const shownElapsed =
        state.isEndless || !isWin
          ? state.isEndless
            ? state.elapsedTime
            : Math.min(state.elapsedTime, state.targetDurationSec)
          : state.targetDurationSec;
      const key = `${state.phase}:${state.isEndless ? 1 : 0}:${state.endlessWave}:${state.difficulty}:${Math.floor(shownElapsed)}:${state.level}:${state.killCount}`;
      if (key !== this.lastResultKey) {
        this.lastResultKey = key;
        const diff = DIFFICULTIES[state.difficulty];
        if (state.isEndless) {
          const prevBest = this.endlessRecord?.bestSec ?? 0;
          const isNewBest = Math.floor(shownElapsed) > Math.floor(prevBest);
          if (isNewBest) {
            this.endlessRecord = {
              bestSec: shownElapsed,
              bestKills: state.killCount,
              bestWave: state.endlessWave,
            };
            saveEndlessRecord(this.endlessRecord);
          }
          const vName = VEHICLES[state.selectedVehicleType].name;
          this.resultCardEl.classList.toggle('is-victory', isNewBest);
          this.resultCardEl.classList.toggle('is-defeat', !isNewBest);
          this.resultStampEl.textContent = isNewBest ? 'REKOR BARU!' : 'SURVIVAL SELESAI';
          this.resultTitleEl.textContent = `BERTAHAN ${formatTimeMMSS(shownElapsed, 'floor')}!`;
          this.resultSubtitleEl.textContent = `${vName} tumbang di Gelombang ${state.endlessWave}. ${
            isNewBest
              ? 'Rekor bertahan hidup terbaik berhasil dipecahkan!'
              : `Rekor terbaik: ${formatTimeMMSS(prevBest, 'floor')}.`
          }`;
          this.resultDiffEl.textContent = `${diff.label.toUpperCase()} ∞`;
          this.resultTimeEl.textContent = `${formatTimeMMSS(shownElapsed, 'floor')} (G${state.endlessWave})`;
        } else {
          this.resultCardEl.classList.toggle('is-victory', isWin);
          this.resultCardEl.classList.toggle('is-defeat', !isWin);
          this.resultStampEl.textContent = isWin ? 'MENANG!' : 'KALAH!';
          this.resultTitleEl.textContent = isWin ? 'FAJAR TIBA!' : 'VAN HANCUR!';
          this.resultSubtitleEl.textContent = isWin
            ? 'Kamu berhasil menembus malam Hutan Mistis hingga pagi menyingsing!'
            : 'Gerombolan malam menelan kendaraanmu sebelum fajar sempat tiba...';
          this.resultDiffEl.textContent = diff.label.toUpperCase();
          this.resultTimeEl.textContent = `${formatTimeMMSS(shownElapsed, 'floor')} / ${formatTimeMMSS(state.targetDurationSec, 'floor')}`;
        }
        this.resultLevelEl.textContent = `LV ${state.level}`;
        this.resultKillsEl.textContent = String(state.killCount);

        this.resultBuildEl.textContent = '';
        const primary = state.vehicles[0];
        if (primary) {
          const summary = getUpgradeDisplaySummary(primary);
          for (let i = 0; i < summary.length; i += 1) {
            const chip = document.createElement('span');
            chip.className = 'comic-build-chip';
            chip.textContent = summary[i];
            this.resultBuildEl.appendChild(chip);
          }
        }
      }
    }
  }

  public dispose(): void {
    this.heroAnimator.dispose();
    this.vehiclePreview.dispose();
    this.menuEl.removeEventListener('pointermove', this.onMenuPointerMoveBound);
    this.menuEl.removeEventListener('pointerleave', this.onMenuPointerLeaveBound);
    this.menuEl.remove();
    this.pauseEl.remove();
    this.resultEl.remove();
  }

  private createComicButton(opts: {
    variant: 'is-gold' | 'is-crimson' | 'is-teal';
    tilt: 'tilt-a' | 'tilt-b' | 'tilt-c' | 'tilt-d';
    iconSvg: string;
    title: string;
    caption: string;
    withArrows?: boolean;
    stagger?: number;
    onClick: () => void;
  }): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `comic-action-btn ${opts.variant} ${opts.tilt} comic-slam-item`;
    if (opts.stagger !== undefined) {
      btn.style.setProperty('--stagger', String(opts.stagger));
    }
    btn.innerHTML =
      `<span class="comic-btn-icon">${opts.iconSvg}</span>` +
      `<span class="comic-btn-body">` +
      `<span class="comic-btn-title"></span>` +
      `<span class="comic-btn-caption"></span>` +
      `</span>` +
      (opts.withArrows
        ? `<span class="comic-go-arrows" aria-hidden="true">▶▶</span>`
        : '');
    btn.querySelector('.comic-btn-title')!.textContent = opts.title;
    btn.querySelector('.comic-btn-caption')!.textContent = opts.caption;
    btn.addEventListener('click', () => {
      opts.onClick();
      btn.blur();
    });
    return btn;
  }

  private syncSelectors(): void {
    for (const [minutes, btn] of this.durationBtns) {
      btn.classList.toggle('is-selected', minutes === this.selectedDuration);
    }
    for (const [diffId, btn] of this.difficultyBtns) {
      btn.classList.toggle('is-selected', diffId === this.selectedDifficulty);
    }
    for (const [vId, btn] of this.vehicleBtns) {
      btn.classList.toggle('is-selected', vId === this.selectedVehicle);
    }
    for (const [wId, btn] of this.weaponBtns) {
      btn.classList.toggle('is-selected', wId === this.selectedWeapon);
    }
    const wCfg = PRIMARY_WEAPONS[this.selectedWeapon];
    this.weaponHintEl.textContent = `${wCfg.name} — ${wCfg.tagline}`;
    this.vehiclePreview.setWeapon(this.selectedWeapon);
    const vCfg = VEHICLES[this.selectedVehicle];
    this.vehicleHintEl.textContent = `HP ${vCfg.maxHp} · Speed ${vCfg.maxSpeed.toFixed(1)} · ${vCfg.perkLabel}`;
    this.previewTitleEl.textContent = `GARASI 3D · ${vCfg.name.toUpperCase()}`;
    this.previewPerkEl.textContent = `${vCfg.tagline} · ${vCfg.perkLabel} (geser putar)`;
    this.vehiclePreview.setVehicle(this.selectedVehicle);

    if (this.selectedDuration <= 0) {
      this.endlessRecord = loadEndlessRecord();
      const recText = this.endlessRecord
        ? ` · Rekor: ${formatTimeMMSS(this.endlessRecord.bestSec, 'floor')} (G${this.endlessRecord.bestWave})`
        : '';
      this.durationHintEl.textContent = `Bertahan sampai mobil hancur! 5 boss bergantian tiap 2 mnt${recText}.`;
    } else if (this.selectedDuration === 10) {
      this.durationHintEl.textContent =
        'Mode 10 Menit · XP 1.6× · Gelombang cepat & 5 boss hingga Buto Ijo!';
    } else if (this.selectedDuration === 15) {
      this.durationHintEl.textContent =
        'Mode 15 Menit · XP 1.25× · Tempo seimbang, 14 monster & 5 boss.';
    } else {
      this.durationHintEl.textContent =
        'Mode 20 Menit · XP 1.0× · Jadwal penuh Nusantara hingga Buto Ijo!';
    }

    this.issueStampEl.textContent =
      this.selectedVehicle === 'truk'
        ? 'EDISI MALAM #01 · TRUK BAJA'
        : this.selectedVehicle === 'pikap'
          ? 'EDISI MALAM #01 · PIKAP TURBO'
          : 'EDISI MALAM #01 · VAN SURVIVOR';
    this.homeLayoutEl.dataset.difficulty = this.selectedDifficulty;
    this.dangerBadgeEl.className = `comic-danger-badge is-${this.selectedDifficulty}`;
    this.dangerBadgeEl.textContent =
      this.selectedDifficulty === 'mudah'
        ? 'BAHAYA: AMAN SENTOSA ★'
        : this.selectedDifficulty === 'normal'
          ? 'BAHAYA: SIAGA MALAM ★★'
          : 'BAHAYA: NERAKA HUTAN!! ★★★';
    const cfg = DIFFICULTIES[this.selectedDifficulty];
    this.difficultyHintEl.textContent = `${cfg.tagline} (HP ${Math.round(cfg.enemyHpMul * 100)}% · DMG ${Math.round(cfg.enemyDamageMul * 100)}% · Boss ${Math.round(cfg.bossHpMul * 100)}% · XP ${Math.round(cfg.xpMul * 100)}%)`;
  }

  private createStatBox(parent: HTMLElement, label: string): HTMLSpanElement {
    const box = document.createElement('div');
    box.className = 'comic-stat-box';
    const lbl = document.createElement('span');
    lbl.className = 'comic-stat-label';
    lbl.textContent = label;
    const val = document.createElement('span');
    val.className = 'comic-stat-value';
    val.textContent = '-';
    box.appendChild(lbl);
    box.appendChild(val);
    parent.appendChild(box);
    return val;
  }
}
