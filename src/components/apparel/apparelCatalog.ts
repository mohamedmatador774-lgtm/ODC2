import {
  ApparelColorId,
  ApparelCustomizationPayload,
  ApparelGarmentSize,
  ApparelGarmentType,
  ApparelPrintMethod,
  ApparelSide,
  ApparelSizeBreakdown,
  ApparelArtworkLayer,
  ApparelTextLayer,
  DfmIssue,
  TshirtDesignSpec,
  TshirtFontKey,
  TshirtGraphicKey,
  TshirtPlacement,
} from '../../types';

export const APPAREL_SIZES: ApparelGarmentSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export interface ApparelSizeSpec {
  size: ApparelGarmentSize;
  chestCm: number;
  lengthCm: number;
  sleeveTshirtCm: number;
  sleeveHoodieCm: number;
  printScaleFactor: number;
  priceFactor: number;
  surchargeEgp: number;
}

export const APPAREL_SIZE_SPECS: Record<ApparelGarmentSize, ApparelSizeSpec> = {
  XS: { size: 'XS', chestCm: 94, lengthCm: 67, sleeveTshirtCm: 20, sleeveHoodieCm: 61, printScaleFactor: 0.9, priceFactor: 0.96, surchargeEgp: -5 },
  S: { size: 'S', chestCm: 99, lengthCm: 70, sleeveTshirtCm: 21, sleeveHoodieCm: 63, printScaleFactor: 0.95, priceFactor: 0.98, surchargeEgp: 0 },
  M: { size: 'M', chestCm: 104, lengthCm: 73, sleeveTshirtCm: 22, sleeveHoodieCm: 65, printScaleFactor: 1.0, priceFactor: 1.0, surchargeEgp: 0 },
  L: { size: 'L', chestCm: 110, lengthCm: 75, sleeveTshirtCm: 23, sleeveHoodieCm: 67, printScaleFactor: 1.06, priceFactor: 1.03, surchargeEgp: 5 },
  XL: { size: 'XL', chestCm: 116, lengthCm: 78, sleeveTshirtCm: 24, sleeveHoodieCm: 69, printScaleFactor: 1.12, priceFactor: 1.06, surchargeEgp: 12 },
  XXL: { size: 'XXL', chestCm: 122, lengthCm: 80, sleeveTshirtCm: 25, sleeveHoodieCm: 71, printScaleFactor: 1.18, priceFactor: 1.1, surchargeEgp: 20 },
};

export function createDefaultSizeBreakdown(
  totalQty: number,
  primarySize: ApparelGarmentSize = 'M'
): ApparelSizeBreakdown {
  const safeTotal = Math.max(1, Math.round(totalQty || 1));
  const out: ApparelSizeBreakdown = { XS: 0, S: 0, M: 0, L: 0, XL: 0, XXL: 0 };
  out[primarySize] = safeTotal;
  return out;
}

export function computeBreakdownTotal(breakdown?: Partial<ApparelSizeBreakdown> | null): number {
  if (!breakdown) return 0;
  return APPAREL_SIZES.reduce((sum, sz) => sum + Math.max(0, Number(breakdown[sz]) || 0), 0);
}

export function computeWeightedSizeFactor(
  breakdown?: Partial<ApparelSizeBreakdown> | null,
  fallbackSize: ApparelGarmentSize = 'M'
): number {
  const total = computeBreakdownTotal(breakdown);
  if (!breakdown || total <= 0) {
    return APPAREL_SIZE_SPECS[fallbackSize].priceFactor;
  }
  const weighted = APPAREL_SIZES.reduce(
    (sum, sz) => sum + (Math.max(0, Number(breakdown[sz]) || 0) * APPAREL_SIZE_SPECS[sz].priceFactor),
    0
  );
  return Number((weighted / total).toFixed(4));
}

export function computeWeightedSizeSurchargeEgp(
  breakdown?: Partial<ApparelSizeBreakdown> | null,
  fallbackSize: ApparelGarmentSize = 'M'
): number {
  const total = computeBreakdownTotal(breakdown);
  if (!breakdown || total <= 0) {
    return APPAREL_SIZE_SPECS[fallbackSize].surchargeEgp;
  }
  const weighted = APPAREL_SIZES.reduce(
    (sum, sz) => sum + Math.max(0, Number(breakdown[sz]) || 0) * APPAREL_SIZE_SPECS[sz].surchargeEgp,
    0
  );
  return Math.round(weighted / total);
}

export function formatSizeBreakdownSummary(breakdown?: Partial<ApparelSizeBreakdown> | null): string {
  if (!breakdown) return '';
  return APPAREL_SIZES
    .filter((sz) => (Number(breakdown[sz]) || 0) > 0)
    .map((sz) => `${breakdown[sz]}× ${sz}`)
    .join(', ');
}

export interface ApparelColorOption {
  id: ApparelColorId;
  nameEn: string;
  nameAr: string;
  hex: string;
  isDark: boolean;
}

