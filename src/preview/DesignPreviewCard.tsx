import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Download,
  Maximize2,
  Sparkles,
  FileSearch,
  Send,
  FlipHorizontal2,
  Shirt,
} from 'lucide-react';
import {
  ApparelColorId,
  CncFinish,
  CncMaterial,
  DesignSpec,
  Print3dMaterial,
} from '../types';
import { useApp } from '../context/AppContext';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import {
  APPAREL_COLORS,
  APPAREL_PRODUCTS,
  buildApparelPayloadFromSpec,
  getApparelFontCss,
  getGarmentMockupSrc,
  mapHexToColorId,
  renderApparelCompositeThumbnail,
  resolveGarmentColorMeta,
} from '../components/apparel/apparelCatalog';
import type { PreviewStageHandle } from './PreviewStage';

const LazyPreviewStage = lazy(() => import('./PreviewStage'));

const APPAREL_SWATCHES: Array<{ id: ApparelColorId; hex: string; en: string; ar: string }> =
  APPAREL_COLORS.map((c) => ({ id: c.id, hex: c.hex, en: c.nameEn, ar: c.nameAr }));

const PRINT3D_MATERIALS: Print3dMaterial[] = ['Nylon PA-CF', 'PLA', 'PETG', 'ABS', 'Resin'];
const CNC_MATERIALS: CncMaterial[] = ['Al 6061-T6', 'Brass', 'Stainless 304', 'Steel 1045'];
const CNC_FINISHES: Array<{ key: CncFinish; en: string; ar: string }> = [
  { key: 'as-machined', en: 'Machined', ar: 'مُشغّل' },
  { key: 'bead-blasted', en: 'Bead Blast', ar: 'رملي مطفي' },
  { key: 'anodized-burgundy', en: 'Anodized Burgundy', ar: 'أنودايز نبيتي' },
  { key: 'anodized-black', en: 'Anodized Black', ar: 'أنودايز أسود' },
];

interface DesignPreviewCardProps {
  spec: DesignSpec;
  compact?: boolean;
  onRefineRequest?: (spec: DesignSpec) => void;
}

