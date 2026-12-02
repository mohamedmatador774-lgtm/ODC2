import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Cpu,
  FileSearch,
  MoveHorizontal,
  PackageCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ErrorBoundary } from '../common/ErrorBoundary';
import {
  DEMO_BADGE_LABEL,
  HERO_SHOWCASE_ITEMS,
  HERO_TRUST_METRICS,
} from '../../data/catalogConstants';
import { DesignSpec } from '../../types';

const LazyPreviewStage = lazy(() => import('../../preview/PreviewStage'));

const HERO_SPECS: Record<'cnc' | '3d' | 'tshirt', DesignSpec> = {
  cnc: {
    category: 'cnc',
    preset: 'flange',
    material: 'Al 6061-T6',
    finish: 'as-machined',
  },
  '3d': {
    category: '3d',
    preset: 'bracket',
    material: 'Nylon PA-CF',
    color: '#2B3036',
  },
  tshirt: {
    category: 'tshirt',
    garment: 'tee',
    color: '#1B2A49',
    lines: [{ text: 'MASNA3AK', font: 'display', color: '#FFFFFF', size: 1.02 }],
    placement: 'chest-center',
    graphic: 'compass',
    print: 'DTF',
  },
};

/** Zero-network inline SVG poster for instant <2.5s LCP & zero CLS before Three.js hydrates. */
const HeroLcpPosterSvg: React.FC = () => (
  <svg
    viewBox="0 0 600 460"
    className="w-full h-full max-h-[460px] mx-auto"
    role="img"
    aria-label="CNC Billet Al 6061-T6 Impeller Hub Studio Poster"
  >
    <defs>
      <radialGradient id="heroShadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#2D2D2D" stopOpacity="0.22" />
        <stop offset="65%" stopColor="#2D2D2D" stopOpacity="0.06" />
        <stop offset="100%" stopColor="#2D2D2D" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="aluMetal" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#EFF3F7" />
        <stop offset="45%" stopColor="#B8C2CC" />
        <stop offset="100%" stopColor="#7A848E" />
      </linearGradient>
      <linearGradient id="burgundyAnodized" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#9E1C42" />
        <stop offset="50%" stopColor="#7A0F2E" />
        <stop offset="100%" stopColor="#400012" />
      </linearGradient>
    </defs>
    <ellipse cx="300" cy="340" rx="185" ry="38" fill="url(#heroShadow)" />
    <path
      d="M150,248 C150,210 215,190 300,190 C385,190 450,210 450,248 L450,278 C450,312 385,334 300,334 C215,334 150,312 150,278 Z"
      fill="url(#aluMetal)"
      stroke="#5F5E5E"
      strokeOpacity="0.35"
      strokeWidth="1.5"
    />
    <ellipse cx="300" cy="245" rx="148" ry="58" fill="url(#aluMetal)" stroke="#FFFFFF" strokeOpacity="0.6" />
    <ellipse cx="300" cy="222" rx="88" ry="36" fill="url(#aluMetal)" stroke="#5F5E5E" strokeOpacity="0.35" />
    <ellipse cx="300" cy="186" rx="56" ry="23" fill="url(#burgundyAnodized)" stroke="#FFFFFF" strokeOpacity="0.45" />
    <ellipse cx="300" cy="184" rx="33" ry="13" fill="#FAF7F2" stroke="#400012" strokeWidth="1.5" />
    <line x1="258" y1="70" x2="258" y2="395" stroke="#7A0F2E" strokeOpacity="0.55" strokeWidth="1.5" />
  </svg>
);

