export interface ProcessedSprite {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

export interface GameSpriteSet {
  hero: ProcessedSprite | null;
  shambler: ProcessedSprite | null;
  runner: ProcessedSprite | null;
  brute: ProcessedSprite | null;
  boss: ProcessedSprite | null;
  meadowBg: HTMLImageElement | null;
  ready: boolean;
}

const SPRITE_PATHS = {
  hero: '/sprites/hero.png',
  shambler: '/sprites/shambler.png',
  runner: '/sprites/runner.png',
  brute: '/sprites/brute.png',
  boss: '/sprites/boss.png',
} as const;

export const TITLE_BACKDROP_URL = '/sprites/title_bg.jpg';
export const MEADOW_BACKDROP_URL = '/sprites/meadow_bg.jpg';

const sharedSet: GameSpriteSet = {
  hero: null,
  shambler: null,
  runner: null,
  brute: null,
  boss: null,
  meadowBg: null,
  ready: false,
};

let loadPromise: Promise<GameSpriteSet> | null = null;
const listeners = new Set<() => void>();

function imageToSprite(img: HTMLImageElement): ProcessedSprite {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, 0, 0, w, h);
  }
  return { canvas, width: w, height: h };
}

function loadSingleImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    img.onload = async () => {
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // Ignore decode failures on cached images
        }
      }
      resolve(img);
    };
    img.onerror = () => resolve(null);
  });
}

/**
 * Preloads and decodes all pre-baked transparent PNG character sprites and
 * battlefield/title backdrops once in parallel so gameplay renders instantaneously.
 */
export function preloadAllVisualAssets(): Promise<GameSpriteSet> {
  if (loadPromise) return loadPromise;

  const spriteKeys = Object.keys(SPRITE_PATHS) as Array<keyof typeof SPRITE_PATHS>;

  loadPromise = Promise.all([
    ...spriteKeys.map(async (key) => {
      const img = await loadSingleImage(SPRITE_PATHS[key]);
      if (img) {
        sharedSet[key] = imageToSprite(img);
      }
    }),
    loadSingleImage(MEADOW_BACKDROP_URL).then((img) => {
      sharedSet.meadowBg = img;
    }),
    // Warm browser cache for title backdrop as well
    loadSingleImage(TITLE_BACKDROP_URL),
  ]).then(() => {
    sharedSet.ready = true;
    listeners.forEach((cb) => cb());
    listeners.clear();
    return sharedSet;
  });

  return loadPromise;
}

export function loadGameSprites(onReady: () => void): GameSpriteSet {
  if (sharedSet.ready) {
    onReady();
    return sharedSet;
  }
  listeners.add(onReady);
  preloadAllVisualAssets();
  return sharedSet;
}
