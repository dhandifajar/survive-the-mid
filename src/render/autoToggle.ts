const CROSSHAIR_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>';

export class AutoToggle {
  private readonly button: HTMLButtonElement;
  private readonly statusEl: HTMLSpanElement;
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

    const icon = document.createElement('span');
    icon.className = 'auto-icon';
    icon.innerHTML = CROSSHAIR_ICON;

    const label = document.createElement('span');
    label.className = 'auto-label';
    label.textContent = 'BIDIK AUTO';

    this.statusEl = document.createElement('span');
    this.statusEl.className = 'auto-state';

    const keycap = document.createElement('span');
    keycap.className = 'hud-keycap';
    keycap.textContent = 'T';

    this.button.appendChild(icon);
    this.button.appendChild(label);
    this.button.appendChild(this.statusEl);
    this.button.appendChild(keycap);

    this.setAutoMode(initialAuto);
    container.appendChild(this.button);

    this.onPointerDownBound = (event) => {
      event.preventDefault();
      event.stopPropagation();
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
    this.statusEl.textContent = enabled ? 'ON' : 'OFF';
    this.button.classList.toggle('is-on', enabled);
  }

  public dispose(): void {
    this.button.removeEventListener('pointerdown', this.onPointerDownBound);
    this.button.removeEventListener('click', this.onClickBound);
    this.button.remove();
  }
}
