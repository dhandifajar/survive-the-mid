import {
  MAX_AUTO_WEAPONS,
  MAX_ITEM_LEVEL,
  MAX_PASSIVE_MODULES,
  getUpgradeStatDeltas,
  type UpgradeId,
} from '../data/upgrades';
import type { SimulationState } from '../simulation/types';

const SVG_ICONS: Record<UpgradeId, string> = {
  machine_gun:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h12l2-2h4v4h-4l-2-2"/><path d="M8 12v5"/><path d="M11 12v3l2 4"/><path d="M17 8l2-2"/></svg>',
  side_saw:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2l2.2 3.1 3.8-.3-.3 3.8L21 10.8l-2.6 2.7 1.1 3.6-3.7.8L14.2 21l-3.2-1.9L7.6 21l-1.4-3.3-3.7-.7 1.2-3.6L1.2 10.7l3.2-2.2-.3-3.8 3.8.3z"/></svg>',
  orbit_torch:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c2.5 2.5 4 5 4 7.5a4 4 0 1 1-8 0C8 8 9.5 5.5 12 3z"/><path d="M10.5 14.5l-.8 6.5h4.6l-.8-6.5"/><circle cx="12" cy="10.5" r="1.2" fill="currentColor"/></svg>',
  tesla_coil:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L5 13h6l-1 9 9-12h-6l1-8z"/></svg>',
  magnet:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v7a6 6 0 0 0 12 0V4"/><path d="M6 8h4"/><path d="M14 8h4"/><path d="M6 4h4v4H6z"/><path d="M14 4h4v4h-4z"/></svg>',
  armor_plate:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3.2v5.6c0 4.6-3.2 8.2-8 9.6-4.8-1.4-8-5-8-9.6V6.2L12 3z"/><path d="M12 7v10"/><path d="M8.5 11h7"/></svg>',
  turbo_engine:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19a7 7 0 1 1 5.6-2.8"/><path d="M12 12l4.5-3.5"/><path d="M4 19h16"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
};

const DICE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1" fill="currentColor"/></svg>';

export class LevelUpModal {
  private readonly overlay: HTMLDivElement;
  private readonly subtitleEl: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly slotBarEl: HTMLDivElement;
  private readonly cardsEl: HTMLDivElement;
  private readonly rerollBtn: HTMLButtonElement;
  private readonly onChoose: (index: number) => void;
  private readonly onReroll: () => void;
  private readonly onKeyDownBound: (event: KeyboardEvent) => void;

  private lastSignature = '';
  private isOpen = false;

