import React, { useEffect, useRef, useState } from 'react';
import {
  Shirt,
  Upload,
  RotateCcw,
  Trash2,
  AlignCenter,
  ArrowRight,
  Layers,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ImagePlus,
  Type,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  ApparelArtworkLayer,
  ApparelColorId,
  ApparelCustomizationPayload,
  ApparelGarmentSize,
  ApparelGarmentType,
  ApparelSide,
  ApparelSizeBreakdown,
  ApparelTextLayer,
  TshirtFontKey,
} from '../../types';
import {
  APPAREL_COLORS,
  APPAREL_PRODUCTS,
  APPAREL_SIZES,
  APPAREL_SIZE_SPECS,
  computeBreakdownTotal,
  computeLayerCmDimensions,
  computeWeightedSizeFactor,
  computeWeightedSizeSurchargeEgp,
  createDefaultSizeBreakdown,
  formatSizeBreakdownSummary,
  getApparelFontStyle,
  normalizeHexColor,
  prepareArtworkFileForUpload,
  recommendApparelPrintMethod,
  renderApparelCompositeThumbnail,
  resolveGarmentColorMeta,
} from './apparelCatalog';
import { ApparelSelectedItem, ApparelStage2D } from './ApparelStage2D';
import { platformApi } from '../../services/api';
import { computeLocalEstimateEgp } from '../../data/catalogConstants';

const ACCEPTED_MIME_OR_EXT = '.png,.jpg,.jpeg,.webp,.svg';

const TEXT_SWATCHES = ['#FAF7F2', '#1A1A1D', '#7A0F2E', '#E8DCC6', '#D97706', '#2563EB'];

const FONT_OPTIONS: { key: TshirtFontKey; labelEn: string; labelAr: string }[] = [
  { key: 'display', labelEn: 'Display', labelAr: 'عريض' },
  { key: 'sans', labelEn: 'Sans', labelAr: 'حديث' },
  { key: 'mono', labelEn: 'Mono', labelAr: 'تقني' },
  { key: 'slab', labelEn: 'Slab', labelAr: 'كلاسيكي' },
  { key: 'arabic', labelEn: 'Cairo AR', labelAr: 'القاهرة عربي' },
];

function isValidArtworkExtension(fileName: string): boolean {
  const ext = `.${fileName.split('.').pop()?.toLowerCase() || ''}`;
  return ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext);
}

/** Optional user-triggered sample crest/mark designed for high contrast on BOTH light and dark garments. */
function createSampleCrestDataUrl(): Promise<{ dataUrl: string; width: number; height: number; file: File }> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 1200, 1200);

    // Warm Sand outer badge disc with crisp Burgundy core so it pops on Black, Navy, Burgundy & White
    ctx.fillStyle = '#FAF7F2';
    ctx.beginPath();
    ctx.arc(600, 540, 390, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#E8DCC6';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.arc(600, 540, 360, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#7A0F2E';
    ctx.beginPath();
    ctx.arc(600, 540, 295, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#E8DCC6';
    ctx.beginPath();
    ctx.moveTo(600, 320);
    ctx.lineTo(735, 540);
    ctx.lineTo(600, 760);
    ctx.lineTo(465, 540);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#7A0F2E';
    ctx.beginPath();
    ctx.arc(600, 540, 58, 0, Math.PI * 2);
    ctx.fill();

    // Pill banner at base for sharp legibility on any fabric color
    ctx.fillStyle = '#FAF7F2';
    ctx.beginPath();
    ctx.roundRect(240, 965, 720, 140, 70);
    ctx.fill();
    ctx.strokeStyle = '#7A0F2E';
    ctx.lineWidth = 14;
    ctx.stroke();

    ctx.fillStyle = '#7A0F2E';
    ctx.font = '800 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MASNA3AK', 600, 1063);

    const dataUrl = canvas.toDataURL('image/png');
    canvas.toBlob((blob) => {
      resolve({
        dataUrl,
        width: 1200,
        height: 1200,
        file: new File([blob!], 'Masna3k_Emblem_Sample.png', { type: 'image/png' }),
      });
    }, 'image/png');
  });
}

