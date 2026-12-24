import { GiftType, WorldId, ZombieKind } from '../types/game';
import { ProcessedSprite } from './spriteLoader';

export interface DrawSurvivorParams {
  x: number;
  y: number;
  scale: number;
  facing: 'left' | 'right';
  walkPhase: number;
  isMoving: boolean;
  recoil: number;
  muzzleFlash: number;
  hasOverdrive: boolean;
  sprite: ProcessedSprite | null;
}

export interface DrawZombieParams {
  x: number;
  y: number;
  scale: number;
  side: 'left' | 'right';
  kind: ZombieKind;
  walkPhase: number;
  atBoundary: boolean;
  bashPhase: number;
  hitFlash: number;
  inActiveLine: boolean;
  isLocked: boolean;
  isPhased?: boolean;
  isFrozen?: boolean;
  hpRatio: number;
  sprite: ProcessedSprite | null;
}

export interface DrawRoadRewardParams {
  x: number;
  y: number;
  scale: number;
  bobOffset: number;
  pulse: number;
  hitFlash: number;
  inActiveLine: boolean;
  isLocked: boolean;
  hpRatio: number;
  giftType: GiftType;
}

export interface Shockwave2D {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface Bolt2D {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  progress: number;
  color: string;
  glowColor: string;
}

interface WorldPalette {
  bgFallbackTop: string;
  bgFallbackMid: string;
  tintOverlay: string | null;
  tintComposite: GlobalCompositeOperation;
  vignetteColor: string;
  vergeShadow: string;
  roadTop: string;
  roadMidTop: string;
  roadMidBot: string;
  roadBot: string;
  stoneFill: string;
  tuftColor: string;
  bridgeDark: string;
  bridgeMid: string;
  bridgeLight: string;
  railColor: string;
}

const WORLD_PALETTES: Record<WorldId, WorldPalette> = {
  meadow: {
    bgFallbackTop: '#365314',
    bgFallbackMid: '#65a30d',
    tintOverlay: null,
    tintComposite: 'source-over',
    vignetteColor: 'rgba(15, 38, 12, 0.16)',
    vergeShadow: 'rgba(72, 56, 24, 0.42)',
    roadTop: '#a8834b',
    roadMidTop: '#cfa76d',
    roadMidBot: '#c59b60',
    roadBot: '#98723c',
    stoneFill: '#d8ba88',
    tuftColor: '#4d7c0f',
    bridgeDark: '#7c4a21',
    bridgeMid: '#a66832',
    bridgeLight: '#be7b3e',
    railColor: '#5c3415',
  },
  canyon: {
    bgFallbackTop: '#7c2d12',
    bgFallbackMid: '#d97706',
    tintOverlay: 'rgba(194, 65, 12, 0.42)',
    tintComposite: 'multiply',
    vignetteColor: 'rgba(67, 20, 7, 0.34)',
    vergeShadow: 'rgba(67, 28, 12, 0.5)',
    roadTop: '#9a5828',
    roadMidTop: '#c27b42',
    roadMidBot: '#b66c36',
    roadBot: '#86481c',
    stoneFill: '#d6a06e',
    tuftColor: '#b45309',
    bridgeDark: '#5b2a14',
    bridgeMid: '#854322',
    bridgeLight: '#9c522b',
    railColor: '#431a08',
  },
  deadwood: {
    bgFallbackTop: '#0f172a',
    bgFallbackMid: '#1e293b',
    tintOverlay: 'rgba(30, 27, 75, 0.62)',
    tintComposite: 'multiply',
    vignetteColor: 'rgba(9, 13, 28, 0.52)',
    vergeShadow: 'rgba(15, 23, 42, 0.55)',
    roadTop: '#475569',
    roadMidTop: '#64748b',
    roadMidBot: '#55657d',
    roadBot: '#334155',
    stoneFill: '#94a3b8',
    tuftColor: '#1e3a2f',
    bridgeDark: '#1e293b',
    bridgeMid: '#334155',
    bridgeLight: '#475569',
    railColor: '#0f172a',
  },
};

/**
 * Draws the battlefield backdrop graded cleanly for the selected World (Meadow / Autumn Canyon / Haunted Deadwood)
 */
export function drawWorldBackdrop(
  ctx: CanvasRenderingContext2D,
  bgImg: HTMLImageElement | null,
  w: number,
  h: number,
  worldId: WorldId,
  timeSec: number
) {
  const pal = WORLD_PALETTES[worldId];
  if (bgImg && (bgImg.naturalWidth || bgImg.width) > 0) {
    const imgRatio = bgImg.width / Math.max(1, bgImg.height);
    const canvasRatio = w / Math.max(1, h);
    let drawW: number;
    let drawH: number;
    let offsetX = 0;
    let offsetY = 0;

    if (canvasRatio > imgRatio) {
      drawW = w;
      drawH = w / imgRatio;
      offsetY = (h - drawH) * 0.5;
    } else {
      drawH = h;
      drawW = h * imgRatio;
      offsetX = (w - drawW) * 0.5;
    }

    ctx.drawImage(bgImg, offsetX, offsetY, drawW, drawH);

    if (pal.tintOverlay) {
      ctx.save();
      ctx.globalCompositeOperation = pal.tintComposite;
      ctx.fillStyle = pal.tintOverlay;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  } else {
    const fallbackGrad = ctx.createLinearGradient(0, 0, 0, h);
    fallbackGrad.addColorStop(0, pal.bgFallbackTop);
    fallbackGrad.addColorStop(0.5, pal.bgFallbackMid);
    fallbackGrad.addColorStop(1, pal.bgFallbackTop);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Atmospheric world accents (sunlight beams, autumn amber glow, or moonlit fireflies)
  ctx.save();
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.25, w * 0.5, h * 0.5, w * 0.72);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, pal.vignetteColor);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  if (worldId === 'canyon') {
    // Warm sunset wash + drifting autumn leaves across canyon paths
    const dusk = ctx.createLinearGradient(0, 0, 0, h * 0.45);
    dusk.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
    dusk.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = dusk;
    ctx.fillRect(0, 0, w, h * 0.45);

    for (let i = 0; i < 14; i++) {
      const lx = ((i * 173 + timeSec * (26 + (i % 4) * 7)) % w + w) % w;
      const ly = h * (0.14 + ((i * 0.19) % 0.7)) + Math.sin(timeSec * 2.4 + i) * 12;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(timeSec * 1.4 + i);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(249, 115, 22, 0.65)' : 'rgba(250, 204, 21, 0.58)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (worldId === 'deadwood') {
    // Moonlit mist & spectral fireflies
    const mist = ctx.createLinearGradient(0, 0, 0, h);
    mist.addColorStop(0, 'rgba(139, 92, 246, 0.14)');
    mist.addColorStop(0.5, 'rgba(15, 23, 42, 0.12)');
    mist.addColorStop(1, 'rgba(16, 185, 129, 0.14)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 12; i++) {
      const fx = ((i * 193 + timeSec * 14 * (i % 2 === 0 ? 1 : -0.7)) % w + w) % w;
      const fy = h * (0.14 + ((i * 0.17) % 0.72)) + Math.sin(timeSec * 1.8 + i) * 10;
      const alpha = 0.28 + 0.3 * Math.sin(timeSec * 2.5 + i * 1.3);
      ctx.fillStyle = i % 2 === 0 ? `rgba(167, 139, 250, ${alpha})` : `rgba(52, 211, 153, ${alpha})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draws 4 hand-painted dirt-and-cobblestone pathways seamlessly set into the world terrain,
 * meeting a central timber/stone fortress bridge deck.
 */
export function drawVisiblePathways(
  ctx: CanvasRenderingContext2D,
  w: number,
  laneYRatios: number[],
  leftWallX: number,
  rightWallX: number,
  activeLane: number,
  facing: 'left' | 'right',
  hasOverdrive: boolean,
  worldId: WorldId = 'meadow'
) {
  const pal = WORLD_PALETTES[worldId];
  const h = ctx.canvas.height / (window.devicePixelRatio || 1);
  const laneGap = (laneYRatios[1] - laneYRatios[0]) * h;
  const pathH = Math.max(42, laneGap * 0.56);
  const lw = leftWallX * w;
  const rw = rightWallX * w;

  ctx.save();

  // 1. Hand-painted Cobblestone & Dirt Pathways (Left & Right wings)
  laneYRatios.forEach((lr, idx) => {
    const ly = lr * h;
    const isActive = idx === activeLane;
    const top = ly - pathH * 0.44;
    const bottom = ly + pathH * 0.44;
    const roadH = bottom - top;

    const drawSideWay = (x0: number, x1: number, isActiveSide: boolean) => {
      const span = x1 - x0;
      if (span <= 0) return;

      // Soft earthy-grass blend shadow around road edges so it merges organically with terrain
      const vergeGrad = ctx.createLinearGradient(0, top - 8, 0, bottom + 8);
      vergeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vergeGrad.addColorStop(0.14, pal.vergeShadow);
      vergeGrad.addColorStop(0.86, pal.vergeShadow);
      vergeGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = vergeGrad;
      ctx.fillRect(x0, top - 7, span, roadH + 14);

      // Road base graded per world
      const roadGrad = ctx.createLinearGradient(0, top, 0, bottom);
      if (isActive && isActiveSide) {
        roadGrad.addColorStop(0, hasOverdrive ? '#eab308' : pal.roadTop);
        roadGrad.addColorStop(0.22, hasOverdrive ? '#fde047' : pal.stoneFill);
        roadGrad.addColorStop(0.78, hasOverdrive ? '#facc15' : pal.roadMidTop);
        roadGrad.addColorStop(1, hasOverdrive ? '#ca8a04' : pal.roadBot);
      } else {
        roadGrad.addColorStop(0, pal.roadTop);
        roadGrad.addColorStop(0.22, pal.roadMidTop);
        roadGrad.addColorStop(0.78, pal.roadMidBot);
        roadGrad.addColorStop(1, pal.roadBot);
      }
      ctx.fillStyle = roadGrad;
      ctx.fillRect(x0, top, span, roadH);

      // Subtle worn center wheel/footpath ruts
      ctx.fillStyle = isActive && isActiveSide ? 'rgba(0, 0, 0, 0.14)' : 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(x0, ly - roadH * 0.2, span, roadH * 0.11);
      ctx.fillRect(x0, ly + roadH * 0.09, span, roadH * 0.11);

      // Deterministic painted cobblestones scattered naturally along the path
      const stoneSpacing = 44;
      const startOffset = (idx * 19) % stoneSpacing;
      for (let sx = x0 + 18 + startOffset; sx < x1 - 14; sx += stoneSpacing) {
        const rowShift = ((Math.floor(sx) + idx) % 3) - 1;
        const sy = ly + rowShift * (roadH * 0.2);
        const rwStone = 11 + ((Math.floor(sx * 0.3) + idx) % 5);
        const rhStone = 5 + ((Math.floor(sx * 0.7) + idx) % 3);

        ctx.fillStyle = pal.stoneFill;
        ctx.strokeStyle = 'rgba(20, 20, 20, 0.38)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(sx, sy, rwStone, rhStone, rowShift * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.ellipse(sx - 1.5, sy - 1.5, rwStone * 0.65, rhStone * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Organic grass/foliage tufts overlapping top & bottom curbs
      const tuftStep = 38;
      for (let gx = x0 + 12 + (idx * 13) % 24; gx < x1 - 12; gx += tuftStep) {
        const drawTuft = (ty: number, flip: number) => {
          ctx.fillStyle = pal.tuftColor;
          ctx.beginPath();
          ctx.moveTo(gx - 5, ty);
          ctx.lineTo(gx - 2, ty + flip * 6);
          ctx.lineTo(gx + 1, ty + flip * 1.5);
          ctx.lineTo(gx + 4, ty + flip * 7);
          ctx.lineTo(gx + 7, ty);
          ctx.closePath();
          ctx.fill();
        };
        drawTuft(top + 1, 1);
        drawTuft(bottom - 1, -1);
      }

      // Crisp border curb outline (illuminated when active)
      ctx.strokeStyle =
        isActive && isActiveSide
          ? hasOverdrive
            ? 'rgba(254, 240, 138, 0.96)'
            : 'rgba(56, 189, 248, 0.92)'
          : 'rgba(15, 23, 42, 0.48)';
      ctx.lineWidth = isActive && isActiveSide ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.moveTo(x0, top);
      ctx.lineTo(x1, top);
      ctx.moveTo(x0, bottom);
      ctx.lineTo(x1, bottom);
      ctx.stroke();
    };

    drawSideWay(0, lw, facing === 'left');
    drawSideWay(rw, w, facing === 'right');
  });

  // 2. Central Timber & Stone Fortress Bridge Corridor
  const topCorridor = laneYRatios[0] * h - pathH * 0.72;
  const botCorridor = laneYRatios[3] * h + pathH * 0.72;
  const corrH = botCorridor - topCorridor;
  const corrW = rw - lw;

  ctx.fillStyle = 'rgba(10, 15, 25, 0.36)';
  ctx.beginPath();
  ctx.roundRect(lw - 4, topCorridor - 3, corrW + 8, corrH + 10, 8);
  ctx.fill();

  const corrGrad = ctx.createLinearGradient(lw, 0, rw, 0);
  corrGrad.addColorStop(0, pal.bridgeDark);
  corrGrad.addColorStop(0.14, pal.bridgeMid);
  corrGrad.addColorStop(0.5, pal.bridgeLight);
  corrGrad.addColorStop(0.86, pal.bridgeMid);
  corrGrad.addColorStop(1, pal.bridgeDark);
  ctx.fillStyle = corrGrad;
  ctx.beginPath();
  ctx.roundRect(lw, topCorridor, corrW, corrH, 6);
  ctx.fill();

  for (let py = topCorridor + 14; py < botCorridor - 6; py += 16) {
    ctx.strokeStyle = 'rgba(15, 10, 5, 0.5)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lw + 5, py);
    ctx.lineTo(rw - 5, py);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 240, 210, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lw + 5, py + 1.5);
    ctx.lineTo(rw - 5, py + 1.5);
    ctx.stroke();
  }

  ctx.fillStyle = pal.railColor;
  ctx.fillRect(lw, topCorridor, corrW, 7);
  ctx.fillRect(lw, botCorridor - 7, corrW, 7);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(lw, topCorridor, corrW, corrH);

  const activeLy = laneYRatios[activeLane] * h;
  const activeTop = activeLy - pathH * 0.42;
  ctx.fillStyle = hasOverdrive ? 'rgba(251, 191, 36, 0.24)' : 'rgba(56, 189, 248, 0.18)';
  ctx.beginPath();
  ctx.roundRect(lw + 6, activeTop, corrW - 12, pathH * 0.84, 5);
  ctx.fill();
  ctx.strokeStyle = hasOverdrive ? 'rgba(253, 224, 71, 0.85)' : 'rgba(56, 189, 248, 0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

/**
 * World 1 Twist: Sunlit Tailwind Surge — rushing wind streaks & badge along the boosted lane
 */
export function drawWindLaneEffect(
  ctx: CanvasRenderingContext2D,
  w: number,
  laneY: number,
  laneH: number,
  timeSec: number,
  isRangerOnLane: boolean
) {
  ctx.save();
  const top = laneY - laneH * 0.42;
  const bandGrad = ctx.createLinearGradient(0, top, 0, top + laneH * 0.84);
  bandGrad.addColorStop(0, 'rgba(52, 211, 153, 0)');
  bandGrad.addColorStop(0.5, isRangerOnLane ? 'rgba(52, 211, 153, 0.24)' : 'rgba(110, 231, 183, 0.14)');
  bandGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(0, top, w, laneH * 0.84);

  // Flowing emerald-gold wind ribbons across the lane
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const progress = (timeSec * 0.55 + i * 0.17) % 1;
    const rx = progress * w;
    const ry = laneY - 12 + ((i * 7) % 24);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(167, 243, 208, 0.72)' : 'rgba(253, 224, 71, 0.6)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rx - 44, ry);
    ctx.lineTo(rx, ry);
    ctx.stroke();
  }

  // Crisp Wind Boost label on outer left & right margins
  const drawPill = (bx: number) => {
    ctx.fillStyle = isRangerOnLane ? 'rgba(6, 78, 59, 0.92)' : 'rgba(15, 23, 42, 0.84)';
    ctx.strokeStyle = isRangerOnLane ? '#34D399' : 'rgba(110, 231, 183, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx - 36, laneY - 29, 72, 16, 4);
    ctx.fill();
    ctx.stroke();
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.fillStyle = isRangerOnLane ? '#A7F3D0' : '#6EE7B7';
    ctx.textAlign = 'center';
    ctx.fillText('WIND 2x', bx, laneY - 18);
  };
  drawPill(78);
  drawPill(w - 78);

  ctx.restore();
}

/**
 * World 2 Twist: Canyon Raider Lane-Hop Telegraph — pulsing amber arc to destination lane
 */
export function drawLaneHopTelegraph(
  ctx: CanvasRenderingContext2D,
  x: number,
  fromY: number,
  toY: number,
  pulse: number
) {
  ctx.save();
  const alpha = 0.55 + 0.35 * Math.sin(pulse * 14);
  ctx.strokeStyle = `rgba(251, 191, 36, ${alpha})`;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x, fromY - 6);
  ctx.quadraticCurveTo(x + 26, (fromY + toY) * 0.5, x, toY - 6);
  ctx.stroke();
  ctx.setLineDash([]);

  // Target landing ring on destination lane
  ctx.strokeStyle = `rgba(249, 115, 22, ${alpha})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(x, toY + 14, 20, 7.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * World 3 Twist: Haunted Deadwood — creeping moonlit outer mist veil + bright Ranger Lantern sight cone
 */
export function drawDeadwoodLanternAndFog(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  survivorX: number,
  survivorY: number,
  facing: 'left' | 'right',
  leftWallX: number,
  rightWallX: number,
  timeSec: number
) {
  ctx.save();
  const dir = facing === 'left' ? -1 : 1;

  // Outer mist banks hugging the deep forest edges (left & right wings)
  const leftEdgeGrad = ctx.createLinearGradient(0, 0, leftWallX * w, 0);
  leftEdgeGrad.addColorStop(0, 'rgba(15, 23, 42, 0.56)');
  leftEdgeGrad.addColorStop(0.55, 'rgba(30, 27, 75, 0.28)');
  leftEdgeGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = leftEdgeGrad;
  ctx.fillRect(0, 0, leftWallX * w, h);

  const rightStart = rightWallX * w;
  const rightEdgeGrad = ctx.createLinearGradient(rightStart, 0, w, 0);
  rightEdgeGrad.addColorStop(0, 'rgba(15, 23, 42, 0)');
  rightEdgeGrad.addColorStop(0.45, 'rgba(30, 27, 75, 0.28)');
  rightEdgeGrad.addColorStop(1, 'rgba(15, 23, 42, 0.56)');
  ctx.fillStyle = rightEdgeGrad;
  ctx.fillRect(rightStart, 0, w - rightStart, h);

  // Drifting ghostly fog wisps along the far outskirts
  for (let i = 0; i < 6; i++) {
    const isLeftSide = i % 2 === 0;
    const fx = isLeftSide
      ? w * (0.07 + ((i * 0.05) % 0.14)) + Math.sin(timeSec * 0.9 + i) * 14
      : w * (0.79 + ((i * 0.05) % 0.14)) + Math.cos(timeSec * 0.9 + i) * 14;
    const fy = h * (0.2 + ((i * 0.19) % 0.65));
    const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, 95);
    fg.addColorStop(0, 'rgba(148, 163, 184, 0.16)');
    fg.addColorStop(1, 'rgba(148, 163, 184, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(fx, fy, 95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bright Golden-Cyan Lantern Beam cutting cleanly down the Ranger's aimed lane & side
  const endX = facing === 'left' ? 0 : w;
  const beamGrad = ctx.createLinearGradient(survivorX, survivorY, endX, survivorY);
  beamGrad.addColorStop(0, 'rgba(253, 224, 71, 0.28)');
  beamGrad.addColorStop(0.5, 'rgba(125, 211, 252, 0.16)');
  beamGrad.addColorStop(1, 'rgba(125, 211, 252, 0.04)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(survivorX + dir * 18, survivorY - 12);
  ctx.lineTo(endX, survivorY - 54);
  ctx.lineTo(endX, survivorY + 48);
  ctx.lineTo(survivorX + dir * 18, survivorY + 6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Draws the active aiming beam + directional chevron arrows down the current lane & side
 */
export function drawActiveLaneSightline(
  ctx: CanvasRenderingContext2D,
  w: number,
  laneY: number,
  survivorX: number,
  facing: 'left' | 'right',
  hasOverdrive: boolean,
  timeSec: number
) {
  ctx.save();
  const dir = facing === 'left' ? -1 : 1;
  const startX = survivorX + dir * 28;
  const endX = facing === 'left' ? 16 : w - 16;

  // Crisp glowing aim ray
  ctx.strokeStyle = hasOverdrive ? 'rgba(253, 224, 71, 0.78)' : 'rgba(125, 211, 252, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -timeSec * 36;
  ctx.beginPath();
  ctx.moveTo(startX, laneY - 6);
  ctx.lineTo(endX, laneY - 6);
  ctx.stroke();
  ctx.setLineDash([]);

  // Clear directional chevrons showing which way you're firing
  const chevronColor = hasOverdrive ? 'rgba(253, 224, 71, 0.9)' : 'rgba(56, 189, 248, 0.9)';
  ctx.strokeStyle = chevronColor;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < 4; i++) {
    const cx = startX + dir * (46 + i * 74);
    if (cx < 20 || cx > w - 20) continue;
    ctx.beginPath();
    ctx.moveTo(cx - dir * 6, laneY - 12);
    ctx.lineTo(cx + dir * 4, laneY - 6);
    ctx.lineTo(cx - dir * 6, laneY);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws destructible per-lane WOODEN defensive boundary barricades on West & East
 * flanks of the bridge. Each lane shows visible cut notches, cracks, and splinters
 * as wood HP drops, and shatters open into jagged stumps when broken (0% HP).
 */
export function drawBoundaryBarricade(
  ctx: CanvasRenderingContext2D,
  wallX: number,
  topY: number,
  bottomY: number,
  laneHps: [number, number, number, number],
  maxHp: number,
  laneShakes: [number, number, number, number],
  laneYPositionsPx: number[],
  laneGapPx: number,
  side: 'left' | 'right',
  label: string
) {
  const dir = side === 'left' ? -1 : 1;
  const avgHp =
    laneHps.reduce((sum, val) => sum + Math.max(0, val), 0) / Math.max(1, laneHps.length);
  const avgRatio = Math.max(0, Math.min(1, avgHp / maxHp));
  const brokenCount = laneHps.filter((hp) => hp <= 0).length;

  ctx.save();

  // Heavy anchor timber pillar caps between lanes (always anchoring the wooden fence)
  const boundaryPoints = [topY];
  for (let i = 0; i < laneYPositionsPx.length - 1; i++) {
    boundaryPoints.push((laneYPositionsPx[i] + laneYPositionsPx[i + 1]) * 0.5);
  }
  boundaryPoints.push(bottomY);

  // Per-lane wooden plank gate across each lane
  laneYPositionsPx.forEach((ly, laneIdx) => {
    const hp = Math.max(0, laneHps[laneIdx] ?? maxHp);
    const ratio = Math.max(0, Math.min(1, hp / maxHp));
    const shake = laneShakes[laneIdx] || 0;
    const sx = shake > 0 ? (Math.random() - 0.5) * 6 * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * 4 * shake : 0;

    const segTop = Math.max(topY, ly - laneGapPx * 0.44);
    const segBot = Math.min(bottomY, ly + laneGapPx * 0.44);
    const segH = segBot - segTop;
    const x = wallX + sx;

    ctx.save();
    ctx.translate(0, sy);

    if (hp <= 0) {
      // BROKEN OPEN GATE: Splintered top & bottom timber stumps + scattered debris planks!
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillRect(x - 10, segTop + 2, 18, 12);
      ctx.fillRect(x - 10, segBot - 14, 18, 12);

      // Jagged top stump
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 7, segTop);
      ctx.lineTo(x + 7, segTop);
      ctx.lineTo(x + 6, segTop + 14);
      ctx.lineTo(x + 1, segTop + 9);
      ctx.lineTo(x - 3, segTop + 16);
      ctx.lineTo(x - 7, segTop + 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Jagged bottom stump
      ctx.beginPath();
      ctx.moveTo(x - 7, segBot);
      ctx.lineTo(x + 7, segBot);
      ctx.lineTo(x + 7, segBot - 12);
      ctx.lineTo(x + 2, segBot - 17);
      ctx.lineTo(x - 2, segBot - 9);
      ctx.lineTo(x - 7, segBot - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Broken wood debris lying on road edge
      ctx.fillStyle = '#92400e';
      ctx.save();
      ctx.translate(x - dir * 10, ly - 8);
      ctx.rotate(dir * 0.42);
      ctx.fillRect(-7, -2, 14, 4);
      ctx.restore();
      ctx.save();
      ctx.translate(x - dir * 6, ly + 11);
      ctx.rotate(-dir * 0.35);
      ctx.fillRect(-6, -2, 12, 3.5);
      ctx.restore();

      // Pulsing Breach alert marker
      ctx.fillStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.font = '800 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('OPEN', x, ly + 3);

      ctx.restore();
      return;
    }

    // Ground shadow under wooden planks
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.roundRect(x - 8, segTop + 4, 20, segH - 4, 4);
    ctx.fill();

    // 3 stacked heavy wooden planks per lane (showing cut notches as HP drops!)
    const plankCount = 3;
    const plankH = (segH - 8) / plankCount;
    const isChopped = ratio < 0.72;
    const isCritical = ratio < 0.36;

    for (let p = 0; p < plankCount; p++) {
      const py = segTop + 4 + p * plankH;
      // If critical, the middle plank hangs crookedly
      const tilt = isCritical && p === 1 ? dir * 0.14 : isChopped && p === 1 ? dir * 0.04 : 0;

      ctx.save();
      ctx.translate(x, py + plankH * 0.5);
      ctx.rotate(tilt);

      const woodGrad = ctx.createLinearGradient(-7, -plankH * 0.45, 7, plankH * 0.45);
      woodGrad.addColorStop(0, isCritical ? '#b45309' : '#d97706');
      woodGrad.addColorStop(0.55, isCritical ? '#92400e' : '#b45309');
      woodGrad.addColorStop(1, '#78350f');

      ctx.fillStyle = woodGrad;
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.5;

      // Draw wooden plank silhouette WITH cut V-notches when zombies have hacked into it!
      const hw = 7;
      const hh = plankH * 0.44;
      ctx.beginPath();
      ctx.moveTo(-hw, -hh);
      ctx.lineTo(hw, -hh);
      if (isChopped) {
        // Hacked notch on the zombie-facing edge
        const edgeX = dir * hw;
        const innerX = dir * (isCritical ? 1 : 3);
        ctx.lineTo(hw, -hh * 0.35);
        if (dir > 0) {
          ctx.lineTo(innerX, 0);
          ctx.lineTo(edgeX, hh * 0.35);
        }
      }
      ctx.lineTo(hw, hh);
      ctx.lineTo(-hw, hh);
      if (isChopped && dir < 0) {
        const innerX = dir * (isCritical ? 1 : 3);
        ctx.lineTo(-hw, hh * 0.35);
        ctx.lineTo(innerX, 0);
        ctx.lineTo(-hw, -hh * 0.35);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Wood grain & deep splinter crack lines
      ctx.strokeStyle = isCritical ? '#fef3c7' : 'rgba(69, 26, 3, 0.65)';
      ctx.lineWidth = isCritical ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(-3, -hh * 0.55);
      ctx.lineTo(-2, hh * 0.55);
      if (isChopped) {
        ctx.moveTo(dir * 5, -hh * 0.25);
        ctx.lineTo(-dir * 3, hh * 0.2);
      }
      ctx.stroke();

      // Sharpened wooden defensive stake tip facing the zombie lane
      ctx.fillStyle = isCritical ? '#b45309' : '#e5a95e';
      ctx.beginPath();
      ctx.moveTo(dir * 7, -4);
      ctx.lineTo(dir * 15, 0);
      ctx.lineTo(dir * 7, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.restore();
    }

    // Iron cross-brace bolts holding planks together
    ctx.fillStyle = '#334155';
    ctx.fillRect(x - 4, segTop + 6, 8, 4);
    ctx.fillRect(x - 4, segBot - 10, 8, 4);

    if (shake > 0.1) {
      ctx.fillStyle = `rgba(248, 113, 113, ${Math.min(0.55, shake * 0.5)})`;
      ctx.beginPath();
      ctx.roundRect(x - 11, segTop, 22, segH, 4);
      ctx.fill();
    }

    // Mini lane wood HP micro-bar when damaged (< 99%)
    if (hp < maxHp) {
      const mW = 28;
      ctx.fillStyle = 'rgba(11, 16, 24, 0.88)';
      ctx.fillRect(x - mW / 2, ly - 5, mW, 6);
      ctx.fillStyle = ratio > 0.6 ? '#10b981' : ratio > 0.3 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(x - mW / 2 + 1, ly - 4, (mW - 2) * ratio, 4);
    }

    ctx.restore();
  });

  // Heavy anchor timber corner posts separating the 4 wooden lane gates
  boundaryPoints.forEach((py) => {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(wallX - 9, py - 7, 18, 14, 4);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.roundRect(wallX - 6, py - 5, 12, 10, 2);
    ctx.fill();
  });

  // Integrity bar above each flank wall
  const barW = 90;
  const barH = 20;
  const bx = wallX - barW / 2;
  const by = topY - 31;

  ctx.fillStyle = 'rgba(11, 16, 24, 0.92)';
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 4);
  ctx.fill();
  ctx.strokeStyle =
    brokenCount > 0 || avgRatio <= 0.3
      ? 'rgba(248, 113, 113, 0.9)'
      : 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const fillColor =
    brokenCount > 0 ? '#ef4444' : avgRatio > 0.6 ? '#10b981' : avgRatio > 0.3 ? '#f59e0b' : '#ef4444';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(bx + 4, by + 13, barW - 8, 4);
  ctx.fillStyle = fillColor;
  ctx.fillRect(bx + 4, by + 13, (barW - 8) * avgRatio, 4);

  ctx.font = '700 9px "JetBrains Mono", monospace';
  ctx.fillStyle = brokenCount > 0 ? '#FCA5A5' : '#f8fafc';
  ctx.textAlign = 'center';
  ctx.fillText(
    brokenCount > 0 ? `${label} BREACH!` : `${label} ${Math.ceil(avgHp)}%`,
    wallX,
    by + 10
  );

  ctx.restore();
}

/**
 * Draws a walk-over Inside Corridor Supply Pack (kept inside the bridge)
 */
export function drawSupplyDrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bobOffset: number,
  pulse: number
) {
  ctx.save();
  ctx.translate(x, y + bobOffset);

  const auraR = 20 + Math.sin(pulse * 4) * 2.5;
  const auraGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, auraR);
  auraGrad.addColorStop(0, 'rgba(52, 211, 153, 0.55)');
  auraGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(0, 0, auraR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 12 - bobOffset * 0.5, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const boxGrad = ctx.createLinearGradient(-11, -11, 11, 11);
  boxGrad.addColorStop(0, '#34d399');
  boxGrad.addColorStop(1, '#047857');
  ctx.fillStyle = boxGrad;
  ctx.beginPath();
  ctx.roundRect(-11, -11, 22, 20, 4);
  ctx.fill();
  ctx.strokeStyle = '#064e3b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // White med/fix cross
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(-5, -3, 10, 3);
  ctx.fillRect(-1.5, -6.5, 3, 10);

  ctx.fillStyle = 'rgba(11, 16, 24, 0.9)';
  ctx.beginPath();
  ctx.roundRect(-24, -27, 48, 13, 4);
  ctx.fill();
  ctx.font = '700 8.5px "JetBrains Mono", monospace';
  ctx.fillStyle = '#6ee7b7';
  ctx.textAlign = 'center';
  ctx.fillText('FIX + 2x', 0, -17.5);

  ctx.restore();
}

/**
 * Draws a crisis-only Tactical Gift Crate directly on one of the 4 pathways!
 * Supports direct Click/Tap OR Typing its word to trigger:
 * - door_heal: Repairs all wooden gates
 * - lane_freeze: Freezes zombies in that lane
 * - all_freeze: Freezes all zombies across all 4 lanes
 * - nuke_clear: Massive bomb clearing all active zombies
 */
export function drawRoadRewardChest(ctx: CanvasRenderingContext2D, r: DrawRoadRewardParams) {
  ctx.save();
  ctx.translate(r.x, r.y);
  const s = r.scale;

  const paletteMap: Record<
    GiftType,
    { glow: string; light: string; mid: string; dark: string; trim: string; gem: string }
  > = {
    door_heal: {
      glow: 'rgba(16, 185, 129, 0.65)',
      light: '#34d399',
      mid: '#059669',
      dark: '#064e3b',
      trim: '#a7f3d0',
      gem: '#fef08a',
    },
    lane_freeze: {
      glow: 'rgba(56, 189, 248, 0.68)',
      light: '#7dd3fc',
      mid: '#0284c7',
      dark: '#0c4a6e',
      trim: '#e0f2fe',
      gem: '#ffffff',
    },
    all_freeze: {
      glow: 'rgba(99, 102, 241, 0.72)',
      light: '#a5b4fc',
      mid: '#2563eb',
      dark: '#1e1b4b',
      trim: '#dbeafe',
      gem: '#38bdf8',
    },
    nuke_clear: {
      glow: 'rgba(239, 68, 68, 0.78)',
      light: '#f87171',
      mid: '#dc2626',
      dark: '#7f1d1d',
      trim: '#facc15',
      gem: '#fef08a',
    },
  };
  const pal = paletteMap[r.giftType];

  // Target lock / active-line reticle under the gift
  if (r.isLocked) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 15 * s, 27 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (r.inActiveLine) {
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 15 * s, 25 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 16 * s, 21 * s, 7.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, r.bobOffset);

  // Pulsing tactical aura
  const auraR = (32 + Math.sin(r.pulse * 5) * 4.5) * s;
  const auraGrad = ctx.createRadialGradient(0, -4 * s, 4, 0, -4 * s, auraR);
  auraGrad.addColorStop(0, pal.glow);
  auraGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(0, -4 * s, auraR, 0, Math.PI * 2);
  ctx.fill();

  if (r.giftType === 'nuke_clear') {
    // Stylized Heavy Tactical Bomb Sphere
    const rad = 16 * s;
    const bombGrad = ctx.createRadialGradient(-4 * s, -9 * s, 2, 0, -4 * s, rad);
    bombGrad.addColorStop(0, r.hitFlash > 0.1 ? '#fef08a' : pal.light);
    bombGrad.addColorStop(0.55, pal.mid);
    bombGrad.addColorStop(1, pal.dark);
    ctx.fillStyle = bombGrad;
    ctx.beginPath();
    ctx.arc(0, -3 * s, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Hazard belt
    ctx.fillStyle = pal.trim;
    ctx.fillRect(-rad + 2, -5 * s, (rad - 2) * 2, 4 * s);

    // Sparking top fuse
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -3 * s - rad);
    ctx.quadraticCurveTo(6 * s, -9 * s - rad, 10 * s, -6 * s - rad);
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(10 * s, -6 * s - rad, (3.2 + Math.sin(r.pulse * 18) * 1.2) * s, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Stylized Gift Crate (Door Heal / Lane Freeze / All Freeze)
    const cw = 36 * s;
    const ch = 28 * s;

    const bodyGrad = ctx.createLinearGradient(-cw / 2, -ch + 12 * s, cw / 2, 12 * s);
    bodyGrad.addColorStop(0, r.hitFlash > 0.1 ? '#fef08a' : pal.light);
    bodyGrad.addColorStop(0.55, pal.mid);
    bodyGrad.addColorStop(1, pal.dark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(-cw / 2, -ch + 12 * s, cw, ch, 5 * s);
    ctx.fill();

    // Trim straps
    ctx.fillStyle = pal.trim;
    ctx.fillRect(-cw * 0.34, -ch + 12 * s, 4 * s, ch);
    ctx.fillRect(cw * 0.34 - 4 * s, -ch + 12 * s, 4 * s, ch);

    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-cw / 2, -ch + 12 * s, cw, ch, 5 * s);
    ctx.stroke();

    // Emblem in center
    ctx.fillStyle = pal.gem;
    if (r.giftType === 'door_heal') {
      ctx.fillRect(-6 * s, -ch + 24 * s, 12 * s, 4 * s);
      ctx.fillRect(-2 * s, -ch + 20 * s, 4 * s, 12 * s);
    } else {
      // Crystal diamond for freeze crates
      ctx.beginPath();
      ctx.moveTo(0, -ch + 18 * s);
      ctx.lineTo(6.5 * s, -ch + 26 * s);
      ctx.lineTo(0, -ch + 34 * s);
      ctx.lineTo(-6.5 * s, -ch + 26 * s);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Subtle HP bar if partially typed
  if (r.hpRatio < 1) {
    const bw = 32 * s;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(-bw / 2, 18 * s, bw, 5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-bw / 2 + 1, 19 * s, (bw - 2) * Math.max(0, r.hpRatio), 3);
  }

  ctx.restore();
}

/**
 * Renders a cutout character sprite with 2-zone articulated stride animation:
 * lower legs swing smoothly at the hip while the upper torso counter-sways & leans forward.
 */
function drawArticulatedSprite(
  ctx: CanvasRenderingContext2D,
  sprite: ProcessedSprite,
  targetW: number,
  targetH: number,
  anchorXRatio: number,
  feetOffsetY: number,
  walkPhase: number,
  strideAmp: number,
  torsoTilt: number,
  bobY: number,
  hitFlash: number,
  splitRatio = 0.6
) {
  const sw = sprite.width;
  const sh = sprite.height;
  const drawLeft = -targetW * anchorXRatio;
  const topY = feetOffsetY - targetH;

  // Split cleanly at waist/hip line with 4.5% overlap so upper armor/tunic & legs blend seamlessly
  const overlapRatio = 0.045;
  const hipY = topY + targetH * splitRatio;

  const legSrcY = sh * (splitRatio - overlapRatio);
  const legSrcH = sh * (1 - splitRatio + overlapRatio);
  const legDstY = topY + targetH * (splitRatio - overlapRatio);
  const legDstH = targetH * (1 - splitRatio + overlapRatio);

  const torsoSrcH = sh * (splitRatio + overlapRatio);
  const torsoDstH = targetH * (splitRatio + overlapRatio);

  const strideSin = Math.sin(walkPhase);
  const legShear = strideSin * 0.15 * strideAmp;
  const legSquashY = 1 - Math.abs(strideSin) * 0.04 * strideAmp;

  const renderPass = () => {
    // 1. Articulated Lower Legs (pivoting smoothly from the hip line)
    ctx.save();
    ctx.translate(0, hipY + bobY * 0.35);
    ctx.transform(1, 0, legShear, legSquashY, 0, 0);
    ctx.translate(0, -hipY);
    ctx.drawImage(sprite.canvas, 0, legSrcY, sw, legSrcH, drawLeft, legDstY, targetW, legDstH);
    ctx.restore();

    // 2. Articulated Upper Torso / Shoulders / Head (counter-sway + forward walk lean)
    ctx.save();
    ctx.translate(strideSin * 1.3 * strideAmp, hipY + bobY);
    ctx.rotate(torsoTilt);
    ctx.translate(0, -hipY);
    ctx.drawImage(sprite.canvas, 0, 0, sw, torsoSrcH, drawLeft, topY, targetW, torsoDstH);
    ctx.restore();
  };

  renderPass();

  if (hitFlash > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = hitFlash * 0.45;
    renderPass();
    ctx.restore();
  }
}

/**
 * Draws the stylized Frontier Ranger Sprite (with articulated walk stride)
 */
export function drawSurvivor2D(ctx: CanvasRenderingContext2D, p: DrawSurvivorParams) {
  ctx.save();
  ctx.translate(p.x, p.y);

  const strideWave = Math.sin(p.walkPhase);
  const absStride = Math.abs(strideWave);

  if (p.hasOverdrive) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 22 * p.scale, 26 * p.scale, 10 * p.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dynamic contact shadow pulses naturally with footfalls
  const shadowRx = (p.isMoving ? 21 + absStride * 3.5 : 22) * p.scale;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
  ctx.beginPath();
  ctx.ellipse(p.isMoving ? strideWave * 2 : 0, 23 * p.scale, shadowRx, 8.5 * p.scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const dir = p.facing === 'left' ? -1 : 1;
  const bob = p.isMoving
    ? -absStride * 4.2
    : Math.sin(p.walkPhase * 0.35) * 1.1;
  const torsoTilt = p.isMoving ? -strideWave * 0.04 : Math.sin(p.walkPhase * 0.35) * 0.012;
  const recoilPush = -p.recoil * 5 * dir;

  ctx.translate(recoilPush, 0);

  if (p.sprite) {
    const targetH = 84 * p.scale;
    const aspect = p.sprite.width / Math.max(1, p.sprite.height);
    const targetW = targetH * aspect;

    ctx.save();
    if (p.facing === 'left') {
      ctx.scale(-1, 1);
    }

    drawArticulatedSprite(
      ctx,
      p.sprite,
      targetW,
      targetH,
      0.44,
      25 * p.scale,
      p.walkPhase,
      p.isMoving ? 1 : 0.12,
      torsoTilt,
      bob,
      0,
      0.61
    );

    if (p.muzzleFlash > 0.05) {
      const tipX = targetW * 0.54;
      const tipY = -targetH * 0.63 + 25 * p.scale + bob;
      ctx.globalAlpha = p.muzzleFlash;
      ctx.fillStyle = p.hasOverdrive ? '#fef08a' : '#bae6fd';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX + 20 * p.scale, tipY - 8 * p.scale);
      ctx.lineTo(tipX + 14 * p.scale, tipY);
      ctx.lineTo(tipX + 20 * p.scale, tipY + 8 * p.scale);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  } else {
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.ellipse(0, -10 + bob, 14 * p.scale, 24 * p.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the stylized Zombie Sprites with articulated leg/torso walking gait
 */
export function drawZombie2D(ctx: CanvasRenderingContext2D, z: DrawZombieParams) {
  ctx.save();
  ctx.translate(z.x, z.y);

  const kindHeight =
    z.kind === 'boss' ? 104 : z.kind === 'brute' ? 92 : z.kind === 'runner' ? 76 : 80;
  const splitByKind =
    z.kind === 'boss' ? 0.64 : z.kind === 'brute' ? 0.62 : z.kind === 'runner' ? 0.56 : 0.57;
  const baseStride =
    z.kind === 'boss' || z.kind === 'brute' ? 0.85 : z.kind === 'runner' ? 1.2 : 1.0;
  const totalScale = z.scale;

  if (z.isLocked) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 22 * totalScale, 28 * totalScale, 11 * totalScale, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (z.inActiveLine) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 22 * totalScale, 25 * totalScale, 9.5 * totalScale, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const strideSin = Math.sin(z.walkPhase);
  const absStride = Math.abs(strideSin);
  const baseShadowRx = z.kind === 'boss' || z.kind === 'brute' ? 27 : 20;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
  ctx.beginPath();
  ctx.ellipse(
    z.atBoundary ? 0 : strideSin * 2.5,
    23 * totalScale,
    (baseShadowRx + absStride * 3) * totalScale,
    8.5 * totalScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  const dir = z.side === 'left' ? 1 : -1;
  const frozen = Boolean(z.isFrozen);
  const lungeOffset = frozen ? 0 : z.atBoundary ? Math.sin(z.bashPhase) * 6.5 * dir : 0;
  const bob = frozen
    ? 0
    : z.atBoundary
      ? -Math.abs(Math.sin(z.bashPhase)) * 3.8
      : -absStride * (z.kind === 'runner' ? 5.2 : 3.6);
  const forwardLean = z.kind === 'runner' ? -0.08 : -0.04;
  const torsoTilt = frozen
    ? forwardLean
    : z.atBoundary
      ? Math.sin(z.bashPhase) * 0.11
      : forwardLean - strideSin * 0.048;

  ctx.translate(lungeOffset, 0);

  if (z.isPhased && !frozen) {
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(0, 22 * totalScale, 29 * totalScale, 11 * totalScale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (z.sprite) {
    const targetH = kindHeight * totalScale;
    const aspect = z.sprite.width / Math.max(1, z.sprite.height);
    const targetW = targetH * aspect;

    ctx.save();
    if (z.isPhased && !frozen) {
      ctx.globalAlpha = 0.72;
      ctx.shadowColor = '#A78BFA';
      ctx.shadowBlur = 14;
    } else if (frozen) {
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 12;
    }
    if (z.side === 'left') {
      ctx.scale(-1, 1);
    }

    drawArticulatedSprite(
      ctx,
      z.sprite,
      targetW,
      targetH,
      0.5,
      25 * totalScale,
      z.atBoundary ? z.bashPhase : z.walkPhase,
      frozen ? 0 : z.atBoundary ? 0.35 : baseStride,
      torsoTilt,
      bob,
      z.hitFlash,
      splitByKind
    );

    ctx.restore();
  } else {
    ctx.fillStyle = frozen ? '#38bdf8' : '#3f6212';
    ctx.beginPath();
    ctx.ellipse(0, -10 + bob, 14 * totalScale, 24 * totalScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Translucent Cyan Ice Crystal Encasement when frozen
  if (frozen) {
    const iceW = (z.kind === 'boss' ? 46 : z.kind === 'brute' ? 42 : 34) * totalScale;
    const iceH = (kindHeight * 0.88) * totalScale;
    const iceGrad = ctx.createLinearGradient(-iceW / 2, -iceH + 22 * totalScale, iceW / 2, 24 * totalScale);
    iceGrad.addColorStop(0, 'rgba(186, 230, 253, 0.56)');
    iceGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.36)');
    iceGrad.addColorStop(1, 'rgba(14, 165, 233, 0.52)');
    ctx.fillStyle = iceGrad;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-iceW / 2, -iceH + 22 * totalScale, iceW, iceH, 8 * totalScale);
    ctx.fill();
    ctx.stroke();

    // Diagonal frost glint
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-iceW * 0.25, -iceH + 30 * totalScale);
    ctx.lineTo(iceW * 0.2, -iceH + 46 * totalScale);
    ctx.stroke();
  }

  if (z.hpRatio < 1) {
    const bw = 34 * totalScale;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(-bw / 2, 26 * totalScale, bw, 5);
    ctx.fillStyle = z.hpRatio > 0.45 ? '#34d399' : '#f59e0b';
    ctx.fillRect(-bw / 2 + 1, 27 * totalScale, (bw - 2) * Math.max(0, z.hpRatio), 3);
  }

  ctx.restore();
}

export function drawBoltAndParticles(
  ctx: CanvasRenderingContext2D,
  bolts: Bolt2D[],
  particles: Particle2D[]
) {
  bolts.forEach((b) => {
    const cx = b.startX + (b.endX - b.startX) * Math.min(1, b.progress);
    const cy = b.startY + (b.endY - b.startY) * Math.min(1, b.progress);
    const prevT = Math.max(0, b.progress - 0.3);
    const tx = b.startX + (b.endX - b.startX) * prevT;
    const ty = b.startY + (b.endY - b.startY) * prevT;

    ctx.save();
    ctx.strokeStyle = b.glowColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    ctx.strokeStyle = b.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    const ang = Math.atan2(b.endY - b.startY, b.endX - b.startX);
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-3, -3.5);
    ctx.lineTo(-3, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  particles.forEach((p) => {
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

export function drawShockwaves(ctx: CanvasRenderingContext2D, shockwaves: Shockwave2D[]) {
  shockwaves.forEach((sw) => {
    const t = Math.min(1, sw.life / Math.max(0.01, sw.maxLife));
    const alpha = Math.max(0, 1 - t);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = Math.max(2, 12 * (1 - t));
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.16;
    ctx.fillStyle = sw.color;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}
