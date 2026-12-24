import * as THREE from 'three';

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2d(xi, yi, seed);
  const b = hash2d(xi + 1, yi, seed);
  const c = hash2d(xi, yi + 1, seed);
  const d = hash2d(xi + 1, yi + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm(x: number, y: number, seed: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 19);
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

export function createPlanetTextures(
  oceanHex: string,
  landHex: string,
  accentHex: string,
  seed: number,
  maxAnisotropy: number
): {
  albedoMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = width;
  emissiveCanvas.height = height;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const ocean = new THREE.Color(oceanHex);
  const land = new THREE.Color(landHex);
  const accent = new THREE.Color(accentHex);

  const aImg = aCtx.createImageData(width, height);
  const bImg = bCtx.createImageData(width, height);
  const rImg = rCtx.createImageData(width, height);
  const eImg = eCtx.createImageData(width, height);

  for (let y = 0; y < height; y++) {
    const lat = Math.abs((y / height) * 2 - 1);
    for (let x = 0; x < width; x++) {
      const angle = (x / width) * Math.PI * 2;
      const nx = Math.cos(angle) * 2.5 + 5.0;
      const nz = Math.sin(angle) * 2.5 + 5.0;
      const ny = (y / height) * 4.6;

      const n = fbm(nx + ny * 0.3, nz + ny * 0.8, seed, 5);
      const detail = fbm(nx * 3.2, nz * 3.2 + ny * 1.4, seed + 53, 4);

      const idx = (y * width + x) * 4;
      let r: number;
      let g: number;
      let b: number;
      let elev: number;
      let rough: number;
      let emR = 0;
      let emG = 0;
      let emB = 0;

      if (lat > 0.83 - n * 0.09) {
        // Crisp polar ice cap
        r = 0.88;
        g = 0.94;
        b = 1.0;
        elev = 175;
        rough = 125;
      } else if (n > 0.505) {
        // Continents / highlands + coastal shelf
        const t = THREE.MathUtils.clamp((n - 0.505) / 0.34, 0, 1);
        const crest = THREE.MathUtils.clamp((detail - 0.4) * 1.6, 0, 1);
        r = THREE.MathUtils.lerp(land.r, accent.r * 0.6 + 0.32, t * 0.6 + crest * 0.2);
        g = THREE.MathUtils.lerp(land.g, accent.g * 0.6 + 0.32, t * 0.6 + crest * 0.2);
        b = THREE.MathUtils.lerp(land.b, accent.b * 0.6 + 0.32, t * 0.6 + crest * 0.2);
        elev = Math.min(255, Math.floor(110 + t * 120 + detail * 35));
        rough = 210;

        // Glowing orbital city clusters along coastal lowlands
        if (t < 0.35 && detail > 0.63 && hash2d(x * 0.4, y * 0.4, seed + 91) > 0.72) {
          emR = 255;
          emG = 195;
          emB = 110;
        }
      } else {
        // Shallow coastal shelf glow into deep abyss
        const shelf = THREE.MathUtils.clamp((n - 0.42) / 0.085, 0, 1);
        const depth = THREE.MathUtils.clamp(n / 0.505, 0, 1);
        r = ocean.r * (0.55 + depth * 0.5) + accent.r * shelf * 0.22;
        g = ocean.g * (0.55 + depth * 0.5) + accent.g * shelf * 0.28;
        b = ocean.b * (0.55 + depth * 0.5) + accent.b * shelf * 0.34;
        elev = Math.floor(25 + depth * 30);
        rough = 58;
      }

      aImg.data[idx] = Math.min(255, Math.floor(r * 255));
      aImg.data[idx + 1] = Math.min(255, Math.floor(g * 255));
      aImg.data[idx + 2] = Math.min(255, Math.floor(b * 255));
      aImg.data[idx + 3] = 255;

      bImg.data[idx] = elev;
      bImg.data[idx + 1] = elev;
      bImg.data[idx + 2] = elev;
      bImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      eImg.data[idx] = emR;
      eImg.data[idx + 1] = emG;
      eImg.data[idx + 2] = emB;
      eImg.data[idx + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);

  // Wispy cloud layer
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 512;
  cloudCanvas.height = 256;
  const cCtx = cloudCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(512, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 512; x++) {
      const angle = (x / 512) * Math.PI * 2;
      const nx = Math.cos(angle) * 3.4 + 12.0;
      const nz = Math.sin(angle) * 3.4 + 12.0;
      const ny = (y / 256) * 5.6;
      const wisp = fbm(nx + ny * 0.45, nz + ny * 0.65, seed + 131, 4);
      const alpha = wisp > 0.55 ? Math.min(185, Math.floor(((wisp - 0.55) / 0.35) * 185)) : 0;
      const idx = (y * 512 + x) * 4;
      cImg.data[idx] = 238;
      cImg.data[idx + 1] = 246;
      cImg.data[idx + 2] = 255;
      cImg.data[idx + 3] = alpha;
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAnisotropy;

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;
  cloudMap.anisotropy = maxAnisotropy;

  return { albedoMap, bumpMap, roughnessMap, emissiveMap, cloudMap };
}

export function createShipPanelTexture(
  baseHex: string,
  stripeHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle aerospace panel grid
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Crisp accent stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, size * 0.44, size, size * 0.08);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHexShieldTexture(colorHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.65;

  const r = 28;
  const h = r * Math.sqrt(3);
  for (let row = -1; row < size / (h * 0.5) + 2; row++) {
    for (let col = -1; col < size / (r * 1.5) + 2; col++) {
      const cx = col * r * 1.5;
      const cy = row * h + (col % 2 === 0 ? 0 : h * 0.5);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + r * 0.92 * Math.cos(a);
        const py = cy + r * 0.92 * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