export const ApparelCustomizationStudio: React.FC = () => {
  const {
    activeApparelDraft,
    setActiveApparelDraft,
    addNewProject,
    isAuthenticated,
    requireAuthForAction,
    openUploadWithPrefill,
    addNotification,
    t,
    language,
  } = useApp();

  // Default state: plain white T-shirt, completely blank (zero pre-baked artwork/text)
  const [garment, setGarment] = useState<ApparelGarmentType>(
    activeApparelDraft?.garment || 'tshirt'
  );
  const [colorId, setColorId] = useState<ApparelColorId>(
    activeApparelDraft?.colorId || 'white'
  );
  const [customColorHex, setCustomColorHex] = useState<string>(() =>
    activeApparelDraft?.colorId === 'custom' && activeApparelDraft.colorHex
      ? normalizeHexColor(activeApparelDraft.colorHex)
      : '#2E6F5E'
  );
  const resolveInitialDraftSide = (draft: ApparelCustomizationPayload | null): ApparelSide => {
    if (!draft) return 'front';
    const hasFront = Boolean(draft.frontLayer || (draft.frontTextLayers && draft.frontTextLayers.length > 0));
    const hasBack = Boolean(draft.backLayer || (draft.backTextLayers && draft.backTextLayers.length > 0));
    return !hasFront && hasBack ? 'back' : 'front';
  };

  const resolveInitialSelected = (
    draft: ApparelCustomizationPayload | null,
    targetSide: ApparelSide
  ): ApparelSelectedItem => {
    if (!draft) return null;
    const textList = targetSide === 'back' ? draft.backTextLayers : draft.frontTextLayers;
    if (textList && textList.length > 0) {
      return { kind: 'text', id: textList[0].id };
    }
    const art = targetSide === 'back' ? draft.backLayer : draft.frontLayer;
    if (art) {
      return { kind: 'image', id: art.id };
    }
    return null;
  };

  const initialSide = resolveInitialDraftSide(activeApparelDraft);
  const [side, setSide] = useState<ApparelSide>(initialSide);
  const [frontLayer, setFrontLayer] = useState<ApparelArtworkLayer | null>(
    activeApparelDraft?.frontLayer || null
  );
  const [backLayer, setBackLayer] = useState<ApparelArtworkLayer | null>(
    activeApparelDraft?.backLayer || null
  );
  const [frontTextLayers, setFrontTextLayers] = useState<ApparelTextLayer[]>(
    activeApparelDraft?.frontTextLayers || []
  );
  const [backTextLayers, setBackTextLayers] = useState<ApparelTextLayer[]>(
    activeApparelDraft?.backTextLayers || []
  );
  const [selectedItem, setSelectedItem] = useState<ApparelSelectedItem>(() =>
    resolveInitialSelected(activeApparelDraft, initialSide)
  );
  const [selectedSize, setSelectedSize] = useState<ApparelGarmentSize>(
    activeApparelDraft?.selectedSize || 'M'
  );
  const [quantity, setQuantity] = useState<number>(25);
  const [sizeBreakdown, setSizeBreakdown] = useState<ApparelSizeBreakdown>(
    () => activeApparelDraft?.sizeBreakdown || createDefaultSizeBreakdown(25, activeApparelDraft?.selectedSize || 'M')
  );
  const [projectTitle, setProjectTitle] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const frontFileRef = useRef<File | null>(null);
  const backFileRef = useRef<File | null>(null);

  useEffect(() => {
    if (!activeApparelDraft) return;
    setGarment(activeApparelDraft.garment);
    setColorId(activeApparelDraft.colorId);
    if (activeApparelDraft.colorId === 'custom' && activeApparelDraft.colorHex) {
      setCustomColorHex(normalizeHexColor(activeApparelDraft.colorHex));
    }
    const nextSide = resolveInitialDraftSide(activeApparelDraft);
    setSide(nextSide);
    setFrontLayer(activeApparelDraft.frontLayer);
    setBackLayer(activeApparelDraft.backLayer);
    setFrontTextLayers(activeApparelDraft.frontTextLayers || []);
    setBackTextLayers(activeApparelDraft.backTextLayers || []);
    setSelectedItem(resolveInitialSelected(activeApparelDraft, nextSide));
    if (activeApparelDraft.selectedSize) {
      setSelectedSize(activeApparelDraft.selectedSize);
    }
    if (activeApparelDraft.sizeBreakdown) {
      const bTotal = computeBreakdownTotal(activeApparelDraft.sizeBreakdown);
      setSizeBreakdown(activeApparelDraft.sizeBreakdown);
      if (bTotal > 0) setQuantity(bTotal);
    }
  }, [activeApparelDraft]);

  const productSpec = APPAREL_PRODUCTS[garment];
  const colorMeta = resolveGarmentColorMeta(colorId, customColorHex);
  const sizeSpec = APPAREL_SIZE_SPECS[selectedSize] || APPAREL_SIZE_SPECS.M;
  const breakdownTotal = computeBreakdownTotal(sizeBreakdown);
  const isBreakdownMismatch = breakdownTotal !== quantity;
  const sizeFactor = computeWeightedSizeFactor(sizeBreakdown, selectedSize);
  const sizeSurchargeEgp = computeWeightedSizeSurchargeEgp(sizeBreakdown, selectedSize);
  const sizeLabelSummary = formatSizeBreakdownSummary(sizeBreakdown);

  const activeLayer = side === 'front' ? frontLayer : backLayer;
  const activeTextLayers = side === 'front' ? frontTextLayers : backTextLayers;
  const activeZone = productSpec.zones[side];
  const scaledZoneMaxW = Number((activeZone.maxWidthCm * sizeSpec.printScaleFactor).toFixed(1));
  const scaledZoneMaxH = Number((activeZone.maxHeightCm * sizeSpec.printScaleFactor).toFixed(1));

  const selectedTextLayer =
    selectedItem?.kind === 'text'
      ? activeTextLayers.find((item) => item.id === selectedItem.id) || null
      : activeTextLayers[activeTextLayers.length - 1] || null;

  const isVectorOrAlpha = Boolean(
    activeLayer &&
      (activeLayer.mimeType.includes('png') ||
        activeLayer.mimeType.includes('svg') ||
        activeLayer.mimeType.includes('webp'))
  );
  const hasAnyGraphicOrText = Boolean(
    frontLayer || backLayer || frontTextLayers.length > 0 || backTextLayers.length > 0
  );
  const recommendedMethod = recommendApparelPrintMethod(
    colorId,
    hasAnyGraphicOrText,
    quantity,
    isVectorOrAlpha || activeTextLayers.length > 0,
    garment,
    customColorHex
  );

  const frontCm = computeLayerCmDimensions(frontLayer, productSpec.zones.front, sizeSpec.printScaleFactor);
  const backCm = computeLayerCmDimensions(backLayer, productSpec.zones.back, sizeSpec.printScaleFactor);
  const activeCm = side === 'front' ? frontCm : backCm;

  const fabricSpecString = `${productSpec.fabricEn} (${productSpec.gsm} GSM)`;
  const indicativeEstimate = computeLocalEstimateEgp({
    category: 'tshirt-printing',
    material: fabricSpecString,
    quantity,
    sizeFactor,
    sizeSurchargeEgp,
  });

  const handleBatchQuantityChange = (nextQtyRaw: number) => {
    const nextQty = Math.max(1, Math.min(5000, Math.round(nextQtyRaw) || 1));
    const activeSizesCount = APPAREL_SIZES.filter((sz) => sizeBreakdown[sz] > 0).length;
    // Smoothly auto-sync breakdown when breakdown was previously synced to a single size
    if (breakdownTotal === quantity && activeSizesCount <= 1) {
      const activeSz = APPAREL_SIZES.find((sz) => sizeBreakdown[sz] > 0) || selectedSize;
      setSizeBreakdown(createDefaultSizeBreakdown(nextQty, activeSz));
    }
    setQuantity(nextQty);
  };

  const handleSelectGarmentSize = (sz: ApparelGarmentSize) => {
    setSelectedSize(sz);
    const activeSizesCount = APPAREL_SIZES.filter((k) => sizeBreakdown[k] > 0).length;
    if (activeSizesCount <= 1 && breakdownTotal === quantity) {
      setSizeBreakdown(createDefaultSizeBreakdown(quantity, sz));
    }
  };

  const handleUpdateSizeCount = (sz: ApparelGarmentSize, count: number) => {
    const clean = Math.max(0, Math.min(5000, Math.round(count) || 0));
    setUploadError(null);
    setSizeBreakdown((prev) => ({ ...prev, [sz]: clean }));
  };

  const handleEqualSplitSizes = () => {
    setUploadError(null);
    if (quantity <= 1) {
      setSizeBreakdown(createDefaultSizeBreakdown(1, selectedSize));
      return;
    }
    const presetSizes: ApparelGarmentSize[] =
      quantity < 3 ? [selectedSize, selectedSize === 'M' ? 'L' : 'M'] : ['M', 'L', 'XL'];
    const base = Math.floor(quantity / presetSizes.length);
    let rem = quantity % presetSizes.length;
    const next: ApparelSizeBreakdown = { XS: 0, S: 0, M: 0, L: 0, XL: 0, XXL: 0 };
    for (const sz of presetSizes) {
      next[sz] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    }
    setSizeBreakdown(next);
  };

  const handleSyncTotalToBreakdown = () => {
    setUploadError(null);
    if (breakdownTotal > 0) {
      setQuantity(breakdownTotal);
    }
  };

  const setActiveSideLayer = (next: ApparelArtworkLayer | null, rawFile?: File | null) => {
    if (side === 'front') {
      setFrontLayer(next);
      if (rawFile !== undefined) frontFileRef.current = rawFile;
    } else {
      setBackLayer(next);
      if (rawFile !== undefined) backFileRef.current = rawFile;
    }
    if (next) {
      setSelectedItem({ kind: 'image', id: next.id });
    }
  };

  const updateActiveLayer = (patch: Partial<ApparelArtworkLayer>) => {
    if (!activeLayer) return;
    setActiveSideLayer({ ...activeLayer, ...patch });
  };

  const addTextLayer = () => {
    const newLayer: ApparelTextLayer = {
      id: `txt-${side}-${Date.now()}`,
      text: language === 'ar' ? 'مصنعك' : 'MASNA3AK',
      font: language === 'ar' ? 'arabic' : 'display',
      color: colorMeta.isDark ? '#FAF7F2' : '#1A1A1D',
      size: 1.0,
      bold: true,
      outline: false,
      x: 0.5,
      y: activeLayer ? 0.72 : 0.42,
      scale: 1.0,
      rotationDeg: 0,
    };
    if (side === 'front') {
      setFrontTextLayers((prev) => [...prev, newLayer]);
    } else {
      setBackTextLayers((prev) => [...prev, newLayer]);
    }
    setSelectedItem({ kind: 'text', id: newLayer.id });
    if (!projectTitle.trim()) {
      setProjectTitle(
        garment === 'hoodie' ? 'Custom Typography Hoodie' : 'Custom Typography T-Shirt'
      );
    }
  };

  const updateTextLayer = (id: string, patch: Partial<ApparelTextLayer>) => {
    const applyPatch = (list: ApparelTextLayer[]) =>
      list.map((item) => (item.id === id ? { ...item, ...patch } : item));
    if (side === 'front') {
      setFrontTextLayers(applyPatch);
    } else {
      setBackTextLayers(applyPatch);
    }
  };

  const removeTextLayer = (id: string) => {
    if (side === 'front') {
      setFrontTextLayers((prev) => prev.filter((item) => item.id !== id));
    } else {
      setBackTextLayers((prev) => prev.filter((item) => item.id !== id));
    }
    setSelectedItem(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);

    if (!isValidArtworkExtension(file.name)) {
      setUploadError(
        t(
          'Unsupported format. Please upload PNG, JPG, JPEG, WebP, or SVG artwork.',
          'صيغة غير مدعومة. يُرجى رفع صورة PNG أو JPG أو WebP أو SVG.'
        )
      );
      return;
    }

    if (file.size > 40 * 1024 * 1024) {
      setUploadError(
        t(
          'Artwork file exceeds 40 MB limit.',
          'حجم ملف التصميم يتجاوز الحد المسموح (٤٠ ميجابايت).'
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const probe = new Image();
      probe.onload = () => {
        const layer: ApparelArtworkLayer = {
          id: `${side}-${Date.now()}`,
          fileName: file.name,
          mimeType: file.type || 'image/png',
          dataUrl,
          naturalWidth: probe.naturalWidth || 1200,
          naturalHeight: probe.naturalHeight || 1200,
          x: 0.5,
          y: side === 'front' ? 0.38 : 0.36,
          scale: 0.62,
          rotationDeg: 0,
        };
        setActiveSideLayer(layer, file);
        if (!projectTitle.trim()) {
          const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
          setProjectTitle(
            `${garment === 'hoodie' ? 'Custom Hoodie' : 'Custom T-Shirt'} — ${cleanName}`
          );
        }
      };
      probe.onerror = () => {
        setUploadError(
          t('Could not decode image file. Try PNG or SVG.', 'تعذّر قراءة ملف الصورة. جرّب PNG أو SVG.')
        );
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleLoadSampleArtwork = async () => {
    setUploadError(null);
    const sample = await createSampleCrestDataUrl();
    const layer: ApparelArtworkLayer = {
      id: `${side}-${Date.now()}`,
      fileName: sample.file.name,
      mimeType: 'image/png',
      dataUrl: sample.dataUrl,
      naturalWidth: sample.width,
      naturalHeight: sample.height,
      x: 0.5,
      y: side === 'front' ? 0.38 : 0.36,
      scale: 0.58,
      rotationDeg: 0,
    };
    setActiveSideLayer(layer, sample.file);
    if (!projectTitle.trim()) {
      setProjectTitle(
        garment === 'hoodie' ? 'Masna3k Studio Fleece Hoodie' : 'Masna3k Studio Cotton Tee'
      );
    }
  };

  const handleContinueToManufacturing = async () => {
    setUploadError(null);

    if (isBreakdownMismatch) {
      setUploadError(
        t(
          `Size breakdown total (${breakdownTotal} pcs) must equal Batch Quantity (${quantity} pcs). Click "Equal Split" or "Match Total" to sync.`,
          `مجموع توزيع المقاسات (${breakdownTotal} قطعة) يجب أن يساوي الكمية المطلوبة (${quantity} قطعة). اضغط "توزيع متساوي" أو "ضبط الإجمالي".`
        )
      );
      return;
    }

    const baseDraftPayload: ApparelCustomizationPayload = {
      garment,
      colorId,
      colorNameEn: colorMeta.nameEn,
      colorNameAr: colorMeta.nameAr,
      colorHex: colorMeta.hex,
      fabricNameEn: productSpec.fabricEn,
      fabricNameAr: productSpec.fabricAr,
      gsm: productSpec.gsm,
      recommendedPrintMethod: recommendedMethod,
      frontLayer,
      backLayer,
      frontTextLayers,
      backTextLayers,
      hasArtwork: Boolean(frontLayer || backLayer),
      hasTextLayers: frontTextLayers.length > 0 || backTextLayers.length > 0,
      selectedSize,
      sizeBreakdown,
      sizeLabelSummary,
      sizeFactor,
      sizeSurchargeEgp,
      frontPrintWidthCm: frontCm.widthCm,
      frontPrintHeightCm: frontCm.heightCm,
      backPrintWidthCm: backCm.widthCm,
      backPrintHeightCm: backCm.heightCm,
    };

    if (!isAuthenticated) {
      setActiveApparelDraft(baseDraftPayload);
      requireAuthForAction('upload', { view: 'apparel-studio' });
      return;
    }

    setIsSubmitting(true);

    try {
      // Render lightweight compressed WebP composites (<120 KB) for Front & Back (artwork + custom text)
      const frontCompositeThumb = await renderApparelCompositeThumbnail(
        garment,
        'front',
        colorId,
        frontLayer,
        720,
        frontTextLayers,
        customColorHex
      );
      const backCompositeThumb =
        backLayer || backTextLayers.length > 0
          ? await renderApparelCompositeThumbnail(
              garment,
              'back',
              colorId,
              backLayer,
              720,
              backTextLayers,
              customColorHex
            )
          : undefined;

      // Strip redundant full raw base64 artwork inside JSON metadata if huge; main artwork uploads as real File
      const stripHeavyDataUrl = (l: ApparelArtworkLayer | null): ApparelArtworkLayer | null =>
        l
          ? {
              ...l,
              dataUrl: l.dataUrl.length > 350_000 ? '' : l.dataUrl,
            }
          : null;

      const payload: ApparelCustomizationPayload = {
        ...baseDraftPayload,
        frontCompositeThumb,
        backCompositeThumb,
      };

      const persistedPayload: ApparelCustomizationPayload = {
        ...payload,
        frontLayer: stripHeavyDataUrl(frontLayer),
        backLayer: stripHeavyDataUrl(backLayer),
      };

      const primaryLayer = frontLayer || (frontTextLayers.length === 0 ? backLayer : null);
      const primaryRawFile = primaryLayer === frontLayer ? frontFileRef.current : backFileRef.current;
      const primaryTextLayers =
        frontLayer || frontTextLayers.length > 0 ? frontTextLayers : backTextLayers;
      const primaryZone =
        frontLayer || frontTextLayers.length > 0
          ? productSpec.zones.front
          : productSpec.zones.back;
      const uploadFile = await prepareArtworkFileForUpload(
        primaryLayer,
        primaryRawFile,
        primaryTextLayers,
        primaryZone,
        colorMeta.isDark
      );

      const titleFinal =
        projectTitle.trim() ||
        `${productSpec.nameEn} (${colorMeta.nameEn})`;

      const hasFrontContent = Boolean(frontLayer || frontTextLayers.length > 0);
      const hasBackContent = Boolean(backLayer || backTextLayers.length > 0);
      const placementSummary = [
        frontLayer
          ? `Front (${frontCm.widthCm}×${frontCm.heightCm} cm)`
          : hasFrontContent
          ? 'Front Typography'
          : null,
        backLayer
          ? `Back (${backCm.widthCm}×${backCm.heightCm} cm)`
          : hasBackContent
          ? 'Back Typography'
          : null,
      ]
        .filter(Boolean)
        .join(' + ') || 'Blank Garment Order';

      const primaryPrintWidthCm = primaryLayer
        ? frontLayer
          ? frontCm.widthCm
          : backCm.widthCm
        : Math.round(22 * sizeSpec.printScaleFactor);

      const mergedInstructions = [
        notes.trim(),
        sizeLabelSummary ? `Sizes: ${sizeLabelSummary}` : `Size: ${selectedSize}`,
      ]
        .filter(Boolean)
        .join(' • ');

      const fd = new FormData();
      fd.append('file', uploadFile);
      fd.append('category', 'tshirt-printing');
      fd.append('title', titleFinal);
      fd.append(
        'description',
        notes.trim() ||
          `${productSpec.nameEn} in ${colorMeta.nameEn} • ${productSpec.gsm} GSM • ${sizeLabelSummary || selectedSize} • ${placementSummary} • ${recommendedMethod}`
      );
      fd.append('quantity', String(Math.max(1, quantity)));
      fd.append('material', fabricSpecString);
      fd.append('color', colorMeta.nameEn);
      fd.append('instructions', mergedInstructions);
      fd.append(
        'categorySpecs',
        JSON.stringify({
          customApparel: persistedPayload,
          size: selectedSize,
          sizeBreakdown,
          sizeFactor,
          sizeSurchargeEgp,
          apparelMeta: {
            garment,
            colorId,
            size: selectedSize,
            sizeBreakdown,
            hasArtwork: Boolean(primaryLayer),
            hasTextLayers: frontTextLayers.length > 0 || backTextLayers.length > 0,
            originalWidthPx: primaryLayer?.naturalWidth || 0,
            originalHeightPx: primaryLayer?.naturalHeight || 0,
            originalFormat: primaryLayer?.mimeType || (primaryTextLayers.length > 0 ? 'image/png' : 'blank'),
            hasTransparency: Boolean(
              primaryTextLayers.length > 0 ||
                (primaryLayer &&
                  (primaryLayer.mimeType.includes('png') ||
                    primaryLayer.mimeType.includes('svg') ||
                    primaryLayer.mimeType.includes('webp')))
            ),
            printWidthCm: primaryPrintWidthCm,
          },
          previewThumbnail: frontCompositeThumb,
          printSize: placementSummary,
          numberOfColors: 4,
        })
      );

      const res = await platformApi.uploadProjectWithProgress(fd, () => {});
      setActiveApparelDraft(payload);

      // Hydrate full interactive front/back artwork URLs into live client session project
      addNewProject({
        ...res.project,
        customApparel: payload,
        previewThumbnail: frontCompositeThumb,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : t('Failed to submit apparel design.', 'تعذر إرسال تصميم الملابس.');
      setUploadError(msg);
      addNotification({
        type: 'warning',
        title: t('Upload Notice', 'تنبيه الرفع'),
        message: msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-8 pb-28 space-y-6">
      {/* Top Studio Header Bar */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-burgundy text-white flex items-center justify-center shrink-0">
            <Shirt className="w-5 h-5 text-sand" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-heading font-extrabold text-charcoal">
                {t('Apparel Customization Studio', 'استوديو تصميم وتخصيص الملابس')}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-burgundy-container text-burgundy text-[10px] font-mono font-bold">
                {t('2D Print Studio', 'استوديو الطباعة ثنائي الأبعاد')}
              </span>
            </div>
            <p className="text-xs text-charcoal-muted mt-0.5">
              {t(
                'Start from a blank Egyptian cotton garment, upload your Front/Back graphics, blend & position live, then continue straight to AI print inspection & EGP quotes.',
                'ابدأ بملابس قطنية مصرية سادة، ارفع تصميم الأمام والخلف، حرّكه بدقة على القماش، ثم انتقل مباشرة لفحص الطباعة وعروض الأسعار.'
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openUploadWithPrefill({ category: '3d-printing' })}
          className="px-3.5 py-2 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-xs font-heading font-bold text-charcoal self-start lg:self-auto transition-colors"
        >
          {t('Switch to 3D / CNC CAD Upload', 'التبديل لرفع ملفات 3D أو CNC')}
        </button>
      </div>

      {/* Main 12-Col Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Sticky Interactive 2D Studio Stage */}
        <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-24 self-start">
          <ApparelStage2D
            garment={garment}
            colorId={colorId}
            customColorHex={customColorHex}
            selectedSize={selectedSize}
            side={side}
            onChangeSide={setSide}
            frontLayer={frontLayer}
            backLayer={backLayer}
            frontTextLayers={frontTextLayers}
            backTextLayers={backTextLayers}
            selectedItem={selectedItem}
            onSelectItem={setSelectedItem}
            onUpdateLayer={updateActiveLayer}
            onUpdateTextLayer={updateTextLayer}
            onTriggerUpload={() => fileInputRef.current?.click()}
          />

          {/* Quick Side Layer Bar (Upload / Add Text / Replace / Center / Remove) */}
          <div className="p-3.5 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-wrap items-center justify-between gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_MIME_OR_EXT}
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl bg-burgundy text-white hover:bg-burgundy-hover text-xs font-heading font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Upload className="w-3.5 h-3.5 text-sand" />
                <span>
                  {activeLayer
                    ? side === 'front'
                      ? t('Replace Front Artwork', 'تغيير تصميم الأمام')
                      : t('Replace Back Artwork', 'تغيير تصميم الخلف')
                    : side === 'front'
                    ? t('Upload Front Artwork', 'رفع تصميم للأمام')
                    : t('Upload Back Artwork', 'رفع تصميم للخلف')}
                </span>
              </button>

              <button
                type="button"
                onClick={addTextLayer}
                className="px-3 py-2 rounded-xl border border-burgundy/40 bg-burgundy-container/40 hover:bg-burgundy-container text-xs font-heading font-bold text-burgundy inline-flex items-center gap-1.5 transition-colors"
              >
                <Type className="w-3.5 h-3.5" />
                <span>{t('Add Text', 'إضافة نص')}</span>
              </button>

              {!activeLayer && (
                <button
                  type="button"
                  onClick={handleLoadSampleArtwork}
                  className="px-3 py-2 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-xs font-heading font-semibold text-charcoal inline-flex items-center gap-1.5 transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-burgundy" />
                  <span>{t('Load Sample Emblem', 'تجربة شعار جاهز')}</span>
                </button>
              )}
            </div>

            {activeLayer && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateActiveLayer({
                      x: 0.5,
                      y: side === 'front' ? 0.38 : 0.36,
                      rotationDeg: 0,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-canvas hover:bg-white text-[11px] font-heading font-semibold text-charcoal inline-flex items-center gap-1"
                >
                  <AlignCenter className="w-3.5 h-3.5 text-burgundy" />
                  <span>{t('Center & Reset', 'توسيط')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSideLayer(null, null)}
                  className="px-2.5 py-1.5 rounded-lg border border-mfg-error/25 bg-mfg-error-bg text-[11px] font-heading font-bold text-mfg-error inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('Remove', 'حذف')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: Garment Selection, Colors, Transform Sliders, Product Info & CTA */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Garment & Color Controls */}
          <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-5">
            {/* Garment Selector */}
            <div className="space-y-2">
              <label className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider block">
                {t('1. Select Product', '١. اختر المنتج')}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['tshirt', 'hoodie'] as ApparelGarmentType[]).map((gKey) => {
                  const g = APPAREL_PRODUCTS[gKey];
                  const active = garment === gKey;
                  return (
                    <button
                      key={gKey}
                      type="button"
                      onClick={() => setGarment(gKey)}
                      className={`p-3 rounded-xl border text-left rtl:text-right transition-colors ${
                        active
                          ? 'border-burgundy bg-burgundy-container/60 ring-1 ring-burgundy'
                          : 'border-outline-variant bg-canvas hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-heading font-bold text-xs text-charcoal">
                          {t(g.nameEn, g.nameAr)}
                        </span>
                        {active && <CheckCircle2 className="w-4 h-4 text-burgundy shrink-0" />}
                      </div>
                      <span className="block font-mono text-[10px] text-charcoal-muted mt-1">
                        {g.gsm} GSM • {t('From', 'يبدأ من')} <bdi dir="ltr">{g.startingPriceEgp}</bdi> {t('EGP', 'ج.م')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6 Preset Garment Colors + Custom Color Picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
                  {t('2. Garment Color', '٢. لون القطعة')}
                </label>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-burgundy">
                    {colorId === 'custom'
                      ? t('Custom Color', 'لون مخصص')
                      : t(colorMeta.nameEn, colorMeta.nameAr)}
                  </span>
                  {colorId === 'custom' && (
                    <span
                      dir="ltr"
                      className="px-1.5 py-0.5 rounded-md bg-canvas border border-outline-variant font-mono text-[10px] font-bold text-charcoal"
                    >
                      {customColorHex}
                    </span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {APPAREL_COLORS.map((c) => {
                  const selected = colorId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColorId(c.id)}
                      aria-label={t(c.nameEn, c.nameAr)}
                      title={t(c.nameEn, c.nameAr)}
                      className={`group flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-colors ${
                        selected
                          ? 'border-burgundy bg-burgundy-container/40'
                          : 'border-transparent hover:border-outline-variant'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full border shadow-subtle transition-transform ${
                          selected ? 'scale-105 ring-2 ring-burgundy ring-offset-2' : 'group-hover:scale-105'
                        } ${c.id === 'white' ? 'border-outline' : 'border-black/15'}`}
                        style={{ backgroundColor: c.hex }}
                      />
                      <span className="text-[10px] font-medium text-charcoal-muted truncate w-full text-center">
                        {t(c.nameEn.split(' ')[0], c.nameAr)}
                      </span>
                    </button>
                  );
                })}
                {/* Custom Color Picker Swatch (same UX as text color picker) */}
                <label
                  title={t('Custom Color', 'لون مخصص')}
                  className={`group cursor-pointer flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-colors ${
                    colorId === 'custom'
                      ? 'border-burgundy bg-burgundy-container/40'
                      : 'border-transparent hover:border-outline-variant'
                  }`}
                >
                  <input
                    type="color"
                    value={customColorHex}
                    onChange={(e) => {
                      setCustomColorHex(normalizeHexColor(e.target.value));
                      setColorId('custom');
                    }}
                    aria-label={t('Custom Color', 'لون مخصص')}
                    className="sr-only"
                  />
                  <span
                    className={`w-8 h-8 rounded-full border border-black/20 shadow-subtle transition-transform flex items-center justify-center ${
                      colorId === 'custom'
                        ? 'scale-105 ring-2 ring-burgundy ring-offset-2'
                        : 'group-hover:scale-105'
                    }`}
                    style={
                      colorId === 'custom'
                        ? { backgroundColor: customColorHex }
                        : {
                            background:
                              'conic-gradient(from 0deg, #E11D48, #F59E0B, #10B981, #3B82F6, #8B5CF6, #E11D48)',
                          }
                    }
                  >
                    {colorId !== 'custom' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-white shadow-sm" />
                    )}
                  </span>
                  <span className="text-[10px] font-medium text-charcoal-muted truncate w-full text-center">
                    {t('Custom', 'مخصص')}
                  </span>
                </label>
              </div>
            </div>

            {/* Precision Scale & Rotation Controls (when artwork is active on current side) */}
            {activeLayer && (
              <div className="pt-3 border-t border-outline-variant space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
                    {side === 'front'
                      ? t('3. Front Artwork Placement', '٣. ضبط تصميم الأمام')
                      : t('3. Back Artwork Placement', '٣. ضبط تصميم الخلف')}
                  </span>
                  <span className="font-mono text-[11px] text-burgundy font-bold truncate max-w-[160px]">
                    {activeLayer.fileName}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-charcoal-muted">{t('Size / Print Width', 'الحجم / عرض الطباعة')}</span>
                    <span className="font-mono font-bold text-charcoal">
                      <bdi dir="ltr">
                        {activeCm.widthCm} × {activeCm.heightCm}
                      </bdi>{' '}
                      {t('cm', 'سم')} (<bdi dir="ltr">{Math.round(activeLayer.scale * 100)}%</bdi>)
                    </span>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={98}
                    value={Math.round(activeLayer.scale * 100)}
                    onChange={(e) =>
                      updateActiveLayer({ scale: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-burgundy"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-charcoal-muted">{t('Rotation Angle', 'زاوية الدوران')}</span>
                    <span className="flex items-center gap-2 font-mono font-bold text-charcoal">
                      <span dir="ltr">{activeLayer.rotationDeg}°</span>
                      {activeLayer.rotationDeg !== 0 && (
                        <button
                          type="button"
                          onClick={() => updateActiveLayer({ rotationDeg: 0 })}
                          className="text-[10px] text-burgundy hover:underline inline-flex items-center gap-0.5"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          {t('Reset', 'تصفير')}
                        </button>
                      )}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={activeLayer.rotationDeg}
                    onChange={(e) =>
                      updateActiveLayer({ rotationDeg: Number(e.target.value) })
                    }
                    className="w-full accent-burgundy"
                  />
                </div>
              </div>
            )}

            {/* Custom EN / AR Text Design Tool */}
            {activeTextLayers.length > 0 && selectedTextLayer && (
              <div className="pt-3 border-t border-outline-variant space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-burgundy" />
                    <span>
                      {side === 'front'
                        ? t('Custom Front Text', 'نص مخصص للأمام')
                        : t('Custom Back Text', 'نص مخصص للخلف')}
                    </span>
                  </span>
                  <div className="flex items-center gap-1">
                    {activeTextLayers.map((tl, idx) => (
                      <button
                        key={tl.id}
                        type="button"
                        onClick={() => setSelectedItem({ kind: 'text', id: tl.id })}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                          selectedTextLayer.id === tl.id
                            ? 'bg-burgundy text-white border-burgundy'
                            : 'bg-canvas text-charcoal-muted border-outline-variant'
                        }`}
                      >
                        T{idx + 1}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => removeTextLayer(selectedTextLayer.id)}
                      className="p-1 rounded-md text-mfg-error hover:bg-mfg-error-bg"
                      title={t('Delete text layer', 'حذف النص')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  dir="auto"
                  value={selectedTextLayer.text}
                  onChange={(e) =>
                    updateTextLayer(selectedTextLayer.id, { text: e.target.value })
                  }
                  placeholder={t('Enter English or Arabic text...', 'اكتب نصاً بالإنجليزية أو العربية...')}
                  className="w-full px-3 py-2.5 leading-relaxed rounded-xl bg-canvas border border-outline-variant text-sm font-semibold text-charcoal focus:outline-none focus:border-burgundy"
                />

                {/* Font Selection */}
                <div className="grid grid-cols-5 gap-1">
                  {FONT_OPTIONS.map((fOpt) => {
                    const fStyle = getApparelFontStyle(fOpt.key, false);
                    return (
                      <button
                        key={fOpt.key}
                        type="button"
                        onClick={() =>
                          updateTextLayer(selectedTextLayer.id, { font: fOpt.key })
                        }
                        style={{
                          fontFamily: fStyle.fontFamily,
                          fontWeight: fStyle.fontWeight,
                        }}
                        className={`py-1.5 px-1 rounded-lg border text-[11px] transition-colors ${
                          selectedTextLayer.font === fOpt.key
                            ? 'bg-burgundy text-white border-burgundy'
                            : 'bg-canvas border-outline-variant text-charcoal-muted hover:text-charcoal'
                        }`}
                      >
                        {t(fOpt.labelEn, fOpt.labelAr)}
                      </button>
                    );
                  })}
                </div>

                {/* Color Swatches + Style Toggles */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {TEXT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          updateTextLayer(selectedTextLayer.id, { color: hex })
                        }
                        aria-label={hex}
                        className={`w-6 h-6 rounded-full border transition-transform ${
                          selectedTextLayer.color.toLowerCase() === hex.toLowerCase()
                            ? 'ring-2 ring-burgundy ring-offset-1 scale-105'
                            : 'border-black/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={selectedTextLayer.color}
                      onChange={(e) =>
                        updateTextLayer(selectedTextLayer.id, { color: e.target.value })
                      }
                      className="w-6 h-6 p-0 border-0 rounded cursor-pointer bg-transparent"
                      title={t('Custom color', 'لون مخصص')}
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateTextLayer(selectedTextLayer.id, {
                          bold: !selectedTextLayer.bold,
                        })
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-heading font-bold border ${
                        selectedTextLayer.bold
                          ? 'bg-burgundy text-white border-burgundy'
                          : 'bg-canvas border-outline-variant text-charcoal'
                      }`}
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateTextLayer(selectedTextLayer.id, {
                          outline: !selectedTextLayer.outline,
                        })
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-heading font-bold border ${
                        selectedTextLayer.outline
                          ? 'bg-burgundy text-white border-burgundy'
                          : 'bg-canvas border-outline-variant text-charcoal'
                      }`}
                    >
                      {t('Outline', 'حد خارجي')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateTextLayer(selectedTextLayer.id, {
                          x: 0.5,
                          y: activeLayer ? 0.72 : 0.42,
                          rotationDeg: 0,
                        })
                      }
                      className="px-2 py-1 rounded-lg text-[10px] font-heading font-semibold bg-canvas border border-outline-variant text-charcoal"
                    >
                      {t('Center', 'توسيط')}
                    </button>
                  </div>
                </div>

                {/* Text Size Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-charcoal-muted">{t('Text Size', 'حجم النص')}</span>
                    <span className="font-mono font-bold text-charcoal" dir="ltr">
                      {Math.round(selectedTextLayer.size * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={200}
                    value={Math.round(selectedTextLayer.size * 100)}
                    onChange={(e) =>
                      updateTextLayer(selectedTextLayer.id, {
                        size: Number(e.target.value) / 100,
                      })
                    }
                    className="w-full accent-burgundy"
                  />
                </div>

                {/* Text Rotation Angle Slider (-180° to +180° with 0° reset) */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-charcoal-muted">{t('Text Rotation Angle', 'زاوية دوران النص')}</span>
                    <span className="flex items-center gap-2 font-mono font-bold text-charcoal">
                      <span dir="ltr">{selectedTextLayer.rotationDeg}°</span>
                      {selectedTextLayer.rotationDeg !== 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateTextLayer(selectedTextLayer.id, { rotationDeg: 0 })
                          }
                          className="text-[10px] text-burgundy hover:underline inline-flex items-center gap-0.5"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          {t('Reset', 'تصفير')}
                        </button>
                      )}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    value={selectedTextLayer.rotationDeg}
                    onChange={(e) =>
                      updateTextLayer(selectedTextLayer.id, {
                        rotationDeg: Number(e.target.value),
                      })
                    }
                    aria-label={t('Text Rotation Angle', 'زاوية دوران النص')}
                    className="w-full accent-burgundy"
                  />
                </div>
              </div>
            )}

            {/* Garment Size Selector (XS–XXL) & Measurements */}
            <div className="pt-3 border-t border-outline-variant space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5 text-burgundy" />
                  <span>{t('3B. Garment Size (XS–XXL)', '٣ب. مقاس القطعة')}</span>
                </label>
                <span className="font-mono text-[10px] text-charcoal-muted" dir="ltr">
                  {t('Chest', 'الصدر')} {sizeSpec.chestCm} • {t('Len', 'الطول')} {sizeSpec.lengthCm} •{' '}
                  {t('Sleeve', 'الكم')}{' '}
                  {garment === 'hoodie' ? sizeSpec.sleeveHoodieCm : sizeSpec.sleeveTshirtCm} cm
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1.5" dir="ltr">
                {APPAREL_SIZES.map((sz) => {
                  const active = selectedSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleSelectGarmentSize(sz)}
                      className={`py-1.5 rounded-xl font-mono text-xs font-bold border transition-colors ${
                        active
                          ? 'bg-burgundy text-white border-burgundy shadow-subtle'
                          : 'bg-canvas border-outline-variant text-charcoal hover:border-burgundy'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Synchronized Product Info & Print Specification Panel */}
          <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-4">
            <h2 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-burgundy" />
              <span>{t('Synchronized Apparel Specifications', 'مواصفات التصنيع والطباعة المتزامنة')}</span>
            </h2>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-xl bg-canvas border border-outline-variant/60">
                <span className="text-[10px] text-charcoal-muted block">
                  {t('Selected Product', 'المنتج')}
                </span>
                <span className="font-heading font-bold text-charcoal">
                  {t(productSpec.nameEn, productSpec.nameAr)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-canvas border border-outline-variant/60">
                <span className="text-[10px] text-charcoal-muted block">
                  {t('Selected Color', 'اللون')}
                </span>
                <span className="font-heading font-bold text-charcoal inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-outline"
                    style={{ backgroundColor: colorMeta.hex }}
                  />
                  {t(colorMeta.nameEn, colorMeta.nameAr)}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-canvas border border-outline-variant/60">
                <span className="text-[10px] text-charcoal-muted block">
                  {t('Fabric & Weight', 'نوع القماش والوزن')}
                </span>
                <span className="font-semibold text-charcoal">
                  {t(productSpec.fabricEn, productSpec.fabricAr)} •{' '}
                  <span className="font-mono font-bold text-burgundy">{productSpec.gsm} GSM</span>
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-canvas border border-outline-variant/60">
                <span className="text-[10px] text-charcoal-muted block">
                  {t('Recommended Print', 'تقنية الطباعة الموصى بها')}
                </span>
                <span className="font-mono font-bold text-burgundy">
                  {recommendedMethod === 'DTG'
                    ? 'DTG (Direct-to-Garment)'
                    : recommendedMethod === 'DTF'
                    ? 'DTF (Direct-to-Film)'
                    : 'Screen Printing'}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-canvas border border-outline-variant/60">
                <span className="text-[10px] text-charcoal-muted block">
                  {t('Print Placement', 'مواضع الطباعة')}
                </span>
                <span className="font-semibold text-charcoal">
                  {[
                    frontLayer || frontTextLayers.length > 0 ? t('Front', 'الأمام') : null,
                    backLayer || backTextLayers.length > 0 ? t('Back', 'الخلف') : null,
                  ]
                    .filter(Boolean)
                    .join(' + ') || t('Blank (None yet)', 'سادة (لم يُضف تصميم)')}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-canvas border border-outline-variant/60">
                <span className="text-[10px] text-charcoal-muted block">
                  {t('Artwork Dimensions', 'أبعاد الطباعة')}
                </span>
                <span className="font-mono font-bold text-charcoal">
                  {activeLayer ? (
                    <>
                      <bdi dir="ltr">
                        {activeCm.widthCm} × {activeCm.heightCm}
                      </bdi>{' '}
                      {t('cm', 'سم')}
                    </>
                  ) : language === 'ar' ? (
                    <>
                      حد أقصى{' '}
                      <bdi dir="ltr">
                        {scaledZoneMaxW} × {scaledZoneMaxH}
                      </bdi>{' '}
                      سم (<bdi dir="ltr">{selectedSize}</bdi>)
                    </>
                  ) : (
                    `${scaledZoneMaxW} × ${scaledZoneMaxH} cm max (${selectedSize})`
                  )}
                </span>
              </div>
            </div>

            {/* Project Title, Batch Quantity & Per-Size Quantity Breakdown */}
            <div className="space-y-3 pt-2 border-t border-outline-variant text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-charcoal mb-1">
                    {t('Order / Batch Name', 'اسم المشروع / الدفعة')}
                  </label>
                  <input
                    type="text"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder={t('e.g. Startup Team Apparel', 'مثال: تيشيرتات فريق الشركة')}
                    className="w-full px-3 py-2 rounded-xl bg-canvas border border-outline-variant text-charcoal focus:outline-none focus:border-burgundy"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-charcoal mb-1">
                    {t('Total Batch Quantity (min 1 pc)', 'إجمالي الكمية (أدنى حد ١ قطعة)')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={quantity}
                    onChange={(e) => handleBatchQuantityChange(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-canvas border border-outline-variant font-mono font-bold text-charcoal focus:outline-none focus:border-burgundy"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[1, 5, 25, 50, 100].map((qOpt) => (
                  <button
                    key={qOpt}
                    type="button"
                    onClick={() => handleBatchQuantityChange(qOpt)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold border transition-colors ${
                      quantity === qOpt
                        ? 'bg-burgundy text-white border-burgundy'
                        : 'bg-canvas border-outline-variant text-charcoal-muted hover:text-charcoal'
                    }`}
                  >
                    {qOpt} {t('pcs', 'قطعة')}
                  </button>
                ))}
                <span className="ml-auto rtl:mr-auto rtl:ml-0 font-mono text-xs font-bold text-charcoal">
                  {t('Est.', 'تقديري')}:{' '}
                  <span className="text-burgundy">
                    <bdi dir="ltr">{indicativeEstimate.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
                  </span>
                </span>
              </div>

              {/* Quantity per Size Distribution Grid (3x2 Responsive Stepper Cards) */}
              <div className="p-3.5 rounded-2xl bg-canvas border border-outline-variant space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-heading font-bold text-charcoal block">
                      {t('Quantity per Size', 'الكمية حسب المقاس')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-bold ${
                        isBreakdownMismatch
                          ? 'bg-mfg-error-bg text-mfg-error'
                          : 'bg-mfg-success-bg text-on-success-container'
                      }`}
                    >
                      <bdi dir="ltr">
                        {breakdownTotal} / {quantity}
                      </bdi>{' '}
                      {t('pcs', 'قطعة')}
                    </span>
                    <button
                      type="button"
                      onClick={handleEqualSplitSizes}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E8DCC6] hover:border-[#7A0F2E] text-[11px] font-heading font-bold text-charcoal transition-colors"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-[#7A0F2E]" />
                      {t('Equal Split', 'توزيع متساوي')}
                    </button>
                    {isBreakdownMismatch && breakdownTotal > 0 && (
                      <button
                        type="button"
                        onClick={handleSyncTotalToBreakdown}
                        className="px-3 py-1 rounded-full bg-[#7A0F2E] text-white text-[11px] font-heading font-bold transition-colors"
                      >
                        {t('Sync Total', 'مزامنة الإجمالي')}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {APPAREL_SIZES.map((sz) => {
                    const count = sizeBreakdown[sz];
                    const isActive = count > 0;
                    const spec = APPAREL_SIZE_SPECS[sz];
                    const stepBtnClasses = isActive
                      ? 'bg-[#7A0F2E] text-white border border-[#7A0F2E] hover:bg-[#5E0B23]'
                      : 'bg-white text-charcoal-muted border border-[#E8DCC6] hover:border-[#7A0F2E] hover:text-[#7A0F2E]';

                    return (
                      <div
                        key={sz}
                        className={`rounded-2xl p-3 border transition-colors flex flex-col items-center text-center ${
                          isActive
                            ? 'border-[#7A0F2E] bg-[#F3E6EA]/55'
                            : 'border-[#E8DCC6] bg-white'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="text-sm font-heading font-extrabold text-charcoal tracking-tight">
                            {sz}
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono text-[11px] text-charcoal-muted"
                          >
                            {Math.round(spec.chestCm / 2)}×{spec.lengthCm} cm
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 mt-2.5 w-full"
                          dir="ltr"
                        >
                          <button
                            type="button"
                            onClick={() => handleUpdateSizeCount(sz, count - 1)}
                            aria-label={`${sz} minus`}
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-sm font-bold transition-colors shrink-0 ${stepBtnClasses}`}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            max={5000}
                            value={count}
                            aria-label={sz}
                            onChange={(e) =>
                              handleUpdateSizeCount(sz, Number(e.target.value))
                            }
                            className="w-10 text-center font-mono text-sm font-bold text-charcoal bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateSizeCount(sz, count + 1)}
                            aria-label={`${sz} plus`}
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-sm font-bold transition-colors shrink-0 ${stepBtnClasses}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-charcoal-muted">
                <span>
                  {quantity < 5
                    ? t('Single sample / low-volume rate applied', 'مطبّق تسعير العينة / الكمية الفردية')
                    : t('Batch discount applied automatically', 'مطبّق خصم الجملة تلقائياً')}
                </span>
                <span dir="ltr">
                  {Math.round(indicativeEstimate.totalPriceEgp / Math.max(1, quantity))} {t('EGP/pc', 'ج.م/قطعة')}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-charcoal mb-1">
                  {t('Size Breakdown / Print Notes (Optional)', 'توزيعة المقاسات وملاحظات الطباعة')}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('e.g. 10x M, 10x L, 5x XL • Neck label', 'مثال: ١٠ وسط، ١٠ كبير، ٥ كبير جداً')}
                  className="w-full px-3 py-2 rounded-xl bg-canvas border border-outline-variant text-charcoal focus:outline-none focus:border-burgundy"
                />
              </div>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-mfg-error-bg border border-mfg-error/25 text-xs text-mfg-error flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleContinueToManufacturing}
              className="w-full py-3.5 px-5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-sm shadow-subtle flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin text-sand" />
                  <span>{t('Preparing Print Inspection & EGP Estimate...', 'جاري تجهيز فحص الطباعة والتسعير...')}</span>
                </>
              ) : (
                <>
                  <span>{t('Continue to Manufacturing', 'متابعة للتصنيع')}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180 text-sand" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ApparelCustomizationStudio;
