import {
  AUTO_WEAPON_ORDER,
  MAX_PASSIVE_MODULES,
  PASSIVE_MODULE_ORDER,
  getMaxUpgradeLevel,
  getUpgradeStatDeltas,
} from '../data/upgrades';
import { VEHICLES } from '../data/vehicles';
import type { SimulationState } from '../simulation/types';
import { hasBlenderCardPng, renderCardEmblemSvg } from './cardEmblems';

const ROMAN_LEVELS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

const DICE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1" fill="currentColor"/></svg>';

export class LevelUpModal {
  private readonly overlay: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly coopTimerEl: HTMLDivElement;
  private readonly slotBarEl: HTMLDivElement;
  private readonly waitingEl: HTMLDivElement;
  private readonly cardsEl: HTMLDivElement;
  private readonly footerEl: HTMLDivElement;
  private readonly rerollBtn: HTMLButtonElement;
  private readonly onChoose: (index: number) => void;
  private readonly onReroll: () => void;
  private readonly onKeyDownBound: (event: KeyboardEvent) => void;

  private lastSignature = '';
  private isOpen = false;
  private localAlreadyPicked = false;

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

    this.coopTimerEl = document.createElement('div');
    this.coopTimerEl.id = 'lu-coop-timer';

    header.appendChild(crest);
    header.appendChild(this.titleEl);
    header.appendChild(this.coopTimerEl);
    header.appendChild(this.slotBarEl);

    this.waitingEl = document.createElement('div');
    this.waitingEl.className = 'tarot-waiting-panel';

    this.cardsEl = document.createElement('div');
    this.cardsEl.className = 'tarot-cards';

    const footer = document.createElement('div');
    footer.className = 'tarot-footer';
    this.footerEl = footer;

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
    stage.appendChild(this.waitingEl);
    stage.appendChild(this.cardsEl);
    stage.appendChild(footer);
    this.overlay.appendChild(stage);
    container.appendChild(this.overlay);

