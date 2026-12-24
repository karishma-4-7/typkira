import { BiomeId, CollectibleType, LevelNode } from './types';

export interface WorldPlatform {
  nodeId: string;
  kind: LevelNode['kind'];
  x: number;
  y: number;
  width: number;
  bridgeStartX?: number;
  bridgeEndX?: number;
  bridgeStartY?: number;
  bridgeEndY?: number;
  branchIndex?: number;
  prompt: string;
  completed: boolean;
  failedRune?: boolean;
  shattered?: boolean;
  collectible?: CollectibleType;
  collectibleClaimed?: boolean;
}

export interface WorldRuntimeSnapshot {
  biome: BiomeId;
  platforms: WorldPlatform[];
  activeNodeId: string | null;
  activeWordProgress: number;
  disappearingStability: number;
  disappearingActive: boolean;
  waveProgress: number; // 0 (far behind) -> 1 (hits explorer!)
  waveActive: boolean;
  hasShield: boolean;
  feverActive: boolean;
  stoneCracks: number; // 0..3
  chosenBranchIndex: number | null;
  explorerTargetNodeId: string;
  explorerMoveKind: 'idle' | 'hop' | 'bridge_run' | 'stumble' | 'fall' | 'victory';
  streak: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
}

const BIOME_PALETTES: Record<
  BiomeId,
  {
    skyTop: string;
    skyBottom: string;
    sunColor: string;
    mountainFar: string;
    seaTop: string;
    seaBottom: string;
    grassTop: string;
    cliffBase: string;
  }
> = {
  lagoon: {
    skyTop: '#0b384c',
    skyBottom: '#6cc4bd',
    sunColor: '#fde68a',
    mountainFar: '#165b68',
    seaTop: '#0e7490',
    seaBottom: '#063344',
    grassTop: '#34a853',
    cliffBase: '#6b5344',
  },
  cliffs: {
    skyTop: '#13315c',
    skyBottom: '#78b8d6',
    sunColor: '#fef08a',
    mountainFar: '#1d4b6e',
    seaTop: '#0369a1',
    seaBottom: '#082f49',
    grassTop: '#4d9f56',
    cliffBase: '#57534e',
  },
  ruins: {
    skyTop: '#2c2538',
    skyBottom: '#d99b66',
    sunColor: '#fcd34d',
    mountainFar: '#4c3e4d',
    seaTop: '#115e59',
    seaBottom: '#042f2e',
    grassTop: '#65a30d',
    cliffBase: '#52525b',
  },
  chasm: {
    skyTop: '#0f172a',
    skyBottom: '#334155',
    sunColor: '#fb923c',
    mountainFar: '#1e293b',
    seaTop: '#0f4c5c',
    seaBottom: '#031926',
    grassTop: '#2f855a',
    cliffBase: '#3f3f46',
  },
  archipelago: {
    skyTop: '#0c4a6e',
    skyBottom: '#5eead4',
    sunColor: '#fef3c7',
    mountainFar: '#155e75',
    seaTop: '#0891b2',
    seaBottom: '#083344',
    grassTop: '#22c55e',
    cliffBase: '#78624e',
  },
  storm: {
    skyTop: '#090d16',
    skyBottom: '#29384d',
    sunColor: '#94a3b8',
    mountainFar: '#172133',
    seaTop: '#164e63',
    seaBottom: '#071926',
    grassTop: '#2d7a5e',
    cliffBase: '#334155',
  },
  summit: {
    skyTop: '#080b1f',
    skyBottom: '#312e81',
    sunColor: '#fde047',
    mountainFar: '#1e1b4b',
    seaTop: '#153257',
    seaBottom: '#051024',
    grassTop: '#10b981',
    cliffBase: '#475569',
  },
};

