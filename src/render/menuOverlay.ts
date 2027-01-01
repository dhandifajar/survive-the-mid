import {
  DEFAULT_DIFFICULTY,
  DEFAULT_DURATION_MINUTES,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DURATION_OPTIONS,
  type DifficultyId,
  type GamePhase,
} from '../data/gameConfig';
import type { SimulationState } from '../simulation/types';
import { getUpgradeDisplaySummary } from '../simulation/world';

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
  onStart: (difficulty: DifficultyId, durationMinutes: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
}

export class MenuOverlay {
  private readonly menuEl: HTMLDivElement;
  private readonly pauseEl: HTMLDivElement;
  private readonly resultEl: HTMLDivElement;

  private readonly difficultyBtns = new Map<DifficultyId, HTMLButtonElement>();
  private readonly difficultyHintEl: HTMLDivElement;
  private readonly durationBtns = new Map<number, HTMLButtonElement>();

  private readonly pauseMetaEl: HTMLDivElement;
  private readonly pauseStatsEl: HTMLDivElement;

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
  private selectedDuration: number = DEFAULT_DURATION_MINUTES;
  private lastPhase: GamePhase | null = null;
  private lastPauseKey = '';
  private lastResultKey = '';

  constructor(container: HTMLElement, callbacks: MenuOverlayCallbacks) {
    // -------- MAIN MENU --------
    this.menuEl = document.createElement('div');
    this.menuEl.id = 'main-menu-overlay';
    this.menuEl.className = 'paper-overlay';

    const menuCard = document.createElement('div');
    menuCard.className = 'paper-card menu-card';
    this.appendCorners(menuCard);

    const crest = document.createElement('div');
    crest.className = 'paper-crest';
    crest.textContent = '◆ HUTAN MISTIS NUSANTARA ◆';

    const title = document.createElement('h1');
    title.className = 'menu-title';
    title.textContent = 'SURVIVE THE-MID';

    const subtitle = document.createElement('p');
    subtitle.className = 'paper-subtitle';
    subtitle.textContent =
      'Tembus kegelapan hutan, kumpulkan pusaka, dan bertahan hingga fajar tiba.';

    const divider1 = this.createDivider();

    // Duration selector
    const durSection = document.createElement('div');
    durSection.className = 'menu-section';
    const durLabel = document.createElement('div');
    durLabel.className = 'menu-section-label';
    durLabel.textContent = 'DURASI BERTAHAN';
    const durRow = document.createElement('div');
    durRow.className = 'menu-chip-row';

    for (const opt of DURATION_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `paper-chip${opt.unlocked ? '' : ' is-locked'}`;
      btn.disabled = !opt.unlocked;
      btn.innerHTML = opt.unlocked
        ? `<span>${opt.label}</span>`
        : `<span>${opt.label}</span><small>SEGERA</small>`;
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
    durSection.appendChild(durLabel);
    durSection.appendChild(durRow);

    // Difficulty selector
    const diffSection = document.createElement('div');
    diffSection.className = 'menu-section';
    const diffLabel = document.createElement('div');
    diffLabel.className = 'menu-section-label';
    diffLabel.textContent = 'TINGKAT KESULITAN';
    const diffRow = document.createElement('div');
    diffRow.className = 'menu-diff-row';

    for (const diffId of DIFFICULTY_ORDER) {
      const cfg = DIFFICULTIES[diffId];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `paper-diff-btn is-${diffId}`;
      btn.innerHTML =
        `<span class="diff-name">${cfg.label.toUpperCase()}</span>` +
        `<span class="diff-stats">HP ${Math.round(cfg.enemyHpMul * 100)}% · DMG ${Math.round(cfg.enemyDamageMul * 100)}%</span>`;
      btn.addEventListener('click', () => {
        this.selectedDifficulty = diffId;
        this.syncSelectors();
        btn.blur();
      });
      this.difficultyBtns.set(diffId, btn);
      diffRow.appendChild(btn);
    }

    this.difficultyHintEl = document.createElement('div');
    this.difficultyHintEl.className = 'menu-diff-hint';
    diffSection.appendChild(diffLabel);
    diffSection.appendChild(diffRow);
    diffSection.appendChild(this.difficultyHintEl);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'paper-cta-btn';
    startBtn.textContent = 'MULAI BERTAHAN';
    startBtn.addEventListener('click', () => {
      callbacks.onStart(this.selectedDifficulty, this.selectedDuration);
      startBtn.blur();
    });

    const menuFooter = document.createElement('div');
    menuFooter.className = 'menu-footer-note';
    menuFooter.textContent =
      'PC: WASD Setir · Klik Tembak · R Reload · Spasi Boost · T Auto · Esc Jeda';

    menuCard.appendChild(crest);
    menuCard.appendChild(title);
    menuCard.appendChild(subtitle);
    menuCard.appendChild(divider1);
    menuCard.appendChild(durSection);
    menuCard.appendChild(diffSection);
    menuCard.appendChild(startBtn);
    menuCard.appendChild(menuFooter);
    this.menuEl.appendChild(menuCard);
    container.appendChild(this.menuEl);

    // -------- PAUSE OVERLAY --------
    this.pauseEl = document.createElement('div');
    this.pauseEl.id = 'pause-overlay';
    this.pauseEl.className = 'paper-overlay';

    const pauseCard = document.createElement('div');
    pauseCard.className = 'paper-card pause-card';
    this.appendCorners(pauseCard);

    const pauseCrest = document.createElement('div');
    pauseCrest.className = 'paper-crest';
    pauseCrest.textContent = '◆ PERJALANAN DIHENTIKAN ◆';

    const pauseTitle = document.createElement('h2');
    pauseTitle.className = 'pause-title';
    pauseTitle.textContent = 'JEDA';

    this.pauseMetaEl = document.createElement('div');
    this.pauseMetaEl.className = 'pause-meta';

    this.pauseStatsEl = document.createElement('div');
    this.pauseStatsEl.className = 'pause-stats';

    const pauseActions = document.createElement('div');
    pauseActions.className = 'paper-btn-stack';

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'paper-cta-btn';
    resumeBtn.textContent = 'LANJUTKAN (Esc)';
    resumeBtn.addEventListener('click', () => {
      callbacks.onResume();
      resumeBtn.blur();
    });

    const pauseRow = document.createElement('div');
    pauseRow.className = 'paper-btn-row';

    const pauseRestartBtn = document.createElement('button');
    pauseRestartBtn.type = 'button';
    pauseRestartBtn.className = 'paper-secondary-btn';
    pauseRestartBtn.textContent = 'ULANGI';
    pauseRestartBtn.addEventListener('click', () => {
      callbacks.onRestart();
      pauseRestartBtn.blur();
    });

    const pauseMenuBtn = document.createElement('button');
    pauseMenuBtn.type = 'button';
    pauseMenuBtn.className = 'paper-secondary-btn';
    pauseMenuBtn.textContent = 'MENU UTAMA';
    pauseMenuBtn.addEventListener('click', () => {
      callbacks.onReturnToMenu();
      pauseMenuBtn.blur();
    });

    pauseRow.appendChild(pauseRestartBtn);
    pauseRow.appendChild(pauseMenuBtn);
    pauseActions.appendChild(resumeBtn);
    pauseActions.appendChild(pauseRow);

    pauseCard.appendChild(pauseCrest);
    pauseCard.appendChild(pauseTitle);
    pauseCard.appendChild(this.pauseMetaEl);
    pauseCard.appendChild(this.createDivider());
    pauseCard.appendChild(this.pauseStatsEl);
    pauseCard.appendChild(pauseActions);
    this.pauseEl.appendChild(pauseCard);
    container.appendChild(this.pauseEl);

    // -------- RESULT OVERLAY (VICTORY / DEFEAT) --------
    this.resultEl = document.createElement('div');
    this.resultEl.id = 'result-overlay';
    this.resultEl.className = 'paper-overlay';

    this.resultCardEl = document.createElement('div');
    this.resultCardEl.className = 'paper-card result-card';
    this.appendCorners(this.resultCardEl);

    this.resultStampEl = document.createElement('div');
    this.resultStampEl.className = 'result-stamp';

    this.resultTitleEl = document.createElement('h2');
    this.resultTitleEl.className = 'result-title';

    this.resultSubtitleEl = document.createElement('p');
    this.resultSubtitleEl.className = 'paper-subtitle';

    const statsGrid = document.createElement('div');
    statsGrid.className = 'result-stats-grid';
    this.resultDiffEl = this.createStatBox(statsGrid, 'KESULITAN');
    this.resultTimeEl = this.createStatBox(statsGrid, 'WAKTU');
    this.resultLevelEl = this.createStatBox(statsGrid, 'LEVEL');
    this.resultKillsEl = this.createStatBox(statsGrid, 'KILL');

    const buildLabel = document.createElement('div');
    buildLabel.className = 'menu-section-label result-build-label';
    buildLabel.textContent = 'SUSUNAN PUSAKA';
    this.resultBuildEl = document.createElement('div');
    this.resultBuildEl.className = 'result-build-strip';

    const resultActions = document.createElement('div');
    resultActions.className = 'paper-btn-stack';

    const playAgainBtn = document.createElement('button');
    playAgainBtn.type = 'button';
    playAgainBtn.className = 'paper-cta-btn';
    playAgainBtn.textContent = 'MAIN LAGI (Enter)';
    playAgainBtn.addEventListener('click', () => {
      callbacks.onRestart();
      playAgainBtn.blur();
    });

    const resultMenuBtn = document.createElement('button');
    resultMenuBtn.type = 'button';
    resultMenuBtn.className = 'paper-secondary-btn';
    resultMenuBtn.textContent = 'KEMBALI KE MENU';
    resultMenuBtn.addEventListener('click', () => {
      callbacks.onReturnToMenu();
      resultMenuBtn.blur();
    });

    resultActions.appendChild(playAgainBtn);
    resultActions.appendChild(resultMenuBtn);

    this.resultCardEl.appendChild(this.resultStampEl);
    this.resultCardEl.appendChild(this.resultTitleEl);
    this.resultCardEl.appendChild(this.resultSubtitleEl);
    this.resultCardEl.appendChild(this.createDivider());
    this.resultCardEl.appendChild(statsGrid);
    this.resultCardEl.appendChild(buildLabel);
    this.resultCardEl.appendChild(this.resultBuildEl);
    this.resultCardEl.appendChild(resultActions);
    this.resultEl.appendChild(this.resultCardEl);
    container.appendChild(this.resultEl);

    this.syncSelectors();
  }

  public getSelectedDifficulty(): DifficultyId {
    return this.selectedDifficulty;
  }

  public getSelectedDuration(): number {
    return this.selectedDuration;
  }

  public update(state: Readonly<SimulationState>): void {
    if (state.phase !== this.lastPhase) {
      this.lastPhase = state.phase;
      this.menuEl.classList.toggle('is-visible', state.phase === 'menu');
      this.pauseEl.classList.toggle('is-visible', state.phase === 'paused');
      this.resultEl.classList.toggle(
        'is-visible',
        state.phase === 'victory' || state.phase === 'defeat',
      );
      if (state.phase === 'menu') {
        this.selectedDifficulty = state.difficulty;
        this.syncSelectors();
      }
      this.lastPauseKey = '';
      this.lastResultKey = '';
    }

    if (state.phase === 'paused') {
      const remSec = Math.ceil(
        Math.max(0, state.targetDurationSec - state.elapsedTime),
      );
      const key = `${state.difficulty}:${remSec}:${state.level}:${state.killCount}`;
      if (key !== this.lastPauseKey) {
        this.lastPauseKey = key;
        const diff = DIFFICULTIES[state.difficulty];
        this.pauseMetaEl.textContent = `Mode ${diff.label} · Sisa ${formatTimeMMSS(remSec, 'floor')}`;
        this.pauseStatsEl.textContent = `Level ${state.level} · ☠ ${state.killCount} monster`;
      }
    } else if (state.phase === 'victory' || state.phase === 'defeat') {
      const isWin = state.phase === 'victory';
      const shownElapsed = isWin
        ? state.targetDurationSec
        : Math.min(state.elapsedTime, state.targetDurationSec);
      const key = `${state.phase}:${state.difficulty}:${Math.floor(shownElapsed)}:${state.level}:${state.killCount}`;
      if (key !== this.lastResultKey) {
        this.lastResultKey = key;
        const diff = DIFFICULTIES[state.difficulty];
        this.resultCardEl.classList.toggle('is-victory', isWin);
        this.resultCardEl.classList.toggle('is-defeat', !isWin);
        this.resultStampEl.textContent = isWin ? 'MENANG' : 'KALAH';
        this.resultTitleEl.textContent = isWin
          ? 'FAJAR TIBA!'
          : 'KENDARAAN HANCUR';
        this.resultSubtitleEl.textContent = isWin
          ? 'Kamu berhasil menembus malam Hutan Mistis hingga pagi menyingsing.'
          : 'Gerombolan malam menelan kendaraanmu sebelum fajar sempat tiba.';
        this.resultDiffEl.textContent = diff.label.toUpperCase();
        this.resultTimeEl.textContent = `${formatTimeMMSS(shownElapsed, 'floor')} / ${formatTimeMMSS(state.targetDurationSec, 'floor')}`;
        this.resultLevelEl.textContent = `LV ${state.level}`;
        this.resultKillsEl.textContent = String(state.killCount);

        this.resultBuildEl.textContent = '';
        const primary = state.vehicles[0];
        if (primary) {
          const summary = getUpgradeDisplaySummary(primary);
          for (let i = 0; i < summary.length; i += 1) {
            const chip = document.createElement('span');
            chip.className = 'result-build-chip';
            chip.textContent = summary[i];
            this.resultBuildEl.appendChild(chip);
          }
        }
      }
    }
  }

  public dispose(): void {
    this.menuEl.remove();
    this.pauseEl.remove();
    this.resultEl.remove();
  }

  private syncSelectors(): void {
    for (const [minutes, btn] of this.durationBtns) {
      btn.classList.toggle('is-selected', minutes === this.selectedDuration);
    }
    for (const [diffId, btn] of this.difficultyBtns) {
      btn.classList.toggle('is-selected', diffId === this.selectedDifficulty);
    }
    const cfg = DIFFICULTIES[this.selectedDifficulty];
    this.difficultyHintEl.textContent = `${cfg.tagline} (Boss HP ${Math.round(cfg.bossHpMul * 100)}% · XP ${Math.round(cfg.xpMul * 100)}%)`;
  }

  private appendCorners(parent: HTMLElement): void {
    const names = ['tl', 'tr', 'bl', 'br'];
    for (let i = 0; i < names.length; i += 1) {
      const c = document.createElement('span');
      c.className = `tarot-corner ${names[i]}`;
      c.setAttribute('aria-hidden', 'true');
      parent.appendChild(c);
    }
  }

  private createDivider(): HTMLDivElement {
    const d = document.createElement('div');
    d.className = 'tarot-divider paper-divider';
    d.setAttribute('aria-hidden', 'true');
    d.textContent = '◆';
    return d;
  }

  private createStatBox(parent: HTMLElement, label: string): HTMLSpanElement {
    const box = document.createElement('div');
    box.className = 'result-stat-box';
    const lbl = document.createElement('span');
    lbl.className = 'result-stat-label';
    lbl.textContent = label;
    const val = document.createElement('span');
    val.className = 'result-stat-value';
    val.textContent = '-';
    box.appendChild(lbl);
    box.appendChild(val);
    parent.appendChild(box);
    return val;
  }
}
