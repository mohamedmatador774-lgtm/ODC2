import * as THREE from 'three';
import { TshirtDesignSpec, TshirtFontKey, TshirtGraphicKey } from '../types';

/** Converts a grayscale height canvas into a tangent-space normal map CanvasTexture. */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.2,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic PRNG so procedural textures never flicker across renders. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Concentric radial CNC face-mill / lathe toolpath normal & roughness maps. */
export function createRadialCncMaps(): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);

      // Concentric toolpath grooves + subtle anisotropic radial brush streak
      const groove = Math.sin(dist * 1.65) * 0.5 + 0.5;
      const fineGroove = Math.sin(dist * 5.2 + Math.sin(angle * 4) * 0.4) * 0.5 + 0.5;
      const streak = Math.sin(angle * 64 + dist * 0.08) * 0.5 + 0.5;

      const hVal = Math.round((groove * 0.55 + fineGroove * 0.3 + streak * 0.15) * 255);
      // Roughness ranges ~0.16 to 0.34 (mapped around 0.24 base)
      const rVal = Math.round((0.52 + (groove - 0.5) * 0.24 + (streak - 0.5) * 0.16) * 255);

      const idx = (y * size + x) * 4;
      hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hVal;
      hImg.data[idx + 3] = 255;

      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }

  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.35, 2, 2);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  return { normalMap, roughnessMap };
}

/** Fine isotropic micro-grain normal map for bead-blasted & anodized metal finishes. */
export function createBeadBlastedMaps(): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rand = mulberry32(4091);
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let i = 0; i < size * size; i++) {
    const n = (rand() + rand()) * 0.5;
    const hVal = Math.round(n * 255);
    const rVal = Math.round((0.68 + (n - 0.5) * 0.2) * 255);
    const idx = i * 4;
    hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hVal;
    hImg.data[idx + 3] = 255;
    rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
    rImg.data[idx + 3] = 255;
  }
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = heightCanvasToNormalTexture(hCanvas, 0.85, 6, 6);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(6, 6);
  return { normalMap, roughnessMap };
}

/** Horizontal FDM layer-line normal map + PA-CF carbon micro-speckle roughness map. */
export function createFdmLayerMaps(isCarbonFilled: boolean): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rand = mulberry32(isCarbonFilled ? 8821 : 3317);
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const hImg = hCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    // Crisp horizontal layer bead profile (32 layers per tile, repeated vertically)
    const layerPhase = (y / size) * Math.PI * 2 * 36;
    const bead = Math.pow(Math.abs(Math.sin(layerPhase * 0.5)), 0.65);

    for (let x = 0; x < size; x++) {
      const speckle = rand();
      const cfFiber = isCarbonFilled && speckle > 0.86 ? 0.25 : 0;
      const microJitter = (speckle - 0.5) * (isCarbonFilled ? 0.26 : 0.08);

      const hVal = Math.max(0, Math.min(255, Math.round((bead * 0.78 + 0.12 + microJitter) * 255)));
      const baseRough = isCarbonFilled ? 0.66 - cfFiber : 0.46;
      const rVal = Math.max(0, Math.min(255, Math.round((baseRough + (1 - bead) * 0.14 + microJitter * 0.3) * 255)));

      const idx = (y * size + x) * 4;
      hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = hVal;
      hImg.data[idx + 3] = 255;

      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }

  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const normalMap = heightCanvasToNormalTexture(hCanvas, isCarbonFilled ? 1.6 : 1.35, 3, 5);
  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 5);
  return { normalMap, roughnessMap };
}

/** Combed Egyptian cotton jersey / French terry micro-weave normal map. */
export function createCottonWeaveNormalMap(isHeavyTerry = false): THREE.CanvasTexture {
  const size = 256;
  const rand = mulberry32(isHeavyTerry ? 7719 : 5502);
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;
  const hImg = hCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Interlocking V-stitch jersey / diagonal twill micro-rib
      const u = (x / size) * Math.PI * 2 * 48;
      const v = (y / size) * Math.PI * 2 * 48;
      const knit = (Math.sin(u) * 0.5 + 0.5) * (Math.cos(v + Math.sin(u) * 0.8) * 0.5 + 0.5);
      const yarnFuzz = (rand() - 0.5) * (isHeavyTerry ? 0.28 : 0.16);
      const val = Math.max(0, Math.min(255, Math.round((knit * 0.72 + 0.15 + yarnFuzz) * 255)));

      const idx = (y * size + x) * 4;
      hImg.data[idx] = hImg.data[idx + 1] = hImg.data[idx + 2] = val;
      hImg.data[idx + 3] = 255;
    }
  }
  hCtx.putImageData(hImg, 0, 0);
  return heightCanvasToNormalTexture(hCanvas, isHeavyTerry ? 1.25 : 0.95, 14, 16);
}

/** Soft Gaussian radial contact shadow texture for grounding objects on #FAF7F2 without a grid. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, size * 0.04, half, half, half * 0.94);
  grad.addColorStop(0.0, 'rgba(34, 27, 24, 0.34)');
  grad.addColorStop(0.28, 'rgba(38, 31, 28, 0.22)');
  grad.addColorStop(0.58, 'rgba(45, 38, 34, 0.08)');
  grad.addColorStop(0.84, 'rgba(45, 38, 34, 0.015)');
  grad.addColorStop(1.0, 'rgba(45, 38, 34, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Draws clean built-in vector emblems onto the apparel canvas. */
