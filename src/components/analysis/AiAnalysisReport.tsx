import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import {
  Bot,
  Sparkles,
  CheckCircle2,
  Info,
  Cpu,
  Box,
  Shirt,
  ArrowRight,
  Coins,
  Upload,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { CONCEPT_PREVIEW_DISCLAIMER, computeLocalEstimateEgp } from '../../data/catalogConstants';
import { ApparelCustomizationPayload, DfmIssue, ManufacturingCategory, TshirtDesignSpec } from '../../types';
import {
  buildApparelPayloadFromSpec,
  getGarmentMockupSrc,
  mapHexToColorId,
  renderApparelCompositeThumbnail,
  resolveGarmentColorMeta,
} from '../apparel/apparelCatalog';

const LazyModel3DViewer = lazy(() => import('../3d/Model3DViewer'));

const MATERIAL_OPTIONS: Record<string, string[]> = {
  '3d-printing': [
    'PLA+ Standard',
    'PETG Structural',
    'ABS Industrial',
    'Nylon PA-CF',
    'Engineering Resin SLA',
  ],
  'cnc-machining': [
    'Aluminum 6061-T6',
    'Aluminum 7075-T6',
    'Carbon Steel 1045',
    'Stainless Steel 304/316L',
    'Brass C360',
    'Delrin / POM Plastic',
    'CO2 Laser — Cast Acrylic (3–5mm)',
    'CO2 Laser — MDF / Birch Wood (3–6mm)',
    'Fiber Laser — Sheet Metal (Steel / Stainless / Al)',
  ],
  'tshirt-printing': [
    '100% Combed Egyptian Cotton (220 GSM)',
    'Heavyweight Brushed Egyptian Fleece (340 GSM)',
    'Active Dri-Fit Sports Mesh',
  ],
};

function scaleBoundingBoxString(boxStr: string, factor: number): string {
  if (Math.abs(factor - 1) < 0.001) return boxStr;
  return boxStr.replace(/\d+(\.\d+)?/g, (num) => {
    const val = Number(num) * factor;
    return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
  });
}

export const AiAnalysisReport: React.FC = () => {
  const {
    activeProject,
    openMasnaChat,
    openUploadWithPrefill,
    openApparelStudio,
    navigateTo,
    setSelectedCategoryFilter,
    updateProjectEstimate,
    t,
    language,
  } = useApp();

  const isApparel = activeProject.category === 'tshirt-printing';
  const [apparelViewSide, setApparelViewSide] = useState<'front' | 'back'>('front');
  const [generatedThumbs, setGeneratedThumbs] = useState<{
    projectId: string;
    front?: string;
    back?: string;
  } | null>(null);

  const resolvedApparel = useMemo<ApparelCustomizationPayload | null>(() => {
    if (activeProject.customApparel) return activeProject.customApparel;
    if (activeProject.designSpec?.category === 'tshirt') {
      return buildApparelPayloadFromSpec(activeProject.designSpec);
    }
    const rawCategorySpecs = (activeProject as unknown as { categorySpecs?: Record<string, unknown> }).categorySpecs;
    if (rawCategorySpecs && typeof rawCategorySpecs === 'object') {
      if (rawCategorySpecs.customApparel && typeof rawCategorySpecs.customApparel === 'object') {
        return rawCategorySpecs.customApparel as ApparelCustomizationPayload;
      }
      if (
        rawCategorySpecs.designSpec &&
        typeof rawCategorySpecs.designSpec === 'object' &&
        (rawCategorySpecs.designSpec as TshirtDesignSpec).category === 'tshirt'
      ) {
        return buildApparelPayloadFromSpec(rawCategorySpecs.designSpec as TshirtDesignSpec);
      }
    }
    return null;
  }, [activeProject]);

  const [selectedIssue, setSelectedIssue] = useState<DfmIssue | null>(
    activeProject.analysis.issues[0] || null
  );
  const [editQty, setEditQty] = useState<number>(Math.max(1, activeProject.quantity));
  const [editMaterial, setEditMaterial] = useState<string>(activeProject.material);
  const [modelScalePct, setModelScalePct] = useState<number>(100);
  const [updatingEst, setUpdatingEst] = useState<boolean>(false);

  useEffect(() => {
    setEditQty(Math.max(1, activeProject.quantity));
    const defaultMat =
      resolvedApparel?.garment === 'hoodie' &&
      !activeProject.material.includes('340')
        ? 'Heavyweight Brushed Egyptian Fleece (340 GSM)'
        : activeProject.material;
    setEditMaterial(defaultMat);
    setModelScalePct(100);
    setSelectedIssue(activeProject.analysis.issues[0] || null);
    const hasFront = Boolean(resolvedApparel?.frontLayer || (resolvedApparel?.frontTextLayers?.length ?? 0) > 0);
    const hasBackOnly =
      !hasFront &&
      Boolean(resolvedApparel?.backLayer || (resolvedApparel?.backTextLayers?.length ?? 0) > 0);
    setApparelViewSide(hasBackOnly ? 'back' : 'front');
  }, [activeProject.id, resolvedApparel?.garment]);

  useEffect(() => {
    if (!isApparel || !resolvedApparel) return;
    const hasBackContent = Boolean(
      resolvedApparel.backLayer || (resolvedApparel.backTextLayers?.length ?? 0) > 0
    );
    const needsFront = !resolvedApparel.frontCompositeThumb && !activeProject.previewThumbnail;
    const needsBack = hasBackContent && !resolvedApparel.backCompositeThumb;
    if (!needsFront && !needsBack) return;

    let cancelled = false;
    void Promise.all([
      needsFront
        ? renderApparelCompositeThumbnail(
            resolvedApparel.garment,
            'front',
            resolvedApparel.colorId,
            resolvedApparel.frontLayer,
            760,
            resolvedApparel.frontTextLayers || [],
            resolvedApparel.colorHex
          ).catch(() => '')
        : Promise.resolve(''),
      needsBack
        ? renderApparelCompositeThumbnail(
            resolvedApparel.garment,
            'back',
            resolvedApparel.colorId,
            resolvedApparel.backLayer,
            760,
            resolvedApparel.backTextLayers || [],
            resolvedApparel.colorHex
          ).catch(() => '')
        : Promise.resolve(''),
    ]).then(([frontUrl, backUrl]) => {
      if (cancelled) return;
      if (frontUrl || backUrl) {
        setGeneratedThumbs({
          projectId: activeProject.id,
          front: frontUrl || undefined,
          back: backUrl || undefined,
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeProject.id, activeProject.previewThumbnail, isApparel, resolvedApparel]);

  const effectiveFrontThumb =
    resolvedApparel?.frontCompositeThumb ||
    (generatedThumbs?.projectId === activeProject.id ? generatedThumbs.front : undefined) ||
    activeProject.previewThumbnail;
  const effectiveBackThumb =
    resolvedApparel?.backCompositeThumb ||
    (generatedThumbs?.projectId === activeProject.id ? generatedThumbs.back : undefined);

  const openResolvedApparelStudio = () => {
    if (!resolvedApparel) {
      openApparelStudio(null);
      return;
    }
    openApparelStudio({
      ...resolvedApparel,
      frontCompositeThumb: effectiveFrontThumb || resolvedApparel.frontCompositeThumb,
      backCompositeThumb: effectiveBackThumb || resolvedApparel.backCompositeThumb,
    });
  };

  const { geometry, issues, manufacturabilityScore, recommendedMethod, alternativeMethod, tshirtSpecs } =
    activeProject.analysis;

  const scaleFactor = modelScalePct / 100;
  const scaledVolumeCm3 = Number((geometry.volumeCm3 * scaleFactor * scaleFactor * scaleFactor).toFixed(1));
  const scaledSurfaceAreaCm2 = Number((geometry.surfaceAreaCm2 * scaleFactor * scaleFactor).toFixed(1));
  const scaledBoundingBoxMm = scaleBoundingBoxString(geometry.boundingBoxMm, scaleFactor);

  const liveEstimate = useMemo(() => {
    const qtySafe = Math.max(1, editQty || 1);
    const isInitialUnchanged =
      qtySafe === activeProject.quantity &&
      editMaterial === activeProject.material &&
      modelScalePct === 100 &&
      activeProject.costEstimate?.totalPriceEgp > 0;
    if (isInitialUnchanged) {
      return activeProject.costEstimate;
    }
    return computeLocalEstimateEgp({
      category: activeProject.category,
      material: editMaterial,
      quantity: qtySafe,
      volumeCm3: scaledVolumeCm3,
      sizeFactor: resolvedApparel?.sizeFactor,
      sizeSurchargeEgp: resolvedApparel?.sizeSurchargeEgp,
    });
  }, [
    activeProject.category,
    activeProject.material,
    activeProject.quantity,
    activeProject.costEstimate,
    resolvedApparel?.sizeFactor,
    resolvedApparel?.sizeSurchargeEgp,
    editMaterial,
    editQty,
    modelScalePct,
    scaledVolumeCm3,
  ]);

  // Persist qty/material changes automatically so downstream Marketplace & Quotes match live numbers
  useEffect(() => {
    const qtySafe = Math.max(1, editQty || 1);
    if (qtySafe === activeProject.quantity && editMaterial === activeProject.material) return;
    const timer = window.setTimeout(() => {
      void updateProjectEstimate(activeProject.id, {
        material: editMaterial,
        quantity: qtySafe,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [editQty, editMaterial, activeProject.id, activeProject.quantity, activeProject.material, updateProjectEstimate]);

  const engineMode = activeProject.engineMode || activeProject.analysis.engineMode || 'deterministic-fallback';

  const categoryLabel = (cat: ManufacturingCategory) => {
    if (cat === '3d-printing') return t('3D Printing', 'الطباعة ثلاثية الأبعاد');
    if (cat === 'cnc-machining') return t('CNC Machining', 'التفريز الآلي CNC');
    return t('T-Shirt Printing', 'طباعة التيشيرتات');
  };

  const meshStatusLabel = (status: string) => {
    if (status === 'Watertight (Manifold)') return t('Watertight (Manifold)', 'شبكة مغلقة وسليمة');
    if (status === 'Defective') return t('Defective', 'تحتاج إصلاح');
    if (status === 'Repaired') return t('Repaired', 'تم إصلاحها');
    return t('Optimized', 'مهيأة للطباعة');
  };

  const severityLabel = (sev: DfmIssue['severity']) => {
    if (sev === 'critical') return t('Critical', 'حرج');
    if (sev === 'warning') return t('Warning', 'تنبيه');
    return t('Info', 'معلومة');
  };

  const handleRecalculate = async () => {
    setUpdatingEst(true);
    try {
      await updateProjectEstimate(activeProject.id, {
        material: editMaterial,
        quantity: Math.max(1, editQty || 1),
      });
    } finally {
      setUpdatingEst(false);
    }
  };

  const handleAskMasna = () => {
    openMasnaChat(
      language === 'ar'
        ? `افحص قابلية التصنيع والتكلفة لملف ${activeProject.name} (الكمية ${Math.max(1, editQty)}، الخامة ${editMaterial})`
        : `Review DFM findings and cost options for ${activeProject.name} (Qty ${Math.max(1, editQty)}, Material ${editMaterial})`
    );
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-8 pb-28 space-y-8">
      {/* Concept Preview Notice Banner when loaded from Masna Live Studio */}
      {activeProject.isConceptPreview && (
        <div className="px-4 py-3 rounded-xl bg-sand/60 border border-outline flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-charcoal font-medium">
            <Info className="w-4 h-4 text-burgundy shrink-0" />
            <span>{language === 'ar' ? CONCEPT_PREVIEW_DISCLAIMER.ar : CONCEPT_PREVIEW_DISCLAIMER.en}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              openUploadWithPrefill({
                category: activeProject.category,
                projectName: activeProject.name,
                projectDescription: activeProject.description,
                material: activeProject.material,
                color: activeProject.color,
                quantity: activeProject.quantity,
              })
            }
            className="text-burgundy font-heading font-bold hover:underline"
          >
            {t('Upload Final CAD / Print File →', 'ارفع ملف الطباعة أو التصميم النهائي ←')}
          </button>
        </div>
      )}

      {/* Top Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle">
        <div className="flex items-start sm:items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center shrink-0">
            {activeProject.category === '3d-printing' ? (
              <Box className="w-6 h-6" />
            ) : activeProject.category === 'cnc-machining' ? (
              <Cpu className="w-6 h-6" />
            ) : (
              <Shirt className="w-6 h-6" />
            )}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-heading font-extrabold text-charcoal">{activeProject.name}</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-sand text-sand-dark text-[10px] font-mono font-bold">
                {isApparel
                  ? t('Uploaded Print Artwork', 'ملف طباعة الملابس')
                  : t('Uploaded CAD / Asset', 'ملف التصميم المرفوع')}
              </span>
              <span dir="ltr" className="px-2.5 py-0.5 rounded-full bg-burgundy-container text-burgundy text-[11px] font-mono font-bold">
                {activeProject.fileName}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-canvas border border-outline-variant text-[10px] font-mono font-semibold text-charcoal-muted">
                {isApparel
                  ? engineMode === 'gemini-ai'
                    ? t('Gemini Vision + Print Quality Engine', 'محرك Gemini للرؤية + فحص الطباعة')
                    : t('Print Quality Engine', 'محرك فحص الطباعة')
                  : engineMode === 'gemini-ai'
                  ? t('Gemini AI + Geometry Engine', 'محرك Gemini AI + فحص الهندسة')
                  : t('Geometry Engine (Deterministic)', 'محرك التحليل الهندسي القياسي')}
              </span>
            </div>
            <p className="text-xs text-charcoal-muted">
              {t('Category:', 'التصنيف:')}{' '}
              <span className="font-semibold text-charcoal">{categoryLabel(activeProject.category)}</span> •{' '}
              {t('Material:', 'الخامة:')} <span className="font-semibold text-charcoal">{editMaterial}</span> •{' '}
              {t('Qty:', 'الكمية:')}{' '}
              <span className="font-mono font-bold text-charcoal tabular-nums">{Math.max(1, editQty)}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              isApparel
                ? openResolvedApparelStudio()
                : openUploadWithPrefill({ category: activeProject.category })
            }
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-outline-variant bg-canvas hover:bg-white text-charcoal font-heading font-bold text-xs transition-colors"
          >
            {isApparel ? <Shirt className="w-3.5 h-3.5 text-burgundy" /> : <Upload className="w-3.5 h-3.5 text-burgundy" />}
            <span>{isApparel ? t('Edit in Apparel Studio', 'تعديل في استوديو الملابس') : t('New File', 'ملف جديد')}</span>
          </button>

          <button
            type="button"
            onClick={handleAskMasna}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-burgundy bg-burgundy-container hover:bg-burgundy hover:text-white text-burgundy font-heading font-bold text-xs transition-colors"
          >
            <Bot className="w-4 h-4" />
            <span>{t('Ask Masna About My Design', 'اسأل مصنع عن تصميمي')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedCategoryFilter(activeProject.category);
              navigateTo('marketplace');
            }}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-xs transition-colors shadow-subtle"
          >
            <span>{t('Find Manufacturers', 'ابحث عن مصانع')}</span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180 text-sand" />
          </button>
        </div>
      </div>

      {/* Main 12-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 Cols: Clean Separation — 2D Apparel Studio Proof OR 3D CAD Viewport */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-heading font-bold text-charcoal">
              {isApparel
                ? t('Apparel Print & Artwork Inspection', 'فحص الطباعة وتصميم الملابس')
                : t('Interactive 3D CAD & DFM Inspection', 'المعاينة ثلاثية الأبعاد وفحص القابلية للتصنيع')}
            </h2>
            <span dir="ltr" className="text-xs font-mono text-charcoal-muted tabular-nums">
              {isApparel
                ? resolvedApparel
                  ? `${resolvedApparel.gsm} GSM • ${resolvedApparel.recommendedPrintMethod}`
                  : tshirtSpecs?.recommendedTechnique || 'DTG / DTF'
                : scaledBoundingBoxMm}
            </span>
          </div>

          {isApparel ? (
            <>
              {/* Dedicated Apparel Print Proof Viewport (ZERO 3D/Wireframe/Heatmap/Slicer/CAD controls) */}
              <div className="rounded-2xl bg-white border border-outline-variant shadow-subtle overflow-hidden">
                <div className="px-4 py-3 border-b border-outline-variant bg-canvas flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center p-1 rounded-xl bg-white border border-outline-variant">
                    {(['front', 'back'] as const).map((sideKey) => {
                      const active = apparelViewSide === sideKey;
                      const hasBack = Boolean(
                        effectiveBackThumb ||
                          resolvedApparel?.backLayer ||
                          (resolvedApparel?.backTextLayers?.length ?? 0) > 0
                      );
                      const disabled = sideKey === 'back' && !hasBack;
                      return (
                        <button
                          key={sideKey}
                          type="button"
                          disabled={disabled}
                          onClick={() => setApparelViewSide(sideKey)}
                          className={`px-3 py-1 rounded-lg text-xs font-heading font-bold transition-colors disabled:opacity-40 ${
                            active ? 'bg-burgundy text-white' : 'text-charcoal-muted hover:text-charcoal'
                          }`}
                        >
                          {sideKey === 'front' ? t('Front Print View', 'الواجهة الأمامية') : t('Back Print View', 'الواجهة الخلفية')}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={openResolvedApparelStudio}
                    className="px-3 py-1.5 rounded-xl bg-burgundy-container text-burgundy hover:bg-burgundy hover:text-white text-xs font-heading font-bold transition-colors"
                  >
                    {t('Customize Artwork & Placement', 'تعديل التصميم والموضع')}
                  </button>
                </div>

                <div className="bg-canvas p-6 flex items-center justify-center min-h-[380px] sm:min-h-[440px]">
                  {(() => {
                    const ca = resolvedApparel;
                    const compositeSrc =
                      apparelViewSide === 'back'
                        ? effectiveBackThumb ||
                          (ca && ca.colorId !== 'custom'
                            ? getGarmentMockupSrc(ca.garment, 'back', ca.colorId)
                            : undefined)
                        : effectiveFrontThumb ||
                          (ca && ca.colorId !== 'custom'
                            ? getGarmentMockupSrc(ca.garment, 'front', ca.colorId)
                            : !ca
                            ? '/mockups/apparel/tshirt-front-white.png'
                            : undefined);
                    if (!compositeSrc) {
                      return (
                        <div className="flex flex-col items-center gap-2 text-charcoal-muted">
                          <div className="w-6 h-6 border-2 border-burgundy border-t-transparent rounded-full animate-spin" />
                          <span className="text-xs font-mono">
                            {t('Rendering garment preview...', 'جاري تجهيز معاينة التصميم...')}
                          </span>
                        </div>
                      );
                    }
                    return (
                      <img
                        src={compositeSrc}
                        alt={activeProject.name}
                        className="max-h-[400px] w-auto object-contain rounded-xl drop-shadow-[0_14px_24px_rgba(45,45,45,0.12)]"
                      />
                    );
                  })()}
                </div>
              </div>

              {/* Real Apparel Metrics Strip (Replaces Volume/Surface Area/Mesh/Triangles) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-white border border-outline-variant shadow-subtle">
                <div>
                  <span className="text-[11px] text-charcoal-muted block">{t('Garment & Color', 'المنتج واللون')}</span>
                  {(() => {
                    if (resolvedApparel) {
                      const garmentLabel =
                        resolvedApparel.garment === 'hoodie'
                          ? t('Hoodie', 'هودي')
                          : t('T-Shirt', 'تيشيرت');
                      const colorName =
                        language === 'ar' ? resolvedApparel.colorNameAr : resolvedApparel.colorNameEn;
                      const hex = resolvedApparel.colorHex;
                      const colorDisplay = colorName.includes(hex) ? colorName : `${colorName} (${hex})`;
                      return (
                        <span className="text-xs font-heading font-bold text-charcoal inline-flex items-center gap-1.5 mt-0.5">
                          <span
                            className="w-3 h-3 rounded-full border border-outline shrink-0"
                            style={{ backgroundColor: hex }}
                          />
                          <span>
                            {garmentLabel} • {colorDisplay}
                          </span>
                        </span>
                      );
                    }
                    if (activeProject.color) {
                      const cId = mapHexToColorId(activeProject.color);
                      const cMeta = resolveGarmentColorMeta(
                        cId,
                        cId === 'custom' ? activeProject.color : undefined
                      );
                      const colorName = language === 'ar' ? cMeta.nameAr : cMeta.nameEn;
                      const colorDisplay = colorName.includes(cMeta.hex)
                        ? colorName
                        : `${colorName} (${cMeta.hex})`;
                      return (
                        <span className="text-xs font-heading font-bold text-charcoal inline-flex items-center gap-1.5 mt-0.5">
                          <span
                            className="w-3 h-3 rounded-full border border-outline shrink-0"
                            style={{ backgroundColor: cMeta.hex }}
                          />
                          <span>
                            {t('T-Shirt', 'تيشيرت')} • {colorDisplay}
                          </span>
                        </span>
                      );
                    }
                    return (
                      <span className="text-xs font-heading font-bold text-charcoal">
                        {t('Cotton Apparel', 'ملابس قطنية')}
                      </span>
                    );
                  })()}
                </div>
                <div>
                  <span className="text-[11px] text-charcoal-muted block">
                    {resolvedApparel?.sizeLabelSummary ? t('Fabric & Sizes', 'الخامة والمقاسات') : t('Fabric / GSM', 'الخامة والوزن')}
                  </span>
                  <span className="text-xs font-bold text-charcoal">
                    {resolvedApparel
                      ? `${resolvedApparel.gsm} GSM${
                          resolvedApparel.sizeLabelSummary
                            ? ` • ${resolvedApparel.sizeLabelSummary}`
                            : resolvedApparel.selectedSize
                            ? ` • ${resolvedApparel.selectedSize}`
                            : ''
                        }`
                      : activeProject.material}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-charcoal-muted block">{t('Print Area (cm)', 'مساحة الطباعة')}</span>
                  <span className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    <bdi dir="ltr">
                      {resolvedApparel?.frontPrintWidthCm
                        ? `${resolvedApparel.frontPrintWidthCm} × ${resolvedApparel.frontPrintHeightCm}`
                        : resolvedApparel?.backPrintWidthCm
                        ? `${resolvedApparel.backPrintWidthCm} × ${resolvedApparel.backPrintHeightCm}`
                        : '30.0 × 40.0'}
                    </bdi>{' '}
                    {t('cm', 'سم')}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-charcoal-muted block">{t('Resolution / Method', 'الدقة / التقنية')}</span>
                  <span dir="ltr" className="font-mono text-xs font-bold text-burgundy">
                    {tshirtSpecs
                      ? `${tshirtSpecs.imageResolution.split('(')[0].trim()} • ${resolvedApparel?.recommendedPrintMethod || tshirtSpecs.recommendedTechnique.split(' ')[0]}`
                      : resolvedApparel?.recommendedPrintMethod || 'DTG / DTF'}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <ErrorBoundary>
                <Suspense
                  fallback={
                    <div className="w-full h-[520px] rounded-2xl bg-white border border-outline-variant flex flex-col items-center justify-center gap-3">
                      <div className="w-7 h-7 border-2 border-burgundy border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs font-mono text-charcoal-muted">
                        {t('Loading 3D Inspection Engine...', 'جاري تحميل محرك المعاينة ثلاثي الأبعاد...')}
                      </span>
                    </div>
                  }
                >
                  <LazyModel3DViewer
                    category={activeProject.category}
                    projectId={activeProject.id}
                    fileName={activeProject.fileName}
                    hasRealFile={activeProject.hasRealFile}
                    issues={issues}
                    selectedIssueId={selectedIssue?.id}
                    onSelectIssue={(issue) => setSelectedIssue(issue)}
                    height="460px"
                    modelScalePercent={modelScalePct}
                    onScaleChange={setModelScalePct}
                  />
                </Suspense>
              </ErrorBoundary>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-white border border-outline-variant shadow-subtle">
                <div>
                  <span className="text-[11px] text-charcoal-muted block">{t('Volume', 'الحجم')}</span>
                  <span dir="ltr" className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    {manufacturabilityScore < 0 ? t('N/A (STEP)', 'غير متاح') : `${scaledVolumeCm3} cm³`}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-charcoal-muted block">{t('Surface Area', 'مساحة السطح')}</span>
                  <span dir="ltr" className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    {manufacturabilityScore < 0 ? t('N/A (STEP)', 'غير متاح') : `${scaledSurfaceAreaCm2} cm²`}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-charcoal-muted block">{t('Mesh Status', 'حالة الشبكة')}</span>
                  <span
                    className={`text-xs font-bold flex items-center gap-1 ${
                      geometry.meshStatus === 'Defective' ? 'text-mfg-error' : 'text-mfg-success'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {manufacturabilityScore < 0
                        ? t('B-Rep Header Validated', 'ترويسة STEP سليمة')
                        : meshStatusLabel(geometry.meshStatus)}
                    </span>
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-charcoal-muted block">{t('Triangles / Edges', 'المثلثات')}</span>
                  <span dir="ltr" className="font-mono text-xs font-bold text-charcoal tabular-nums">
                    {manufacturabilityScore < 0 ? t('Export STL', 'صدّر STL') : geometry.triangleCount.toLocaleString()}
                  </span>
                </div>
              </div>
            </>
          )}

          {/* T-Shirt Image / Vision Specs Card when applicable */}
          {tshirtSpecs && (
            <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-3">
              <h3 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
                {t('Apparel Print & Vision Analysis', 'نتائج فحص تصميم الملابس')}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-charcoal-muted block">{t('Resolution', 'الدقة')}</span>
                  <span dir="ltr" className="font-mono font-bold text-charcoal">
                    {tshirtSpecs.imageResolution}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-charcoal-muted block">{t('Transparency', 'الشفافية')}</span>
                  <span className="font-semibold text-charcoal">
                    {tshirtSpecs.hasTransparency ? t('Alpha Channel', 'خلفية شفافة') : t('Opaque', 'خلفية مصمتة')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-charcoal-muted block">
                    {t('Recommended Method', 'التقنية الموصى بها')}
                  </span>
                  <span className="font-bold text-burgundy">{tshirtSpecs.recommendedTechnique}</span>
                </div>
                <div>
                  <span className="text-[10px] text-charcoal-muted block">{t('Dominant Palette', 'الألوان الرئيسية')}</span>
                  <div className="flex items-center gap-1 mt-1">
                    {tshirtSpecs.dominantColors.map((hex) => (
                      <span
                        key={hex}
                        className="w-4 h-4 rounded-full border border-outline"
                        style={{ backgroundColor: hex }}
                        title={hex}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right 5 Cols: Score, DFM Issues, Recommendation */}
        <div className="lg:col-span-5 space-y-5">
          {/* Score Card */}
          <div className="p-5 rounded-2xl bg-white border border-outline-variant shadow-subtle">
            {manufacturabilityScore < 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-heading font-bold text-charcoal-muted uppercase tracking-wider block">
                    {t('Manufacturability Score', 'درجة الجاهزية للتصنيع')}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-sand text-charcoal font-heading font-bold text-xs">
                    {t('Not Scored', 'لم يتم التقييم')}
                  </span>
                </div>
                <p className="text-xs font-heading font-bold text-burgundy">
                  {t(
                    'Not scored: export STL for full mesh & DFM checks',
                    'لم يتم التقييم الرقمي: صدّر ملف STL للفحص الهندسي الكامل'
                  )}
                </p>
                <p className="text-[11px] text-charcoal-muted leading-relaxed">
                  {language === 'ar'
                    ? activeProject.analysis.limitationsDisclaimerAr
                    : activeProject.analysis.limitationsDisclaimer}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <span className="text-[11px] font-heading font-bold text-charcoal-muted uppercase tracking-wider block">
                      {t('Manufacturability Score', 'درجة الجاهزية للتصنيع')}
                    </span>
                    <span className="text-2xl font-heading font-extrabold text-charcoal font-mono tabular-nums">
                      {manufacturabilityScore}%
                    </span>
                  </div>
                  <div
                    className={`px-3 py-1.5 rounded-xl font-heading font-bold text-xs ${
                      manufacturabilityScore >= 85
                        ? 'bg-mfg-success-bg text-on-success-container'
                        : 'bg-mfg-warning-bg text-on-warning-container'
                    }`}
                  >
                    {manufacturabilityScore >= 85 ? t('Ready for Quoting', 'جاهز للتسعير') : t('Needs Review', 'يحتاج مراجعة')}
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-canvas overflow-hidden">
                  <div
                    className={`h-full rounded-full ${manufacturabilityScore >= 85 ? 'bg-mfg-success' : 'bg-mfg-warning'}`}
                    style={{ width: `${manufacturabilityScore}%` }}
                  />
                </div>
                <p className="text-[11px] text-charcoal-muted mt-2.5 leading-relaxed">
                  {language === 'ar'
                    ? activeProject.analysis.limitationsDisclaimerAr
                    : activeProject.analysis.limitationsDisclaimer}
                </p>
              </>
            )}
          </div>

          {/* Issues List */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-heading font-bold text-charcoal uppercase tracking-wider">
              {t('Detected Findings', 'الملاحظات المكتشفة')} ({issues.length})
            </h3>
            {issues.map((issue) => {
              const isSelected = selectedIssue?.id === issue.id;
              return (
                <div
                  key={issue.id}
                  onClick={() => setSelectedIssue(issue)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-burgundy bg-burgundy-container/40'
                      : 'border-outline-variant bg-white hover:border-outline'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        issue.severity === 'critical'
                          ? 'bg-mfg-error-bg text-mfg-error'
                          : issue.severity === 'warning'
                          ? 'bg-mfg-warning-bg text-on-warning-container'
                          : 'bg-burgundy-container text-burgundy'
                      }`}
                    >
                      {severityLabel(issue.severity)}
                    </span>
                    <h4 className="text-xs font-heading font-bold text-charcoal">
                      {language === 'ar' ? issue.titleAr : issue.name}
                    </h4>
                  </div>
                  <p className="text-xs text-charcoal-muted mt-1.5 leading-relaxed">
                    {language === 'ar' ? issue.descriptionAr : issue.description}
                  </p>
                  {isSelected && (
                    <div className="mt-2.5 pt-2.5 border-t border-outline-variant space-y-1.5 text-xs">
                      <div>
                        <span className="font-bold text-burgundy">{t('Why it matters: ', 'الأهمية: ')}</span>
                        <span className="text-charcoal-muted">
                          {language === 'ar' ? issue.whyItMattersAr : issue.whyItMatters}
                        </span>
                      </div>
                      <div>
                        <span className="font-bold text-mfg-success">{t('Suggested fix: ', 'الحل المقترح: ')}</span>
                        <span className="text-charcoal-muted">
                          {language === 'ar' ? issue.suggestedCorrectionAr : issue.suggestedCorrection}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Process Trade-Off Recommendation */}
          <div className="p-5 rounded-2xl bg-sand border border-outline space-y-3">
            <div className="flex items-center gap-2 text-xs font-heading font-bold text-charcoal">
              <Sparkles className="w-4 h-4 text-burgundy" />
              <span>{t('Process Trade-Off Recommendation', 'مقارنة أسلوب التصنيع الأنسب')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-white border border-outline-variant">
                <span className="text-[10px] font-bold text-mfg-success uppercase block">
                  {t('Recommended', 'الموصى به')}
                </span>
                <span className="font-heading font-bold text-charcoal mt-0.5 block">
                  {language === 'ar' ? activeProject.analysis.recommendedMethodAr : recommendedMethod}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-white border border-outline-variant">
                <span className="text-[10px] font-bold text-charcoal-muted uppercase block">
                  {t('Alternative', 'البديل')}
                </span>
                <span className="font-heading font-bold text-charcoal mt-0.5 block">
                  {language === 'ar' ? activeProject.analysis.alternativeMethodAr : alternativeMethod}
                </span>
              </div>
            </div>
            <p className="text-xs text-sand-dark leading-relaxed">
              {language === 'ar'
                ? activeProject.analysis.recommendationExplanationAr
                : activeProject.analysis.recommendationExplanation}
            </p>
          </div>
        </div>
      </div>

      {/* Live Transparent EGP Cost Estimation Engine */}
      <div className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-outline-variant pb-4">
          <div>
            <h2 className="text-base font-heading font-bold text-charcoal flex items-center gap-2">
              <Coins className="w-5 h-5 text-burgundy" />
              <span>{t('Transparent AI Cost Estimation (EGP)', 'محرك تقدير التكلفة الشفاف بالجنيه المصري')}</span>
            </h2>
            <p className="text-xs text-charcoal-muted">
              {t(
                'Adjust material or batch quantity below to recalculate EGP unit & total pricing instantly',
                'عدّل الخامة أو الكمية أدناه لإعادة حساب تكلفة القطعة والإجمالي فوراً'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={editMaterial}
              onChange={(e) => setEditMaterial(e.target.value)}
              aria-label={t('Select material', 'اختر الخامة')}
              className="px-3 py-2 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal focus:outline-none focus:border-burgundy"
            >
              {(MATERIAL_OPTIONS[activeProject.category]?.includes(editMaterial)
                ? MATERIAL_OPTIONS[activeProject.category]
                : [editMaterial, ...(MATERIAL_OPTIONS[activeProject.category] || [])]
              ).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={5000}
              value={editQty}
              onChange={(e) => setEditQty(Math.max(1, Number(e.target.value) || 1))}
              aria-label={t('Quantity', 'الكمية')}
              className="w-20 px-3 py-2 rounded-xl bg-canvas border border-outline-variant text-xs font-mono text-charcoal tabular-nums focus:outline-none focus:border-burgundy"
            />
            <button
              type="button"
              onClick={handleRecalculate}
              disabled={updatingEst}
              className="px-3.5 py-2 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-xs font-heading font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updatingEst ? 'animate-spin' : ''}`} />
              <span>{t('Save Estimate', 'حفظ التقدير')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="p-4 rounded-xl bg-canvas border border-outline-variant">
            <span className="text-xs text-charcoal-muted block">{t('Material Cost', 'تكلفة الخامة')}</span>
            <span className="text-base font-mono font-bold text-charcoal mt-1 block tabular-nums">
              <bdi dir="ltr">{liveEstimate.materialCostEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-canvas border border-outline-variant">
            <span className="text-[11px] text-charcoal-muted block">
              {isApparel ? t('Printing & Press', 'تكلفة الطباعة') : t('Machine Time', 'تشغيل الماكينة')}
            </span>
            <span className="text-base font-mono font-bold text-charcoal mt-1 block tabular-nums">
              <bdi dir="ltr">{liveEstimate.machineTimeCostEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-canvas border border-outline-variant">
            <span className="text-xs text-charcoal-muted block">{t('Setup Fee', 'رسوم التجهيز')}</span>
            <span className="text-base font-mono font-bold text-charcoal mt-1 block tabular-nums">
              <bdi dir="ltr">{liveEstimate.setupCostEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-canvas border border-outline-variant">
            <span className="text-xs text-charcoal-muted block">{t('Finishing / Discount', 'التشطيب والخصم')}</span>
            <span className="text-base font-mono font-bold text-charcoal mt-1 block tabular-nums">
              <bdi dir="ltr">+{liveEstimate.finishingCostEgp} / -{liveEstimate.volumeDiscountEgp}</bdi> {t('EGP', 'ج.م')}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-burgundy text-white col-span-2 md:col-span-1">
            <span className="text-xs text-white/80 block">{t('Estimated Unit / Total', 'تقدير القطعة / الإجمالي')}</span>
            <span className="text-lg font-mono font-bold text-sand mt-1 block tabular-nums">
              <bdi dir="ltr">{liveEstimate.unitPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
            </span>
            <span className="text-[11px] font-mono text-white/85 block tabular-nums">
              {t('Total', 'الإجمالي')} (<bdi dir="ltr">{Math.max(1, editQty)}</bdi>):{' '}
              <bdi dir="ltr">{liveEstimate.totalPriceEgp.toLocaleString()}</bdi> {t('EGP', 'ج.م')}
            </span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-canvas border border-outline-variant text-xs text-charcoal-muted flex items-start gap-2">
          <Info className="w-4 h-4 text-burgundy shrink-0 mt-0.5" />
          <p>
            {t(
              'Preliminary AI estimate (Demo rules): Final binding pricing is confirmed only when an Egyptian manufacturer submits an official quotation.',
              'تنويه: هذه الأرقام تقديرات مبدئية إرشادية وليست عرض سعر نهائي ملزم من المصنع.'
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