export function buildWorldLayout(nodes: LevelNode[]): WorldPlatform[] {
  const platforms: WorldPlatform[] = [];
  let cursorX = 140;
  const baseY = 0;

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.kind === 'start') {
      platforms.push({
        nodeId: node.id,
        kind: 'start',
        x: cursorX,
        y: baseY,
        width: 155,
        prompt: '',
        completed: true,
      });
      continue;
    }

    if (node.kind === 'fork' && node.branches) {
      cursorX += 175;
      platforms.push({
        nodeId: node.id,
        kind: 'fork',
        x: cursorX,
        y: baseY,
        width: 165,
        prompt: '',
        completed: false,
      });

      const forkOriginX = cursorX;
      let maxBranchEndX = cursorX;

      node.branches.forEach((branch, bIdx) => {
        let bx = forkOriginX;
        const by = bIdx === 0 ? -82 : 68;
        branch.nodes.forEach((bNode) => {
          const isBridge =
            bNode.kind === 'sentence' || bNode.kind === 'disappearing_bridge';
          const step = isBridge ? 275 : 150;
          const prevX = bx + (bx === forkOriginX ? 65 : 42);
          bx += step;
          platforms.push({
            nodeId: bNode.id,
            kind: bNode.kind,
            x: bx,
            y: by,
            width: isBridge
              ? 122
              : bNode.kind === 'apple_tree'
              ? 112
              : bNode.kind === 'precision_rune'
              ? 88
              : 82,
            bridgeStartX: isBridge ? prevX : undefined,
            bridgeEndX: isBridge ? bx - 48 : undefined,
            bridgeStartY: isBridge ? (bx - step === forkOriginX ? 0 : by) : undefined,
            bridgeEndY: isBridge ? by : undefined,
            branchIndex: bIdx,
            prompt: bNode.prompt,
            completed: false,
            collectible: bNode.collectible,
            collectibleClaimed: false,
          });
        });
        if (bx > maxBranchEndX) maxBranchEndX = bx;
      });

      cursorX = maxBranchEndX;
      continue;
    }

    if (node.kind === 'goal') {
      cursorX += 170;
      platforms.push({
        nodeId: node.id,
        kind: 'goal',
        x: cursorX,
        y: baseY,
        width: 195,
        prompt: '',
        completed: false,
      });
      continue;
    }

    const isBridge =
      node.kind === 'sentence' || node.kind === 'disappearing_bridge';
    const prevPlatform = platforms[platforms.length - 1];
    const prevRightEdge = prevPlatform
      ? prevPlatform.x + prevPlatform.width * 0.45
      : cursorX + 50;

    cursorX += isBridge ? 295 : node.kind === 'apple_tree' ? 165 : 145;

    platforms.push({
      nodeId: node.id,
      kind: node.kind,
      x: cursorX,
      y: baseY,
      width: isBridge
        ? 128
        : node.kind === 'apple_tree'
        ? 116
        : node.kind === 'precision_rune'
        ? 88
        : 82,
      bridgeStartX: isBridge ? prevRightEdge : undefined,
      bridgeEndX: isBridge ? cursorX - 54 : undefined,
      bridgeStartY: isBridge ? (prevPlatform?.y ?? 0) : undefined,
      bridgeEndY: isBridge ? baseY : undefined,
      prompt: node.prompt,
      completed: false,
      collectible: node.collectible,
      collectibleClaimed: false,
    });
  }

  return platforms;
}

export class LexiLeapCanvasController {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private paused = false;

  private snapshot: WorldRuntimeSnapshot = {
    biome: 'lagoon',
    platforms: [],
    activeNodeId: null,
    activeWordProgress: 0,
    disappearingStability: 1,
    disappearingActive: false,
    waveProgress: 0,
    waveActive: false,
    hasShield: false,
    feverActive: false,
    stoneCracks: 0,
    chosenBranchIndex: null,
    explorerTargetNodeId: '',
    explorerMoveKind: 'idle',
    streak: 0,
  };

  private expX = 140;
  private expY = 0;
  private expFromX = 140;
  private expFromY = 0;
  private expToX = 140;
  private expToY = 0;
  private expAnimT = 1;
  private expAnimDuration = 0.35;
  private expFacing = 1;
  private expScaleX = 1;
  private expScaleY = 1;
  private stumbleTimer = 0;
  private chompTimer = 0;
  private cameraX = 140;
  private shakeIntensity = 0;
  private lightningAlpha = 0;
  private nextLightning = 4.5;