export function drawBuiltInGraphic(
  ctx: CanvasRenderingContext2D,
  graphic: TshirtGraphicKey,
  cx: number,
  cy: number,
  radius: number,
  strokeColor: string
) {
  if (graphic === 'none') return;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = Math.max(6, radius * 0.075);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (graphic === 'shark-fin') {
    ctx.beginPath();
    ctx.moveTo(-radius * 0.72, radius * 0.45);
    ctx.quadraticCurveTo(-radius * 0.2, -radius * 0.65, radius * 0.42, -radius * 0.78);
    ctx.quadraticCurveTo(radius * 0.14, -radius * 0.05, radius * 0.56, radius * 0.45);
    ctx.closePath();
    ctx.stroke();
    // Horizon wave line beneath fin
    ctx.beginPath();
    ctx.moveTo(-radius * 0.88, radius * 0.62);
    ctx.quadraticCurveTo(-radius * 0.3, radius * 0.44, 0, radius * 0.62);
    ctx.quadraticCurveTo(radius * 0.35, radius * 0.78, radius * 0.88, radius * 0.58);
    ctx.stroke();
  } else if (graphic === 'wave') {
    for (const yOff of [-0.36, 0.0, 0.36]) {
      ctx.beginPath();
      ctx.moveTo(-radius * 0.85, radius * yOff);
      ctx.bezierCurveTo(
        -radius * 0.42,
        radius * (yOff - 0.34),
        radius * 0.42,
        radius * (yOff + 0.34),
        radius * 0.85,
        radius * yOff
      );
      ctx.stroke();
    }
  } else if (graphic === 'gear') {
    const teeth = 8;
    const outerR = radius * 0.78;
    const innerR = radius * 0.58;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / teeth - Math.PI / 8;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    ctx.stroke();
  } else if (graphic === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? radius * 0.8 : radius * 0.36;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  } else if (graphic === 'compass') {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.58);
    ctx.lineTo(radius * 0.2, 0);
    ctx.lineTo(0, radius * 0.58);
    ctx.lineTo(-radius * 0.2, 0);
    ctx.closePath();
    ctx.stroke();
  } else if (graphic === 'shield') {
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.78);
    ctx.lineTo(radius * 0.68, -radius * 0.5);
    ctx.quadraticCurveTo(radius * 0.68, radius * 0.32, 0, radius * 0.82);
    ctx.quadraticCurveTo(-radius * 0.68, radius * 0.32, -radius * 0.68, -radius * 0.5);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

function resolveFontStack(fontKey: TshirtFontKey): string {
  switch (fontKey) {
    case 'mono':
      return '"Fragment Mono", monospace';
    case 'arabic':
      return '"Cairo", sans-serif';
    case 'sans':
      return '"Instrument Sans", sans-serif';
    case 'slab':
      return 'Georgia, "Times New Roman", serif';
    case 'display':
    default:
      return '"Manrope", "Cairo", sans-serif';
  }
}

/**
 * Generates high-DPI (2048×2048) diffuse & roughness CanvasTextures for a garment face ('front' or 'back'),
 * blending ink realistically into the cotton fibers with organic crease shading and print-method roughness.
 */