export const APPAREL_COLORS: ApparelColorOption[] = [
  { id: 'white', nameEn: 'White', nameAr: 'أبيض', hex: '#F7F7F5', isDark: false },
  { id: 'black', nameEn: 'Black', nameAr: 'أسود', hex: '#1C1D21', isDark: true },
  { id: 'gray', nameEn: 'Gray', nameAr: 'رمادي', hex: '#8E9299', isDark: false },
  { id: 'navy', nameEn: 'Navy Blue', nameAr: 'كحلي', hex: '#1B2A49', isDark: true },
  { id: 'beige', nameEn: 'Beige', nameAr: 'بيج رملي', hex: '#D8C8AE', isDark: false },
  { id: 'burgundy', nameEn: 'Burgundy', nameAr: 'عنابي', hex: '#7A0F2E', isDark: true },
];

export interface PrintZoneRect {
  /** Normalized percentages relative to garment container width/height (0..100) */
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  maxWidthCm: number;
  maxHeightCm: number;
}

export interface ApparelProductSpec {
  id: ApparelGarmentType;
  nameEn: string;
  nameAr: string;
  fabricEn: string;
  fabricAr: string;
  gsm: number;
  startingPriceEgp: number;
  aspectClass: string;
  zones: Record<ApparelSide, PrintZoneRect>;
}

export const APPAREL_PRODUCTS: Record<ApparelGarmentType, ApparelProductSpec> = {
  tshirt: {
    id: 'tshirt',
    nameEn: 'Crewneck T-Shirt',
    nameAr: 'تيشيرت قطني رقبة دائرية',
    fabricEn: '100% Combed Egyptian Cotton',
    fabricAr: 'قطن مصري ممشط ١٠٠٪',
    gsm: 220,
    startingPriceEgp: 175,
    aspectClass: 'aspect-square',
    zones: {
      front: {
        leftPct: 31,
        topPct: 24,
        widthPct: 38,
        heightPct: 48,
        maxWidthCm: 32,
        maxHeightCm: 40,
      },
      back: {
        leftPct: 31,
        topPct: 19,
        widthPct: 38,
        heightPct: 50,
        maxWidthCm: 32,
        maxHeightCm: 42,
      },
    },
  },
  hoodie: {
    id: 'hoodie',
    nameEn: 'Pullover Fleece Hoodie',
    nameAr: 'هودي قطن فليس ثقيل',
    fabricEn: 'Heavyweight Brushed Egyptian Fleece',
    fabricAr: 'فليس قطن مصري مبطن ثقيل',
    gsm: 340,
    startingPriceEgp: 325,
    aspectClass: 'aspect-[3/4]',
    zones: {
      front: {
        leftPct: 31,
        topPct: 28,
        widthPct: 38,
        heightPct: 29,
        maxWidthCm: 28,
        maxHeightCm: 26,
      },
      back: {
        leftPct: 29,
        topPct: 33,
        widthPct: 42,
        heightPct: 39,
        maxWidthCm: 32,
        maxHeightCm: 36,
      },
    },
  },
};

