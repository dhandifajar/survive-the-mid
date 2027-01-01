export class FpsCounter {
  private readonly element: HTMLDivElement;
  private readonly dot: HTMLSpanElement;
  private readonly text: HTMLSpanElement;
  private frameCount = 0;
  private elapsedSeconds = 0;

  constructor(container: HTMLElement) {
    this.element = document.createElement('div');
    this.element.id = 'fps-hud';

    this.dot = document.createElement('span');
    this.dot.className = 'fps-dot is-ok';

    this.text = document.createElement('span');
    this.text.className = 'fps-text';
    this.text.textContent = '-- FPS · -- ms · Draw -- · Musuh --';

    this.element.appendChild(this.dot);
    this.element.appendChild(this.text);
    container.appendChild(this.element);
  }

  public update(
    deltaSeconds: number,
    drawCalls: number,
    activeEnemies: number,
  ): void {
    if (deltaSeconds <= 0) {
      return;
    }

    this.frameCount += 1;
    this.elapsedSeconds += deltaSeconds;

    if (this.elapsedSeconds >= 0.25) {
      const fps = Math.round(this.frameCount / this.elapsedSeconds);
      const avgMs = (this.elapsedSeconds / this.frameCount) * 1000;
      this.dot.className =
        fps >= 55 ? 'fps-dot is-ok' : fps >= 30 ? 'fps-dot is-mid' : 'fps-dot is-low';
      this.text.textContent = `${fps} FPS · ${avgMs.toFixed(1)} ms · Draw ${drawCalls} · Musuh ${activeEnemies}`;
      this.frameCount = 0;
      this.elapsedSeconds = 0;
    }
  }

  public dispose(): void {
    this.element.remove();
  }
}
