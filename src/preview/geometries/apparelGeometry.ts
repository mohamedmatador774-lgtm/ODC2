import * as THREE from 'three';
import { TshirtDesignSpec, TshirtPlacement } from '../../types';
import {
  createCottonWeaveNormalMap,
  drawBuiltInGraphic,
} from '../proceduralTextures';
import { BuiltModelResult } from './cncGeometry';

const PLACEMENT_LABELS_AR: Record<TshirtPlacement, string> = {
  'chest-center': 'وسط الصدر',
  'chest-left': 'يسار الصدر',
  'full-front': 'الأمام بالكامل',
  back: 'الظهر',
};

function resolveFontStack(fontKey: string): string {
  switch (fontKey) {
    case 'mono':
      return '"Fragment Mono", monospace';
    case 'arabic':
      return '"Cairo", sans-serif';
    case 'sans':
      return '"Instrument Sans", sans-serif';
    case 'slab':
      return 'Georgia, "Times New Roman", serif';
    default:
      return '"Manrope", "Cairo", sans-serif';
  }
}

function matchStudioMockupColorId(hex: string): string | null {
  const norm = hex.trim().toUpperCase();
  if (norm === '#1B2A49' || norm === '#1D3557' || norm === '#1E3A8A') return 'navy';
  if (norm === '#1C1D21' || norm === '#1E2022' || norm === '#111111' || norm === '#000000') return 'black';
  if (norm === '#7A0F2E' || norm === '#800020' || norm === '#6B0F26') return 'burgundy';
  if (norm === '#F7F7F5' || norm === '#F7F4EE' || norm === '#FFFFFF' || norm === '#FAF7F2') return 'white';
  if (norm === '#D8C8AE' || norm === '#E3D4BA' || norm === '#F5E6CA') return 'beige';
  if (norm === '#8E9299' || norm === '#9CA3AF' || norm === '#808080') return 'gray';
  return null;
}

/**
 * Draws a tailored studio crewneck Tee or Hoodie onto a 2048px canvas, AND asynchronously
 * upgrades the garment base to our crisp studio mockup PNG when matched to core palette colors
 * while keeping the chest/back artwork & print-roughness aligned seamlessly.
 */