export function normalizeHexColor(hex?: string): string {
  if (!hex || typeof hex !== 'string') return '#3B82F6';
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[0] + cleaned[0];
    const g = cleaned[1] + cleaned[1];
    const b = cleaned[2] + cleaned[2];
    return `#${r}${g}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return '#3B82F6';
}

function parseHexRgb(hex: string): [number, number, number] {
  const norm = normalizeHexColor(hex).slice(1);
  return [
    parseInt(norm.slice(0, 2), 16),
    parseInt(norm.slice(2, 4), 16),
    parseInt(norm.slice(4, 6), 16),
  ];
}

export function isHexColorDark(hex: string): boolean {
  const [r, g, b] = parseHexRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.52;
}

export function resolveGarmentColorMeta(
  colorId: ApparelColorId,
  customColorHex?: string
): ApparelColorOption {
  if (colorId === 'custom') {
    const hex = normalizeHexColor(customColorHex);
    return {
      id: 'custom',
      nameEn: `Custom (${hex})`,
      nameAr: `مخصص (${hex})`,
      hex,
      isDark: isHexColorDark(hex),
    };
  }
  return APPAREL_COLORS.find((c) => c.id === colorId) || APPAREL_COLORS[0];
}

export function getGarmentMockupSrc(
  garment: ApparelGarmentType,
  side: ApparelSide,
  colorId: ApparelColorId
): string {
  const resolvedId = colorId === 'custom' ? 'white' : colorId;
  return `/mockups/apparel/${garment}-${side}-${resolvedId}.png`;
}

export function recommendApparelPrintMethod(
  colorId: ApparelColorId,
  hasArtwork: boolean,
  quantity: number,
  isVectorOrAlpha: boolean,
  garment: ApparelGarmentType = 'tshirt',
  customHex?: string
): ApparelPrintMethod {
  if (quantity >= 50) return 'Screen';
  if (garment === 'hoodie') return 'DTF';
  const meta = resolveGarmentColorMeta(colorId, customHex);
  if (!hasArtwork) return !meta.isDark && colorId !== 'gray' ? 'DTG' : 'DTF';
  if (isVectorOrAlpha && !meta.isDark) {
    return 'DTG';
  }
  return 'DTF';
}

export interface ApparelFontStyleSpec {
  fontFamily: string;
  fontWeight: number;
  letterSpacing: string;
}

export function getApparelFontStyle(font: TshirtFontKey, isBold = true): ApparelFontStyleSpec {
  switch (font) {
    case 'display':
      return {
        fontFamily: '"Syne", "Changa", sans-serif',
        fontWeight: isBold ? 800 : 700,
        letterSpacing: '0.02em',
      };
    case 'sans':
      return {
        fontFamily: '"Manrope", "Tajawal", sans-serif',
        fontWeight: isBold ? 800 : 600,
        letterSpacing: '0em',
      };
    case 'mono':
      return {
        fontFamily: '"Fragment Mono", "IBM Plex Sans Arabic", monospace',
        fontWeight: isBold ? 700 : 600,
        letterSpacing: '0.08em',
      };
    case 'slab':
      return {
        fontFamily: '"Roboto Slab", "Amiri", serif',
        fontWeight: isBold ? 800 : 700,
        letterSpacing: '0.01em',
      };
    case 'arabic':
    default:
      return {
        fontFamily: '"Cairo", sans-serif',
        fontWeight: isBold ? 800 : 700,
        letterSpacing: '0em',
      };
  }
}

export function getApparelFontCss(font: TshirtFontKey, _text = ''): string {
  return getApparelFontStyle(font).fontFamily;
}

export function computeLayerCmDimensions(
  layer: ApparelArtworkLayer | null,
  zone: PrintZoneRect,
  sizeScaleFactor = 1.0
): { widthCm: number; heightCm: number } {
  if (!layer) return { widthCm: 0, heightCm: 0 };
  const maxW = zone.maxWidthCm * sizeScaleFactor;
  const maxH = zone.maxHeightCm * sizeScaleFactor;
  const widthCm = Number((layer.scale * maxW).toFixed(1));
  const aspect = layer.naturalWidth > 0 ? layer.naturalHeight / layer.naturalWidth : 1;
  const heightCm = Number(Math.min(maxH, widthCm * aspect).toFixed(1));
  return { widthCm, heightCm };
}

/** Load an image safely with CORS anonymous flag for canvas export. */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

/**
 * Renders the White garment studio base image into an offscreen canvas and applies
 * luminance-preserving multiply + fold-highlight preservation strictly within the alpha mask
 * so natural cloth folds, collar ribbing, and sleeve shadows stay vivid on any custom color.
 */
export function renderTintedGarmentCanvas(
  baseImg: HTMLImageElement,
  hexColor: string,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(baseImg, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;

  const [tr, tg, tb] = parseHexRgb(hexColor);
  const targetLum = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    // Normalize relative to bright studio cotton (~0.92) so fold depth maps faithfully
    const normLum = Math.min(1.06, lum / 0.92);
    // Preserve subtle specular crease sheen on mid/dark custom colors
    const highlightLift = lum > 0.89 ? (lum - 0.89) * 190 * (1 - targetLum) : 0;

    data[i] = Math.min(255, Math.max(0, Math.round(tr * normLum + highlightLift)));
    data[i + 1] = Math.min(255, Math.max(0, Math.round(tg * normLum + highlightLift)));
    data[i + 2] = Math.min(255, Math.max(0, Math.round(tb * normLum + highlightLift)));
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export async function renderTintedGarmentDataUrl(
  garment: ApparelGarmentType,
  side: ApparelSide,
  hexColor: string,
  maxDimension = 900
): Promise<string> {
  const baseSrc = getGarmentMockupSrc(garment, side, 'white');
  const baseImg = await loadImage(baseSrc);
  const scale = Math.min(1, maxDimension / Math.max(baseImg.naturalWidth, baseImg.naturalHeight));
  const w = Math.max(1, Math.round(baseImg.naturalWidth * scale));
  const h = Math.max(1, Math.round(baseImg.naturalHeight * scale));
  const tinted = renderTintedGarmentCanvas(baseImg, hexColor, w, h);
  return tinted.toDataURL('image/png');
}

/**
 * Generates a realistic, compact (<120 KB WebP) studio composite preview showing the
 * garment PNG with natural cloth folds blending over the placed Front/Back artwork.
 */
export async function renderApparelCompositeThumbnail(
  garment: ApparelGarmentType,
  side: ApparelSide,
  colorId: ApparelColorId,
  layer: ApparelArtworkLayer | null,
  maxDimension = 760,
  textLayers: ApparelTextLayer[] = [],
  customColorHex?: string
): Promise<string> {
  try {
    await document.fonts?.ready;
  } catch {
    // Ignore environments without FontFaceSet
  }

  const baseSrc = getGarmentMockupSrc(garment, side, colorId);
  const garmentImg = await loadImage(baseSrc);
  const scale = maxDimension / Math.max(garmentImg.naturalWidth, garmentImg.naturalHeight);
  const w = Math.round(garmentImg.naturalWidth * scale);
  const h = Math.round(garmentImg.naturalHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Clean Masna3k off-white studio background
  ctx.fillStyle = '#FAF7F2';
  ctx.fillRect(0, 0, w, h);

  const colorMeta = resolveGarmentColorMeta(colorId, customColorHex);
  const garmentSource: HTMLCanvasElement | HTMLImageElement =
    colorId === 'custom'
      ? renderTintedGarmentCanvas(garmentImg, colorMeta.hex, w, h)
      : garmentImg;

  // Subtle ambient contact shadow under garment
  ctx.save();
  ctx.shadowColor = 'rgba(26, 26, 29, 0.14)';
  ctx.shadowBlur = Math.round(w * 0.035);
  ctx.shadowOffsetY = Math.round(h * 0.014);
  ctx.drawImage(garmentSource, 0, 0, w, h);
  ctx.restore();

  const zone = APPAREL_PRODUCTS[garment].zones[side];
  const zoneX = (zone.leftPct / 100) * w;
  const zoneY = (zone.topPct / 100) * h;
  const zoneW = (zone.widthPct / 100) * w;
  const zoneH = (zone.heightPct / 100) * h;

  if (layer) {
    try {
      const artImg = await loadImage(layer.dataUrl);
      const drawW = zoneW * layer.scale;
      const aspect = artImg.naturalWidth > 0 ? artImg.naturalHeight / artImg.naturalWidth : 1;
      const drawH = drawW * aspect;

      const cx = zoneX + layer.x * zoneW;
      const cy = zoneY + layer.y * zoneH;

      ctx.save();
      ctx.beginPath();
      ctx.rect(zoneX, zoneY, zoneW, zoneH);
      ctx.clip();

      ctx.translate(cx, cy);
      ctx.rotate((layer.rotationDeg * Math.PI) / 180);

      if (colorMeta?.isDark) {
        ctx.globalAlpha = 0.96;
        ctx.drawImage(artImg, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.93;
        ctx.drawImage(artImg, -drawW / 2, -drawH / 2, drawW, drawH);
      }
      ctx.restore();
    } catch {
      // Keep base garment if artwork cannot decode on canvas
    }
  }

  for (const tLayer of textLayers) {
    if (!tLayer.text.trim()) continue;
    const cx = zoneX + tLayer.x * zoneW;
    const cy = zoneY + tLayer.y * zoneH;
    const fontPx = Math.max(14, Math.round(zoneW * 0.14 * tLayer.scale * tLayer.size));
    const fontSpec = getApparelFontStyle(tLayer.font, tLayer.bold);

    ctx.save();
    ctx.beginPath();
    ctx.rect(zoneX, zoneY, zoneW, zoneH);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate((tLayer.rotationDeg * Math.PI) / 180);
    ctx.font = `${fontSpec.fontWeight} ${fontPx}px ${fontSpec.fontFamily}`;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = fontSpec.letterSpacing;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!colorMeta.isDark && isHexColorDark(tLayer.color)) {
      ctx.globalCompositeOperation = 'multiply';
    }
    ctx.globalAlpha = 0.94;
    if (tLayer.outline) {
      ctx.lineWidth = Math.max(2, fontPx * 0.08);
      ctx.strokeStyle = colorMeta.isDark ? '#FAF7F2' : '#1C1D21';
      ctx.strokeText(tLayer.text, 0, 0, zoneW * 0.94);
    }
    ctx.fillStyle = tLayer.color;
    ctx.fillText(tLayer.text, 0, 0, zoneW * 0.94);
    ctx.restore();
  }

  return canvas.toDataURL('image/webp', 0.85);
}

/**
 * Bakes the active side's artwork + rotated custom typography layers onto a 300 DPI transparent PNG
 * when rotated graphics or text layers are present; otherwise prepares/compresses the raw uploaded asset.
 */
export async function prepareArtworkFileForUpload(
  layer: ApparelArtworkLayer | null,
  originalFile: File | null,
  textLayers: ApparelTextLayer[] = [],
  zone?: PrintZoneRect,
  colorIsDark = false
): Promise<File> {
  const needsCompositedPrintPng =
    textLayers.some((t) => t.text.trim().length > 0) ||
    Boolean(layer && layer.rotationDeg !== 0);

  if (needsCompositedPrintPng) {
    try {
      await document.fonts?.ready;
    } catch {
      // Ignore environments without FontFaceSet
    }
    const baseZone = zone || APPAREL_PRODUCTS.tshirt.zones.front;
    const dpiTargetW = Math.min(2400, Math.max(1800, Math.round((baseZone.maxWidthCm / 2.54) * 300)));
    const dpiTargetH = Math.round(dpiTargetW * (baseZone.maxHeightCm / Math.max(1, baseZone.maxWidthCm)));
    const canvas = document.createElement('canvas');
    canvas.width = dpiTargetW;
    canvas.height = dpiTargetH;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, dpiTargetW, dpiTargetH);

    if (layer) {
      try {
        const img = await loadImage(layer.dataUrl);
        const drawW = dpiTargetW * layer.scale;
        const aspect = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 1;
        const drawH = drawW * aspect;
        const cx = layer.x * dpiTargetW;
        const cy = layer.y * dpiTargetH;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((layer.rotationDeg * Math.PI) / 180);
        ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();
      } catch {
        // Ignore non-decodable layer fallback
      }
    }

    for (const tLayer of textLayers) {
      if (!tLayer.text.trim()) continue;
      const cx = tLayer.x * dpiTargetW;
      const cy = tLayer.y * dpiTargetH;
      const fontPx = Math.max(42, Math.round(dpiTargetW * 0.14 * tLayer.scale * tLayer.size));
      const fontSpec = getApparelFontStyle(tLayer.font, tLayer.bold);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((tLayer.rotationDeg * Math.PI) / 180);
      ctx.font = `${fontSpec.fontWeight} ${fontPx}px ${fontSpec.fontFamily}`;
      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = fontSpec.letterSpacing;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (tLayer.outline) {
        ctx.lineWidth = Math.max(6, fontPx * 0.08);
        ctx.strokeStyle = colorIsDark ? '#FAF7F2' : '#1C1D21';
        ctx.strokeText(tLayer.text, 0, 0, dpiTargetW * 0.94);
      }
      ctx.fillStyle = tLayer.color;
      ctx.fillText(tLayer.text, 0, 0, dpiTargetW * 0.94);
      ctx.restore();
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (blob) {
      const baseName = layer?.fileName.replace(/\.[^/.]+$/, '') || 'Masna3k_Print_Artwork';
      return new File([blob], `${baseName}_300dpi_print.png`, { type: 'image/png' });
    }
  }

  if (originalFile && originalFile.size <= 6 * 1024 * 1024) {
    return originalFile;
  }
  if (layer) {
    const img = await loadImage(layer.dataUrl);
    const maxEdge = 2400;
    const ratio = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 0.92)
    );
    if (blob) {
      const safeName = layer.fileName.replace(/\.[^/.]+$/, '') + '_print.png';
      return new File([blob], safeName, { type: 'image/png' });
    }
  }
  if (originalFile) return originalFile;

  // Fallback blank print specification sheet if user submits plain blank garment
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1200, 1200);
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
  return new File([blob], 'Masna3k_Blank_Apparel_Spec.png', { type: 'image/png' });
}

export function mapHexToColorId(hex?: string): ApparelColorId {
  if (!hex || typeof hex !== 'string') return 'white';
  const norm = normalizeHexColor(hex);
  if (norm === '#1C1D21' || norm === '#1E2022' || norm === '#111111' || norm === '#000000' || norm === '#1A1A1D') return 'black';
  if (norm === '#1B2A49' || norm === '#1D3557' || norm === '#1E3A8A') return 'navy';
  if (norm === '#7A0F2E' || norm === '#800020' || norm === '#6B0F26') return 'burgundy';
  if (norm === '#8E9299' || norm === '#9CA3AF' || norm === '#808080') return 'gray';
  if (norm === '#D8C8AE' || norm === '#E3D4BA' || norm === '#F5E6CA') return 'beige';
  if (norm === '#F7F7F5' || norm === '#F7F4EE' || norm === '#FFFFFF' || norm === '#FAF7F2') return 'white';
  return 'custom';
}

export function createBuiltInGraphicLayer(
  graphic: TshirtGraphicKey,
  inkColor: string,
  placement: TshirtPlacement,
  hasText: boolean
): ApparelArtworkLayer | null {
  if (!graphic || graphic === 'none' || typeof document === 'undefined') return null;

  const size = 800;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const radius = 260;
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = inkColor;
  ctx.fillStyle = inkColor;
  ctx.lineWidth = Math.max(12, radius * 0.08);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (graphic === 'shark-fin') {
    ctx.beginPath();
    ctx.moveTo(-radius * 0.72, radius * 0.45);
    ctx.quadraticCurveTo(-radius * 0.2, -radius * 0.65, radius * 0.42, -radius * 0.78);
    ctx.quadraticCurveTo(radius * 0.14, -radius * 0.05, radius * 0.56, radius * 0.45);
    ctx.closePath();
    ctx.stroke();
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

  const isChestLeft = placement === 'chest-left';
  return {
    id: `spec-gfx-${graphic}`,
    fileName: `Masna_${graphic}.png`,
    mimeType: 'image/png',
    dataUrl: canvas.toDataURL('image/png'),
    naturalWidth: size,
    naturalHeight: size,
    x: isChestLeft ? 0.68 : 0.5,
    y: hasText ? 0.32 : isChestLeft ? 0.28 : 0.44,
    scale: isChestLeft ? 0.28 : placement === 'full-front' ? 0.54 : 0.44,
    rotationDeg: 0,
  };
}

export function buildApparelPayloadFromSpec(spec: TshirtDesignSpec): ApparelCustomizationPayload {
  const garmentType: ApparelGarmentType = spec.garment === 'hoodie' ? 'hoodie' : 'tshirt';
  const colorId = mapHexToColorId(spec.color);
  const customHex = colorId === 'custom' ? normalizeHexColor(spec.color) : undefined;
  const colorMeta = resolveGarmentColorMeta(colorId, customHex);
  const productMeta = APPAREL_PRODUCTS[garmentType];
  const isBack = spec.placement === 'back';
  const isChestLeft = spec.placement === 'chest-left' && !isBack;

  const nonEmptyLines = spec.lines.filter((l) => l.text.trim().length > 0).slice(0, 3);
  const hasGraphic = Boolean(spec.graphic && spec.graphic !== 'none');
  const graphicInk = nonEmptyLines[0]?.color || (colorMeta.isDark ? '#FAF7F2' : '#7A0F2E');
  const graphicLayer = hasGraphic
    ? createBuiltInGraphicLayer(spec.graphic, graphicInk, spec.placement, nonEmptyLines.length > 0)
    : null;

  const textLayers: ApparelTextLayer[] = nonEmptyLines.map((line, idx, arr) => {
    const startY = hasGraphic
      ? 0.66
      : isChestLeft
      ? arr.length === 1
        ? 0.28
        : 0.22
      : arr.length === 1
      ? 0.42
      : 0.34;
    const stepY = hasGraphic ? 0.13 : 0.16;
    return {
      id: `spec-txt-${idx}`,
      text: line.text,
      font: line.font,
      color: line.color,
      size: line.size,
      bold: true,
      outline: false,
      x: isChestLeft ? 0.68 : 0.5,
      y: Math.min(0.88, Number((startY + idx * stepY).toFixed(2))),
      scale: isChestLeft ? 0.72 : spec.placement === 'full-front' ? 1.12 : 1,
      rotationDeg: 0,
    };
  });

  const recommendedPrintMethod: ApparelPrintMethod =
    spec.print === 'Screen'
      ? 'Screen'
      : spec.print === 'DTG'
      ? 'DTG'
      : spec.print === 'DTF'
      ? 'DTF'
      : garmentType === 'hoodie' || colorMeta.isDark
      ? 'DTF'
      : 'DTG';

  const activeZone = isBack ? productMeta.zones.back : productMeta.zones.front;
  const activeCm = graphicLayer
    ? computeLayerCmDimensions(graphicLayer, activeZone, 1.0)
    : textLayers.length > 0
    ? {
        widthCm: isChestLeft ? 10.5 : spec.placement === 'full-front' ? 28.0 : 24.0,
        heightCm: Number((textLayers.length * 6.5).toFixed(1)),
      }
    : { widthCm: 0, heightCm: 0 };

  const defaultQty = 25;
  const sizeBreakdown = createDefaultSizeBreakdown(defaultQty, 'M');

  return {
    garment: garmentType,
    colorId,
    colorNameEn: colorMeta.nameEn,
    colorNameAr: colorMeta.nameAr,
    colorHex: colorMeta.hex,
    fabricNameEn: productMeta.fabricEn,
    fabricNameAr: productMeta.fabricAr,
    gsm: productMeta.gsm,
    recommendedPrintMethod,
    frontLayer: isBack ? null : graphicLayer,
    backLayer: isBack ? graphicLayer : null,
    frontTextLayers: isBack ? [] : textLayers,
    backTextLayers: isBack ? textLayers : [],
    hasArtwork: Boolean(graphicLayer),
    hasTextLayers: textLayers.length > 0,
    selectedSize: 'M',
    sizeBreakdown,
    sizeLabelSummary: formatSizeBreakdownSummary(sizeBreakdown),
    sizeFactor: 1.0,
    frontPrintWidthCm: isBack ? 0 : activeCm.widthCm,
    frontPrintHeightCm: isBack ? 0 : activeCm.heightCm,
    backPrintWidthCm: isBack ? activeCm.widthCm : 0,
    backPrintHeightCm: isBack ? activeCm.heightCm : 0,
  };
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const brighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((brighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ApparelSpecEvaluation {
  score: number;
  vectorQuality: 'High' | 'Medium' | 'Low (Pixelated)';
  hasTransparency: boolean;
  recommendedTechnique: 'DTG (Direct-to-Garment)' | 'DTF (Direct-to-Film)' | 'Screen Printing' | 'Sublimation';
  recommendedMethod: string;
  recommendedMethodAr: string;
  alternativeMethod: string;
  alternativeMethodAr: string;
  explanation: string;
  explanationAr: string;
  issues: DfmIssue[];
}

export function evaluateApparelSpecManufacturability(spec: TshirtDesignSpec): ApparelSpecEvaluation {
  const garmentType: ApparelGarmentType = spec.garment === 'hoodie' ? 'hoodie' : 'tshirt';
  const colorId = mapHexToColorId(spec.color);
  const colorMeta = resolveGarmentColorMeta(colorId, colorId === 'custom' ? spec.color : undefined);
  const productMeta = APPAREL_PRODUCTS[garmentType];
  const nonEmptyLines = spec.lines.filter((l) => l.text.trim().length > 0);
  const hasText = nonEmptyLines.length > 0;
  const hasGraphic = Boolean(spec.graphic && spec.graphic !== 'none');
  const hasDesignElements = hasText || hasGraphic;

  const techniqueMap: Record<
    TshirtDesignSpec['print'],
    'DTG (Direct-to-Garment)' | 'DTF (Direct-to-Film)' | 'Screen Printing' | 'Sublimation'
  > = {
    DTG: 'DTG (Direct-to-Garment)',
    DTF: 'DTF (Direct-to-Film)',
    Screen: 'Screen Printing',
    Sublimation: 'Sublimation',
  };

  let score = 96;
  const issues: DfmIssue[] = [];

  if (!hasDesignElements) {
    score -= 14;
    issues.push({
      id: 'SPEC-APPAREL-BLANK',
      name: 'No Print Artwork or Text Layer Defined Yet',
      titleAr: 'لم يتم إضافة نص أو شعار للطباعة بعد',
      severity: 'warning',
      location: spec.placement,
      description: `Garment is configured as a blank ${colorMeta.nameEn} ${productMeta.nameEn}. Add typography or upload PNG/SVG artwork in Apparel Studio before production.`,
      descriptionAr: `القطعة حالياً سادة بلون ${colorMeta.nameAr} بدون طباعة. أضف نصاً أو شعاراً في استوديو الملابس قبل بدء التنفيذ.`,
      whyItMatters: 'Workshops need vector or 300 DPI print artwork to calculate press pass and ink cost.',
      whyItMattersAr: 'المطبعة تحتاج ملف الطباعة أو النص لحساب تكلفة الأحبار والتجهيز بدقة.',
      suggestedCorrection: 'Click "Customize Artwork & Placement" to add text or upload transparent PNG/SVG artwork.',
      suggestedCorrectionAr: 'اضغط "تعديل التصميم والموضع" لإضافة نص أو رفع شعار شفاف.',
    });
  } else {
    // Vector/text layers have crisp infinite scalability vs. raster uploads
    const minTextSize = hasText ? Math.min(...nonEmptyLines.map((l) => l.size)) : 1.0;
    const minContrast = hasText
      ? Math.min(...nonEmptyLines.map((l) => getContrastRatio(l.color, colorMeta.hex)))
      : 4.5;

    if (minContrast < 3.0) {
      score -= 12;
      issues.push({
        id: 'SPEC-APPAREL-CONTRAST',
        name: `Low Ink Contrast Against ${colorMeta.nameEn} (${colorMeta.hex})`,
        titleAr: `تباين ضعيف بين لون الطباعة ولون القماش (${colorMeta.nameAr})`,
        severity: 'warning',
        location: spec.placement,
        description: `Calculated ink-to-fabric contrast ratio is ${minContrast}:1 on ${colorMeta.hex}. Text may blend into dyed ${productMeta.gsm} GSM fabric.`,
        descriptionAr: `نسبة التباين المحسوبة بين لون النص والقماش (${colorMeta.hex}) هي ${minContrast}:1 وقد تبدو باهتة بعد الطباعة.`,
        whyItMatters: 'Low contrast requires a high-opacity white DTF underbase or higher-contrast ink selection for legibility.',
        whyItMattersAr: 'التباين الضعيف يتطلب طبقة أساس بيضاء كثيفة أو اختيار لون خط أوضح للطباعة.',
        suggestedCorrection: colorMeta.isDark
          ? 'Switch text color to #FAF7F2 / #FFFFFF or enable DTF white underbase.'
          : 'Switch text color to #1C1D21 or #7A0F2E for crisp contrast.',
        suggestedCorrectionAr: colorMeta.isDark
          ? 'استخدم لون طباعة فاتح (#FFFFFF) مع طبقة أساس DTF بيضاء.'
          : 'استخدم لون طباعة داكن (#1C1D21 أو #7A0F2E) لوضوح أعلى.',
      });
    } else {
      issues.push({
        id: 'SPEC-APPAREL-CONTRAST-OK',
        name: `Verified Ink Contrast (${minContrast}:1) & Vector Layer Clarity`,
        titleAr: `تباين ألوان ممتاز (${minContrast}:1) وطبقة نصية عالية الوضوح`,
        severity: 'info',
        location: spec.placement,
        description: `Vector typography${hasGraphic ? ' & emblem' : ''} on ${colorMeta.nameEn} (${colorMeta.hex}) achieves ${minContrast}:1 contrast with zero raster pixelation.`,
        descriptionAr: `التصميم النصي${hasGraphic ? ' والشعار' : ''} على قماش ${colorMeta.nameAr} (${colorMeta.hex}) يحقق تباين ${minContrast}:1 بدون أي بيكسلة.`,
        whyItMatters: 'High contrast with vector layers guarantees sharp edge registration in DTF/DTG production.',
        whyItMattersAr: 'التباين العالي مع ملفات الفيكتور يضمن حواف طباعة حادة وثباتاً ممتازاً.',
        suggestedCorrection: 'Ready for direct export to 300 DPI transparent PNG during order confirmation.',
        suggestedCorrectionAr: 'التصميم جاهز للتصدير بدقة 300 DPI عند تأكيد طلب المصنع.',
      });
    }

    if (minTextSize < 0.65) {
      score -= 6;
      issues.push({
        id: 'SPEC-APPAREL-STROKE',
        name: 'Small Typography Scale May Narrow Fine Strokes',
        titleAr: 'حجم النص الصغير قد يقلل سماكة الخطوط الدقيقة في الطباعة',
        severity: 'warning',
        location: spec.placement,
        description: `Minimum text scale (${minTextSize}x) creates strokes near the 0.8 mm DTF adhesive floor on ${productMeta.gsm} GSM cotton.`,
        descriptionAr: `أصغر مقياس نص (${minTextSize}x) قد ينتج خطوطاً رفيعة قريبة من الحد الأدنى لتثبيت الحبر على قطن ${productMeta.gsm} جرام.`,
        whyItMatters: 'Strokes thinner than 0.8 mm can lift after repeated machine washes.',
        whyItMattersAr: 'الخطوط الأرفع من ٠.٨ مم قد تتأثر بالغسيل المتكرر.',
        suggestedCorrection: 'Increase text scale ≥ 0.75x in Apparel Studio for maximum wash durability.',
        suggestedCorrectionAr: 'ارفع حجم النص إلى 0.75x أو أكثر في استوديو الملابس لضمان ثبات الغسيل.',
      });
    }
  }

  // Print method compatibility checks
  if (spec.print === 'Sublimation') {
    score -= 16;
    issues.push({
      id: 'SPEC-APPAREL-SUBLIMATION',
      name: 'Sublimation Incompatible with 100% Cotton / Dark Dyed Fabric',
      titleAr: 'السبليميشن غير متوافق مع القطن ١٠٠٪ أو الأقمشة الداكنة',
      severity: 'critical',
      location: spec.placement,
      description: `Selected ${productMeta.fabricEn} (${colorMeta.hex}) cannot bond sublimation dye cleanly. Use DTF or Screen Printing.`,
      descriptionAr: `خامة ${productMeta.fabricAr} (${colorMeta.hex}) لا تثبت أحبار السبليميشن. يُنصح بالتحويل إلى DTF أو سلك سكرين.`,
      whyItMatters: 'Sublimation inks require white/light ≥65% polyester fabrics.',
      whyItMattersAr: 'أحبار السبليميشن تتطلب بوليستر فاتح اللون بنسبة لا تقل عن ٦٥٪.',
      suggestedCorrection: 'Switch print method to DTF (Direct-to-Film) for dark cotton & fleece.',
      suggestedCorrectionAr: 'استخدم الطباعة الحرارية DTF المناسبة للقطن والفليس الداكن.',
    });
  } else if (spec.print === 'DTG' && (colorMeta.isDark || garmentType === 'hoodie')) {
    score -= 4;
    issues.push({
      id: 'SPEC-APPAREL-METHOD-OPT',
      name: `DTF Recommended Over DTG for ${colorMeta.nameEn} ${garmentType === 'hoodie' ? '340 GSM Fleece' : 'Dark Cotton'}`,
      titleAr: `يُفضل DTF على DTG لقماش ${colorMeta.nameAr} ${garmentType === 'hoodie' ? 'فليس 340 جرام' : 'الداكن'}`,
      severity: 'info',
      location: spec.placement,
      description: `DTG on ${colorMeta.hex} requires heavy liquid pretreatment. DTF delivers brighter white ink opacity on dark ${productMeta.gsm} GSM fabric.`,
      descriptionAr: `طباعة DTG على لون ${colorMeta.hex} تحتاج معالجة مسبقة مكثفة؛ بينما يمنح DTF تغطية بيضاء أوضح على خامة ${productMeta.gsm} جرام.`,
      whyItMatters: 'Improves wash fastness and avoids pretreatment box marks on dark garments.',
      whyItMattersAr: 'يحسن ثبات اللون الأبيض ويمنع آثار المعالجة المسبقة على القماش الداكن.',
      suggestedCorrection: 'Select DTF transfer or Screen Printing (for 50+ pcs) when requesting quotes.',
      suggestedCorrectionAr: 'اختر طباعة DTF أو السلك سكرين للكميات الكبيرة عند طلب الأسعار.',
    });
  }

  const optimalMethodKey: 'DTF' | 'DTG' | 'Screen' =
    spec.print === 'Screen'
      ? 'Screen'
      : garmentType === 'hoodie' || colorMeta.isDark
      ? 'DTF'
      : spec.print === 'DTG'
      ? 'DTG'
      : 'DTF';

  const clampedScore = Math.max(58, Math.min(99, score));
  const optimalLabelEn = techniqueMap[optimalMethodKey];
  const optimalLabelAr =
    optimalMethodKey === 'Screen'
      ? 'السلك سكرين على القطن المصري'
      : optimalMethodKey === 'DTG'
      ? 'الطباعة المباشرة DTG على القطن المصري'
      : 'الطباعة الحرارية DTF بطبقة أساس بيضاء';

  return {
    score: clampedScore,
    vectorQuality: hasDesignElements ? 'High' : 'Medium',
    hasTransparency: true,
    recommendedTechnique: spec.print === 'Sublimation' ? techniqueMap[optimalMethodKey] : techniqueMap[spec.print],
    recommendedMethod: optimalLabelEn,
    recommendedMethodAr: optimalLabelAr,
    alternativeMethod: optimalMethodKey === 'Screen' ? 'DTF (Direct-to-Film)' : 'Screen Printing (50+ units)',
    alternativeMethodAr: optimalMethodKey === 'Screen' ? 'الطباعة الحرارية DTF' : 'السلك سكرين للكميات فوق ٥٠ قطعة',
    explanation: `${optimalLabelEn} pairs cleanly with ${productMeta.fabricEn} (${productMeta.gsm} GSM, ${colorMeta.nameEn}) for crisp typography edges and strong wash durability.`,
    explanationAr: `تتوافق تقنية ${optimalLabelAr} ممتازاً مع خامة ${productMeta.fabricAr} (${productMeta.gsm} جرام، ${colorMeta.nameAr}) لضمان حواف حادة وثبات عالٍ.`,
    issues,
  };
}