export function createApparelCompositeTextures(
  spec: TshirtDesignSpec,
  face: 'front' | 'back'
): {
  diffuseMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 2048;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = size;
  dCanvas.height = size;
  const ctx = dCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  // 1. Base dyed cotton fill + subtle fabric heather & studio fold shading
  ctx.fillStyle = spec.color;
  ctx.fillRect(0, 0, size, size);

  // Base cotton roughness (~0.84)
  rCtx.fillStyle = 'rgb(216, 216, 216)';
  rCtx.fillRect(0, 0, size, size);

  // Organic studio drape/fold shading (subtle highlight across chest, soft shadows toward side seams & underarm folds)
  const chestGlow = ctx.createRadialGradient(size * 0.5, size * 0.36, size * 0.05, size * 0.5, size * 0.48, size * 0.62);
  chestGlow.addColorStop(0, 'rgba(255, 255, 255, 0.065)');
  chestGlow.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
  chestGlow.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = chestGlow;
  ctx.fillRect(0, 0, size, size);

  // Soft diagonal tension fold bands from shoulders/armpits so fabric looks naturally steamed & draped
  const drawSoftFold = (x0: number, y0: number, x1: number, y1: number, width: number, alpha: number) => {
    ctx.save();
    const g = ctx.createLinearGradient(x0, y0, x0 + width, y0 + width * 0.35);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.42, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.62, `rgba(255,255,255,${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + width * 0.2, (y0 + y1) * 0.5, x1, y1);
    ctx.stroke();
    ctx.restore();
  };

  drawSoftFold(size * 0.24, size * 0.28, size * 0.34, size * 0.72, 110, 0.055);
  drawSoftFold(size * 0.76, size * 0.29, size * 0.65, size * 0.74, 115, 0.055);
  drawSoftFold(size * 0.42, size * 0.58, size * 0.46, size * 0.92, 95, 0.038);

  // Determine whether artwork belongs on this face
  const showArtwork =
    (face === 'front' && spec.placement !== 'back') ||
    (face === 'back' && spec.placement === 'back');

  if (showArtwork) {
    // Artwork offscreen layer so we can composite both diffuse ink AND print-method roughness cleanly
    const artCanvas = document.createElement('canvas');
    artCanvas.width = size;
    artCanvas.height = size;
    const aCtx = artCanvas.getContext('2d')!;

    let boxCx = size * 0.5;
    let boxCy = size * 0.40;
    let scale = 1.0;

    if (spec.placement === 'chest-left') {
      // Viewer's right corresponds to wearer's left chest
      boxCx = size * 0.61;
      boxCy = size * 0.33;
      scale = 0.46;
    } else if (spec.placement === 'full-front') {
      boxCx = size * 0.5;
      boxCy = size * 0.45;
      scale = 1.24;
    } else if (spec.placement === 'back') {
      boxCx = size * 0.5;
      boxCy = size * 0.39;
      scale = 1.15;
    }

    const primaryInkColor = spec.lines[0]?.color || '#FFFFFF';
    let cursorY = boxCy;

    if (spec.graphic !== 'none') {
      const gRadius = 155 * scale;
      const gCy = spec.lines.length > 0 ? boxCy - 115 * scale : boxCy;
      drawBuiltInGraphic(aCtx, spec.graphic, boxCx, gCy, gRadius, primaryInkColor);
      cursorY = gCy + gRadius + 78 * scale;
    } else if (spec.lines.length > 1) {
      cursorY = boxCy - (spec.lines.length - 1) * 58 * scale;
    }

    for (const line of spec.lines) {
      const px = Math.round(108 * line.size * scale);
      const isAr = /[\u0600-\u06FF]/.test(line.text);
      aCtx.save();
      aCtx.font = `800 ${px}px ${resolveFontStack(isAr ? 'arabic' : line.font)}`;
      aCtx.fillStyle = line.color;
      aCtx.textAlign = 'center';
      aCtx.textBaseline = 'middle';
      if (isAr) {
        aCtx.direction = 'rtl';
      }
      aCtx.fillText(line.text, boxCx, cursorY, size * 0.56);
      aCtx.restore();
      cursorY += px * 1.18;
    }

    // Subtle technical registration frame for chest-center / full-front when only 1 short line & no graphic
    if (spec.graphic === 'none' && spec.lines.length === 1 && spec.placement !== 'chest-left') {
      const ruleHalfW = Math.min(280 * scale, Math.max(120 * scale, spec.lines[0].text.length * 26 * scale));
      aCtx.save();
      aCtx.strokeStyle = primaryInkColor;
      aCtx.globalAlpha = 0.45;
      aCtx.lineWidth = Math.max(4, 5 * scale);
      aCtx.beginPath();
      aCtx.moveTo(boxCx - ruleHalfW, boxCy + 82 * scale);
      aCtx.lineTo(boxCx + ruleHalfW, boxCy + 82 * scale);
      aCtx.stroke();
      aCtx.restore();
    }

    // Composite ink onto fabric with slight fabric-fiber absorption (DTG/Sublimation softer than DTF/Screen)
    ctx.save();
    ctx.globalAlpha = spec.print === 'DTG' || spec.print === 'Sublimation' ? 0.91 : 0.97;
    ctx.drawImage(artCanvas, 0, 0);
    ctx.restore();

    // Re-apply subtle fold multiply over the ink so cloth creases pass naturally across the printed graphic!
    drawSoftFold(size * 0.24, size * 0.28, size * 0.34, size * 0.72, 110, 0.032);
    drawSoftFold(size * 0.76, size * 0.29, size * 0.65, size * 0.74, 115, 0.032);

    // Stamp print-method roughness onto rCanvas wherever artCanvas alpha > 0
    // DTF = satin transfer (~0.38 roughness -> rgb 97), Screen = semi-matte (~0.56 -> rgb 143), DTG/Sublimation = matte fiber (~0.80 -> rgb 204)
    const inkRoughByte =
      spec.print === 'DTF' ? 98 : spec.print === 'Screen' ? 142 : 204;
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = size;
    maskCanvas.height = size;
    const mCtx = maskCanvas.getContext('2d')!;
    mCtx.drawImage(artCanvas, 0, 0);
    mCtx.globalCompositeOperation = 'source-in';
    mCtx.fillStyle = `rgb(${inkRoughByte}, ${inkRoughByte}, ${inkRoughByte})`;
    mCtx.fillRect(0, 0, size, size);
    rCtx.drawImage(maskCanvas, 0, 0);
  }

  const diffuseMap = new THREE.CanvasTexture(dCanvas);
  diffuseMap.colorSpace = THREE.SRGBColorSpace;
  diffuseMap.anisotropy = 4;
  diffuseMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.needsUpdate = true;

  return { diffuseMap, roughnessMap };
}