function renderStudioGarmentCanvas(
  spec: TshirtDesignSpec,
  face: 'front' | 'back',
  onReady?: () => void
): {
  diffuseMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  paintWithMockupImage: (img: HTMLImageElement | null) => void;
} {
  const S = 2048;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = S;
  dCanvas.height = S;
  const ctx = dCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = S;
  rCanvas.height = S;
  const rCtx = rCanvas.getContext('2d')!;

  const isHoodie = spec.garment === 'hoodie';
  const baseColor = new THREE.Color(spec.color);
  const darkTone = baseColor.clone().multiplyScalar(0.72).getStyle();
  const midDarkTone = baseColor.clone().multiplyScalar(0.84).getStyle();
  const lightTone = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.14).getStyle();

  const cx = S * 0.5;

  const traceGarmentSilhouette = (c: CanvasRenderingContext2D) => {
    c.beginPath();
    if (!isHoodie) {
      // Tailored Egyptian Cotton Crewneck Tee (natural athletic chest/shoulders, gentle sleeve drape, curved cuffs, clean waist)
      c.moveTo(cx - 215, 312); // left neck outer
      c.bezierCurveTo(cx - 355, 342, cx - 495, 390, cx - 585, 452); // natural shoulder slope
      // Relaxed hanging short sleeve outer curve
      c.bezierCurveTo(cx - 725, 588, cx - 808, 742, cx - 842, 888);
      // Smooth curved sleeve cuff opening (never rigid diagonal box line)
      c.quadraticCurveTo(cx - 720, 956, cx - 580, 965);
      // Sleeve underside curving naturally into tailored armpit
      c.bezierCurveTo(cx - 538, 868, cx - 492, 775, cx - 462, 742);
      // Subtle contoured athletic torso side seam
      c.bezierCurveTo(cx - 454, 1020, cx - 442, 1380, cx - 455, 1732);
      // Clean tailored hem curve
      c.quadraticCurveTo(cx, 1766, cx + 455, 1732);
      // Right torso side seam
      c.bezierCurveTo(cx + 442, 1380, cx + 454, 1020, cx + 462, 742);
      // Right armpit to sleeve cuff
      c.bezierCurveTo(cx + 492, 775, cx + 538, 868, cx + 580, 965);
      c.quadraticCurveTo(cx + 720, 956, cx + 842, 888);
      c.bezierCurveTo(cx + 808, 742, cx + 725, 588, cx + 585, 452);
      c.bezierCurveTo(cx + 495, 390, cx + 355, 342, cx + 215, 312);
      if (face === 'front') {
        c.bezierCurveTo(cx + 150, 468, cx - 150, 468, cx - 215, 312);
      } else {
        c.quadraticCurveTo(cx, 366, cx - 215, 312);
      }
      c.closePath();
    } else {
      // Heavyweight Relaxed Hoodie Silhouette (long sleeves, ribbed cuffs, ribbed hem, draped hood)
      c.moveTo(cx - 220, 340);
      c.bezierCurveTo(cx - 355, 368, cx - 485, 420, cx - 560, 480);
      c.bezierCurveTo(cx - 725, 690, cx - 795, 1020, cx - 845, 1410);
      c.lineTo(cx - 625, 1445);
      c.bezierCurveTo(cx - 565, 1185, cx - 510, 920, cx - 465, 790);
      c.bezierCurveTo(cx - 460, 1080, cx - 465, 1420, cx - 462, 1745);
      c.quadraticCurveTo(cx, 1775, cx + 462, 1745);
      c.bezierCurveTo(cx + 465, 1420, cx + 460, 1080, cx + 465, 790);
      c.bezierCurveTo(cx + 510, 920, cx + 565, 1185, cx + 625, 1445);
      c.lineTo(cx + 845, 1410);
      c.bezierCurveTo(cx + 795, 1020, cx + 725, 690, cx + 560, 480);
      c.bezierCurveTo(cx + 485, 420, cx + 355, 368, cx + 220, 340);
      if (face === 'front') {
        c.bezierCurveTo(cx + 155, 465, cx - 155, 465, cx - 220, 340);
      } else {
        c.quadraticCurveTo(cx, 370, cx - 220, 340);
      }
      c.closePath();
    }
  };

  const diffuseMap = new THREE.CanvasTexture(dCanvas);
  diffuseMap.colorSpace = THREE.SRGBColorSpace;
  diffuseMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);

  const paintWithMockupImage = (mockupImg: HTMLImageElement | null) => {
    ctx.clearRect(0, 0, S, S);
    rCtx.fillStyle = 'rgb(218,218,218)';
    rCtx.fillRect(0, 0, S, S);

    const paintCrease = (x0: number, y0: number, cx1: number, cy1: number, x1: number, y1: number, w: number, darkAlpha: number) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(0,0,0,${darkAlpha})`;
      ctx.lineWidth = w;
      ctx.filter = 'blur(16px)';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx1, cy1, x1, y1);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255,255,255,${darkAlpha * 0.45})`;
      ctx.lineWidth = w * 0.55;
      ctx.beginPath();
      ctx.moveTo(x0 + 18, y0 - 8);
      ctx.quadraticCurveTo(cx1 + 18, cy1 - 8, x1 + 16, y1 - 8);
      ctx.stroke();
      ctx.restore();
    };

    if (mockupImg) {
      // Draw crisp photorealistic cleaned studio PNG aligned cleanly into the 2048px canvas
      const pad = isHoodie ? 80 : 48;
      const drawH = S - pad * 2;
      const aspect = mockupImg.naturalWidth / Math.max(1, mockupImg.naturalHeight);
      const drawW = drawH * aspect;
      const dx = (S - drawW) / 2;
      const dy = pad;
      ctx.drawImage(mockupImg, dx, dy, drawW, drawH);
    } else {
      // Tailored Bezier fallback before PNG loads (or custom non-palette hex colors)
      if (face === 'front') {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - 215, 315);
        ctx.quadraticCurveTo(cx, 282, cx + 215, 315);
        ctx.bezierCurveTo(cx + 160, 490, cx - 160, 490, cx - 215, 315);
        ctx.closePath();
        ctx.fillStyle = darkTone;
        ctx.fill();

        ctx.fillStyle = '#7A0F2E';
        ctx.beginPath();
        ctx.roundRect(cx - 54, 340, 108, 42, 6);
        ctx.fill();
        ctx.fillStyle = '#FAF7F2';
        ctx.font = '700 18px "Manrope", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MASNA3AK', cx, 367);
        ctx.restore();
      }

      if (isHoodie) {
        ctx.save();
        ctx.beginPath();
        if (face === 'front') {
          ctx.moveTo(cx - 235, 360);
          ctx.bezierCurveTo(cx - 295, 220, cx - 215, 95, cx, 92);
          ctx.bezierCurveTo(cx + 215, 95, cx + 295, 220, cx + 235, 360);
          ctx.bezierCurveTo(cx + 165, 485, cx - 165, 485, cx - 235, 360);
        } else {
          ctx.moveTo(cx - 265, 410);
          ctx.bezierCurveTo(cx - 300, 210, cx - 210, 95, cx, 92);
          ctx.bezierCurveTo(cx + 210, 95, cx + 300, 210, cx + 265, 410);
          ctx.bezierCurveTo(cx + 150, 560, cx - 150, 560, cx - 265, 410);
        }
        ctx.closePath();
        const hoodGrad = ctx.createRadialGradient(cx, 230, 30, cx, 260, 290);
        hoodGrad.addColorStop(0, lightTone);
        hoodGrad.addColorStop(0.55, spec.color);
        hoodGrad.addColorStop(1, darkTone);
        ctx.fillStyle = hoodGrad;
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      traceGarmentSilhouette(ctx);
      ctx.clip();

      ctx.fillStyle = spec.color;
      ctx.fillRect(0, 0, S, S);

      const wrapGrad = ctx.createLinearGradient(cx - 560, 0, cx + 560, 0);
      wrapGrad.addColorStop(0.0, 'rgba(0,0,0,0.22)');
      wrapGrad.addColorStop(0.18, 'rgba(0,0,0,0.06)');
      wrapGrad.addColorStop(0.42, 'rgba(255,255,255,0.08)');
      wrapGrad.addColorStop(0.58, 'rgba(255,255,255,0.05)');
      wrapGrad.addColorStop(0.84, 'rgba(0,0,0,0.08)');
      wrapGrad.addColorStop(1.0, 'rgba(0,0,0,0.24)');
      ctx.fillStyle = wrapGrad;
      ctx.fillRect(0, 0, S, S);

      paintCrease(cx - 450, 742, cx - 320, 960, cx - 220, 1280, 48, 0.14);
      paintCrease(cx + 450, 742, cx + 320, 960, cx + 220, 1280, 48, 0.14);

      if (!isHoodie) {
        ctx.strokeStyle = midDarkTone;
        ctx.lineWidth = 34;
        ctx.beginPath();
        ctx.moveTo(cx - 215, 312);
        if (face === 'front') {
          ctx.bezierCurveTo(cx - 150, 468, cx + 150, 468, cx + 215, 312);
        } else {
          ctx.quadraticCurveTo(cx, 366, cx + 215, 312);
        }
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      traceGarmentSilhouette(ctx);
      ctx.strokeStyle = 'rgba(45, 45, 45, 0.14)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }

    // Composite Custom Apparel Artwork (Text + Vector Graphic) cleanly aligned to chest/back print zone
    const showArtwork =
      (face === 'front' && spec.placement !== 'back') ||
      (face === 'back' && spec.placement === 'back');

    if (showArtwork) {
      const artCanvas = document.createElement('canvas');
      artCanvas.width = S;
      artCanvas.height = S;
      const aCtx = artCanvas.getContext('2d')!;

      let boxCx = cx;
      let boxCy = isHoodie ? 860 : 770;
      let scale = mockupImg ? 0.92 : 1.0;

      if (spec.placement === 'chest-left') {
        boxCx = cx + 185;
        boxCy = isHoodie ? 720 : 665;
        scale = 0.44;
      } else if (spec.placement === 'full-front') {
        boxCx = cx;
        boxCy = isHoodie ? 910 : 850;
        scale = 1.18;
      } else if (spec.placement === 'back') {
        boxCx = cx;
        boxCy = 740;
        scale = 1.08;
      }

      const primaryInk = spec.lines[0]?.color || '#FFFFFF';
      let cursorY = boxCy;

      if (spec.graphic !== 'none') {
        const gRadius = 112 * scale;
        const gCy = spec.lines.length > 0 ? boxCy - 88 * scale : boxCy;
        drawBuiltInGraphic(aCtx, spec.graphic, boxCx, gCy, gRadius, primaryInk);
        cursorY = gCy + gRadius + 64 * scale;
      } else if (spec.lines.length > 1) {
        cursorY = boxCy - (spec.lines.length - 1) * 44 * scale;
      }

      for (const line of spec.lines) {
        const px = Math.round(78 * line.size * scale);
        const isAr = /[\u0600-\u06FF]/.test(line.text);
        aCtx.save();
        aCtx.font = `800 ${px}px ${resolveFontStack(isAr ? 'arabic' : line.font)}`;
        aCtx.fillStyle = line.color;
        aCtx.textAlign = 'center';
        aCtx.textBaseline = 'middle';
        if (isAr) aCtx.direction = 'rtl';
        aCtx.fillText(line.text, boxCx, cursorY, 700 * scale);
        aCtx.restore();
        cursorY += px * 1.18;
      }

      ctx.save();
      ctx.globalAlpha = spec.print === 'DTG' || spec.print === 'Sublimation' ? 0.93 : 0.97;
      ctx.drawImage(artCanvas, 0, 0);
      ctx.restore();

      const inkRoughByte = spec.print === 'DTF' ? 98 : spec.print === 'Screen' ? 142 : 204;
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = S;
      maskCanvas.height = S;
      const mCtx = maskCanvas.getContext('2d')!;
      mCtx.drawImage(artCanvas, 0, 0);
      mCtx.globalCompositeOperation = 'source-in';
      mCtx.fillStyle = `rgb(${inkRoughByte}, ${inkRoughByte}, ${inkRoughByte})`;
      mCtx.fillRect(0, 0, S, S);
      rCtx.drawImage(maskCanvas, 0, 0);
    }

    diffuseMap.needsUpdate = true;
    roughnessMap.needsUpdate = true;
    onReady?.();
  };

  paintWithMockupImage(null);

  // Load matched photorealistic studio garment mockup asynchronously if available
  const colorId = matchStudioMockupColorId(spec.color);
  if (colorId && typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => paintWithMockupImage(img);
    img.src = `/mockups/apparel/${isHoodie ? 'hoodie' : 'tshirt'}-${face}-${colorId}.png`;
  }

  return { diffuseMap, roughnessMap, paintWithMockupImage };
}

