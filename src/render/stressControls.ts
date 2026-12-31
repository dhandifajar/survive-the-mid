import { SPAWN_CONFIG } from '../data/monsters';

export class StressControls {
  private readonly element: HTMLDivElement;
  private readonly presetButtons = new Map<number, HTMLButtonElement>();
  private readonly resetButton: HTMLButtonElement;
  private readonly cleanups: Array<() => void> = [];

  constructor(
    container: HTMLElement,
    initialTarget: number,
    onSelectCount: (count: number) => void,
    onReset: () => void,
  ) {
    this.element = document.createElement('div');
    this.element.id = 'stress-controls';

    const label = document.createElement('span');
    label.className = 'stress-label';
    label.textContent = 'MONSTER:';
    this.element.appendChild(label);

    const preventMouseFire = (event: PointerEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };

    for (const preset of SPAWN_CONFIG.stressPresets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stress-btn';
      btn.textContent = String(preset);
      const onClick = () => {
        onSelectCount(preset);
        this.setActiveCount(preset);
        btn.blur();
      };
      btn.addEventListener('pointerdown', preventMouseFire);
      btn.addEventListener('click', onClick);
      this.cleanups.push(() => {
        btn.removeEventListener('pointerdown', preventMouseFire);
        btn.removeEventListener('click', onClick);
      });
      this.presetButtons.set(preset, btn);
      this.element.appendChild(btn);
    }

    this.resetButton = document.createElement('button');
    this.resetButton.type = 'button';
    this.resetButton.className = 'stress-btn is-reset';
    this.resetButton.textContent = 'ULANG';
    const onResetClick = () => {
      onReset();
      this.resetButton.blur();
    };
    this.resetButton.addEventListener('pointerdown', preventMouseFire);
    this.resetButton.addEventListener('click', onResetClick);
    this.cleanups.push(() => {
      this.resetButton.removeEventListener('pointerdown', preventMouseFire);
      this.resetButton.removeEventListener('click', onResetClick);
    });
    this.element.appendChild(this.resetButton);

    this.setActiveCount(initialTarget);
    container.appendChild(this.element);
  }

  public setActiveCount(count: number): void {
    for (const [preset, btn] of this.presetButtons) {
      btn.classList.toggle('is-active', preset === count);
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.cleanups.length; i += 1) {
      this.cleanups[i]();
    }
    this.cleanups.length = 0;
    this.element.remove();
  }
}
