import * as THREE from 'three';
import { EnvironmentId, ScalePatternId } from '../types/game';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function mixColor(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);

      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function makeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createSnakeScaleTextures(
  primaryHex: string,
  secondaryHex: string,
  bellyHex: string,
  pattern: ScalePatternId,
  anisotropy: number,
): PBRTextureSet {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  const heightCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = heightCanvas.width = roughCanvas.width = size;
  colorCanvas.height = heightCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const hCtx = heightCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const c1 = hexToRgb(primaryHex);
  const c2 = hexToRgb(secondaryHex);
  const cBelly = hexToRgb(bellyHex);

  // Dark skin interstitial background
  cCtx.fillStyle = `rgb(${Math.max(10, c1[0] - 45)}, ${Math.max(10, c1[1] - 45)}, ${Math.max(10, c1[2] - 45)})`;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#141414';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#cfcfcf'; // rough skin gaps
  rCtx.fillRect(0, 0, size, size);

  const cols = 12;
  const rows = 14;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let row = -1; row <= rows + 1; row++) {
    const offsetX = row % 2 === 0 ? 0 : cellW * 0.5;
    for (let col = -1; col <= cols + 1; col++) {
      const cx = col * cellW + offsetX;
      const cy = row * cellH;
      const u = ((cx % size) + size) % size / size;
      const v = ((cy % size) + size) % size / size;

      // Determine pattern factor
      let pat = 0;
      if (pattern === 'diamante') {
        const dx = Math.abs(u - 0.5) * 2;
        const dy = Math.abs(((v * 2) % 1) - 0.5) * 2;
        const diamond = dx + dy;
        pat = diamond < 0.72 ? (diamond > 0.45 ? 0.9 : 0.35) : 0;
      } else if (pattern === 'aneis') {
        const band = Math.sin(u * Math.PI * 4);
        pat = band > 0.2 ? 0.92 : band > -0.15 ? 0.5 : 0;
      } else if (pattern === 'manchas') {
        const d1 = Math.hypot(u - 0.3, v - 0.35);
        const d2 = Math.hypot(u - 0.75, v - 0.75);
        const d3 = Math.hypot(u - 0.5, v - 0.15);
        pat = d1 < 0.19 || d2 < 0.17 || d3 < 0.14 ? 0.85 : 0.08;
      } else {
        // hexagonal subtle shimmer
        pat = ((row + col) % 3 === 0) ? 0.25 : 0.05;
      }

      // Belly gradient near bottom UV edges (v near 0 or 1)
      const bellyMix = Math.max(0, Math.abs(v - 0.5) * 2 - 0.68) / 0.32;
      const jitter = (hash2D(col, row) - 0.5) * 0.12;
      let rgb = mixColor(c1, c2, THREE.MathUtils.clamp(pat + jitter, 0, 1));
      if (bellyMix > 0) {
        rgb = mixColor(rgb, cBelly, Math.min(1, bellyMix * 0.85));
      }

      // Draw overlapping keeled reptile scale
      const sw = cellW * 0.56;
      const sh = cellH * 0.68;

      const drawScaleShape = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();
        ctx.moveTo(cx - sw, cy - sh * 0.35);
        ctx.quadraticCurveTo(cx, cy - sh * 1.1, cx + sw, cy - sh * 0.35);
        ctx.quadraticCurveTo(cx + sw * 0.85, cy + sh * 0.65, cx, cy + sh);
        ctx.quadraticCurveTo(cx - sw * 0.85, cy + sh * 0.65, cx - sw, cy - sh * 0.35);
        ctx.closePath();
      };

      // Color gradient across each scale (highlight on central keel, darker rim)
      const grad = cCtx.createRadialGradient(cx, cy - sh * 0.1, 1, cx, cy, sw * 1.15);
      grad.addColorStop(0, `rgb(${Math.min(255, rgb[0] + 28)}, ${Math.min(255, rgb[1] + 28)}, ${Math.min(255, rgb[2] + 28)})`);
      grad.addColorStop(0.65, `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`);
      grad.addColorStop(1, `rgb(${Math.max(0, rgb[0] - 42)}, ${Math.max(0, rgb[1] - 42)}, ${Math.max(0, rgb[2] - 42)})`);
      cCtx.fillStyle = grad;
      drawScaleShape(cCtx);
      cCtx.fill();

      // Subtle central ridge keel line
      cCtx.strokeStyle = `rgba(255,255,255,0.12)`;
      cCtx.lineWidth = 1.1;
      cCtx.beginPath();
      cCtx.moveTo(cx, cy - sh * 0.5);
      cCtx.lineTo(cx, cy + sh * 0.65);
      cCtx.stroke();

      // Height map for normal generation
      const hGrad = hCtx.createRadialGradient(cx, cy - sh * 0.15, 1, cx, cy, sw * 1.1);
      hGrad.addColorStop(0, '#f2f2f2');
      hGrad.addColorStop(0.65, '#9a9a9a');
      hGrad.addColorStop(1, '#202020');
      hCtx.fillStyle = hGrad;
      drawScaleShape(hCtx);
      hCtx.fill();

      // Roughness map (glossy keratin top, matte crevices)
      const rGrad = rCtx.createRadialGradient(cx, cy, 1, cx, cy, sw * 1.1);
      rGrad.addColorStop(0, '#3a3a3a'); // ~0.23 roughness
      rGrad.addColorStop(0.75, '#5c5c5c');
      rGrad.addColorStop(1, '#bdbdbd');
      rCtx.fillStyle = rGrad;
      drawScaleShape(rCtx);
      rCtx.fill();
    }
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 3.0);

  return {
    map: makeTexture(colorCanvas, true, 1, 1, anisotropy),
    normalMap: makeTexture(normalCanvas, false, 1, 1, anisotropy),
    roughnessMap: makeTexture(roughCanvas, false, 1, 1, anisotropy),
  };
}