  constructor(
    container: HTMLElement,
    onChoose: (index: number) => void,
    onReroll: () => void,
  ) {
    this.onChoose = onChoose;
    this.onReroll = onReroll;

    this.overlay = document.createElement('div');
    this.overlay.id = 'level-up-modal';

    const panel = document.createElement('div');
    panel.className = 'level-up-panel';

    const header = document.createElement('div');
    header.className = 'level-up-header';

    const crest = document.createElement('div');
    crest.className = 'level-up-crest';
    crest.textContent = '◆ ANUGERAH HUTAN ◆';

    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'level-up-title';
    this.titleEl.textContent = 'NAIK LEVEL';

    this.subtitleEl = document.createElement('div');
    this.subtitleEl.className = 'level-up-subtitle';
    this.subtitleEl.textContent = 'Pilih satu pusaka atau modul untuk memperkuat kendaraan';

    this.slotBarEl = document.createElement('div');
    this.slotBarEl.className = 'level-up-slots';

    header.appendChild(crest);
    header.appendChild(this.titleEl);
    header.appendChild(this.subtitleEl);
    header.appendChild(this.slotBarEl);

    this.cardsEl = document.createElement('div');
    this.cardsEl.className = 'level-up-cards';

    const footer = document.createElement('div');
    footer.className = 'level-up-footer';

    this.rerollBtn = document.createElement('button');
    this.rerollBtn.type = 'button';
    this.rerollBtn.className = 'level-up-reroll-btn';
    this.rerollBtn.addEventListener('click', () => {
      this.onReroll();
      this.rerollBtn.blur();
    });

    const footerHint = document.createElement('span');
    footerHint.className = 'level-up-footer-hint';
    footerHint.textContent = 'Klik kartu atau tekan [1] [2] [3] · [R] Acak Ulang';

    footer.appendChild(this.rerollBtn);
    footer.appendChild(footerHint);

    panel.appendChild(header);
    panel.appendChild(this.cardsEl);
    panel.appendChild(footer);
    this.overlay.appendChild(panel);
    container.appendChild(this.overlay);

    this.onKeyDownBound = (event) => {
      if (!this.isOpen || event.repeat) {
        return;
      }
      if (event.code === 'Digit1') {
        event.preventDefault();
        this.onChoose(0);
      } else if (event.code === 'Digit2') {
        event.preventDefault();
        this.onChoose(1);
      } else if (event.code === 'Digit3') {
        event.preventDefault();
        this.onChoose(2);
      } else if (event.code === 'KeyR') {
        event.preventDefault();
        this.onReroll();
      }
    };
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  public update(state: Readonly<SimulationState>): void {
    const open = state.isPausedForLevelUp && state.levelUpChoices.length > 0;
    if (open !== this.isOpen) {
      this.isOpen = open;
      this.overlay.classList.toggle('is-visible', open);
    }
    if (!open) {
      this.lastSignature = '';
      return;
    }

    const primary = state.vehicles[0];
    const autoUsed = primary
      ? (primary.autoWeaponLevels.side_saw > 0 ? 1 : 0) +
        (primary.autoWeaponLevels.orbit_torch > 0 ? 1 : 0) +
        (primary.autoWeaponLevels.tesla_coil > 0 ? 1 : 0)
      : 0;
    const passiveUsed = primary
      ? (primary.passiveLevels.magnet > 0 ? 1 : 0) +
        (primary.passiveLevels.armor_plate > 0 ? 1 : 0) +
        (primary.passiveLevels.turbo_engine > 0 ? 1 : 0)
      : 0;

    const sig =
      `${state.level}:${state.pendingLevelUps}:${state.rerollsRemaining}:${autoUsed}:${passiveUsed}:` +
      state.levelUpChoices.map((c) => `${c.id}@${c.nextLevel}`).join(',');
    if (sig === this.lastSignature) {
      return;
    }
    this.lastSignature = sig;

    this.titleEl.textContent =
      state.pendingLevelUps > 1
        ? `NAIK LEVEL · LV ${state.level} (+${state.pendingLevelUps - 1} antri)`
        : `NAIK LEVEL · LV ${state.level}`;

    this.slotBarEl.innerHTML =
      `<span class="slot-pill is-primary">Utama 1/1</span>` +
      `<span class="slot-pill is-auto">Otomatis ${autoUsed}/${MAX_AUTO_WEAPONS}</span>` +
      `<span class="slot-pill is-passive">Pasif ${passiveUsed}/${MAX_PASSIVE_MODULES}</span>`;

    this.cardsEl.textContent = '';
    for (let i = 0; i < state.levelUpChoices.length; i += 1) {
      const choice = state.levelUpChoices[i];
      const isNew = choice.currentLevel === 0;
      const isMax = choice.nextLevel >= MAX_ITEM_LEVEL;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-up-card is-${choice.category}${isMax ? ' is-max' : ''}`;

      const topRow = document.createElement('div');
      topRow.className = 'level-up-card-top';

      const catTag = document.createElement('span');
      catTag.className = 'level-up-cat';
      catTag.textContent =
        choice.category === 'primary'
          ? 'SENJATA UTAMA'
          : choice.category === 'auto'
            ? 'OTOMATIS'
            : 'MODUL PASIF';

      const badge = document.createElement('span');
      badge.className = `level-up-badge${isNew ? ' is-new' : ''}${isMax ? ' is-max' : ''}`;
      badge.textContent = isMax
        ? 'MAX'
        : isNew
          ? 'BARU'
          : `Lv ${choice.currentLevel} → ${choice.nextLevel}`;

      topRow.appendChild(catTag);
      topRow.appendChild(badge);

      const hero = document.createElement('div');
      hero.className = 'level-up-hero';

      const iconWrap = document.createElement('div');
      iconWrap.className = `level-up-icon is-${choice.category}`;
      iconWrap.innerHTML = SVG_ICONS[choice.id];

      const nameWrap = document.createElement('div');
      nameWrap.className = 'level-up-name-wrap';

      const nameEl = document.createElement('div');
      nameEl.className = 'level-up-name';
      nameEl.textContent = choice.name;

      // 5-pip level progress bar
      const pips = document.createElement('div');
      pips.className = 'level-up-pips';
      for (let p = 1; p <= MAX_ITEM_LEVEL; p += 1) {
        const pip = document.createElement('span');
        pip.className = 'level-pip';
        if (p <= choice.currentLevel) {
          pip.classList.add('is-filled');
        } else if (p === choice.nextLevel) {
          pip.classList.add('is-next');
        }
        pips.appendChild(pip);
      }

      nameWrap.appendChild(nameEl);
      nameWrap.appendChild(pips);
      hero.appendChild(iconWrap);
      hero.appendChild(nameWrap);

      // Live stat deltas computed from src/data/upgrades.ts
      const statsEl = document.createElement('div');
      statsEl.className = 'level-up-stats';
      const deltas = getUpgradeStatDeltas(
        choice.id,
        choice.currentLevel,
        choice.nextLevel,
      );
      for (let d = 0; d < deltas.length; d += 1) {
        const delta = deltas[d];
        const row = document.createElement('div');
        row.className = 'stat-row';

        const lbl = document.createElement('span');
        lbl.className = 'stat-label';
        lbl.textContent = delta.label;

        const val = document.createElement('span');
        val.className = 'stat-val';
        if (delta.before !== undefined) {
          val.innerHTML = `<span class="stat-old">${delta.before}</span> <span class="stat-arrow">→</span> <span class="stat-new">${delta.after}</span>`;
        } else {
          val.innerHTML = `<span class="stat-new">${delta.after}</span>`;
        }

        row.appendChild(lbl);
        row.appendChild(val);
        statsEl.appendChild(row);
      }

      const descEl = document.createElement('div');
      descEl.className = 'level-up-desc';
      descEl.textContent = choice.description;

      const keyHint = document.createElement('div');
      keyHint.className = 'level-up-key';
      keyHint.textContent = `[${i + 1}]`;

      card.appendChild(topRow);
      card.appendChild(hero);
      card.appendChild(statsEl);
      card.appendChild(descEl);
      card.appendChild(keyHint);

      card.addEventListener('click', () => {
        this.onChoose(i);
        card.blur();
      });

      this.cardsEl.appendChild(card);
    }

    this.rerollBtn.innerHTML = `<span class="reroll-icon">${DICE_ICON}</span><span>ACAK ULANG</span><span class="reroll-count">${state.rerollsRemaining}</span>`;
    this.rerollBtn.disabled = state.rerollsRemaining <= 0;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.overlay.remove();
  }
}
