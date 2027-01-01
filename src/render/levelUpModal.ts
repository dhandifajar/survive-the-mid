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
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h13l2-2h5v4h-5l-2-2"/><path d="M7 12v6"/><path d="M11 12v3l2 4"/><path d="M17 7l3-3"/><path d="M18 12h4"/></svg>',
  side_saw:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><path d="M12 1.8l2.2 3.2 3.9-.3-.4 3.9 3.2 2.2-2.7 2.8 1.2 3.7-3.8.8-1.4 3.6-3.2-2-3.3 2-1.4-3.5-3.8-.7 1.2-3.8L1.1 10.7l3.3-2.2-.4-3.8 3.9.3z"/></svg>',
  orbit_torch:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c2.8 2.8 4.6 5.6 4.6 8.3a4.6 4.6 0 1 1-9.2 0c0-2.7 1.8-5.5 4.6-8.3z"/><path d="M12 7.5c1.1 1.4 1.8 2.7 1.8 3.8a1.8 1.8 0 0 1-3.6 0c0-1.1.7-2.4 1.8-3.8z" fill="currentColor"/><path d="M10.2 15.2l-.9 6.8h5.4l-.9-6.8"/></svg>',
  tesla_coil:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 1.8L4.5 13h6.2l-1.2 9.2L19.5 10.5h-6.4l1.4-8.7z"/><circle cx="12" cy="12" r="9.5" stroke-dasharray="2 3" opacity="0.5"/></svg>',
  magnet:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4v7.5a6.5 6.5 0 0 0 13 0V4"/><path d="M5.5 8.2h4"/><path d="M14.5 8.2h4"/><path d="M5.5 4h4v4.2h-4z" fill="currentColor" opacity="0.35"/><path d="M14.5 4h4v4.2h-4z" fill="currentColor" opacity="0.35"/></svg>',
  armor_plate:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.6l8.5 3.4v5.8c0 4.9-3.4 8.6-8.5 10-5.1-1.4-8.5-5.1-8.5-10V6L12 2.6z"/><path d="M12 6.8v11"/><path d="M8 11h8"/></svg>',
  turbo_engine:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19a7.5 7.5 0 1 1 6-3"/><path d="M12 12l4.8-3.8"/><path d="M4 19h16"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M7.5 7.5l1.4 1.4M12 4.5v2"/></svg>',
};

const ROMAN_LEVELS = ['', 'I', 'II', 'III', 'IV', 'V'];

const DICE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1" fill="currentColor"/></svg>';

export class LevelUpModal {
  private readonly overlay: HTMLDivElement;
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

    const stage = document.createElement('div');
    stage.className = 'tarot-stage';

    const header = document.createElement('div');
    header.className = 'tarot-header';

    const crest = document.createElement('div');
    crest.className = 'level-up-crest';
    crest.textContent = '◆ PILIH KARTU PUSAKA ◆';

    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'level-up-title';
    this.titleEl.textContent = 'NAIK LEVEL';

    this.slotBarEl = document.createElement('div');
    this.slotBarEl.className = 'level-up-slots';

    header.appendChild(crest);
    header.appendChild(this.titleEl);
    header.appendChild(this.slotBarEl);

    this.cardsEl = document.createElement('div');
    this.cardsEl.className = 'tarot-cards';

    const footer = document.createElement('div');
    footer.className = 'tarot-footer';

    this.rerollBtn = document.createElement('button');
    this.rerollBtn.type = 'button';
    this.rerollBtn.className = 'level-up-reroll-btn';
    this.rerollBtn.addEventListener('click', () => {
      this.onReroll();
      this.rerollBtn.blur();
    });

    const footerHint = document.createElement('span');
    footerHint.className = 'level-up-footer-hint';
    footerHint.textContent = 'Pilih kartu [1] [2] [3] · [R] Acak Ulang';

    footer.appendChild(this.rerollBtn);
    footer.appendChild(footerHint);

    stage.appendChild(header);
    stage.appendChild(this.cardsEl);
    stage.appendChild(footer);
    this.overlay.appendChild(stage);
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
    const open =
      state.phase === 'playing' &&
      state.isPausedForLevelUp &&
      state.levelUpChoices.length > 0;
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
      card.className = `tarot-card is-${choice.category} slot-${i}${isMax ? ' is-max' : ''}`;
      card.style.setProperty('--deal-delay', `${i * 95}ms`);

