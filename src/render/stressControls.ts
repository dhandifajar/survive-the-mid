import { SPAWN_CONFIG } from '../data/monsters';
import { QUALITY_META, type QualityPreset } from '../data/settings';

export class StressControls {
  private readonly element: HTMLDivElement;
  private readonly presetButtons = new Map<number, HTMLButtonElement>();
  private readonly bossButton: HTMLButtonElement;
  private readonly vfxButton: HTMLButtonElement;
  private readonly audioButton: HTMLButtonElement;
  private readonly resetButton: HTMLButtonElement;
  private readonly cleanups: Array<() => void> = [];

  constructor(
    container: HTMLElement,
    initialTarget: number,
    initialQuality: QualityPreset,
    initialAudio: boolean,
    onSelectCount: (count: number) => void,
    onSpawnBoss: () => void,
    onCycleQuality: () => QualityPreset,
    onToggleAudio: () => boolean,
    onReset: () => void,
  ) {
    this.element = document.createElement('div');
    this.element.id = 'stress-controls';

    const title = document.createElement('div');
    title.className = 'stress-title';
    title.textContent = 'UJI GELOMBANG';
    this.element.appendChild(title);

    const row1 = document.createElement('div');
    row1.className = 'stress-row';

    const row2 = document.createElement('div');
    row2.className = 'stress-row';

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
      row1.appendChild(btn);
    }

    this.audioButton = document.createElement('button');
    this.audioButton.type = 'button';
    this.audioButton.className = 'stress-btn is-audio';
    this.setAudioEnabled(initialAudio);
    const onAudioClick = () => {
      const next = onToggleAudio();
      this.setAudioEnabled(next);
      this.audioButton.blur();
    };
    this.audioButton.addEventListener('pointerdown', preventMouseFire);
    this.audioButton.addEventListener('click', onAudioClick);
    this.cleanups.push(() => {
      this.audioButton.removeEventListener('pointerdown', preventMouseFire);
      this.audioButton.removeEventListener('click', onAudioClick);
    });
    row1.appendChild(this.audioButton);

    this.bossButton = document.createElement('button');
    this.bossButton.type = 'button';
    this.bossButton.className = 'stress-btn is-boss';
    this.bossButton.textContent = 'BOSS';
    const onBossClick = () => {
      onSpawnBoss();
      this.bossButton.blur();
    };
    this.bossButton.addEventListener('pointerdown', preventMouseFire);
    this.bossButton.addEventListener('click', onBossClick);
    this.cleanups.push(() => {
      this.bossButton.removeEventListener('pointerdown', preventMouseFire);
      this.bossButton.removeEventListener('click', onBossClick);
    });
    row2.appendChild(this.bossButton);

    this.vfxButton = document.createElement('button');
    this.vfxButton.type = 'button';
    this.vfxButton.className = 'stress-btn is-vfx';
    this.setQualityPreset(initialQuality);
    const onVfxClick = () => {
      const next = onCycleQuality();
      this.setQualityPreset(next);
      this.vfxButton.blur();
    };
    this.vfxButton.addEventListener('pointerdown', preventMouseFire);
    this.vfxButton.addEventListener('click', onVfxClick);
    this.cleanups.push(() => {
      this.vfxButton.removeEventListener('pointerdown', preventMouseFire);
      this.vfxButton.removeEventListener('click', onVfxClick);
    });
    row2.appendChild(this.vfxButton);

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
    row2.appendChild(this.resetButton);

    this.element.appendChild(row1);
    this.element.appendChild(row2);

    this.setActiveCount(initialTarget);
    container.appendChild(this.element);
  }

  public setActiveCount(count: number): void {
    for (const [preset, btn] of this.presetButtons) {
      btn.classList.toggle('is-active', preset === count);
    }
  }

  public setQualityPreset(preset: QualityPreset): void {
    this.vfxButton.textContent = `GFX: ${QUALITY_META[preset].shortLabel}`;
    this.vfxButton.title = `Kualitas Grafik: ${QUALITY_META[preset].label}`;
    this.vfxButton.classList.toggle('is-active', preset !== 'rendah');
  }

  public setVfxEnabled(enabled: boolean): void {
    this.setQualityPreset(enabled ? 'tinggi' : 'rendah');
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioButton.textContent = enabled ? 'SFX ON' : 'SFX OFF';
    this.audioButton.classList.toggle('is-active', enabled);
  }

  public dispose(): void {
    for (let i = 0; i < this.cleanups.length; i += 1) {
      this.cleanups[i]();
    }
    this.cleanups.length = 0;
    this.element.remove();
  }
}
