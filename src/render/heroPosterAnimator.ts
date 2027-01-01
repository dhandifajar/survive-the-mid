interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface EmberMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  isSpark: boolean;
}

interface TracerStreak {
  active: boolean;
  progress: number;
  speed: number;
  spreadY: number;
  length: number;
}

// Lightweight 2D canvas FX layered directly over public/images/menu_hero.jpg.
// Pauses automatically when not on the menu so gameplay stays at 0% extra cost.
export class HeroPosterAnimator {
  private readonly frameEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly resizeObserver: ResizeObserver | null;

  private readonly rain: RainDrop[] = [];
  private readonly embers: EmberMote[] = [];
  private readonly tracers: TracerStreak[] = [];

  private active = false;
  private disposed = false;
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private width = 1;
  private height = 1;
  private burstTimer = 0.25;
  private burstShotsLeft = 0;
  private shotCooldown = 0;
  private muzzleFlash = 0;
  private lightningAlpha = 0;
  private nextLightning = 3.2;

  constructor(frameEl: HTMLElement) {
    this.frameEl = frameEl;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'comic-hero-fx-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    this.frameEl.appendChild(this.canvas);

    for (let i = 0; i < 42; i += 1) {
      this.rain.push({
        x: Math.random() * 1.25 - 0.1,
        y: Math.random(),
        len: 0.045 + Math.random() * 0.075,
        speed: 0.72 + Math.random() * 0.65,
        alpha: 0.14 + Math.random() * 0.24,
      });
    }

    for (let i = 0; i < 24; i += 1) {
      const isSpark = i < 10;
      this.embers.push({
        x: isSpark ? 0.12 + Math.random() * 0.48 : Math.random(),
        y: isSpark ? 0.7 + Math.random() * 0.24 : 0.2 + Math.random() * 0.75,
        vx: isSpark ? 0.08 + Math.random() * 0.18 : 0.02 + Math.random() * 0.035,
        vy: isSpark ? -0.09 - Math.random() * 0.16 : -0.025 - Math.random() * 0.04,
        size: isSpark ? 1.8 + Math.random() * 2.2 : 1.4 + Math.random() * 2.0,
        phase: Math.random() * Math.PI * 2,
        isSpark,
      });
    }

    for (let i = 0; i < 6; i += 1) {
      this.tracers.push({
        active: false,
        progress: 0,
        speed: 4.5,
        spreadY: 0,
        length: 0.22,
      });
    }

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.resize())
        : null;
    this.resizeObserver?.observe(this.frameEl);
    this.resize();
  }

  private resize(): void {
    const rect = this.frameEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public setActive(active: boolean): void {
    if (this.disposed || this.active === active) {
      return;
    }
    this.active = active;
    if (active) {
      this.resize();
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.frameEl.classList.remove('is-firing');
    }
  }

  private spawnTracer(): void {
    for (let i = 0; i < this.tracers.length; i += 1) {
      const tr = this.tracers[i];
      if (!tr.active) {
        tr.active = true;
        tr.progress = 0;
        tr.speed = 4.2 + Math.random() * 1.4;
        tr.spreadY = (Math.random() - 0.5) * 0.06;
        tr.length = 0.2 + Math.random() * 0.1;
        return;
      }
    }
  }

  private readonly tick = (now: number): void => {
    if (!this.active || this.disposed) {
      return;
    }
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    this.update(dt);
    this.draw();
    this.rafId = requestAnimationFrame(this.tick);
  };

  private update(dt: number): void {
    // Rain streaks slanted down-right matching comic hero art
    for (let i = 0; i < this.rain.length; i += 1) {
      const drop = this.rain[i];
      drop.y += drop.speed * dt;
      drop.x += drop.speed * 0.42 * dt;
      if (drop.y > 1.08 || drop.x > 1.2) {
        drop.y = -0.06 - Math.random() * 0.12;
        drop.x = Math.random() * 1.15 - 0.28;
      }
    }

    // Tire sparks & warm forest embers
    for (let i = 0; i < this.embers.length; i += 1) {
      const m = this.embers[i];
      m.x += (m.vx + Math.sin(this.elapsed * 3.2 + m.phase) * 0.015) * dt;
      m.y += m.vy * dt;
      if (m.isSpark) {
        if (m.y < 0.54 || m.x > 0.78 || m.x < 0.04) {
          const rightTire = i % 2 === 0;
          m.x = rightTire ? 0.54 + Math.random() * 0.07 : 0.14 + Math.random() * 0.08;
          m.y = rightTire ? 0.79 + Math.random() * 0.05 : 0.85 + Math.random() * 0.05;
        }
      } else if (m.y < -0.05 || m.x > 1.05) {
        m.x = Math.random() * 0.9;
        m.y = 1.02 + Math.random() * 0.05;
      }
    }

    // Rhythmic roof-gun burst firing
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 6.5);
    if (this.burstShotsLeft > 0) {
      this.shotCooldown -= dt;
      if (this.shotCooldown <= 0) {
        this.burstShotsLeft -= 1;
        this.shotCooldown = 0.115;
        this.muzzleFlash = 1.0;
        this.spawnTracer();
      }
    } else {
      this.burstTimer -= dt;
      if (this.burstTimer <= 0) {
        this.burstShotsLeft = 3 + (Math.random() > 0.5 ? 1 : 0);
        this.shotCooldown = 0;
        this.burstTimer = 1.05 + Math.random() * 0.55;
      }
    }
    this.frameEl.classList.toggle('is-firing', this.muzzleFlash > 0.55);

    for (let i = 0; i < this.tracers.length; i += 1) {
      const tr = this.tracers[i];
      if (!tr.active) continue;
      tr.progress += tr.speed * dt;
      if (tr.progress > 1.25) {
        tr.active = false;
      }
    }

    // Occasional distant jungle sky lightning flash
    this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 3.8);
    this.nextLightning -= dt;
    if (this.nextLightning <= 0) {
      this.lightningAlpha = 0.34;
      this.nextLightning = 3.8 + Math.random() * 3.2;
    }
  }

  private drawGlow(
    ctx: CanvasRenderingContext2D,
    nx: number,
    ny: number,
    radiusPx: number,
    innerColor: string,
    midColor: string,
  ): void {
    const x = nx * this.width;
    const y = ny * this.height;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radiusPx);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radiusPx, 0, Math.PI * 2);
    ctx.fill();
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const w = this.width;
    const h = this.height;
    const t = this.elapsed;

    ctx.clearRect(0, 0, w, h);

    // 1. Distant sky lightning sheet flash across upper canopy
    if (this.lightningAlpha > 0.01) {
      ctx.save();
      const grad = ctx.createLinearGradient(0, 0, 0, h * 0.62);
      grad.addColorStop(0, `rgba(186, 230, 253, ${this.lightningAlpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h * 0.62);
      ctx.restore();
    }

    // 2. Slow drifting low mist ribbons across lower road
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const mistDrift = (t * 0.035) % 1;
    for (let m = 0; m < 2; m += 1) {
      const cx = ((mistDrift + m * 0.55) % 1.4 - 0.2) * w;
      const cy = (0.76 + m * 0.08) * h;
      const mg = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.34);
      mg.addColorStop(0, 'rgba(186, 214, 224, 0.14)');
      mg.addColorStop(1, 'rgba(186, 214, 224, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.34, h * 0.11, -0.06, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3. Flickering volumetric headlight beams
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const beamFlick = 0.85 + Math.sin(t * 21) * 0.07 + Math.cos(t * 9) * 0.05;
    const drawBeam = (sx: number, sy: number, ex1: number, ey1: number, ex2: number, ey2: number) => {
      const bg = ctx.createLinearGradient(sx * w, sy * h, ((ex1 + ex2) * 0.5) * w, ((ey1 + ey2) * 0.5) * h);
      bg.addColorStop(0, `rgba(255, 238, 168, ${(0.26 * beamFlick).toFixed(3)})`);
      bg.addColorStop(0.55, `rgba(255, 220, 128, ${(0.1 * beamFlick).toFixed(3)})`);
      bg.addColorStop(1, 'rgba(255, 220, 128, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(sx * w, sy * h);
      ctx.lineTo(ex1 * w, ey1 * h);
      ctx.lineTo(ex2 * w, ey2 * h);
      ctx.closePath();
      ctx.fill();
    };
    drawBeam(0.21, 0.62, -0.04, 0.61, 0.04, 0.82);
    drawBeam(0.45, 0.65, 0.18, 0.9, 0.42, 0.95);
    ctx.restore();

    // 4. Pulsing monster eyes (Genderuwo, Pocong, Tuyul)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const gPulse = 0.62 + Math.sin(t * 4.5) * 0.3;
    const pPulse = 0.58 + Math.sin(t * 6.2 + 1.1) * 0.32;
    const tPulse = 0.55 + Math.sin(t * 5.1 + 2.4) * 0.3;
    this.drawGlow(ctx, 0.688, 0.132, Math.max(10, w * 0.02), `rgba(255,95,45,${gPulse.toFixed(2)})`, 'rgba(239,68,68,0.28)');
    this.drawGlow(ctx, 0.718, 0.132, Math.max(10, w * 0.02), `rgba(255,95,45,${gPulse.toFixed(2)})`, 'rgba(239,68,68,0.28)');
    this.drawGlow(ctx, 0.838, 0.448, Math.max(9, w * 0.018), `rgba(255,80,50,${pPulse.toFixed(2)})`, 'rgba(220,38,38,0.26)');
    this.drawGlow(ctx, 0.215, 0.768, Math.max(10, w * 0.019), `rgba(190,255,95,${tPulse.toFixed(2)})`, 'rgba(132,204,22,0.26)');
    ctx.restore();

    // 5. Roof cannon muzzle flare + diagonal tracer streaks
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const mx = 0.385 * w;
    const my = 0.258 * h;

    if (this.muzzleFlash > 0.02) {
      const f = this.muzzleFlash;
      this.drawGlow(
        ctx,
        0.385,
        0.258,
        Math.max(36, w * 0.11 * f),
        `rgba(255, 250, 200, ${(0.88 * f).toFixed(3)})`,
        `rgba(251, 146, 60, ${(0.45 * f).toFixed(3)})`,
      );
      // Warm flash reflection over upper roof & windshield
      this.drawGlow(
        ctx,
        0.39,
        0.41,
        Math.max(30, w * 0.14),
        `rgba(253, 186, 116, ${(0.22 * f).toFixed(3)})`,
        'rgba(249, 115, 22, 0)',
      );
      // Multi-spike comic muzzle star
      ctx.strokeStyle = `rgba(255, 245, 165, ${(0.9 * f).toFixed(3)})`;
      ctx.lineWidth = Math.max(2, w * 0.004);
      const spikes = 7;
      for (let s = 0; s < spikes; s += 1) {
        const ang = (s / spikes) * Math.PI * 2 + t * 14;
        const len = (0.04 + (s % 2) * 0.032) * w * f;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + Math.cos(ang) * len, my + Math.sin(ang) * len * 0.8);
        ctx.stroke();
      }
    }

    // Active tracer streaks blasting up-left toward (-0.04, 0.08)
    for (let i = 0; i < this.tracers.length; i += 1) {
      const tr = this.tracers[i];
      if (!tr.active) continue;
      const sx = 0.385 - tr.progress * 0.44;
      const sy = 0.258 - tr.progress * (0.17 + tr.spreadY);
      const tx = sx + tr.length * 0.44;
      const ty = sy + tr.length * (0.17 + tr.spreadY);
      const tg = ctx.createLinearGradient(sx * w, sy * h, tx * w, ty * h);
      tg.addColorStop(0, 'rgba(255, 250, 195, 0.96)');
      tg.addColorStop(0.55, 'rgba(251, 146, 60, 0.72)');
      tg.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.strokeStyle = tg;
      ctx.lineWidth = Math.max(2, w * 0.0042);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx * w, sy * h);
      ctx.lineTo(tx * w, ty * h);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Tire sparks & warm drifting embers
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < this.embers.length; i += 1) {
      const m = this.embers[i];
      const alpha = m.isSpark
        ? 0.75 + Math.sin(t * 25 + m.phase) * 0.2
        : 0.35 + Math.sin(t * 4 + m.phase) * 0.28;
      ctx.fillStyle = m.isSpark
        ? `rgba(253, 210, 95, ${alpha.toFixed(2)})`
        : `rgba(251, 146, 60, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 7. Slanted jungle rain streaks
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < this.rain.length; i += 1) {
      const drop = this.rain[i];
      const x1 = drop.x * w;
      const y1 = drop.y * h;
      const x2 = x1 + drop.len * 0.42 * w;
      const y2 = y1 + drop.len * h;
      ctx.strokeStyle = `rgba(214, 232, 245, ${drop.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  public dispose(): void {
    this.disposed = true;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.canvas.remove();
  }
}
