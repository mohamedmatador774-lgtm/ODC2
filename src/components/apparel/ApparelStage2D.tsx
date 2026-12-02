import React, { useEffect, useRef, useState } from 'react';
import { RotateCw, Maximize2, Upload, Sparkles } from 'lucide-react';
import {
  ApparelArtworkLayer,
  ApparelColorId,
  ApparelGarmentSize,
  ApparelGarmentType,
  ApparelSide,
  ApparelTextLayer,
} from '../../types';
import {
  APPAREL_PRODUCTS,
  APPAREL_SIZE_SPECS,
  getApparelFontStyle,
  getGarmentMockupSrc,
  renderTintedGarmentDataUrl,
  resolveGarmentColorMeta,
} from './apparelCatalog';
import { useApp } from '../../context/AppContext';

export type ApparelSelectedItem = { kind: 'image' | 'text'; id: string } | null;

interface ApparelStage2DProps {
  garment: ApparelGarmentType;
  colorId: ApparelColorId;
  customColorHex?: string;
  selectedSize?: ApparelGarmentSize;
  side: ApparelSide;
  onChangeSide: (side: ApparelSide) => void;
  frontLayer: ApparelArtworkLayer | null;
  backLayer: ApparelArtworkLayer | null;
  frontTextLayers?: ApparelTextLayer[];
  backTextLayers?: ApparelTextLayer[];
  selectedItem?: ApparelSelectedItem;
  onSelectItem?: (item: ApparelSelectedItem) => void;
  onUpdateLayer: (patch: Partial<ApparelArtworkLayer>) => void;
  onUpdateTextLayer?: (id: string, patch: Partial<ApparelTextLayer>) => void;
  onTriggerUpload: () => void;
}

type DragMode = 'move' | 'resize' | 'rotate' | null;

