import { ActiveTarget, GamePhase, StageConfig } from '../types/game';

interface Star {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  size: number;
  speed: number;
  alpha: number;
}

interface EnemyEntity {
  data: ActiveTarget;
  x: number;
  y: number;
  targetX: number;
  vx: number;
  vy: number;
  angle: number;
  wobblePhase: number;
  knockbackY: number;
  orbitSign: number;
  spin: number;
}

interface LaserBolt {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  age: number;
  duration: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  age: number;
  life: number;
  maxRadius: number;
  color: string;
}

export interface ArcadeSceneCallbacks {
  onTargetsProjected: (targets: ActiveTarget[]) => void;
  onEnemyImpactPlanet: (target: ActiveTarget) => void;
  onAllyPassedSafely: (target: ActiveTarget) => void;
}

export class ArcadeScene {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private resizeObserver: ResizeObserver;
  private callbacks: ArcadeSceneCallbacks;

  private width = 960;
  private height = 640;
  private dpr = 1;

  private stageConfig: StageConfig;
  private phase: GamePhase = 'title';
  private stars: Star[] = [];

  // Compact bottom defender ship state
  private defenderX = 480;
  private defenderY = 594;
  private defenderAngle = -Math.PI / 2;
  private defenderRecoil = 0;
  private muzzleFlash = 0;
  private alternateMuzzle = false;

