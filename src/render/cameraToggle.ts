import { CAMERA_PRESETS, type CameraMode } from '../data/camera';

export class CameraToggle {
  private readonly button: HTMLButtonElement;
  private readonly onToggle: () => CameraMode;
  private readonly onPointerDownBound: (event: PointerEvent) => void;
  private readonly onClickBound: () => void;
  private readonly onKeyDownBound: (event: KeyboardEvent) => void;

  constructor(
    container: HTMLElement,
    initialMode: CameraMode,
    onToggle: () => CameraMode,
  ) {
    this.onToggle = onToggle;

    this.button = document.createElement('button');
    this.button.id = 'camera-toggle-btn';
    this.button.type = 'button';
    this.updateLabel(initialMode);
    container.appendChild(this.button);

    this.onPointerDownBound = (event) => {
      // Prevent mouse click from focusing the button (so Spacebar stays Boost)
      event.preventDefault();
    };

    this.onClickBound = () => {
      const nextMode = this.onToggle();
      this.updateLabel(nextMode);
      this.button.blur();
    };

    this.onKeyDownBound = (event) => {
      if (event.code === 'KeyC' && !event.repeat) {
        const nextMode = this.onToggle();
        this.updateLabel(nextMode);
      }
    };

    this.button.addEventListener('pointerdown', this.onPointerDownBound);
    this.button.addEventListener('click', this.onClickBound);
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  private updateLabel(mode: CameraMode): void {
    this.button.textContent = `Kamera: ${CAMERA_PRESETS[mode].label}`;
    this.button.classList.toggle('is-follow', mode === 'follow');
  }

  public dispose(): void {
    this.button.removeEventListener('pointerdown', this.onPointerDownBound);
    this.button.removeEventListener('click', this.onClickBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.button.remove();
  }
}