export const DesignPreviewCard: React.FC<DesignPreviewCardProps> = ({
  spec: initialSpec,
  compact = true,
  onRefineRequest,
}) => {
  const {
    language,
    t,
    openStudioWithSpec,
    openApparelStudio,
    setActiveStudioSpec,
    inspectDesignSpec,
    requestQuotesFromSpec,
    openMasnaChat,
  } = useApp();

  const [localSpec, setLocalSpec] = useState<DesignSpec>(initialSpec);
  const [viewSide, setViewSide] = useState<'front' | 'back'>(
    initialSpec.category === 'tshirt' && initialSpec.placement === 'back' ? 'back' : 'front'
  );
  const stageRef = useRef<PreviewStageHandle | null>(null);

  useEffect(() => {
    setLocalSpec(initialSpec);
    if (initialSpec.category === 'tshirt') {
      setViewSide(initialSpec.placement === 'back' ? 'back' : 'front');
    }
  }, [initialSpec]);

  const updateSpec = (next: DesignSpec) => {
    setLocalSpec(next);
    setActiveStudioSpec(next);
  };

  const handleRefine = () => {
    setActiveStudioSpec(localSpec);
    if (onRefineRequest) {
      onRefineRequest(localSpec);
      return;
    }
    const specJson = JSON.stringify(localSpec);
    openMasnaChat(
      language === 'ar'
        ? `أريد تعديل هذا التصميم الحالي (${specJson}): اقترح تحسيناً أو اسألني ما أريد تغييره.`
        : `Refine my current design (${specJson}) — suggest an upgrade or ask what I want to change next.`
    );
  };

  const stageHeight = compact ? '235px' : '340px';

  return (
    <div className="mt-2.5 rounded-2xl bg-white border border-outline-variant shadow-subtle overflow-hidden text-xs">
      {/* Top Studio Header Bar */}
      <div className="px-3 py-2 bg-canvas border-b border-outline-variant flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-burgundy shrink-0" />
          <span className="font-heading font-bold text-[11px] text-charcoal truncate">
            {localSpec.category === 'tshirt'
              ? t(
                  `Live Apparel Studio · ${localSpec.garment.toUpperCase()} (${localSpec.print})`,
                  `معاينة حية للملابس · ${localSpec.garment === 'hoodie' ? 'هودي' : 'تيشيرت'} (${localSpec.print})`
                )
              : localSpec.category === 'cnc'
              ? t(
                  `CNC Billet Preview · ${localSpec.material}`,
                  `معاينة CNC · ${localSpec.material}`
                )
              : t(
                  `3D Print Preview · ${localSpec.material}`,
                  `معاينة طباعة 3D · ${localSpec.material}`
                )}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {localSpec.category === 'tshirt' && (
            <button
              type="button"
              onClick={() => setViewSide((prev) => (prev === 'front' ? 'back' : 'front'))}
              className="px-2 py-1 rounded-lg bg-white border border-outline-variant hover:border-burgundy text-[10px] font-heading font-bold text-charcoal inline-flex items-center gap-1 transition-colors"
              title={t('Flip Front / Back', 'تبديل الأمام / الخلف')}
            >
              <FlipHorizontal2 className="w-3 h-3 text-burgundy" />
              <span>{viewSide === 'front' ? t('Back', 'الخلف') : t('Front', 'الأمام')}</span>
            </button>
          )}

          {compact && (
            <button
              type="button"
              onClick={() => openStudioWithSpec(localSpec)}
              className="p-1.5 rounded-lg bg-white border border-outline-variant hover:border-burgundy text-charcoal-muted hover:text-burgundy transition-colors"
              title={t('Expand in Studio Panel', 'تكبير في لوحة الاستوديو')}
              aria-label={t('Expand in Studio Panel', 'تكبير في لوحة الاستوديو')}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 2D Photorealistic Studio Mockup for Apparel, 3D Viewport for CAD/CNC */}
      {localSpec.category === 'tshirt' ? (
        (() => {
          const garmentType = localSpec.garment === 'hoodie' ? 'hoodie' : 'tshirt';
          const colorId = mapHexToColorId(localSpec.color);
          const colorMeta = resolveGarmentColorMeta(colorId, colorId === 'custom' ? localSpec.color : undefined);
          const productSpec = APPAREL_PRODUCTS[garmentType];
          const zone = productSpec.zones[viewSide];
          const showDesignOnThisSide =
            (viewSide === 'back' && localSpec.placement === 'back') ||
            (viewSide === 'front' && localSpec.placement !== 'back');

          return (
            <div
              dir="ltr"
              className="relative w-full bg-canvas flex flex-col items-center justify-center p-3 select-none"
              style={{ minHeight: compact ? '240px' : '330px' }}
            >
              <div
                className={`relative w-full ${
                  garmentType === 'tshirt' ? 'max-w-[225px] aspect-square' : 'max-w-[195px] aspect-[3/4]'
                } flex items-center justify-center`}
              >
                <img
                  src={getGarmentMockupSrc(garmentType, viewSide, colorId)}
                  alt={`${productSpec.nameEn} ${viewSide} ${colorMeta.nameEn}`}
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_12px_20px_rgba(45,45,45,0.14)]"
                />

                {showDesignOnThisSide && (
                  <div
                    style={{
                      left: `${zone.leftPct}%`,
                      top: `${zone.topPct}%`,
                      width: `${zone.widthPct}%`,
                      height: `${zone.heightPct}%`,
                    }}
                    className="absolute flex flex-col items-center justify-center text-center pointer-events-none px-1"
                  >
                    {localSpec.lines.map((line, idx) => (
                      <span
                        key={`${line.text}-${idx}`}
                        dir={/[\u0600-\u06FF]/.test(line.text) ? 'rtl' : 'ltr'}
                        style={{
                          fontFamily: getApparelFontCss(line.font, line.text),
                          color: line.color,
                          fontSize: `${Math.max(9, Math.round(11 * line.size))}px`,
                          fontWeight: 800,
                          lineHeight: 1.15,
                          textShadow: colorMeta.isDark
                            ? '0 1px 2px rgba(0,0,0,0.45)'
                            : 'none',
                        }}
                        className="block max-w-full whitespace-nowrap"
                      >
                        {line.text}
                      </span>
                    ))}
                    {localSpec.graphic !== 'none' && localSpec.lines.length === 0 && (
                      <span
                        style={{ color: colorMeta.isDark ? '#FAF7F2' : '#7A0F2E' }}
                        className="text-[10px] font-mono font-bold uppercase tracking-widest border border-current px-1.5 py-0.5 rounded"
                      >
                        {localSpec.graphic}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-1 flex items-center gap-2 text-[10px] font-mono text-charcoal-muted">
                <span>
                  {garmentType === 'hoodie' ? '340 GSM Fleece' : '220 GSM Cotton'}
                </span>
                <span>•</span>
                <span>{localSpec.print}</span>
              </div>
            </div>
          );
        })()
      ) : (
        <ErrorBoundary compact>
          <Suspense
            fallback={
              <div
                className="w-full bg-canvas flex flex-col items-center justify-center gap-2"
                style={{ height: stageHeight }}
              >
                <div className="w-6 h-6 border-2 border-burgundy border-t-transparent rounded-full animate-spin" />
                <span className="text-[11px] font-mono text-charcoal-muted">
                  {t('Rendering studio lighting...', 'جاري تجهيز الإضاءة الواقعية...')}
                </span>
              </div>
            }
          >
            <LazyPreviewStage
              ref={stageRef}
              spec={localSpec}
              language={language}
              height={stageHeight}
              viewSide={viewSide}
              showRotateHint
              showDimensionCallouts={!compact}
              showDisclaimer
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Live Swatches & Finish Controls (Zero Re-Prompting Needed) */}
      <div className="px-3 py-2.5 bg-white border-t border-outline-variant space-y-2.5">
        {localSpec.category === 'tshirt' && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {APPAREL_SWATCHES.map((sw) => {
                const isSelected = localSpec.color.toUpperCase() === sw.hex;
                return (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => {
                      const isLight = sw.id === 'white' || sw.id === 'beige' || sw.id === 'gray';
                      const updatedLines = localSpec.lines.map((ln) => ({
                        ...ln,
                        color:
                          isLight && (ln.color.toUpperCase() === '#FFFFFF' || ln.color.toUpperCase() === '#FAF7F2')
                            ? '#1E2022'
                            : !isLight && (ln.color.toUpperCase() === '#1E2022' || ln.color.toUpperCase() === '#1A1A1D')
                            ? '#FFFFFF'
                            : ln.color,
                      }));
                      updateSpec({ ...localSpec, color: sw.hex, lines: updatedLines });
                    }}
                    className={`w-5 h-5 rounded-full border transition-transform ${
                      isSelected ? 'ring-2 ring-burgundy scale-110 border-white' : 'border-outline'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                    title={language === 'ar' ? sw.ar : sw.en}
                    aria-label={language === 'ar' ? sw.ar : sw.en}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              {(['tee', 'hoodie'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    updateSpec({
                      ...localSpec,
                      garment: g,
                      print: g === 'hoodie' ? 'DTF' : localSpec.print === 'DTF' ? 'DTG' : localSpec.print,
                    })
                  }
                  className={`px-2 py-0.5 rounded-md text-[10px] font-heading font-bold border transition-colors ${
                    localSpec.garment === g
                      ? 'bg-burgundy text-white border-burgundy'
                      : 'bg-canvas text-charcoal border-outline-variant'
                  }`}
                >
                  {g === 'tee' ? t('Tee', 'تيشيرت') : t('Hoodie', 'هودي')}
                </button>
              ))}
            </div>
          </div>
        )}

        {localSpec.category === '3d' && (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex flex-wrap items-center gap-1">
              {PRINT3D_MATERIALS.map((mat) => (
                <button
                  key={mat}
                  type="button"
                  onClick={() => {
                    const nextHex =
                      mat === 'Nylon PA-CF'
                        ? '#2B3036'
                        : mat === 'Resin'
                        ? '#D8CFC2'
                        : localSpec.color;
                    updateSpec({ ...localSpec, material: mat, color: nextHex });
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border transition-colors ${
                    localSpec.material === mat
                      ? 'bg-burgundy text-white border-burgundy'
                      : 'bg-canvas text-charcoal border-outline-variant'
                  }`}
                >
                  {mat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {['#2B3036', '#7A0F2E', '#1B2A49', '#D8CFC2'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => updateSpec({ ...localSpec, color: hex })}
                  className={`w-4 h-4 rounded-full border ${
                    localSpec.color.toUpperCase() === hex ? 'ring-2 ring-burgundy border-white' : 'border-outline'
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={hex}
                />
              ))}
            </div>
          </div>
        )}

        {localSpec.category === 'cnc' && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {CNC_MATERIALS.map((mat) => (
                <button
                  key={mat}
                  type="button"
                  onClick={() => updateSpec({ ...localSpec, material: mat })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border transition-colors ${
                    localSpec.material === mat
                      ? 'bg-burgundy text-white border-burgundy'
                      : 'bg-canvas text-charcoal border-outline-variant'
                  }`}
                >
                  {mat}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {CNC_FINISHES.map((fin) => (
                <button
                  key={fin.key}
                  type="button"
                  onClick={() => updateSpec({ ...localSpec, finish: fin.key })}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-heading font-semibold border transition-colors ${
                    localSpec.finish === fin.key
                      ? 'bg-burgundy-container text-burgundy border-burgundy font-bold'
                      : 'bg-canvas text-charcoal-muted border-outline-variant'
                  }`}
                >
                  {language === 'ar' ? fin.ar : fin.en}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Secondary Utility Row: Download 2x PNG + Edit in Apparel Studio / Refine */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-outline-variant/60">
          <button
            type="button"
            onClick={async () => {
              if (localSpec.category === 'tshirt') {
                const converted = buildApparelPayloadFromSpec(localSpec);
                const thumb = await renderApparelCompositeThumbnail(
                  converted.garment,
                  viewSide,
                  converted.colorId,
                  viewSide === 'back' ? converted.backLayer : converted.frontLayer,
                  900,
                  viewSide === 'back' ? converted.backTextLayers : converted.frontTextLayers,
                  converted.colorHex
                );
                if (thumb) {
                  const link = document.createElement('a');
                  link.href = thumb;
                  link.download = `masna3ak-${converted.garment}-${converted.colorId}.webp`;
                  link.click();
                }
              } else {
                stageRef.current?.exportPng2x();
              }
            }}
            className="px-2.5 py-1.5 rounded-lg bg-canvas hover:bg-sand/50 border border-outline-variant text-[11px] font-heading font-semibold text-charcoal inline-flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3 h-3 text-burgundy" />
            <span>{t('Download preview (PNG)', 'تنزيل المعاينة')}</span>
          </button>

          {localSpec.category === 'tshirt' && (
            <button
              type="button"
              onClick={() => openApparelStudio(buildApparelPayloadFromSpec(localSpec))}
              className="px-2.5 py-1.5 rounded-lg bg-sand/70 hover:bg-sand text-[11px] font-heading font-bold text-charcoal inline-flex items-center gap-1 transition-colors"
            >
              <Shirt className="w-3 h-3 text-burgundy" />
              <span>{t('Edit in Apparel Studio', 'فتح في استوديو الملابس')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRefine}
            className="px-2.5 py-1.5 rounded-lg bg-burgundy-container/60 hover:bg-burgundy-container text-[11px] font-heading font-bold text-burgundy inline-flex items-center gap-1 transition-colors"
          >
            <Sparkles className="w-3 h-3" />
            <span>{t('Refine with Masna', 'تعديل مع مصنع')}</span>
          </button>
        </div>

        {/* Primary Manufacturing Action Buttons */}
        <div className={compact ? 'grid grid-cols-1 gap-1.5' : 'flex flex-col sm:flex-row gap-1.5'}>
          <button
            type="button"
            onClick={() => inspectDesignSpec(localSpec)}
            className="flex-1 py-2 px-2.5 rounded-xl bg-white hover:border-burgundy border border-outline text-[11px] font-heading font-bold text-charcoal inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <FileSearch className="w-3.5 h-3.5 text-burgundy shrink-0" />
            <span>{t('Get AI manufacturability check', 'فحص القابلية للتصنيع')}</span>
          </button>

          <button
            type="button"
            onClick={() => requestQuotesFromSpec(localSpec)}
            className="py-2 px-3.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white text-[11px] font-heading font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-subtle"
          >
            <Send className="w-3 h-3 text-sand shrink-0 rtl:-scale-x-100" />
            <span>{t('Request quotes', 'اطلب عروض أسعار')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