/** Zero-WebGL GPU-composited Apparel Split Stage (CAD Pattern Blueprint vs Cleaned Studio Cotton Tee). */
const HeroApparelSplitCard: React.FC<{
  language: 'en' | 'ar';
  autoSweep: boolean;
  reducedMotion: boolean;
}> = ({ language, autoSweep, reducedMotion }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cadLayerRef = useRef<HTMLDivElement | null>(null);
  const dividerRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);
  const isHoveredRef = useRef(false);
  const isVisibleRef = useRef(true);
  const splitRef = useRef(0.42);
  const rafRef = useRef<number>(0);
  const pointerRafRef = useRef<number>(0);

  const setSplitDom = (ratio: number) => {
    splitRef.current = ratio;
    const pct = `${(ratio * 100).toFixed(2)}%`;
    if (containerRef.current) containerRef.current.style.setProperty('--split-pct', pct);
    if (cadLayerRef.current) cadLayerRef.current.style.clipPath = `inset(0 calc(100% - ${pct}) 0 0)`;
    if (dividerRef.current) dividerRef.current.style.left = pct;
  };

  useEffect(() => {
    setSplitDom(0.42);
    if (reducedMotion || !autoSweep) return;

    let phase = 0;
    let last = performance.now();
    const tick = () => {
      rafRef.current = 0;
      if (!isVisibleRef.current || document.hidden) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!isDraggingRef.current && !isHoveredRef.current) {
        phase += dt * 0.65;
        setSplitDom(0.44 + Math.sin(phase) * 0.18);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(
      (entries) => {
        isVisibleRef.current = Boolean(entries[0]?.isIntersecting);
        if (isVisibleRef.current && !rafRef.current && !document.hidden) {
          last = performance.now();
          rafRef.current = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.05 }
    );
    if (containerRef.current) io.observe(containerRef.current);

    const onVis = () => {
      if (!document.hidden && isVisibleRef.current && !rafRef.current) {
        last = performance.now();
        rafRef.current = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [autoSweep, reducedMotion]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const clientX = e.clientX;
    const clientY = e.clientY;
    const target = e.currentTarget;
    if (pointerRafRef.current) return;
    pointerRafRef.current = requestAnimationFrame(() => {
      pointerRafRef.current = 0;
      const rect = target.getBoundingClientRect();
      if (isDraggingRef.current) {
        const next = Math.min(0.88, Math.max(0.12, (clientX - rect.left) / Math.max(1, rect.width)));
        setSplitDom(next);
        return;
      }
      if (!reducedMotion && tiltRef.current) {
        const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
        tiltRef.current.style.transform = `translate3d(${(nx * 5).toFixed(1)}px, ${(ny * 4).toFixed(1)}px, 0)`;
      }
    });
  };

  return (
    <div
      ref={containerRef}
      dir="ltr"
      onMouseEnter={() => {
        isHoveredRef.current = true;
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={() => {
        isDraggingRef.current = false;
      }}
      onPointerLeave={() => {
        isDraggingRef.current = false;
        isHoveredRef.current = false;
        if (tiltRef.current) tiltRef.current.style.transform = 'translate3d(0, 0, 0)';
      }}
      className="relative w-full h-full flex items-center justify-center select-none overflow-hidden"
    >
      {/* Subtle Studio Radial Contact Shadow (No heavy CSS filter: drop-shadow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 w-[58%] h-7 rounded-full"
        style={{
          background: 'radial-gradient(closest-side, rgba(26,26,29,0.22), rgba(26,26,29,0.06) 60%, transparent)',
        }}
      />

      <div
        ref={tiltRef}
        className="relative w-[min(86%,395px)] aspect-square flex items-center justify-center transition-transform duration-150 ease-out will-change-transform"
      >
        {/* Right Side: Photorealistic Cleaned Studio Egyptian Cotton Tee */}
        <div className="relative w-full h-full flex items-center justify-center">
          <img
            src="/mockups/apparel/tshirt-front-navy.png"
            alt={language === 'ar' ? 'تيشيرت قطن مصري كحلي 220 GSM' : 'Navy 220 GSM Combed Egyptian Cotton T-Shirt'}
            draggable={false}
            className="w-full h-full object-contain pointer-events-none select-none"
          />
          <div className="pointer-events-none absolute left-[31%] top-[27%] w-[38%] h-[42%] flex flex-col items-center justify-center text-center">
            <svg viewBox="0 0 64 64" className="w-10 h-10 mb-1.5 text-white/95" aria-hidden="true">
              <circle cx="32" cy="32" r="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 3" />
              <polygon points="32,12 38,32 32,52 26,32" fill="currentColor" />
            </svg>
            <span className="font-heading font-extrabold text-[15px] tracking-[0.14em] text-white">
              MASNA3AK
            </span>
          </div>
        </div>

        {/* Left Side: Technical CAD Tailoring & Print Registration Overlay clipped strictly to tee silhouette */}
        <div
          ref={cadLayerRef}
          style={{
            clipPath: 'inset(0 calc(100% - 42%) 0 0)',
            WebkitMaskImage: "url('/mockups/apparel/tshirt-front-navy.png')",
            WebkitMaskSize: 'contain',
            WebkitMaskPosition: 'center',
            WebkitMaskRepeat: 'no-repeat',
            maskImage: "url('/mockups/apparel/tshirt-front-navy.png')",
            maskSize: 'contain',
            maskPosition: 'center',
            maskRepeat: 'no-repeat',
            backgroundColor: '#F2EBE0',
            backgroundImage:
              'linear-gradient(to right, rgba(122,15,46,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(122,15,46,0.16) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
          className="pointer-events-none absolute inset-0"
        >
          <div className="absolute left-[31%] top-[24%] w-[38%] h-[46%] border-2 border-dashed border-burgundy/80" />
          <div className="absolute top-[16%] bottom-[12%] left-1/2 -translate-x-1/2 w-[1.5px] bg-burgundy/50" />
        </div>
      </div>

      {/* Shared Split Divider Handle */}
      <div
        ref={dividerRef}
        className="absolute inset-y-4 z-20 pointer-events-none"
        style={{ left: '42%' }}
      >
        <div className="w-[1.5px] h-full bg-burgundy/75 -translate-x-1/2" />
        <div
          dir="ltr"
          className="absolute top-0 -translate-x-1/2 flex items-center gap-2 whitespace-nowrap text-[10px] font-mono font-bold"
        >
          <span className="px-2 py-0.5 rounded-full bg-white/95 border border-outline-variant text-burgundy shadow-subtle">
            {language === 'ar' ? 'فحص CAD' : 'CAD + DFM'}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-burgundy text-white shadow-subtle">
            {language === 'ar' ? 'منتج حقيقي' : 'REAL PART'}
          </span>
        </div>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            isDraggingRef.current = true;
          }}
          aria-label={language === 'ar' ? 'اسحب للمقارنة بين المخطط والمنتج' : 'Drag to compare pattern blueprint and real shirt'}
          className="pointer-events-auto touch-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white border border-burgundy text-burgundy shadow-elevated flex items-center justify-center cursor-ew-resize hover:bg-burgundy hover:text-white transition-colors"
        >
          <MoveHorizontal className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const HeroLiveStudio: React.FC = () => {
  const {
    language,
    t,
    openUploadWithPrefill,
    openMasnaChat,
  } = useApp();

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPinned, setIsPinned] = useState(false);
  const [isStageHydrated, setIsStageHydrated] = useState(false);
  const [isCrossfading, setIsCrossfading] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Preload & decode Hero Apparel studio asset smoothly on mount so switching tabs never stutters
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const pre = new Image();
    pre.src = '/mockups/apparel/tshirt-front-navy.png';
    void pre.decode?.().catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPrefersReducedMotion(
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      );
    }
  }, []);

  // Hydrate WebGL Studio Stage when browser is idle so SVG poster achieves instant <2.5s LCP with zero CLS
  useEffect(() => {
    let cancelled = false;
    const hydrate = () => {
      if (!cancelled) setIsStageHydrated(true);
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(
        hydrate,
        { timeout: 350 }
      );
      return () => {
        cancelled = true;
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(id);
      };
    }

    const timer = setTimeout(hydrate, 160);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  // Auto-cycle smoothly every ~6 seconds unless user pinned an item or prefers reduced motion
  useEffect(() => {
    if (isPinned || prefersReducedMotion) return;
    const interval = setInterval(() => {
      setIsCrossfading(true);
      setTimeout(() => {
        setActiveIndex((prev) => (prev + 1) % HERO_SHOWCASE_ITEMS.length);
        setIsCrossfading(false);
      }, 220);
    }, 6000);
    return () => clearInterval(interval);
  }, [isPinned, prefersReducedMotion]);

  const activeItem = HERO_SHOWCASE_ITEMS[activeIndex];
  const isApparelActive = activeItem.id === 'tshirt';
  const active3dSpec = isApparelActive ? HERO_SPECS.cnc : HERO_SPECS[activeItem.id];

  const handleSelectChip = (idx: number) => {
    if (idx === activeIndex && isPinned) {
      setIsPinned(false);
      return;
    }
    setIsCrossfading(true);
    setIsPinned(true);
    setTimeout(() => {
      setActiveIndex(idx);
      setIsCrossfading(false);
    }, 150);
  };

  const handleStartManufacturing = () => {
    openUploadWithPrefill({ category: activeItem.category });
  };

  const handleTryAiDesigner = () => {
    openMasnaChat(
      language === 'ar'
        ? 'صمم تيشيرت قطن مصري كحلي مكتوب عليه MASNA3AK بالأبيض'
        : 'Design a navy Egyptian cotton T-shirt with white MASNA3AK text'
    );
  };

  return (
    <section className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* LEFT COLUMN (Copy + Single Primary CTA + 3-Step Strip + Metrics) */}
        <div className="lg:col-span-5 order-2 lg:order-1 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-burgundy-container border border-burgundy/15 text-burgundy-dark text-xs font-heading font-semibold">
            <span className="w-2 h-2 rounded-full bg-burgundy" />
            <span>{t('Masna3ak · On-Demand Manufacturing in Egypt', 'مصنعك · التصنيع الذكي عند الطلب في مصر')}</span>
          </div>

          <h1 className="text-[32px] sm:text-[46px] lg:text-[50px] font-heading font-extrabold text-charcoal tracking-[-0.024em] leading-[1.12]">
            {language === 'ar' ? (
              <>
                من ملفك الرقمي إلى{' '}
                <span className="text-burgundy">منتج مصنّع في مصر.</span>
              </>
            ) : (
              <>
                From Digital Design to{' '}
                <span className="text-burgundy">Real Egyptian Manufacturing.</span>
              </>
            )}
          </h1>

          <p className="text-[15px] sm:text-[17px] text-charcoal-muted leading-[1.6] max-w-lg">
            {t(
              'Upload your CAD or concept, run instant AI manufacturability & EGP costing, and produce with verified local workshops.',
              'ارفع تصميمك أو أنشئه بالذكاء الاصطناعي، افحص قابليته للتصنيع وقدّر تكلفته بالجنيه المصري، ونفّذه لدى ورش مصرية معتمدة.'
            )}
          </p>

          {/* 1 Primary Burgundy CTA + 1 Quiet Secondary Action */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleStartManufacturing}
              className="px-6 py-3.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-sm inline-flex items-center gap-2.5 transition-colors duration-150 shadow-subtle"
            >
              <Upload className="w-4 h-4 text-sand" />
              <span>{t('Start manufacturing', 'ابدأ التصنيع')}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>

            <button
              type="button"
              onClick={handleTryAiDesigner}
              className="px-5 py-3.5 rounded-xl bg-white border border-outline hover:border-burgundy text-charcoal font-heading font-semibold text-sm inline-flex items-center gap-2 transition-colors duration-150"
            >
              <Sparkles className="w-4 h-4 text-burgundy" />
              <span>{t('Try the AI designer', 'جرّب المصمم الذكي')}</span>
            </button>
          </div>

          {/* Clean 3-Step Strip: Upload -> AI Check -> Real Product */}
          <div className="pt-2 flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-heading font-semibold text-charcoal">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-outline-variant">
              <Upload className="w-3.5 h-3.5 text-burgundy" />
              <span>{t('Upload', 'ارفع التصميم')}</span>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-outline rtl:rotate-180" />
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-outline-variant">
              <FileSearch className="w-3.5 h-3.5 text-burgundy" />
              <span>{t('AI Check', 'فحص ذكي')}</span>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-outline rtl:rotate-180" />
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-outline-variant">
              <PackageCheck className="w-3.5 h-3.5 text-burgundy" />
              <span>{t('Real Product', 'منتج حقيقي')}</span>
            </div>
          </div>

          {/* 3 Honest Metrics from Centralized Constants */}
          <div className="pt-5 border-t border-outline-variant grid grid-cols-3 gap-4 sm:gap-6">
            {HERO_TRUST_METRICS.map((m) => (
              <div key={m.valueEn}>
                <div
                  dir={('ltrValue' in m && m.ltrValue) ? 'ltr' : undefined}
                  className="font-mono font-bold text-base sm:text-xl text-charcoal tabular-nums inline-block"
                >
                  {language === 'ar' ? m.valueAr : m.valueEn}
                </div>
                <div className="text-[11px] sm:text-xs text-charcoal-muted mt-0.5 leading-snug">
                  {language === 'ar' ? m.labelAr : m.labelEn}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT STAGE (~58% Desktop / 7 of 12 cols): Frameless Open Studio + Live CAD-to-Real Split Lens */}
        <div className="lg:col-span-7 order-1 lg:order-2 flex flex-col items-center">
          {/* Top Minimal Floating Caption Chip (Positioned cleanly above the Split Lens stage) */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 mb-1 z-30">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 border border-outline-variant shadow-subtle text-[11px] font-mono text-charcoal">
              <span className="w-2 h-2 rounded-full bg-burgundy shrink-0" />
              <span>{language === 'ar' ? activeItem.captionAr : activeItem.captionEn}</span>
              {activeItem.isDemoPricing && (
                <span className="px-1.5 py-0.5 rounded bg-sand text-sand-dark text-[9px] font-heading font-bold uppercase">
                  {language === 'ar' ? DEMO_BADGE_LABEL.ar : DEMO_BADGE_LABEL.en}
                </span>
              )}
            </div>

            {isPinned && (
              <button
                type="button"
                onClick={() => setIsPinned(false)}
                className="px-2.5 py-1 rounded-full bg-white border border-outline-variant hover:border-burgundy text-[10px] font-heading font-semibold text-charcoal-muted hover:text-burgundy transition-colors"
              >
                {t('Resume cycle', 'استئناف العرض')}
              </button>
            )}
          </div>

          {/* Fixed-aspect container prevents CLS while poster swaps into Three.js */}
          <div className="relative w-full h-[54vh] min-h-[330px] max-h-[480px] lg:h-[470px]">
            {/* Instant LCP SVG Poster before WebGL hydrates */}
            {!isStageHydrated && (
              <div className="w-full h-full flex items-center justify-center">
                <HeroLcpPosterSvg />
              </div>
            )}

            {/* Hydrated Frameless Split-Lens 3D Studio (Paused when Apparel tab shows crisp 2D studio tee) */}
            {isStageHydrated && (
              <div
                className={`w-full h-full transition-opacity duration-200 ${
                  isCrossfading ? 'opacity-0' : 'opacity-100'
                }`}
              >
                <div className={isApparelActive ? 'hidden' : 'w-full h-full'}>
                  <ErrorBoundary compact>
                    <Suspense
                      fallback={
                        <div className="w-full h-full flex items-center justify-center">
                          <HeroLcpPosterSvg />
                        </div>
                      }
                    >
                      <LazyPreviewStage
                        spec={active3dSpec}
                        language={language}
                        height="100%"
                        className="w-full h-full"
                        frameless
                        splitLens
                        paused={isApparelActive}
                        autoSweepSplit={!isPinned}
                        autoTurntable={false}
                        showDisclaimer={false}
                        showDimensionCallouts={false}
                        showHotspotPulse={!prefersReducedMotion}
                      />
                    </Suspense>
                  </ErrorBoundary>
                </div>

                {isApparelActive && (
                  <HeroApparelSplitCard
                    language={language}
                    autoSweep={!isPinned}
                    reducedMotion={prefersReducedMotion}
                  />
                )}
              </div>
            )}
          </div>

          {/* 2 Crisp Hairline Spec Callout Tags + Compact Switcher Pill */}
          <div className="w-full flex flex-col items-center gap-3 -mt-2 z-30">
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
              <span
                dir="ltr"
                className="px-2.5 py-1 rounded-lg bg-white border border-outline-variant text-charcoal tabular-nums"
              >
                {language === 'ar' ? activeItem.calloutPrimaryAr : activeItem.calloutPrimaryEn}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white border border-outline-variant text-charcoal-muted inline-flex items-center gap-1.5">
                <Cpu className="w-3 h-3 text-burgundy shrink-0" />
                <span>{language === 'ar' ? activeItem.calloutSecondaryAr : activeItem.calloutSecondaryEn}</span>
              </span>
            </div>

            {/* Compact Switcher Pill: CNC Metal | 3D Print | Apparel */}
            <div
              role="tablist"
              aria-label={t('Hero studio object selector', 'اختيار مجسم العرض الرئيسي')}
              className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-outline-variant shadow-subtle"
            >
              {HERO_SHOWCASE_ITEMS.map((item, idx) => {
                const selected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-label={`${language === 'ar' ? item.pillLabelAr : item.pillLabelEn} — ${
                      language === 'ar' ? item.captionAr : item.captionEn
                    }`}
                    onClick={() => handleSelectChip(idx)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-heading font-bold transition-colors duration-150 ${
                      selected
                        ? 'bg-burgundy text-white'
                        : 'text-charcoal-muted hover:text-charcoal hover:bg-canvas'
                    }`}
                  >
                    {language === 'ar' ? item.pillLabelAr : item.pillLabelEn}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