  private particles: Particle[] = Array.from({ length: 180 }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 3,
    color: '#fff',
    gravity: 0,
  }));

  private floatingTexts: FloatingText[] = Array.from({ length: 18 }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -36,
    life: 0,
    maxLife: 1.3,
    text: '',
    color: '#fff',
  }));

  private clouds = Array.from({ length: 8 }, (_, i) => ({
    x: i * 320 + 60,
    y: 45 + (i % 3) * 42,
    w: 110 + (i % 4) * 38,
    speed: 9 + (i % 3) * 4,
  }));

  private seagulls = Array.from({ length: 5 }, (_, i) => ({
    x: i * 360 + 180,
    y: 75 + (i % 3) * 36,
    speed: 34 + (i % 2) * 14,
    phase: i * 1.4,
  }));

  private fishTimer = 2.2;
  private leapingFish = { active: false, x: 0, t: 0 };

  private stars = Array.from({ length: 45 }, (_, i) => ({
    x: (i * 197) % 1600,
    y: (i * 83) % 300,
    r: 1 + (i % 2) * 0.8,
    phase: i * 0.7,
  }));

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.resize();
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public syncSnapshot(next: WorldRuntimeSnapshot): void {
    const prevTarget = this.snapshot.explorerTargetNodeId;
    this.snapshot = next;

    const targetPlat = next.platforms.find(
      (p) => p.nodeId === next.explorerTargetNodeId
    );
    if (!targetPlat) return;

    if (prevTarget !== next.explorerTargetNodeId) {
      this.expFromX = this.expX;
      this.expFromY = this.expY;
      this.expToX = targetPlat.x;
      this.expToY = targetPlat.y;
      this.expAnimT = 0;
      this.expAnimDuration =
        next.explorerMoveKind === 'bridge_run' ? 0.56 : 0.34;
      this.expScaleX = 0.84;
      this.expScaleY = 1.22;

      if (prevTarget === '') {
        this.expX = targetPlat.x;
        this.expY = targetPlat.y;
        this.expAnimT = 1;
        this.cameraX = targetPlat.x;
      }
    }
  }

  public spawnFloatingText(text: string, color: string, yOffset = -58): void {
    for (const ft of this.floatingTexts) {
      if (!ft.active) {
        ft.active = true;
        ft.x = this.expX;
        ft.y = this.expY + yOffset;
        ft.vy = -44;
        ft.life = 0;
        ft.maxLife = 1.25;
        ft.text = text;
        ft.color = color;
        return;
      }
    }
  }

  public triggerTypoStumble(): void {
    this.stumbleTimer = 0.25;
    this.shakeIntensity = Math.max(this.shakeIntensity, 4.5);
    this.spawnBurst(this.expX, this.expY - 6, '#f87171', 7, 110);
  }

  public triggerAppleEat(isGolden: boolean): void {
    this.chompTimer = 0.4;
    this.expScaleX = 1.28;
    this.expScaleY = 0.78;
    this.spawnBurst(
      this.expX,
      this.expY - 26,
      isGolden ? '#fde047' : '#ef4444',
      18,
      170
    );
    this.spawnBurst(this.expX, this.expY - 26, '#4ade80', 8, 120);
  }

  public triggerHeartLost(reasonLabel: string): void {
    this.shakeIntensity = 13;
    this.stumbleTimer = 0.45;
    this.spawnBurst(this.expX, this.expY - 12, '#ef4444', 20, 210);
    this.spawnFloatingText(reasonLabel, '#fca5a5', -66);
  }

  public triggerShieldDeflect(): void {
    this.shakeIntensity = 7;
    this.spawnBurst(this.expX, this.expY - 22, '#38bdf8', 22, 200);
    this.spawnFloatingText('SHIELD BLOCKED!', '#7dd3fc', -64);
  }

  public triggerHopParticles(x: number, y: number, isGolden: boolean): void {
    this.spawnBurst(
      x,
      y - 2,
      isGolden ? '#fbbf24' : '#e2e8f0',
      isGolden ? 16 : 9,
      140
    );
  }

  public triggerBridgeCollapse(x: number, y: number): void {
    this.shakeIntensity = 13;
    this.spawnBurst(x, y, '#22d3ee', 20, 220);
    this.spawnBurst(x + 40, y + 8, '#f59e0b', 14, 190);
  }

  public triggerVictoryBurst(x: number, y: number): void {
    this.spawnBurst(x, y - 50, '#fde047', 28, 250);
    this.spawnBurst(x, y - 40, '#34d399', 20, 210);
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    speed: number
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        const angle = -Math.PI * Math.random();
        const mag = speed * (0.4 + Math.random() * 0.7);
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 16;
        p.y = y + (Math.random() - 0.5) * 8;
        p.vx = Math.cos(angle) * mag;
        p.vy = Math.sin(angle) * mag - 40;
        p.life = 0;
        p.maxLife = 0.42 + Math.random() * 0.35;
        p.size = 2.5 + Math.random() * 3.5;
        p.color = color;
        p.gravity = 380;
        spawned++;
      }
    }
  }

  public resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.canvas.width = Math.floor(rect.width * dpr);
    this.canvas.height = Math.floor(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      if (!this.paused) {
        this.update(dt);
      }
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private update(dt: number): void {
    this.elapsed += dt;

    if (this.expAnimT < 1) {
      this.expAnimT = Math.min(1, this.expAnimT + dt / this.expAnimDuration);
      const ease = 1 - Math.pow(1 - this.expAnimT, 3);
      this.expX = this.expFromX + (this.expToX - this.expFromX) * ease;
      const linearY = this.expFromY + (this.expToY - this.expFromY) * ease;
      const arcHeight =
        this.snapshot.explorerMoveKind === 'bridge_run' ? 28 : 56;
      this.expY = linearY - Math.sin(this.expAnimT * Math.PI) * arcHeight;

      if (this.expAnimT >= 1) {
        this.expScaleX = 1.24;
        this.expScaleY = 0.78;
        this.spawnBurst(this.expX, this.expY, '#cbd5e1', 5, 65);
      }
    } else {
      this.expX = this.expToX;
      this.expY = this.expToY;
    }

    this.expScaleX += (1 - this.expScaleX) * Math.min(1, dt * 14);
    this.expScaleY += (1 - this.expScaleY) * Math.min(1, dt * 14);

    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.chompTimer > 0) this.chompTimer = Math.max(0, this.chompTimer - dt);

    // Fever sparks trail
    if (this.snapshot.feverActive && Math.random() < 0.35) {
      this.spawnBurst(this.expX - 8, this.expY - 18, '#fbbf24', 1, 45);
    }

    const desiredCamX = this.expX + 165;
    this.cameraX += (desiredCamX - this.cameraX) * Math.min(1, dt * 5.2);

    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 32);
    }

    if (this.snapshot.biome === 'storm') {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.lightningAlpha = 0.35;
        this.nextLightning = 4 + Math.random() * 6;
      }
      if (this.lightningAlpha > 0) {
        this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 1.4);
      }
    } else {
      this.lightningAlpha = 0;
    }

    if (
      this.snapshot.disappearingActive &&
      this.snapshot.disappearingStability < 0.55
    ) {
      const activePlat = this.snapshot.platforms.find(
        (p) => p.nodeId === this.snapshot.activeNodeId
      );
      if (
        activePlat &&
        activePlat.bridgeStartX !== undefined &&
        activePlat.bridgeEndX !== undefined &&
        Math.random() < (1 - this.snapshot.disappearingStability) * 0.45
      ) {
        const rx =
          activePlat.bridgeStartX +
          Math.random() * (activePlat.bridgeEndX - activePlat.bridgeStartX);
        this.spawnBurst(rx, activePlat.y + 8, '#22d3ee', 1, 30);
      }
    }

    for (const c of this.clouds) {
      c.x -= c.speed * dt;
      if (c.x < -250) c.x = 2200;
    }

    for (const g of this.seagulls) {
      g.x += g.speed * dt;
      if (g.x > 2200) g.x = -180;
    }

    // Leaping fish loop
    if (!this.leapingFish.active) {
      this.fishTimer -= dt;
      if (this.fishTimer <= 0) {
        this.leapingFish.active = true;
        this.leapingFish.t = 0;
        this.leapingFish.x = this.expX + 120 + Math.random() * 240;
        this.fishTimer = 3.2 + Math.random() * 3.5;
      }
    } else {
      this.leapingFish.t += dt * 1.3;
      if (this.leapingFish.t >= 1) {
        this.leapingFish.active = false;
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  private render(): void {
    const rect = this.canvas.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;
    if (W === 0 || H === 0) return;

    const ctx = this.ctx;
    const pal = BIOME_PALETTES[this.snapshot.biome] || BIOME_PALETTES.lagoon;
    const seaLevel = H * 0.56;

    // 1. Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, seaLevel);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(1, pal.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, seaLevel + 10);

    if (this.snapshot.biome === 'summit') {
      for (const s of this.stars) {
        const sx = (((s.x - this.cameraX * 0.05) % W) + W) % W;
        const alpha = 0.45 + 0.5 * Math.sin(this.elapsed * 2.2 + s.phase);
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Sun / Moon orb
    const sunX = W * 0.78 - ((this.cameraX * 0.02) % 80);
    const sunY = seaLevel * 0.36;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 125);
    sunGlow.addColorStop(0, pal.sunColor);
    sunGlow.addColorStop(0.35, `${pal.sunColor}55`);
    sunGlow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 125, 0, Math.PI * 2);
    ctx.fill();

    // Soft diagonal sunbeams
    if (this.snapshot.biome !== 'storm') {
      ctx.save();
      ctx.fillStyle = 'rgba(254, 243, 199, 0.045)';
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.moveTo(sunX - 20 + b * 24, sunY);
        ctx.lineTo(sunX - 180 + b * 95, seaLevel);
        ctx.lineTo(sunX - 110 + b * 95, seaLevel);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Far mountains
    ctx.fillStyle = pal.mountainFar;
    for (let i = -1; i < 6; i++) {
      const mx = i * 440 - ((this.cameraX * 0.14) % 440);
      ctx.beginPath();
      ctx.moveTo(mx, seaLevel);
      ctx.quadraticCurveTo(mx + 110, seaLevel - 75, mx + 220, seaLevel - 20);
      ctx.quadraticCurveTo(mx + 330, seaLevel - 95, mx + 440, seaLevel);
      ctx.closePath();
      ctx.fill();
    }

    // Clouds
    ctx.fillStyle =
      this.snapshot.biome === 'storm'
        ? 'rgba(148, 163, 184, 0.18)'
        : 'rgba(255, 255, 255, 0.24)';
    for (const c of this.clouds) {
      const cx =
        ((((c.x - this.cameraX * 0.18) % (W + 400)) + (W + 400)) % (W + 400)) -
        200;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, c.w * 0.5, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - c.w * 0.22, c.y + 4, c.w * 0.3, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c.w * 0.24, c.y + 5, c.w * 0.28, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flying Seagulls
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.8;
    for (const g of this.seagulls) {
      const gx =
        ((((g.x - this.cameraX * 0.22) % (W + 300)) + (W + 300)) % (W + 300)) -
        150;
      const wing = Math.sin(this.elapsed * 6 + g.phase) * 5;
      ctx.beginPath();
      ctx.moveTo(gx - 8, g.y + wing);
      ctx.quadraticCurveTo(gx - 3, g.y - 4, gx, g.y);
      ctx.quadraticCurveTo(gx + 3, g.y - 4, gx + 8, g.y + wing);
      ctx.stroke();
    }

    // 2. Ocean surface
    const seaGrad = ctx.createLinearGradient(0, seaLevel, 0, H);
    seaGrad.addColorStop(0, pal.seaTop);
    seaGrad.addColorStop(1, pal.seaBottom);
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, seaLevel, W, H - seaLevel);

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(0, seaLevel, W, 2);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      const wy = seaLevel + 24 + row * 48;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 28) {
        const waveY =
          wy +
          Math.sin(
            x * 0.018 +
              this.elapsed * (1.4 + row * 0.2) +
              this.cameraX * 0.01
          ) *
            4;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      ctx.stroke();
    }

    // Water surface sparkle glints
    for (let sp = 0; sp < 14; sp++) {
      const sx = ((sp * 137 + this.elapsed * 18 - this.cameraX * 0.25) % W + W) % W;
      const sy = seaLevel + 14 + (sp % 5) * 34;
      const alpha = 0.15 + 0.35 * Math.max(0, Math.sin(this.elapsed * 3.5 + sp * 1.3));
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, 10, 2);
    }

    // Camera transform
    const shakeX =
      this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY =
      this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    ctx.save();
    const worldOriginX = W * 0.32 - this.cameraX + shakeX;
    const worldOriginY = seaLevel - 18 + shakeY;
    ctx.translate(worldOriginX, worldOriginY);

    // Leaping cheerful fish in background water
    if (this.leapingFish.active) {
      const ft = this.leapingFish.t;
      const fx = this.leapingFish.x + ft * 65;
      const fy = 26 - Math.sin(ft * Math.PI) * 52;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.cos(ft * Math.PI) * -0.8);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(-14, -4);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Fork guide connectors
    const forkPlat = this.snapshot.platforms.find((p) => p.kind === 'fork');
    if (forkPlat) {
      this.drawForkConnectors(ctx, forkPlat);
    }

    // Bridges
    for (const plat of this.snapshot.platforms) {
      if (plat.bridgeStartX !== undefined && plat.bridgeEndX !== undefined) {
        const isMutedBranch =
          this.snapshot.chosenBranchIndex !== null &&
          plat.branchIndex !== undefined &&
          plat.branchIndex !== this.snapshot.chosenBranchIndex;
        ctx.save();
        if (isMutedBranch) ctx.globalAlpha = 0.28;
        if (plat.kind === 'disappearing_bridge') {
          this.drawDisappearingBridge(ctx, plat);
        } else {
          this.drawSolidBridge(ctx, plat);
        }
        ctx.restore();
      }
    }

    // Platforms + Collectibles (Apples & Treasures!)
    for (const plat of this.snapshot.platforms) {
      const isMutedBranch =
        this.snapshot.chosenBranchIndex !== null &&
        plat.branchIndex !== undefined &&
        plat.branchIndex !== this.snapshot.chosenBranchIndex;
      ctx.save();
      if (isMutedBranch) ctx.globalAlpha = 0.3;
      this.drawPlatform(ctx, plat, pal);
      if (plat.collectible && !plat.collectibleClaimed) {
        this.drawCollectible(ctx, plat.x, plat.y - 16, plat.collectible);
      }
      ctx.restore();
    }

    // Chasing Shark Fin & Surge Wave!
    if (this.snapshot.waveActive) {
      this.drawChasingSharkWave(ctx);
    }

    // Explorer
    this.drawExplorer(ctx);

    // Active floating word banner right above target platform
    const activePlat = this.snapshot.platforms.find(
      (p) => p.nodeId === this.snapshot.activeNodeId
    );
    if (activePlat && activePlat.prompt && activePlat.kind !== 'fork') {
      this.drawWorldPromptTag(ctx, activePlat);
    }

    // Particles
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating Damage / Apple / Fever Callouts
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(6, 21, 30, 0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();

    if (this.snapshot.biome === 'storm') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 0; i < 42; i++) {
        const rx = ((i * 97 + this.elapsed * 380) % (W + 100)) - 50;
        const ry = (i * 151 + this.elapsed * 780) % H;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 10, ry + 22);
      }
      ctx.stroke();

      if (this.lightningAlpha > 0) {
        ctx.fillStyle = `rgba(226, 232, 240, ${this.lightningAlpha.toFixed(2)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }
  }

  private drawChasingSharkWave(ctx: CanvasRenderingContext2D): void {
    const wp = this.snapshot.waveProgress; // 0..1
    const sharkX = this.expX - 240 + wp * 228;
    const sharkY = this.expY + 18 + Math.sin(this.elapsed * 7) * 2.5;
    const danger = wp > 0.65;

    ctx.save();
    // Foamy surge crest behind fin
    ctx.fillStyle = danger
      ? 'rgba(248, 113, 113, 0.45)'
      : 'rgba(186, 230, 253, 0.45)';
    ctx.beginPath();
    ctx.ellipse(sharkX - 22, sharkY + 6, 36, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shark dorsal fin
    ctx.fillStyle = danger ? '#dc2626' : '#334155';
    ctx.strokeStyle = danger ? '#fecaca' : '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sharkX - 12, sharkY + 6);
    ctx.quadraticCurveTo(sharkX - 4, sharkY - 22, sharkX + 10, sharkY - 24);
    ctx.quadraticCurveTo(sharkX + 6, sharkY - 6, sharkX + 14, sharkY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Small danger tag when close
    if (wp > 0.5) {
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = danger ? '#fca5a5' : '#bae6fd';
      ctx.fillText(danger ? 'WAVE CLOSING!' : 'Tide Wave', sharkX, sharkY - 30);
    }
    ctx.restore();
  }

  private drawCollectible(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    type: CollectibleType
  ): void {
    const bob = Math.sin(this.elapsed * 4.2 + x * 0.05) * 4;
    const cy = y - 10 + bob;

    ctx.save();
    if (type === 'red_apple' || type === 'golden_apple') {
      const isGold = type === 'golden_apple';

      // Soft aura glow
      const glow = ctx.createRadialGradient(x, cy, 2, x, cy, 22);
      glow.addColorStop(
        0,
        isGold ? 'rgba(253, 224, 71, 0.55)' : 'rgba(248, 113, 113, 0.45)'
      );
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, cy, 22, 0, Math.PI * 2);
      ctx.fill();

      // Apple body
      ctx.fillStyle = isGold ? '#facc15' : '#ef4444';
      ctx.strokeStyle = isGold ? '#854d0e' : '#7f1d1d';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x - 3, cy, 7.5, 0, Math.PI * 2);
      ctx.arc(x + 3, cy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glossy specular highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(x - 4.5, cy - 3, 2.5, 1.4, -0.5, 0, Math.PI * 2);
      ctx.fill();

      // Stem & Leaf
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, cy - 6);
      ctx.lineTo(x + 1, cy - 12);
      ctx.stroke();

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(x + 5, cy - 10, 4.5, 2.2, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Mini label
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isGold ? '#fef08a' : '#fecaca';
      ctx.fillText(isGold ? 'SHIELD +1♥' : '+1 ♥ APPLE', x, cy - 17);
    } else {
      // Treasure Chest
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 11, cy - 7, 22, 15, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.fillRect(x - 11, cy - 2, 22, 3);
      ctx.fillRect(x - 2.5, cy - 4, 5, 6);

      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.fillText('+250 GOLD', x, cy - 14);
    }
    ctx.restore();
  }

  private drawWorldPromptTag(
    ctx: CanvasRenderingContext2D,
    plat: WorldPlatform
  ): void {
    const label =
      plat.prompt.length > 22 ? `${plat.prompt.slice(0, 20)}…` : plat.prompt;
    const tagY = plat.y - (plat.collectible && !plat.collectibleClaimed ? 58 : 38);
    ctx.save();
    ctx.font = '600 12px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif';
    const textW = ctx.measureText(label).width;
    const boxW = textW + 18;
    ctx.fillStyle = 'rgba(7, 24, 34, 0.88)';
    ctx.strokeStyle =
      plat.kind === 'disappearing_bridge' ? '#22d3ee' : '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(plat.x - boxW / 2, tagY - 12, boxW, 22, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(label, plat.x, tagY + 3);
    ctx.restore();
  }

  private drawForkConnectors(
    ctx: CanvasRenderingContext2D,
    forkPlat: WorldPlatform
  ): void {
    const branches = [0, 1];
    for (const bIdx of branches) {
      const firstOfBranch = this.snapshot.platforms.find(
        (p) => p.branchIndex === bIdx
      );
      if (!firstOfBranch) continue;
      const isChosen = this.snapshot.chosenBranchIndex === bIdx;
      const isMuted =
        this.snapshot.chosenBranchIndex !== null && !isChosen;

      ctx.save();
      ctx.strokeStyle = isChosen
        ? '#fbbf24'
        : isMuted
        ? 'rgba(148,163,184,0.2)'
        : bIdx === 0
        ? 'rgba(52, 211, 153, 0.7)'
        : 'rgba(34, 211, 238, 0.75)';
      ctx.lineWidth = isChosen ? 3.5 : 2.5;
      ctx.setLineDash(isChosen ? [] : [8, 7]);
      ctx.beginPath();
      ctx.moveTo(forkPlat.x + 58, forkPlat.y);
      ctx.quadraticCurveTo(
        forkPlat.x + 95,
        firstOfBranch.y,
        firstOfBranch.x - 28,
        firstOfBranch.y
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSolidBridge(
    ctx: CanvasRenderingContext2D,
    plat: WorldPlatform
  ): void {
    const x1 = plat.bridgeStartX!;
    const y1 = plat.bridgeStartY ?? plat.y;
    const x2 = plat.bridgeEndX!;
    const y2 = plat.bridgeEndY ?? plat.y;
    const isActive = plat.nodeId === this.snapshot.activeNodeId;
    const progress = plat.completed
      ? 1
      : isActive
      ? this.snapshot.activeWordProgress
      : 0;

    ctx.save();
    ctx.strokeStyle = isActive
      ? 'rgba(251, 191, 36, 0.5)'
      : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 4);
    ctx.lineTo(x2, y2 + 4);
    ctx.stroke();
    ctx.restore();

    if (progress <= 0) return;

    const totalPlanks = 12;
    const builtPlanks = Math.max(1, Math.round(totalPlanks * progress));
    const sag = 10;
    const endDrawX = x1 + (x2 - x1) * progress;
    const endDrawY = y1 + (y2 - y1) * progress;

    ctx.strokeStyle = plat.completed ? '#d97706' : '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 14);
    ctx.quadraticCurveTo(
      (x1 + endDrawX) * 0.5,
      (y1 + endDrawY) * 0.5 - 4,
      endDrawX,
      endDrawY - 14
    );
    ctx.stroke();

    for (let i = 0; i < builtPlanks; i++) {
      const t = i / (totalPlanks - 1);
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t + Math.sin(t * Math.PI) * sag;

      ctx.fillStyle = i % 2 === 0 ? '#92400e' : '#b45309';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px - 8, py - 2, 16, 8, 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawDisappearingBridge(
    ctx: CanvasRenderingContext2D,
    plat: WorldPlatform
  ): void {
    const x1 = plat.bridgeStartX!;
    const y1 = plat.bridgeStartY ?? plat.y;
    const x2 = plat.bridgeEndX!;
    const y2 = plat.bridgeEndY ?? plat.y;
    const isActive = plat.nodeId === this.snapshot.activeNodeId;
    const stability = isActive
      ? this.snapshot.disappearingStability
      : plat.shattered
      ? 0
      : 1;

    if (plat.shattered) {
      ctx.save();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.moveTo(x1, y1 + 4);
      ctx.lineTo(x2, y2 + 4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    [
      { px: x1, py: y1 },
      { px: x2, py: y2 },
    ].forEach(({ px, py }) => {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(px - 5, py - 28, 10, 32, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = stability < 0.35 ? '#ef4444' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(px, py - 32, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });

    const cableColor =
      stability > 0.55
        ? 'rgba(34, 211, 238, 0.85)'
        : stability > 0.28
        ? 'rgba(245, 158, 11, 0.9)'
        : 'rgba(239, 68, 68, 0.95)';

    ctx.save();
    ctx.strokeStyle = cableColor;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(x1, y1 - 24);
    ctx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 6, x2, y2 - 24);
    ctx.stroke();
    ctx.restore();

    const totalPlanks = 11;
    const jitterAmp = isActive && stability < 0.5 ? (1 - stability) * 4.5 : 0;

    for (let i = 0; i < totalPlanks; i++) {
      const t = i / (totalPlanks - 1);
      const vanishThreshold = ((i * 7) % 10) / 14;
      if (isActive && stability < vanishThreshold * 0.75) continue;

      const px = x1 + (x2 - x1) * t;
      const py =
        y1 +
        (y2 - y1) * t +
        Math.sin(t * Math.PI) * 6 +
        (jitterAmp > 0 ? Math.sin(this.elapsed * 34 + i * 2) * jitterAmp : 0);

      ctx.fillStyle = plat.completed
        ? '#0ea5e9'
        : stability > 0.55
        ? '#0891b2'
        : stability > 0.28
        ? '#d97706'
        : '#dc2626';
      ctx.strokeStyle = cableColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(px - 8, py - 2, 16, 7, 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px - 3, py - 1);
      ctx.lineTo(px, py + 2);
      ctx.lineTo(px + 3, py);
      ctx.stroke();
    }

    if (!plat.completed) {
      const midX = (x1 + x2) * 0.5;
      const midY = (y1 + y2) * 0.5 + 24;
      const barW = 92;
      const barH = 7;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.roundRect(midX - barW / 2, midY, barW, barH, 3);
      ctx.fill();

      ctx.fillStyle =
        stability > 0.55 ? '#22d3ee' : stability > 0.28 ? '#f59e0b' : '#ef4444';
      ctx.beginPath();
      ctx.roundRect(
        midX - barW / 2 + 1,
        midY + 1,
        Math.max(0, (barW - 2) * stability),
        barH - 2,
        2
      );
      ctx.fill();

      ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cffafe';
      ctx.fillText('FADING BRIDGE', midX, midY + 19);
    }
  }

  private drawPlatform(
    ctx: CanvasRenderingContext2D,
    plat: WorldPlatform,
    pal: (typeof BIOME_PALETTES)['lagoon']
  ): void {
    const isActive = plat.nodeId === this.snapshot.activeNodeId;
    const x = plat.x;
    const y = plat.y;
    const w = plat.width;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y + 28, w * 0.54, 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (
      plat.kind === 'start' ||
      plat.kind === 'goal' ||
      plat.kind === 'fork' ||
      plat.kind === 'apple_tree'
    ) {
      ctx.fillStyle = pal.cliffBase;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.5, y + 4);
      ctx.lineTo(x - w * 0.4, y + 32);
      ctx.lineTo(x + w * 0.4, y + 32);
      ctx.lineTo(x + w * 0.5, y + 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.grassTop;
      ctx.beginPath();
      ctx.roundRect(x - w * 0.52, y - 6, w * 1.04, 15, 7);
      ctx.fill();

      if (plat.kind === 'start') {
        this.drawPalmTree(ctx, x - 38, y - 6, 0.9);
      }

      if (plat.kind === 'apple_tree') {
        this.drawAppleOrchardTree(ctx, x + 28, y - 6);
      }

      if (plat.kind === 'fork') {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(x + 12, y - 42, 6, 36);
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.roundRect(x + 4, y - 40, 28, 10, 2);
        ctx.roundRect(x - 4, y - 27, 28, 10, 2);
        ctx.fill();
      }

      if (plat.kind === 'goal') {
        this.drawPalmTree(ctx, x + 46, y - 6, 1.05);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(x - 14, y - 6);
        ctx.lineTo(x - 9, y - 66);
        ctx.lineTo(x + 9, y - 66);
        ctx.lineTo(x + 14, y - 6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#dc2626';
        ctx.fillRect(x - 11, y - 42, 22, 10);

        const pulse = 0.75 + 0.25 * Math.sin(this.elapsed * 4);
        const glow = ctx.createRadialGradient(
          x,
          y - 74,
          4,
          x,
          y - 74,
          42 * pulse
        );
        glow.addColorStop(0, '#fef08a');
        glow.addColorStop(0.4, 'rgba(251, 191, 36, 0.45)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y - 74, 42 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(x, y - 74, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (plat.kind === 'precision_rune') {
      ctx.fillStyle = plat.completed && !plat.failedRune ? '#78350f' : '#334155';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.46, y + 4);
      ctx.lineTo(x - w * 0.36, y + 28);
      ctx.lineTo(x + w * 0.36, y + 28);
      ctx.lineTo(x + w * 0.46, y + 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle =
        plat.completed && !plat.failedRune
          ? '#f59e0b'
          : isActive
          ? '#fbbf24'
          : '#64748b';
      ctx.beginPath();
      ctx.roundRect(x - w * 0.48, y - 5, w * 0.96, 12, 5);
      ctx.fill();

      const bob = Math.sin(this.elapsed * 3.2 + x) * 4;
      ctx.save();
      ctx.translate(x, y - 34 + bob);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = plat.failedRune
        ? '#64748b'
        : plat.completed
        ? '#fde047'
        : '#fbbf24';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    } else {
      ctx.fillStyle = pal.cliffBase;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.48, y + 3);
      ctx.lineTo(x - w * 0.36, y + 27);
      ctx.lineTo(x + w * 0.36, y + 27);
      ctx.lineTo(x + w * 0.48, y + 3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = plat.completed
        ? pal.grassTop
        : isActive
        ? '#38bdf8'
        : '#94a3b8';
      ctx.beginPath();
      ctx.roundRect(x - w * 0.5, y - 5, w, 11, 5);
      ctx.fill();
    }

    // Visual stone crack lines if player has typos on the current platform
    const isExplorerStandingHere =
      plat.nodeId === this.snapshot.explorerTargetNodeId &&
      this.snapshot.stoneCracks > 0;
    if (isExplorerStandingHere) {
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.8;
      for (let c = 0; c < this.snapshot.stoneCracks; c++) {
        ctx.beginPath();
        ctx.moveTo(x - 14 + c * 14, y - 4);
        ctx.lineTo(x - 10 + c * 14, y + 4);
        ctx.lineTo(x - 15 + c * 14, y + 10);
        ctx.stroke();
      }
    }

    if (isActive && !plat.completed) {
      const ringAlpha = 0.5 + 0.4 * Math.sin(this.elapsed * 5.5);
      ctx.strokeStyle =
        plat.kind === 'disappearing_bridge'
          ? `rgba(34, 211, 238, ${ringAlpha})`
          : `rgba(251, 191, 36, ${ringAlpha})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(x, y - 5, w * 0.46, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawAppleOrchardTree(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-4, -36, 8, 36);

    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(0, -44, 18, 0, Math.PI * 2);
    ctx.arc(-11, -38, 12, 0, Math.PI * 2);
    ctx.arc(11, -38, 12, 0, Math.PI * 2);
    ctx.fill();

    // Hanging apples in the tree
    [
      { ax: -7, ay: -42, color: '#ef4444' },
      { ax: 6, ay: -46, color: '#facc15' },
      { ax: 2, ay: -35, color: '#ef4444' },
    ].forEach(({ ax, ay, color }) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ax, ay, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  private drawPalmTree(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const sway = Math.sin(this.elapsed * 1.6 + x) * 2.5;

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, -24, sway, -48);
    ctx.stroke();

    ctx.fillStyle = '#16a34a';
    const leaves = [-0.9, -0.35, 0.35, 0.9];
    leaves.forEach((ang) => {
      ctx.save();
      ctx.translate(sway, -48);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(14, 0, 16, 4.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  private drawExplorer(ctx: CanvasRenderingContext2D): void {
    const bob =
      this.expAnimT >= 1 ? Math.sin(this.elapsed * 4.2) * 1.8 : 0;
    const stumbleOffset =
      this.stumbleTimer > 0 ? Math.sin(this.elapsed * 55) * 5 : 0;

    ctx.save();
    ctx.translate(this.expX + stumbleOffset, this.expY - 6 + bob);

    // Golden Apple Safety Shield Aura
    if (this.snapshot.hasShield) {
      const pulse = 0.8 + 0.2 * Math.sin(this.elapsed * 5);
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.75 * pulse})`;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -23, 27, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Fever Aura Ring
    if (this.snapshot.feverActive) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 1, 18, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.scale(this.expFacing * this.expScaleX, this.expScaleY);

    if (this.expAnimT >= 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 3, 13, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flowing scarf
    const scarfWave = Math.sin(this.elapsed * 9) * 3.5;
    ctx.strokeStyle = this.snapshot.feverActive ? '#fbbf24' : '#ea580c';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -22);
    ctx.quadraticCurveTo(
      -15,
      -24 + scarfWave,
      -23,
      -18 + scarfWave * 1.3
    );
    ctx.stroke();

    // Backpack
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.roundRect(-13, -24, 9, 15, 3);
    ctx.fill();

    // Legs
    const runSwing =
      this.expAnimT < 1 ? Math.sin(this.expAnimT * Math.PI * 4) * 5 : 0;
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.roundRect(-6 + runSwing, -9, 5, 9, 2);
    ctx.roundRect(1 - runSwing, -9, 5, 9, 2);
    ctx.fill();

    // Tunic
    ctx.fillStyle = '#3f6212';
    ctx.beginPath();
    ctx.roundRect(-7, -25, 14, 17, 4);
    ctx.fill();

    // Scarf collar
    ctx.fillStyle = this.snapshot.feverActive ? '#fbbf24' : '#f97316';
    ctx.beginPath();
    ctx.roundRect(-7, -26, 14, 5, 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -32, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Eye (or happy chomp expression!)
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(3.2, -32.5, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Explorer Hat
    ctx.fillStyle = '#a16207';
    ctx.beginPath();
    ctx.ellipse(0, -37, 13, 3.2, -0.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ca8a04';
    ctx.beginPath();
    ctx.roundRect(-7.5, -45, 15, 8.5, 4);
    ctx.fill();

    ctx.fillStyle = '#78350f';
    ctx.fillRect(-7.5, -39, 15, 2.2);

    if (this.snapshot.explorerMoveKind === 'victory') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(10, -24, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
