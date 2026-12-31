export class AutoToggle {
  private readonly button: HTMLButtonElement;
  private readonly onToggle: () => boolean;
  private readonly onPointerDownBound: (event: PointerEvent) => void;
  private readonly onClickBound: () => void;

  constructor(
    container: HTMLElement,
    initialAuto: boolean,
    onToggle: () => boolean,
  ) {
    this.onToggle = onToggle;

    this.button = document.createElement('button');
    this.button.id = 'auto-toggle-btn';
    this.button.type = 'button';
    this.setAutoMode(initialAuto);
    container.appendChild(this.button);

    this.onPointerDownBound = (event) => {
      event.preventDefault();
    };

    this.onClickBound = () => {
      const enabled = this.onToggle();
      this.setAutoMode(enabled);
      this.button.blur();
    };

    this.button.addEventListener('pointerdown', this.onPointerDownBound);
    this.button.addEventListener('click', this.onClickBound);
  }

  public setAutoMode(enabled: boolean): void {
    this.button.textContent = enabled ? 'AUTO: ON' : 'AUTO: OFF';
    this.button.classList.toggle('is-on', enabled);
  }

  public dispose(): void {
    this.button.removeEventListener('pointerdown', this.onPointerDownBound);
    this.button.removeEventListener('click', this.onClickBound);
    this.button.remove();
  }
}
