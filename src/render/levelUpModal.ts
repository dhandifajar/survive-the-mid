import type { SimulationState } from '../simulation/types';

export class LevelUpModal {
  private readonly overlay: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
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

    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'level-up-title';
    this.titleEl.textContent = 'NAIK LEVEL!';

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
    footer.appendChild(this.rerollBtn);

    panel.appendChild(this.titleEl);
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

    const sig =
      `${state.level}:${state.pendingLevelUps}:${state.rerollsRemaining}:` +
      state.levelUpChoices.map((c) => `${c.id}@${c.nextLevel}`).join(',');
    if (sig === this.lastSignature) {
      return;
    }
    this.lastSignature = sig;

    this.titleEl.textContent =
      state.pendingLevelUps > 1
        ? `NAIK LEVEL! · LV ${state.level} (+${state.pendingLevelUps - 1})`
        : `NAIK LEVEL! · LV ${state.level}`;

    this.cardsEl.textContent = '';
    for (let i = 0; i < state.levelUpChoices.length; i += 1) {
      const choice = state.levelUpChoices[i];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-up-card is-${choice.category}`;

      const topRow = document.createElement('div');
      topRow.className = 'level-up-card-top';

      const catTag = document.createElement('span');
      catTag.className = 'level-up-cat';
      catTag.textContent =
        choice.category === 'primary'
          ? 'UTAMA'
          : choice.category === 'auto'
            ? 'OTOMATIS'
            : 'PASIF';

      const lvlTag = document.createElement('span');
      lvlTag.className = 'level-up-lvl';
      lvlTag.textContent =
        choice.currentLevel === 0
          ? 'BARU'
          : `Lv ${choice.currentLevel} → Lv ${choice.nextLevel}`;

      topRow.appendChild(catTag);
      topRow.appendChild(lvlTag);

      const nameEl = document.createElement('div');
      nameEl.className = 'level-up-name';
      nameEl.textContent = choice.name;

      const descEl = document.createElement('div');
      descEl.className = 'level-up-desc';
      descEl.textContent = choice.description;

      const keyHint = document.createElement('div');
      keyHint.className = 'level-up-key';
      keyHint.textContent = `[${i + 1}]`;

      card.appendChild(topRow);
      card.appendChild(nameEl);
      card.appendChild(descEl);
      card.appendChild(keyHint);

      card.addEventListener('click', () => {
        this.onChoose(i);
        card.blur();
      });

      this.cardsEl.appendChild(card);
    }

    this.rerollBtn.textContent = `ACAK ULANG (R) · Sisa: ${state.rerollsRemaining}`;
    this.rerollBtn.disabled = state.rerollsRemaining <= 0;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.overlay.remove();
  }
}