export const ApparelStage2D: React.FC<ApparelStage2DProps> = ({
  garment,
  colorId,
  customColorHex,
  selectedSize = 'M',
  side,
  onChangeSide,
  frontLayer,
  backLayer,
  frontTextLayers = [],
  backTextLayers = [],
  selectedItem,
  onSelectItem,
  onUpdateLayer,
  onUpdateTextLayer,
  onTriggerUpload,
}) => {
  const { t, language } = useApp();
  const productSpec = APPAREL_PRODUCTS[garment];
  const colorMeta = resolveGarmentColorMeta(colorId, customColorHex);
  const sizeSpec = APPAREL_SIZE_SPECS[selectedSize] || APPAREL_SIZE_SPECS.M;
  const zone = productSpec.zones[side];
  const scaledMaxW = Number((zone.maxWidthCm * sizeSpec.printScaleFactor).toFixed(1));
  const scaledMaxH = Number((zone.maxHeightCm * sizeSpec.printScaleFactor).toFixed(1));
  const activeLayer = side === 'front' ? frontLayer : backLayer;
  const activeTextLayers = side === 'front' ? frontTextLayers : backTextLayers;

  const [tintedState, setTintedState] = useState<{ sideKey: string; url: string } | null>(null);
  const currentSideKey = `${garment}-${side}`;

  useEffect(() => {
    if (colorId !== 'custom') {
      setTintedState(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      renderTintedGarmentDataUrl(garment, side, colorMeta.hex, 900)
        .then((url) => {
          if (!cancelled) {
            setTintedState({ sideKey: currentSideKey, url });
          }
        })
        .catch(() => {
          // Keep white studio fallback on decode error
        });
    }, 18);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [garment, side, colorId, colorMeta.hex, currentSideKey]);

  const zoneRef = useRef<HTMLDivElement | null>(null);
  const [dragMode, setDragMode] = useState<DragMode>(null);
  const [internalSelected, setInternalSelected] = useState<ApparelSelectedItem>(null);
  const [snapX, setSnapX] = useState<boolean>(false);
  const [snapY, setSnapY] = useState<boolean>(false);

  const effectiveSelected =
    selectedItem !== undefined ? selectedItem : internalSelected;
  const selectItem = (item: ApparelSelectedItem) => {
    setInternalSelected(item);
    onSelectItem?.(item);
  };

  const dragOriginRef = useRef<{
    targetKind: 'image' | 'text';
    targetId: string;
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
    startScale: number;
    startRot: number;
    centerPxX: number;
    centerPxY: number;
    startAngleRad: number;
  } | null>(null);

  const startDrag = (
    targetKind: 'image' | 'text',
    target: { id: string; x: number; y: number; scale: number; rotationDeg: number },
    mode: DragMode,
    e: React.PointerEvent
  ) => {
    if (!zoneRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    selectItem({ kind: targetKind, id: target.id });
    setDragMode(mode);

    const rect = zoneRef.current.getBoundingClientRect();
    const cx = rect.left + target.x * rect.width;
    const cy = rect.top + target.y * rect.height;

    dragOriginRef.current = {
      targetKind,
      targetId: target.id,
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: target.x,
      startY: target.y,
      startScale: target.scale,
      startRot: target.rotationDeg,
      centerPxX: cx,
      centerPxY: cy,
      startAngleRad: Math.atan2(e.clientY - cy, e.clientX - cx),
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragMode || !dragOriginRef.current || !zoneRef.current) return;
    const rect = zoneRef.current.getBoundingClientRect();
    const origin = dragOriginRef.current;

    const applyPatch = (patch: { x?: number; y?: number; scale?: number; rotationDeg?: number }) => {
      if (origin.targetKind === 'image') {
        onUpdateLayer(patch);
      } else {
        onUpdateTextLayer?.(origin.targetId, patch);
      }
    };

    if (dragMode === 'move') {
      const dxNorm = (e.clientX - origin.pointerX) / Math.max(1, rect.width);
      const dyNorm = (e.clientY - origin.pointerY) / Math.max(1, rect.height);
      let nextX = Math.max(0.1, Math.min(0.9, origin.startX + dxNorm));
      let nextY = Math.max(0.08, Math.min(0.92, origin.startY + dyNorm));

      const isCenteredX = Math.abs(nextX - 0.5) < 0.025;
      const isCenteredY = Math.abs(nextY - 0.45) < 0.025;
      if (isCenteredX) nextX = 0.5;
      if (isCenteredY) nextY = 0.45;
      setSnapX(isCenteredX);
      setSnapY(isCenteredY);

      applyPatch({ x: Number(nextX.toFixed(3)), y: Number(nextY.toFixed(3)) });
      return;
    }

    if (dragMode === 'resize') {
      const startDist = Math.hypot(
        origin.pointerX - origin.centerPxX,
        origin.pointerY - origin.centerPxY
      );
      const currentDist = Math.hypot(
        e.clientX - origin.centerPxX,
        e.clientY - origin.centerPxY
      );
      const ratio = startDist > 8 ? currentDist / startDist : 1;
      const maxScale = origin.targetKind === 'text' ? 1.8 : 1.0;
      const minScale = origin.targetKind === 'text' ? 0.45 : 0.16;
      const nextScale = Math.max(minScale, Math.min(maxScale, origin.startScale * ratio));
      applyPatch({ scale: Number(nextScale.toFixed(3)) });
      return;
    }

    if (dragMode === 'rotate') {
      const angleRad = Math.atan2(
        e.clientY - origin.centerPxY,
        e.clientX - origin.centerPxX
      );
      const deltaDeg = ((angleRad - origin.startAngleRad) * 180) / Math.PI;
      let nextDeg = Math.round(origin.startRot + deltaDeg);
      if (nextDeg > 180) nextDeg -= 360;
      if (nextDeg < -180) nextDeg += 360;
      if (Math.abs(nextDeg) < 4) nextDeg = 0;
      applyPatch({ rotationDeg: nextDeg });
    }
  };

  const endDrag = () => {
    setDragMode(null);
    setSnapX(false);
    setSnapY(false);
    dragOriginRef.current = null;
  };

  const artworkAspect =
    activeLayer && activeLayer.naturalWidth > 0
      ? activeLayer.naturalWidth / activeLayer.naturalHeight
      : 1;
  const hasAnyContentOnSide = Boolean(activeLayer) || activeTextLayers.length > 0;

  return (
    <div className="rounded-2xl bg-white border border-outline-variant shadow-subtle overflow-hidden flex flex-col">
      {/* Stage Top Bar: Front / Back Toggle + Studio Context */}
      <div className="px-4 py-3 border-b border-outline-variant bg-canvas/70 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-white border border-outline-variant shadow-subtle">
          {(['front', 'back'] as ApparelSide[]).map((s) => {
            const hasSideArt =
              s === 'front'
                ? Boolean(frontLayer) || frontTextLayers.length > 0
                : Boolean(backLayer) || backTextLayers.length > 0;
            const active = side === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  onChangeSide(s);
                  selectItem(null);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-heading font-bold flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-burgundy text-white shadow-subtle'
                    : 'text-charcoal-muted hover:text-charcoal'
                }`}
              >
                <span>{s === 'front' ? t('FRONT', 'الأمام') : t('BACK', 'الخلف')}</span>
                {hasSideArt && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-sand' : 'bg-burgundy'
                    }`}
                    title={t('Artwork or text placed on this side', 'يوجد تصميم أو نص على هذه الجهة')}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-charcoal-muted">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-outline-variant">
            <span
              className="w-2.5 h-2.5 rounded-full border border-outline"
              style={{ backgroundColor: colorMeta.hex }}
            />
            <span>{t(colorMeta.nameEn, colorMeta.nameAr)}</span>
          </span>
          <span className="hidden sm:inline px-2.5 py-1 rounded-full bg-white border border-outline-variant">
            {language === 'ar' ? (
              <>
                <bdi dir="ltr">{selectedSize}</bdi> • أقصى مساحة <bdi dir="ltr">{scaledMaxW} × {scaledMaxH}</bdi> سم
              </>
            ) : (
              `Size ${selectedSize} • ${scaledMaxW} × ${scaledMaxH} cm Max Print`
            )}
          </span>
        </div>
      </div>

      {/* Main Centered Interactive Garment Canvas */}
      <div
        dir="ltr"
        onClick={() => selectItem(null)}
        className="relative bg-canvas flex items-center justify-center p-4 sm:p-8 min-h-[420px] sm:min-h-[540px] select-none"
      >
        <div
          className={`relative w-full ${
            garment === 'tshirt' ? 'max-w-[490px] aspect-square' : 'max-w-[420px] aspect-[3/4]'
          } flex items-center justify-center`}
        >
          {/* Photorealistic Studio Garment Mockup PNG (with luminance-preserving cloth tint for custom hex) */}
          <img
            src={
              colorId === 'custom' && tintedState?.sideKey === currentSideKey
                ? tintedState.url
                : getGarmentMockupSrc(garment, side, colorId)
            }
            alt={`${productSpec.nameEn} ${side} ${colorMeta.nameEn}`}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_18px_28px_rgba(45,45,45,0.14)] transition-opacity duration-150"
          />

          {/* Interactive Printable Safe-Zone Container */}
          <div
            ref={zoneRef}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            style={{
              left: `${zone.leftPct}%`,
              top: `${zone.topPct}%`,
              width: `${zone.widthPct}%`,
              height: `${zone.heightPct}%`,
            }}
            className={`absolute rounded-lg transition-colors ${
              hasAnyContentOnSide
                ? dragMode || effectiveSelected
                  ? 'border border-dashed border-burgundy/45'
                  : 'border border-transparent hover:border-dashed hover:border-burgundy/35'
                : 'border border-dashed border-charcoal/20 hover:border-burgundy/45'
            }`}
          >
            {/* Snap Guides when aligned to center */}
            {dragMode === 'move' && snapX && (
              <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-burgundy/75 pointer-events-none" />
            )}
            {dragMode === 'move' && snapY && (
              <div className="absolute inset-x-0 top-[45%] -translate-y-1/2 h-[1.5px] bg-burgundy/75 pointer-events-none" />
            )}

            {/* Empty Zone Prompt (subtle studio callout without pre-baked graphics) */}
            {!hasAnyContentOnSide && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTriggerUpload();
                }}
                className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-center p-2 group cursor-pointer"
              >
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center shadow-subtle transition-transform group-hover:scale-105 ${
                    colorMeta.isDark
                      ? 'bg-white/90 text-charcoal'
                      : 'bg-white/90 border border-outline-variant text-burgundy'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-heading font-bold shadow-subtle ${
                    colorMeta.isDark
                      ? 'bg-charcoal/85 text-white'
                      : 'bg-white/90 text-charcoal border border-outline-variant'
                  }`}
                >
                  {side === 'front'
                    ? t('Place Front Artwork or Add Text', 'أضف تصميم أو نص للأمام')
                    : t('Place Back Artwork or Add Text', 'أضف تصميم أو نص للخلف')}
                </span>
              </button>
            )}

            {/* Active Interactive Artwork Layer */}
            {activeLayer && (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  selectItem({ kind: 'image', id: activeLayer.id });
                }}
                onPointerDown={(e) => startDrag('image', activeLayer, 'move', e)}
                style={{
                  left: `${activeLayer.x * 100}%`,
                  top: `${activeLayer.y * 100}%`,
                  width: `${activeLayer.scale * 100}%`,
                  aspectRatio: String(artworkAspect),
                  transform: `translate(-50%, -50%) rotate(${activeLayer.rotationDeg}deg)`,
                  touchAction: 'none',
                }}
                className={`absolute cursor-grab active:cursor-grabbing ${
                  (effectiveSelected?.kind === 'image' && effectiveSelected.id === activeLayer.id) ||
                  (dragMode && dragOriginRef.current?.targetKind === 'image')
                    ? 'ring-1.5 ring-burgundy ring-offset-1 ring-offset-transparent'
                    : ''
                }`}
              >
                {/* Ink-on-fabric realistic blending (crisp vibrancy on dark cotton/fleece + multiply weave on light fabrics) */}
                <div className="relative w-full h-full">
                  <img
                    src={activeLayer.dataUrl}
                    alt={activeLayer.fileName}
                    draggable={false}
                    className={`w-full h-full object-contain pointer-events-none select-none ${
                      colorMeta.isDark
                        ? 'opacity-[0.97] drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.28)]'
                        : 'mix-blend-multiply opacity-[0.93]'
                    }`}
                  />
                  {colorMeta.isDark && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none bg-gradient-to-br from-white/[0.07] via-transparent to-black/[0.14] mix-blend-soft-light"
                    />
                  )}
                </div>

                {/* Transform Handles (Rotate + Corner Resize) */}
                {((effectiveSelected?.kind === 'image' && effectiveSelected.id === activeLayer.id) ||
                  (dragMode && dragOriginRef.current?.targetKind === 'image')) && (
                  <>
                    {/* Top Rotation Handle */}
                    <button
                      type="button"
                      aria-label={t('Rotate artwork', 'تدوير التصميم')}
                      onPointerDown={(e) => startDrag('image', activeLayer, 'rotate', e)}
                      style={{ touchAction: 'none' }}
                      className="absolute -top-7 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-white border border-burgundy text-burgundy shadow-elevated flex items-center justify-center cursor-ew-resize hover:bg-burgundy hover:text-white transition-colors"
                      title={t('Drag to rotate', 'اسحب للتدوير')}
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>

                    {/* Bottom-Right Resize Handle */}
                    <button
                      type="button"
                      aria-label={t('Resize artwork', 'تغيير حجم التصميم')}
                      onPointerDown={(e) => startDrag('image', activeLayer, 'resize', e)}
                      style={{ touchAction: 'none' }}
                      className="absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-md bg-burgundy text-white border border-white shadow-elevated flex items-center justify-center cursor-nwse-resize hover:scale-110 transition-transform"
                      title={t('Drag to resize', 'اسحب لتغيير الحجم')}
                    >
                      <Maximize2 className="w-2.5 h-2.5" />
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Custom Editable EN / AR Text Layers */}
            {activeTextLayers.map((tLayer) => {
              const isTextSelected =
                (effectiveSelected?.kind === 'text' && effectiveSelected.id === tLayer.id) ||
                (dragMode && dragOriginRef.current?.targetId === tLayer.id);
              const computedFontPx = Math.max(
                13,
                Math.round(28 * tLayer.scale * tLayer.size)
              );
              const isArabicText = /[\u0600-\u06FF]/.test(tLayer.text);
              const fontSpec = getApparelFontStyle(tLayer.font, tLayer.bold);

              return (
                <div
                  key={tLayer.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectItem({ kind: 'text', id: tLayer.id });
                  }}
                  onPointerDown={(e) => startDrag('text', tLayer, 'move', e)}
                  dir={isArabicText ? 'rtl' : 'ltr'}
                  style={{
                    left: `${tLayer.x * 100}%`,
                    top: `${tLayer.y * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${tLayer.rotationDeg}deg)`,
                    fontFamily: fontSpec.fontFamily,
                    fontSize: `${computedFontPx}px`,
                    fontWeight: fontSpec.fontWeight,
                    letterSpacing: fontSpec.letterSpacing,
                    color: tLayer.color,
                    lineHeight: 1.38,
                    touchAction: 'none',
                    textShadow: tLayer.outline
                      ? '0 0 4px rgba(26,26,29,0.75), 0 1px 2px rgba(0,0,0,0.55)'
                      : colorMeta.isDark
                      ? '0 1px 2px rgba(0,0,0,0.28)'
                      : 'none',
                  }}
                  className={`absolute px-2.5 py-1.5 rounded whitespace-nowrap cursor-grab active:cursor-grabbing select-none ${
                    isTextSelected
                      ? 'ring-1.5 ring-burgundy bg-burgundy/10'
                      : 'hover:ring-1 hover:ring-burgundy/40'
                  }`}
                >
                  {tLayer.text || t('Your Text', 'اكتب نصك')}

                  {isTextSelected && (
                    <>
                      <button
                        type="button"
                        aria-label={t('Rotate text', 'تدوير النص')}
                        onPointerDown={(e) => startDrag('text', tLayer, 'rotate', e)}
                        style={{ touchAction: 'none' }}
                        className="absolute -top-7 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-white border border-burgundy text-burgundy shadow-elevated flex items-center justify-center cursor-ew-resize hover:bg-burgundy hover:text-white transition-colors"
                        title={t('Drag to rotate', 'اسحب للتدوير')}
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('Resize text', 'تكبير أو تصغير النص')}
                        onPointerDown={(e) => startDrag('text', tLayer, 'resize', e)}
                        style={{ touchAction: 'none' }}
                        className="absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-md bg-burgundy text-white border border-white shadow-elevated flex items-center justify-center cursor-nwse-resize hover:scale-110 transition-transform"
                        title={t('Drag to scale', 'اسحب لتغيير الحجم')}
                      >
                        <Maximize2 className="w-2.5 h-2.5" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtle Bottom Studio Hint Bar */}
      <div className="px-4 py-2.5 border-t border-outline-variant bg-white flex flex-wrap items-center justify-between gap-2 text-[11px] text-charcoal-muted">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-burgundy shrink-0" />
          <span>
            {t(
              'Drag artwork to position inside print safe-zone, use corner handle to scale, or top knob to rotate.',
              'اسحب التصميم لتحريكه داخل منطقة الطباعة، واستخدم مقبض الزاوية للتكبير والمقبض العلوي للتدوير.'
            )}
          </span>
        </div>
        <span className="font-mono text-[10px]">
          {side === 'front' ? t('Side: Front Panel', 'الجهة: الأمام') : t('Side: Back Panel', 'الجهة: الخلف')}
        </span>
      </div>
    </div>
  );
};