export function createReptileEyeTexture(irisHex: string, anisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const iris = hexToRgb(irisHex);

  const cx = size / 2;
  const cy = size / 2;
  const rad = size * 0.48;

  const grad = ctx.createRadialGradient(cx, cy, rad * 0.15, cx, cy, rad);
  grad.addColorStop(0, `rgb(${Math.min(255, iris[0] + 55)}, ${Math.min(255, iris[1] + 55)}, ${Math.min(255, iris[2] + 35)})`);
  grad.addColorStop(0.65, `rgb(${iris[0]}, ${iris[1]}, ${iris[2]})`);
  grad.addColorStop(1, '#120f0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle iris fibers
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rad * 0.25, cy + Math.sin(a) * rad * 0.25);
    ctx.lineTo(cx + Math.cos(a) * rad * 0.92, cy + Math.sin(a) * rad * 0.92);
    ctx.stroke();
  }

  // Vertical slit pupil
  ctx.fillStyle = '#050505';
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.085, size * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createEnvironmentGroundTextures(envId: EnvironmentId, anisotropy: number): PBRTextureSet {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const heightCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = heightCanvas.width = roughCanvas.width = size;
  colorCanvas.height = heightCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const hCtx = heightCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const palette: Record<EnvironmentId, { base: string; alt: string; accent: string; rough: number }> = {
    floresta_tropical: { base: '#27452a', alt: '#1c331e', accent: '#3d6636', rough: 215 },
    jardim_natural: { base: '#3b692d', alt: '#2d5422', accent: '#5a8a3d', rough: 205 },
    selva: { base: '#1e2e22', alt: '#142117', accent: '#354b2c', rough: 225 },
    deserto: { base: '#c99756', alt: '#b38143', accent: '#deb173', rough: 230 },
    floresta_noturna: { base: '#16222e', alt: '#0e1720', accent: '#233647', rough: 210 },
    pedras_e_grama: { base: '#46563b', alt: '#585c54', accent: '#6b7065', rough: 220 },
  };

  const p = palette[envId];
  const baseRgb = hexToRgb(p.base);
  const altRgb = hexToRgb(p.alt);
  const accRgb = hexToRgb(p.accent);

  cCtx.fillStyle = p.base;
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = `rgb(${p.rough},${p.rough},${p.rough})`;
  rCtx.fillRect(0, 0, size, size);

  if (envId === 'deserto') {
    // Wind-rippled sand dunes
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin((y / size) * Math.PI * 18) * 0.5 + 0.5;
      const col = mixColor(altRgb, accRgb, wave);
      cCtx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.35)`;
      cCtx.fillRect(0, y, size, 2);
      const hv = Math.round(105 + wave * 65);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(0, y, size, 2);
    }
  } else if (envId === 'pedras_e_grama') {
    // Natural granite flagstones & grass seams
    for (let i = 0; i < 64; i++) {
      const rx = hash2D(i, 1) * size;
      const ry = hash2D(i, 2) * size;
      const rw = 36 + hash2D(i, 3) * 58;
      const rh = 30 + hash2D(i, 4) * 52;
      const col = mixColor(altRgb, accRgb, hash2D(i, 5));
      cCtx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.75)`;
      cCtx.beginPath();
      cCtx.roundRect(rx, ry, rw, rh, 12);
      cCtx.fill();
      hCtx.fillStyle = '#b4b4b4';
      hCtx.beginPath();
      hCtx.roundRect(rx, ry, rw, rh, 12);
      hCtx.fill();
      rCtx.fillStyle = '#a5a5a5';
      rCtx.beginPath();
      rCtx.roundRect(rx, ry, rw, rh, 12);
      rCtx.fill();
    }
  }

  // Organic soil, moss, grass blades, and pebble grain
  const specks = envId === 'deserto' ? 900 : 1400;
  for (let i = 0; i < specks; i++) {
    const x = hash2D(i, 11) * size;
    const y = hash2D(i, 17) * size;
    const r = 2 + hash2D(i, 23) * (envId === 'deserto' ? 3 : 10);
    const t = hash2D(i, 29);
    const col = t > 0.5 ? mixColor(baseRgb, accRgb, t) : mixColor(baseRgb, altRgb, 1 - t);
    cCtx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.35)`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const hv = Math.round(90 + t * 90);
    hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.3)`;
    hCtx.beginPath();
    hCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Subtle playable grid guide lines softly etched into terrain
  cCtx.strokeStyle = envId === 'deserto' ? 'rgba(92, 61, 24, 0.08)' : 'rgba(255, 255, 255, 0.045)';
  cCtx.lineWidth = 1.5;
  const step = size / 4;
  for (let g = 0; g <= size; g += step) {
    cCtx.beginPath();
    cCtx.moveTo(g, 0);
    cCtx.lineTo(g, size);
    cCtx.stroke();
    cCtx.beginPath();
    cCtx.moveTo(0, g);
    cCtx.lineTo(size, g);
    cCtx.stroke();
  }

  const normalCanvas = heightToNormalCanvas(heightCanvas, 1.8);
  const repeat = 14;

  return {
    map: makeTexture(colorCanvas, true, repeat, repeat, anisotropy),
    normalMap: makeTexture(normalCanvas, false, repeat, repeat, anisotropy),
    roughnessMap: makeTexture(roughCanvas, false, repeat, repeat, anisotropy),
  };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function disposePBRSet(set: PBRTextureSet | null): void {
  if (!set) return;
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
}