/**
 * Builds a studio-shaded 2.5D curved cloth mesh with smooth 3D parallax & Front/Back views.
 * Eliminates jagged grid boundaries completely while preserving real cotton weave normal mapping
 * and print-method roughness highlights under studio lighting.
 */
export function buildApparelAssembly(
  spec: TshirtDesignSpec,
  clippingPlanes?: THREE.Plane[]
): BuiltModelResult {
  const group = new THREE.Group();
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];

  const isHoodie = spec.garment === 'hoodie';
  const weaveNormal = createCottonWeaveNormalMap(isHoodie);
  let frontMeshRef: THREE.Mesh | null = null;
  let backMeshRef: THREE.Mesh | null = null;
  const frontTex = renderStudioGarmentCanvas(spec, 'front', () => {
    frontMeshRef?.userData?.onStudioTextureSync?.();
  });
  const backTex = renderStudioGarmentCanvas(spec, 'back', () => {
    backMeshRef?.userData?.onStudioTextureSync?.();
  });
  disposables.push(
    weaveNormal,
    frontTex.diffuseMap,
    frontTex.roughnessMap,
    backTex.diffuseMap,
    backTex.roughnessMap
  );

  // Gently draped 3D cloth plane (48x48 subdivisions) so studio lights roll organically across torso & sleeves without awkward pillow warp
  const makeCurvedClothGeo = (zSign: 1 | -1) => {
    const geo = new THREE.PlaneGeometry(2.42, 2.42, 48, 48);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const nx = x / 1.21;
      const ny = y / 1.21;
      const dome = Math.max(0, 1 - nx * nx * 0.65 - ny * ny * 0.25);
      const wave = Math.sin(nx * 5.0) * 0.008 * Math.max(0, 0.5 - ny);
      pos.setZ(i, zSign * (0.01 + 0.065 * Math.pow(dome, 1.05) + wave));
    }
    if (zSign === -1) {
      geo.rotateY(Math.PI);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const frontGeo = makeCurvedClothGeo(1);
  const backGeo = makeCurvedClothGeo(-1);

  const frontMat = new THREE.MeshPhysicalMaterial({
    map: frontTex.diffuseMap,
    roughnessMap: frontTex.roughnessMap,
    normalMap: weaveNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.96,
    metalness: 0.01,
    sheen: 0.35,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(spec.color).lerp(new THREE.Color(0xffffff), 0.28),
    transparent: true,
    alphaTest: 0.08,
    side: THREE.FrontSide,
    envMapIntensity: 0.55,
    clippingPlanes,
  });

  const backMat = new THREE.MeshPhysicalMaterial({
    map: backTex.diffuseMap,
    roughnessMap: backTex.roughnessMap,
    normalMap: weaveNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.96,
    metalness: 0.01,
    sheen: 0.35,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(spec.color).lerp(new THREE.Color(0xffffff), 0.28),
    transparent: true,
    alphaTest: 0.08,
    side: THREE.FrontSide,
    envMapIntensity: 0.55,
    clippingPlanes,
  });

  disposables.push(frontGeo, backGeo, frontMat, backMat);

  const frontMesh = new THREE.Mesh(frontGeo, frontMat);
  frontMesh.userData.isApparelCloth = true;
  frontMesh.userData.apparelFace = 'front';
  frontMeshRef = frontMesh;
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.userData.isApparelCloth = true;
  backMesh.userData.apparelFace = 'back';
  backMeshRef = backMesh;

  group.add(frontMesh, backMesh);

  return {
    group,
    disposables,
    callouts: {
      primaryEn: `${isHoodie ? '340 GSM Fleece' : '220 GSM Combed Cotton'} · ${spec.print}`,
      primaryAr: `${isHoodie ? 'هودي فليس 340 GSM' : 'قطن مصري ممشط 220 GSM'} · ${spec.print}`,
      secondaryEn: `Print Zone: ${spec.placement} · 300 DPI`,
      secondaryAr: `منطقة الطباعة: ${PLACEMENT_LABELS_AR[spec.placement]} · 300 DPI`,
    },
    hotspots: [],
  };
}