  private enemies = new Map<string, EnemyEntity>();
  private lasers: LaserBolt[] = [];
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];

  private hasAimTarget = false;
  private aimX = 480;
  private aimY = 180;
  private shieldFlash = 0;
  private shieldFlashColor = '#f43f5e';
  private shakeTimer = 0;
  private shakeStrength = 0;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;

  constructor(
    container: HTMLElement,
    initialStage: StageConfig,
    callbacks: ArcadeSceneCallbacks
  ) {
    this.container = container;
    this.stageConfig = initialStage;
    this.callbacks = callbacks;

    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = ctx;

    this.initStars();
    this.measure();

    this.resizeObserver = new ResizeObserver(() => {
      this.measure();
    });
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.tick();
  }

  private initStars() {
    this.stars = [];
    for (let i = 0; i < 95; i++) {
      const layer = i % 3;
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        size: layer === 0 ? 1 : layer === 1 ? 1.5 : 2.1,
        speed: layer === 0 ? 0.012 : layer === 1 ? 0.024 : 0.042,
        alpha: layer === 0 ? 0.32 : layer === 1 ? 0.52 : 0.82,
      });
    }
  }

  private measure() {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || window.innerWidth));
    const h = Math.max(320, Math.round(rect.height || window.innerHeight));
    const prevW = this.width;
    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Keep defender centered proportionally when container resizes (e.g. sidebar toggles)
    if (prevW > 0) {
      this.defenderX = (this.defenderX / prevW) * w;
    } else {
      this.defenderX = w * 0.5;
    }
    this.defenderY = h - 46;

    this.enemies.forEach((ent) => {
      if (prevW > 0) {
        ent.x = (ent.x / prevW) * w;
        ent.targetX = (ent.targetX / prevW) * w;
      }
    });
  }

  private getDefenseLineY(): number {
    return this.height - 22;
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    if (phase === 'title') {
      this.clearAllEnemies();
    }
  }

  public setStageTheme(stageConfig: StageConfig) {
    this.stageConfig = stageConfig;
  }

  public spawnEnemy(targetData: ActiveTarget) {
    const padX = Math.min(72, this.width * 0.08);
    const usableW = Math.max(180, this.width - padX * 2);
    const defenseY = this.getDefenseLineY();

    let x: number;
    let y: number;
    let targetX: number;
    let vx: number;
    let vy: number;
    let orbitSign = 1;
    let maxDist: number;

    if (targetData.shipClass === 'ally') {
      orbitSign = Math.random() > 0.5 ? 1 : -1;
      x = orbitSign > 0 ? -36 : this.width + 36;
      y = this.height * (0.22 + Math.random() * 0.28);
      targetX = orbitSign > 0 ? this.width + 42 : -42;
      const pxSpeed = targetData.speed * 46;
      vx = orbitSign * pxSpeed;
      vy = 0;
      maxDist = this.width + 78;
    } else {
      const hostiles = Array.from(this.enemies.values()).filter((e) => e.data.isHostile);
      const wordLen = Array.from(targetData.word).length;
      const desiredHorizGap = Math.min(220, Math.max(145, wordLen * 11.5));

      let bestCandidate = padX + Math.random() * usableW;
      let bestScore = -1;

      for (let attempt = 0; attempt < 24; attempt++) {
        const candidate = padX + Math.random() * usableW;
        let minDistScore = Number.POSITIVE_INFINITY;

        for (const existing of hostiles) {
          const dx = Math.abs(existing.x - candidate);
          const dy = Math.abs(existing.y - -26);
          // Prioritize wide horizontal separation, especially from recently spawned top ships
          const topWeight = existing.y < 160 ? 1.5 : 0.75;
          const clearance = dx / desiredHorizGap + (dy / 130) * (1 / topWeight);
          if (clearance < minDistScore) {
            minDistScore = clearance;
          }
        }

        if (hostiles.length === 0) {
          bestCandidate = candidate;
          break;
        }
        if (minDistScore > bestScore) {
          bestScore = minDistScore;
          bestCandidate = candidate;
        }
      }

      x = bestCandidate;

      // Vertical stagger if another enemy is still near the top lane in a similar column
      let extraStaggerY = Math.random() * 18;
      for (const existing of hostiles) {
        if (existing.y < 110 && Math.abs(existing.x - x) < desiredHorizGap) {
          extraStaggerY = Math.max(extraStaggerY, 115 - existing.y);
        }
      }
      y = -24 - Math.min(130, extraStaggerY);

      // Wide gentle convergence so incoming planes maintain generous horizontal spacing
      targetX = this.width * 0.5 + (x - this.width * 0.5) * 0.88;
      const dx = targetX - x;
      const dy = defenseY - y;
      const dist = Math.hypot(dx, dy);
      const scaleFactor = Math.max(0.78, Math.min(1.15, this.height / 640));
      const pxSpeed = targetData.speed * 35 * scaleFactor;
      vx = (dx / dist) * pxSpeed;
      vy = (dy / dist) * pxSpeed;
      maxDist = Math.max(1, defenseY - y);
    }

    targetData.maxDistance = maxDist;
    targetData.distanceToPlanet = maxDist;

    this.enemies.set(targetData.id, {
      data: targetData,
      x,
      y,
      targetX,
      vx,
      vy,
      angle: targetData.shipClass === 'ally' ? (orbitSign > 0 ? 0 : Math.PI) : Math.atan2(vy, vx),
      wobblePhase: Math.random() * Math.PI * 2,
      knockbackY: 0,
      orbitSign,
      spin: 0,
    });
  }

  public updateTargetState(id: string, typedIndex: number, isLocked: boolean) {
    const ent = this.enemies.get(id);
    if (!ent) return;
    ent.data.typedIndex = typedIndex;
    ent.data.isLocked = isLocked;
    if (isLocked) {
      this.aimX = ent.x;
      this.aimY = ent.y;
      this.hasAimTarget = true;
    }
  }

  public clearAllLocks() {
    this.hasAimTarget = false;
    this.enemies.forEach((ent) => {
      ent.data.isLocked = false;
    });
  }

  public fireShotAt(id: string) {
    const ent = this.enemies.get(id);
    if (!ent) return;

    this.aimX = ent.x;
    this.aimY = ent.y;
    this.hasAimTarget = true;
    this.defenderAngle = Math.atan2(ent.y - this.defenderY, ent.x - this.defenderX);
    this.defenderRecoil = 4.5;
    this.muzzleFlash = 1.0;
    ent.data.hitFlash = 1.0;

    // Gentle arcade knockback on hit
    if (ent.data.isHostile) {
      ent.knockbackY = Math.min(8, ent.knockbackY + 2.8);
    }

    const sideOffset = this.alternateMuzzle ? -9 : 9;
    this.alternateMuzzle = !this.alternateMuzzle;
    const perpX = -Math.sin(this.defenderAngle) * sideOffset;
    const perpY = Math.cos(this.defenderAngle) * sideOffset;
    const muzzleX = this.defenderX + Math.cos(this.defenderAngle) * 14 + perpX;
    const muzzleY = this.defenderY + Math.sin(this.defenderAngle) * 14 + perpY;

    this.lasers.push({
      x1: muzzleX,
      y1: muzzleY,
      x2: ent.x,
      y2: ent.y,
      age: 0,
      duration: 0.11,
      color: ent.data.isHostile ? '#fde047' : '#34d399',
    });

    this.spawnParticles(ent.x, ent.y, 5, '#fbbf24', 120);
  }

  public destroyEnemy(id: string, isFriendlyFire = false) {
    const ent = this.enemies.get(id);
    if (!ent) return;

    const heavy = ent.data.shipClass === 'dreadnought';
    const color = isFriendlyFire
      ? '#10b981'
      : heavy
      ? '#f43f5e'
      : ent.data.shipClass === 'raider'
      ? '#f59e0b'
      : '#ec4899';

    this.spawnParticles(ent.x, ent.y, heavy ? 24 : 14, color, heavy ? 210 : 160);
    this.shockwaves.push({
      x: ent.x,
      y: ent.y,
      age: 0,
      life: 0.34,
      maxRadius: heavy ? 54 : 34,
      color,
    });

    if (heavy) {
      this.shakeTimer = 0.2;
      this.shakeStrength = 5;
    } else {
      this.shakeTimer = 0.1;
      this.shakeStrength = 2.5;
    }

    this.enemies.delete(id);
  }

  public triggerShieldImpact(colorHex = 0xf43f5e) {
    this.shieldFlash = 1.0;
    this.shieldFlashColor = `#${colorHex.toString(16).padStart(6, '0')}`;
    this.shakeTimer = 0.22;
    this.shakeStrength = 6;
  }

  public clearAllEnemies() {
    this.enemies.clear();
    this.lasers = [];
    this.hasAimTarget = false;
  }

  private spawnParticles(x: number, y: number, count: number, color: string, speed: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        age: 0,
        life: 0.28 + Math.random() * 0.28,
        size: 1.5 + Math.random() * 2.4,
        color,
      });
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.05);
    this.lastTime = now;

    this.update(dt);
    this.draw();

    this.frameId = requestAnimationFrame(this.tick);
  };

  private update(dt: number) {
    this.elapsed += dt;

    // Stars drift downward cleanly
    for (const star of this.stars) {
      star.y += star.speed * dt;
      if (star.y > 1.02) {
        star.y = -0.02;
        star.x = Math.random();
      }
    }

    if (this.shieldFlash > 0) {
      this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.8);
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    this.defenderRecoil = Math.max(0, this.defenderRecoil - dt * 24);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 10);

    // Compact bottom defender patrols smoothly
    const isTitle = this.phase === 'title';
    const desiredX = isTitle
      ? this.width * 0.5 + Math.sin(this.elapsed * 0.85) * Math.min(180, this.width * 0.24)
      : this.hasAimTarget
      ? this.width * 0.5 + (this.aimX - this.width * 0.5) * 0.42
      : this.width * 0.5;

    this.defenderX += (desiredX - this.defenderX) * (1 - Math.exp(-7 * dt));
    this.defenderY = this.height - 46;

    const targetAngle =
      this.hasAimTarget && this.phase === 'playing'
        ? Math.atan2(this.aimY - this.defenderY, this.aimX - this.defenderX)
        : -Math.PI / 2;

    let angleDiff = targetAngle - this.defenderAngle;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
    this.defenderAngle += angleDiff * (1 - Math.exp(-14 * dt));

    const isPlaying = this.phase === 'playing';
    const defenseY = this.getDefenseLineY();
    const projectedList: ActiveTarget[] = [];
    const impacted: ActiveTarget[] = [];
    const allyPassed: ActiveTarget[] = [];

    this.enemies.forEach((ent) => {
      if (isPlaying) {
        ent.wobblePhase += dt * 3.0;
        ent.x += ent.vx * dt;
        ent.y += ent.vy * dt;

        if (ent.knockbackY > 0) {
          const stepBack = Math.min(ent.knockbackY, dt * 36);
          ent.y -= stepBack;
          ent.knockbackY -= stepBack;
        }

        if (ent.data.shipClass === 'raider') {
          ent.x += Math.sin(ent.wobblePhase) * dt * 16;
        } else if (ent.data.shipClass === 'ally') {
          ent.y += Math.sin(ent.wobblePhase * 0.8) * dt * 10;
        }
      }

      ent.spin += dt * 1.8;
      if (ent.data.hitFlash > 0) {
        ent.data.hitFlash = Math.max(0, ent.data.hitFlash - dt * 6);
      }

      if (ent.data.isHostile) {
        ent.data.distanceToPlanet = Math.max(0, defenseY - ent.y);
      } else {
        ent.data.distanceToPlanet = Math.abs(ent.targetX - ent.x);
      }

      if (isPlaying) {
        if (ent.data.isHostile && ent.y >= defenseY - 6) {
          impacted.push(ent.data);
        } else if (
          !ent.data.isHostile &&
          ((ent.orbitSign > 0 && ent.x > this.width + 38) ||
            (ent.orbitSign < 0 && ent.x < -38))
        ) {
          allyPassed.push(ent.data);
        }
      }

      ent.data.screenX = ent.x;
      ent.data.screenY = ent.y + (ent.data.shipClass === 'dreadnought' ? 28 : 22);
      ent.data.visible =
        ent.x > -30 && ent.x < this.width + 30 && ent.y > -20 && ent.y < this.height;

      projectedList.push({ ...ent.data });
    });

    impacted.forEach((target) => {
      const ent = this.enemies.get(target.id);
      if (ent) {
        this.spawnParticles(ent.x, defenseY, 18, '#f43f5e', 175);
      }
      this.triggerShieldImpact(0xf43f5e);
      this.enemies.delete(target.id);
      this.callbacks.onEnemyImpactPlanet(target);
    });

    allyPassed.forEach((target) => {
      this.triggerShieldImpact(0x10b981);
      this.enemies.delete(target.id);
      this.callbacks.onAllyPassedSafely(target);
    });

    this.lasers = this.lasers.filter((b) => {
      b.age += dt;
      return b.age < b.duration;
    });

    this.particles = this.particles.filter((p) => {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2.5;
      p.vy *= 1 - dt * 2.5;
      return p.age < p.life;
    });

    this.shockwaves = this.shockwaves.filter((sw) => {
      sw.age += dt;
      return sw.age < sw.life;
    });

    this.callbacks.onTargetsProjected(projectedList);
  }

  private draw() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const defenseY = this.getDefenseLineY();
    const palette = this.stageConfig.palette;

    ctx.save();

    if (this.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * this.shakeStrength * 2;
      const sy = (Math.random() - 0.5) * this.shakeStrength * 2;
      ctx.translate(sx, sy);
    }

    // 1. Clean Deep Sky Gradient Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#050811');
    bgGrad.addColorStop(0.75, palette.fog);
    bgGrad.addColorStop(1, palette.ocean);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Crisp Parallax Starfield
    for (const s of this.stars) {
      ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
      ctx.fillRect(s.x * w, s.y * h, s.size, s.size);
    }

    // 3. Subtle Stage Horizon Detail
    this.drawStageHorizon(ctx, w, h, defenseY);

    // 4. Bottom Defense Shield Line
    const barrierColor = this.shieldFlash > 0 ? this.shieldFlashColor : palette.atmosphere;
    ctx.save();
    ctx.strokeStyle = barrierColor;
    ctx.globalAlpha = this.shieldFlash > 0 ? 0.55 + this.shieldFlash * 0.45 : 0.45;
    ctx.lineWidth = this.shieldFlash > 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, defenseY);
    ctx.lineTo(w, defenseY);
    ctx.stroke();

    const shieldGlow = ctx.createLinearGradient(0, defenseY - 14, 0, h);
    shieldGlow.addColorStop(0, 'rgba(0,0,0,0)');
    shieldGlow.addColorStop(0.5, this.shieldFlash > 0 ? 'rgba(244,63,94,0.2)' : 'rgba(56,189,248,0.08)');
    shieldGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shieldGlow;
    ctx.fillRect(0, defenseY - 14, w, h - (defenseY - 14));
    ctx.restore();

    // 5. Faint aim line from defender to locked enemy
    if (this.hasAimTarget && this.phase === 'playing') {
      const locked = Array.from(this.enemies.values()).find((e) => e.data.isLocked);
      if (locked) {
        ctx.save();
        ctx.strokeStyle = locked.data.isHostile ? 'rgba(251, 191, 36, 0.22)' : 'rgba(16, 185, 129, 0.22)';
        ctx.setLineDash([5, 6]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.defenderX, this.defenderY);
        ctx.lineTo(locked.x, locked.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Laser Bolts
    for (const b of this.lasers) {
      const t = b.age / b.duration;
      const headX = b.x1 + (b.x2 - b.x1) * Math.min(1, t * 1.4);
      const headY = b.y1 + (b.y2 - b.y1) * Math.min(1, t * 1.4);
      const tailX = b.x1 + (b.x2 - b.x1) * Math.max(0, t - 0.15);
      const tailY = b.y1 + (b.y2 - b.y1) * Math.max(0, t - 0.15);

      ctx.save();
      ctx.globalAlpha = 1 - t * 0.7;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(headX, headY);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Enemy Planes & Rockets + Allied Shuttles
    this.enemies.forEach((ent) => {
      this.drawEnemyShip(ctx, ent);
    });

    // 8. Compact Bottom Defender Fighter Plane
    this.drawDefenderShip(ctx);

    // 9. Particles & Shockwaves
    for (const p of this.particles) {
      const alpha = Math.max(0, 1 - p.age / p.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const sw of this.shockwaves) {
      const t = sw.age / sw.life;
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.75;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, 4 + t * sw.maxRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawStageHorizon(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    defenseY: number
  ) {
    ctx.save();
    const themeIndex = ((this.stageConfig.stage - 1) % 5) + 1;
    if (themeIndex === 1) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
      ctx.lineWidth = 1;
      const horizonY = defenseY - 12;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + i * 32, horizonY);
        ctx.lineTo(w * 0.5 + i * 95, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      ctx.stroke();
    } else if (themeIndex === 2) {
      ctx.fillStyle = 'rgba(124, 45, 18, 0.25)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 60) {
        const ridge = Math.sin(x * 0.015) * 10 + Math.cos(x * 0.04) * 5;
        ctx.lineTo(x, defenseY + ridge);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    } else if (themeIndex === 4) {
      const solarGlow = ctx.createRadialGradient(w * 0.5, h + 140, 20, w * 0.5, h + 140, Math.min(w, h) * 0.75);
      solarGlow.addColorStop(0, 'rgba(250, 204, 21, 0.16)');
      solarGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = solarGlow;
      ctx.fillRect(0, h * 0.45, w, h * 0.55);
    } else if (themeIndex === 5) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.12)';
      ctx.lineWidth = 1;
      const horizonY = defenseY - 10;
      for (let i = -6; i <= 6; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + i * 48, horizonY);
        ctx.lineTo(w * 0.5 + i * 120, h);
        ctx.stroke();
      }
    } else {
      const grad = ctx.createLinearGradient(0, 40, w, 140);
      grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
      grad.addColorStop(0.35, 'rgba(45, 212, 191, 0.08)');
      grad.addColorStop(0.65, 'rgba(56, 189, 248, 0.08)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 75);
      for (let x = 0; x <= w; x += 48) {
        const wave = Math.sin(x * 0.01 + this.elapsed * 0.6) * 18;
        ctx.lineTo(x, 75 + wave);
      }
      ctx.lineTo(w, 165);
      ctx.lineTo(0, 165);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawDefenderShip(ctx: CanvasRenderingContext2D) {
    ctx.save();
    const recoilOffsetX = -Math.cos(this.defenderAngle) * this.defenderRecoil;
    const recoilOffsetY = -Math.sin(this.defenderAngle) * this.defenderRecoil;
    ctx.translate(this.defenderX + recoilOffsetX, this.defenderY + recoilOffsetY);
    ctx.rotate(this.defenderAngle + Math.PI / 2);

    // Twin cyan jet thruster plumes
    const flameLen = 7 + Math.sin(this.elapsed * 32) * 2.5;
    [-4.5, 4.5].forEach((tx) => {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(tx - 2.2, 11);
      ctx.lineTo(tx + 2.2, 11);
      ctx.lineTo(tx, 11 + flameLen);
      ctx.closePath();
      ctx.fill();
    });

    // Wingtip laser barrels
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-13.5, -2, 2, 10);
    ctx.fillRect(11.5, -2, 2, 10);

    // Main swept jet wings
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(14, 6);
    ctx.lineTo(14, 9);
    ctx.lineTo(4, 7);
    ctx.lineTo(-4, 7);
    ctx.lineTo(-14, 9);
    ctx.lineTo(-14, 6);
    ctx.closePath();
    ctx.fill();

    // Rear tail stabilizers
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(-3, 7);
    ctx.lineTo(-8, 12);
    ctx.lineTo(-2, 11);
    ctx.lineTo(2, 11);
    ctx.lineTo(8, 12);
    ctx.lineTo(3, 7);
    ctx.closePath();
    ctx.fill();

    // Central fuselage
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(4, -5);
    ctx.lineTo(5, 10);
    ctx.lineTo(-5, 10);
    ctx.lineTo(-4, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Canopy glass
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(0, -3.5, 2.1, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Muzzle flash
    if (this.muzzleFlash > 0.05) {
      ctx.fillStyle = `rgba(253, 224, 71, ${this.muzzleFlash})`;
      ctx.beginPath();
      ctx.arc(0, -17, 5 * this.muzzleFlash, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawEnemyShip(ctx: CanvasRenderingContext2D, ent: EnemyEntity) {
    ctx.save();
    ctx.translate(ent.x, ent.y);

    const isLocked = ent.data.isLocked;
    const flash = ent.data.hitFlash > 0.1;

    // Subtle targeting reticle when locked
    if (isLocked) {
      ctx.save();
      ctx.strokeStyle = ent.data.isHostile ? '#fbbf24' : '#34d399';
      ctx.lineWidth = 1.4;
      const r = ent.data.shipClass === 'dreadnought' ? 25 : 20;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (ent.data.shipClass === 'ally') {
      // Friendly Twin-Wing Supply Plane
      ctx.rotate(ent.orbitSign > 0 ? Math.PI / 2 : -Math.PI / 2);

      // Thruster glow
      const flame = 5 + Math.sin(this.elapsed * 24 + ent.wobblePhase) * 1.8;
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.moveTo(-2.5, 10);
      ctx.lineTo(2.5, 10);
      ctx.lineTo(0, 10 + flame);
      ctx.closePath();
      ctx.fill();

      // Broad transport wings
      ctx.fillStyle = flash ? '#fef08a' : '#10b981';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(14, 2);
      ctx.lineTo(13, 6);
      ctx.lineTo(3, 4);
      ctx.lineTo(-3, 4);
      ctx.lineTo(-13, 6);
      ctx.lineTo(-14, 2);
      ctx.closePath();
      ctx.fill();

      // Tail stabilizer
      ctx.fillStyle = '#059669';
      ctx.fillRect(-6, 7, 12, 3);

      // Fuselage
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Gold nose beacon
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, -4, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      return;
    }

    // Rotate hostile plane / rocket to face direction of descent
    ctx.rotate(ent.angle + Math.PI / 2);
    const jetFlicker = 5 + Math.sin(this.elapsed * 30 + ent.wobblePhase) * 2;

    if (ent.data.shipClass === 'raider') {
      // Fast Attack Rocket (Sleek rocket fuselage + tail fins + glowing exhaust plume)
      // Outer orange flame
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-3.2, 10);
      ctx.lineTo(3.2, 10);
      ctx.lineTo(0, 12 + jetFlicker * 1.4);
      ctx.closePath();
      ctx.fill();

      // Inner yellow core flame
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-1.6, 10);
      ctx.lineTo(1.6, 10);
      ctx.lineTo(0, 11 + jetFlicker * 0.8);
      ctx.closePath();
      ctx.fill();

      // Swept tail stabilizer fins
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.moveTo(-3, 3);
      ctx.lineTo(-9, 10);
      ctx.lineTo(-3, 9);
      ctx.lineTo(3, 9);
      ctx.lineTo(9, 10);
      ctx.lineTo(3, 3);
      ctx.closePath();
      ctx.fill();

      // Cylindrical rocket body
      ctx.fillStyle = flash ? '#fef9c3' : '#f8fafc';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.quadraticCurveTo(4.2, -7, 3.8, 9);
      ctx.lineTo(-3.8, 9);
      ctx.quadraticCurveTo(-4.2, -7, 0, -13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Amber warhead cone + viewport
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(3.2, -6);
      ctx.lineTo(-3.2, -6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -1, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (ent.data.shipClass === 'dreadnought') {
      // Heavy Twin-Engine Siege Bomber Plane
      // Twin wing jet plumes
      [-7.5, 7.5].forEach((tx) => {
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(tx - 2.4, 11);
        ctx.lineTo(tx + 2.4, 11);
        ctx.lineTo(tx, 12 + jetFlicker);
        ctx.closePath();
        ctx.fill();
      });

      // Broad swept delta bomber wings
      ctx.fillStyle = flash ? '#fecdd3' : '#9f1239';
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(17, 4);
      ctx.lineTo(15, 10);
      ctx.lineTo(5, 7);
      ctx.lineTo(-5, 7);
      ctx.lineTo(-15, 10);
      ctx.lineTo(-17, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Wing engine pods
      ctx.fillStyle = '#334155';
      ctx.fillRect(-9.5, 1, 4, 10);
      ctx.fillRect(5.5, 1, 4, 10);

      // Armored central bomber fuselage
      ctx.fillStyle = flash ? '#ffe4e6' : '#e11d48';
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(5.5, -5);
      ctx.lineTo(5, 11);
      ctx.lineTo(-5, 11);
      ctx.lineTo(-5.5, -5);
      ctx.closePath();
      ctx.fill();

      // Cockpit & glowing core
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(0, -7, 2.4, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(0, 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Standard Enemy Jet Fighter Plane
      // Twin jet exhaust flames
      [-3.5, 3.5].forEach((tx) => {
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.moveTo(tx - 1.8, 10);
        ctx.lineTo(tx + 1.8, 10);
        ctx.lineTo(tx, 10 + jetFlicker * 0.9);
        ctx.closePath();
        ctx.fill();
      });

      // Main swept fighter wings
      ctx.fillStyle = flash ? '#fbcfe8' : '#be185d';
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(14, 4);
      ctx.lineTo(13, 7);
      ctx.lineTo(3.5, 5);
      ctx.lineTo(-3.5, 5);
      ctx.lineTo(-13, 7);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();

      // Rear tail stabilizers
      ctx.fillStyle = '#9d174d';
      ctx.beginPath();
      ctx.moveTo(-2.5, 6);
      ctx.lineTo(-7.5, 11);
      ctx.lineTo(7.5, 11);
      ctx.lineTo(2.5, 6);
      ctx.closePath();
      ctx.fill();

      // Fuselage
      ctx.fillStyle = flash ? '#fdf2f8' : '#ec4899';
      ctx.strokeStyle = '#f9a8d4';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(3.5, -4);
      ctx.lineTo(3.8, 9);
      ctx.lineTo(-3.8, 9);
      ctx.lineTo(-3.5, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Dark fighter cockpit canopy
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(0, -3.5, 1.8, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    if (this.canvas.parentNode === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