      const inner = document.createElement('div');
      inner.className = 'tarot-inner';

      // Woodblock corner filigree marks
      const cornerNames = ['tl', 'tr', 'bl', 'br'];
      for (let c = 0; c < cornerNames.length; c += 1) {
        const corner = document.createElement('span');
        corner.className = `tarot-corner ${cornerNames[c]}`;
        corner.setAttribute('aria-hidden', 'true');
        inner.appendChild(corner);
      }

      // Top parchment title header with matte rubber-ink stamp
      const ribbon = document.createElement('div');
      ribbon.className = 'tarot-ribbon';

      const nameEl = document.createElement('div');
      nameEl.className = 'tarot-name';
      nameEl.textContent = choice.name;

      const stamp = document.createElement('span');
      stamp.className = `tarot-stamp${isNew ? ' is-new' : ''}${isMax ? ' is-max' : ''}`;
      stamp.textContent = isMax
        ? 'MAX'
        : isNew
          ? 'BARU'
          : `LV ${ROMAN_LEVELS[choice.nextLevel] ?? choice.nextLevel}`;

      ribbon.appendChild(nameEl);
      ribbon.appendChild(stamp);

      // Faded spot-color woodcut art window with dark charcoal-ink emblem
      const artBox = document.createElement('div');
      artBox.className = `tarot-art is-${choice.category}`;

      const catMini = document.createElement('div');
      catMini.className = 'tarot-art-cat';
      catMini.textContent =
        choice.category === 'primary'
          ? '— UTAMA —'
          : choice.category === 'auto'
            ? '— OTOMATIS —'
            : '— PASIF —';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'tarot-art-icon';
      iconWrap.innerHTML = SVG_ICONS[choice.id];

      const pips = document.createElement('div');
      pips.className = 'tarot-pips';
      for (let p = 1; p <= MAX_ITEM_LEVEL; p += 1) {
        const pip = document.createElement('span');
        pip.className = 'tarot-sigil';
        if (p <= choice.currentLevel) {
          pip.classList.add('is-filled');
        } else if (p === choice.nextLevel) {
          pip.classList.add('is-next');
        }
        pips.appendChild(pip);
      }

      artBox.appendChild(catMini);
      artBox.appendChild(iconWrap);
      artBox.appendChild(pips);

      // Bottom antique paper section with sepia ink stats and printed divider
      const scroll = document.createElement('div');
      scroll.className = 'tarot-scroll';

      const statsEl = document.createElement('div');
      statsEl.className = 'tarot-stats';
      const deltas = getUpgradeStatDeltas(
        choice.id,
        choice.currentLevel,
        choice.nextLevel,
      );
      for (let d = 0; d < deltas.length; d += 1) {
        const delta = deltas[d];
        const row = document.createElement('div');
        row.className = 'tarot-stat-row';

        const lbl = document.createElement('span');
        lbl.className = 'tarot-stat-label';
        lbl.textContent = delta.label;

        const val = document.createElement('span');
        val.className = 'tarot-stat-val';
        if (delta.before !== undefined) {
          val.innerHTML = `<span class="tarot-stat-old">${delta.before}</span> → <span class="tarot-stat-new">${delta.after}</span>`;
        } else {
          val.innerHTML = `<span class="tarot-stat-new">${delta.after}</span>`;
        }

        row.appendChild(lbl);
        row.appendChild(val);
        statsEl.appendChild(row);
      }

      const divider = document.createElement('div');
      divider.className = 'tarot-divider';
      divider.setAttribute('aria-hidden', 'true');
      divider.textContent = '◆';

      const descEl = document.createElement('div');
      descEl.className = 'tarot-desc';
      descEl.textContent = choice.description;

      const keyStamp = document.createElement('div');
      keyStamp.className = 'tarot-key';
      keyStamp.textContent = String(i + 1);

      scroll.appendChild(statsEl);
      scroll.appendChild(divider);
      scroll.appendChild(descEl);

      inner.appendChild(ribbon);
      inner.appendChild(artBox);
      inner.appendChild(scroll);
      card.appendChild(inner);
      card.appendChild(keyStamp);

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