    this.onKeyDownBound = (event) => {
      if (
        !this.isOpen ||
        this.localAlreadyPicked ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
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

  public update(
    state: Readonly<SimulationState>,
    localVehicleId?: string,
  ): void {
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

    const primary =
      (localVehicleId
        ? state.vehicles.find((v) => v.id === localVehicleId)
        : undefined) ?? state.vehicles[0];
    const isCoop = state.vehicles.length > 1;
    let pickedCount = 0;
    let totalCount = 0;
    let localPicked = false;
    if (isCoop) {
      totalCount = state.vehicles.length;
      for (let i = 0; i < state.vehicles.length; i += 1) {
        const plu = state.playerLevelUps[state.vehicles[i].id];
        if (!plu || plu.picked) {
          pickedCount += 1;
        }
      }
      const myPlu = primary ? state.playerLevelUps[primary.id] : undefined;
      localPicked = Boolean(myPlu?.picked);
    }
    this.localAlreadyPicked = localPicked;

    const timerSec = Math.ceil(Math.max(0, state.levelUpTimer));
    if (isCoop && state.levelUpTimer > 0) {
      this.coopTimerEl.classList.add('is-visible');
      this.coopTimerEl.classList.toggle('is-urgent', timerSec <= 4);
      this.coopTimerEl.textContent = `⏱ ${timerSec} DTK · ${pickedCount}/${totalCount} SIAP`;
    } else {
      this.coopTimerEl.classList.remove('is-visible', 'is-urgent');
    }

    if (localPicked) {
      this.waitingEl.classList.add('is-visible');
      this.waitingEl.textContent = `MENUNGGU REKAN TIM (${pickedCount}/${totalCount} SIAP) · ⏱ ${timerSec} DTK`;
      this.cardsEl.style.display = 'none';
      this.footerEl.style.display = 'none';
      this.lastSignature = `wait:${state.level}:${pickedCount}:${totalCount}:${timerSec}`;
      return;
    }
    this.waitingEl.classList.remove('is-visible');
    this.cardsEl.style.display = '';
    this.footerEl.style.display = '';

    let autoUsed = 0;
    let passiveUsed = 0;
    const maxAuto = primary ? VEHICLES[primary.typeId].maxAutoWeapons : 4;
    if (primary) {
      for (let i = 0; i < AUTO_WEAPON_ORDER.length; i += 1) {
        if (primary.autoWeaponLevels[AUTO_WEAPON_ORDER[i]] > 0) autoUsed += 1;
      }
      for (let i = 0; i < PASSIVE_MODULE_ORDER.length; i += 1) {
        if (primary.passiveLevels[PASSIVE_MODULE_ORDER[i]] > 0) passiveUsed += 1;
      }
    }

    const sig =
      `${state.level}:${state.pendingLevelUps}:${state.rerollsRemaining}:${autoUsed}:${passiveUsed}:${maxAuto}:` +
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
      `<span class="slot-pill is-auto">Otomatis ${autoUsed}/${maxAuto}</span>` +
      `<span class="slot-pill is-passive">Pasif ${passiveUsed}/${MAX_PASSIVE_MODULES}</span>`;

    this.cardsEl.textContent = '';
    for (let i = 0; i < state.levelUpChoices.length; i += 1) {
      const choice = state.levelUpChoices[i];
      const isEvo = choice.category === 'evolution';
      const maxLvl = getMaxUpgradeLevel(choice.category);
      const isNew = choice.currentLevel === 0 && !isEvo;
      const isMax = !isEvo && choice.nextLevel >= maxLvl;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `tarot-card is-${choice.category} is-rarity-${choice.rarity} slot-${i}${isMax ? ' is-max' : ''}${isEvo ? ' is-evo' : ''}`;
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
      stamp.className = `tarot-stamp${isNew ? ' is-new' : ''}${isMax ? ' is-max' : ''}${isEvo ? ' is-evo' : ''}`;
      stamp.textContent = isEvo
        ? 'PUSAKA ★'
        : isMax
          ? 'MAX'
          : isNew
            ? choice.rarity === 'langka'
              ? 'LANGKA'
              : 'BARU'
            : `LV ${ROMAN_LEVELS[choice.nextLevel] ?? choice.nextLevel}`;

      ribbon.appendChild(nameEl);
      ribbon.appendChild(stamp);

      // Faded spot-color woodcut art window with Blender PNG or crisp inline SVG emblem
      const artBox = document.createElement('div');
      artBox.className = `tarot-art is-${choice.category}`;

      const catMini = document.createElement('div');
      catMini.className = 'tarot-art-cat';
      catMini.textContent = isEvo
        ? '★ EVOLUSI PUSAKA ★'
        : choice.category === 'primary'
          ? '— UTAMA —'
          : choice.category === 'auto'
            ? '— OTOMATIS —'
            : '— PASIF —';

      const iconWrap = document.createElement('div');
      iconWrap.className = 'tarot-art-icon';
      if (hasBlenderCardPng(choice.id)) {
        const iconImg = document.createElement('img');
        iconImg.className = 'tarot-art-img';
        iconImg.src = `/images/cards/${choice.id}.png`;
        iconImg.alt = choice.name;
        iconImg.draggable = false;
        iconImg.addEventListener(
          'error',
          () => {
            iconWrap.innerHTML = renderCardEmblemSvg(choice.id, choice.category);
          },
          { once: true },
        );
        iconWrap.appendChild(iconImg);
      } else {
        iconWrap.innerHTML = renderCardEmblemSvg(choice.id, choice.category);
      }

      const pips = document.createElement('div');
      pips.className = 'tarot-pips';
      if (isEvo && choice.comboLabel) {
        const comboEl = document.createElement('span');
        comboEl.className = 'tarot-combo-pill';
        comboEl.textContent = choice.comboLabel;
        pips.appendChild(comboEl);
      } else {
        if (maxLvl > 5) {
          pips.classList.add('is-many');
        }
        for (let p = 1; p <= maxLvl; p += 1) {
          const pip = document.createElement('span');
          pip.className = 'tarot-sigil';
          if (p <= choice.currentLevel) {
            pip.classList.add('is-filled');
          } else if (p === choice.nextLevel) {
            pip.className = 'tarot-sigil is-next';
          }
          pips.appendChild(pip);
        }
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

      const sheet = document.createElement('div');
      sheet.className = 'tarot-sheet';

      const fold = document.createElement('span');
      fold.className = 'tarot-fold';
      fold.setAttribute('aria-hidden', 'true');

      const crease = document.createElement('span');
      crease.className = 'tarot-crease';
      crease.setAttribute('aria-hidden', 'true');

      inner.appendChild(ribbon);
      inner.appendChild(artBox);
      inner.appendChild(scroll);
      sheet.appendChild(inner);
      sheet.appendChild(fold);
      sheet.appendChild(crease);
      card.appendChild(sheet);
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
