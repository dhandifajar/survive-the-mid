export class FpsCounter {
  private readonly element: HTMLDivElement;
  private frameCount = 0;
  private elapsedSeconds = 0;

  constructor(container: HTMLElement) {
    this.element = document.createElement('div');
    this.element.id = 'fps-hud';
    this.element.textContent = 'FPS: -- | -- ms | Draw: -- | Monster: --';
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
      this.element.textContent = `FPS: ${fps} | ${avgMs.toFixed(1)} ms | Draw: ${drawCalls} | Monster: ${activeEnemies}`;
      this.frameCount = 0;
      this.elapsedSeconds = 0;
    }
  }

  public dispose(): void {
    this.element.remove();
  }
}
