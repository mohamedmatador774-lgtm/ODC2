import React, { useState, Suspense, lazy } from 'react';
import {
  ArrowRight,
  Upload,
  Cpu,
  Box,
  Shirt,
  Coins,
  Clock,
  MapPin,
  CheckCircle2,
  Star,
  FileSearch,
  Factory,
  Scale,
  Zap,
  Grid3X3,
  Flame,
  Eye,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { HeroLiveStudio } from './HeroLiveStudio';
import { ManufacturingCategory } from '../../types';

const LazyModel3DViewer = lazy(() => import('../3d/Model3DViewer'));

export const LandingPage: React.FC = () => {
  const {
    manufacturers,
    heroVariant,
    openAuth,
    openUploadWithPrefill,
    navigateTo,
    setSelectedCategoryFilter,
    t,
    language,
  } = useApp();

  const [heroCategory, setHeroCategory] = useState<ManufacturingCategory>('cnc-machining');
  const [transformStage, setTransformStage] = useState<'wireframe' | 'heatmap' | 'solid'>('solid');

  const handleStartManufacturing = () => {
    openUploadWithPrefill({ category: heroCategory });
  };

  const categoryTagLabel = (cat: ManufacturingCategory) => {
    if (cat === 'cnc-machining') return t('CNC Machining', 'تفريز CNC');
    if (cat === '3d-printing') return t('3D Printing', 'طباعة 3D');
    return t('Apparel Print', 'طباعة ملابس');
  };

  const steps = [
    {
      num: '01',
      titleEn: 'Upload Your Design',
      titleAr: 'ارفع ملف التصميم',
      descEn: 'Submit STL, OBJ, STEP, or apparel artwork with material and quantity specs.',
      descAr: 'ارفع ملفات STL أو STEP أو تصميم التيشرت مع تحديد الخامة والكمية.',
    },
    {
      num: '02',
      titleEn: 'AI Analyzes Your File',
      titleAr: 'فحص ذكي للملف',
      descEn: 'Automated DFM inspection checks mesh integrity, thin walls, and tool clearance.',
      descAr: 'فحص DFM آلي للشبكة الهندسية، السماكات، وزوايا التشغيل.',
    },
    {
      num: '03',
      titleEn: 'Technical Feedback & EGP Cost',
      titleAr: 'تقرير فني وتكلفة بالجنيه',
      descEn: 'Review severity-graded issues and a transparent EGP breakdown before quoting.',
      descAr: 'استعرض الملاحظات الهندسية وتفاصيل السعر التقديري بالجنيه المصري.',
    },
    {
      num: '04',
      titleEn: 'Compare Manufacturers',
      titleAr: 'قارن المصانع في مصر',
      descEn: 'Rank Egyptian workshops across Cairo, Giza, Sharqia, and Alexandria by compatibility.',
      descAr: 'قارن ورش القاهرة والجيزة والشرقية والإسكندرية حسب التوافق الفني.',
    },
    {
      num: '05',
      titleEn: 'Request Quote & Manufacture',
      titleAr: 'اطلب السعر وابدأ التصنيع',
      descEn: 'Accept a binding workshop quote and track production to delivery.',
      descAr: 'اعتمد عرض السعر الرسمي وتابع مراحل التصنيع حتى التسليم.',
    },
  ];

  const whyPillars = [
    {
      icon: FileSearch,
      titleEn: 'AI-Powered Design Inspection',
      titleAr: 'فحص هندسي بالذكاء الاصطناعي',
      descEn: 'Detect non-manifold edges, thin walls (<0.8mm), sharp CNC pocket corners, and low-DPI artwork before cutting metal or filament.',
      descAr: 'اكتشف الجدران النحيفة والزوايا الحادة ومشاكل الدقة قبل إهدار الخامة أو وقت التشغيل.',
    },
    {
      icon: Coins,
      titleEn: 'Transparent Cost Estimation',
      titleAr: 'تقدير شفاف للتكاليف',
      descEn: 'Itemized EGP estimates separating raw material, machine hours, setup fees, and batch volume discounts.',
      descAr: 'تفصيل واضح بالجنيه المصري يشمل الخامة وساعات الماكينة والتجهيز وخصومات الكميات.',
    },
    {
      icon: Factory,
      titleEn: 'Access to Egyptian Manufacturers',
      titleAr: 'شبكة مصانع وورش مصرية',
      descEn: 'Connect with specialized shops in 10th of Ramadan, 6th of October, Borg El-Arab, Shoubra El-Kheima, and Maadi.',
      descAr: 'وصول مباشر لورش العاشر من رمضان و6 أكتوبر وبرج العرب وشبرا الخيمة والمعادي.',
    },
    {
      icon: Scale,
      titleEn: 'Easy Quotation Requests',
      titleAr: 'عروض أسعار موحدة وسريعة',
      descEn: 'Send standardized technical packages to multiple compatible workshops and compare binding quotes side by side.',
      descAr: 'أرسل نفس المواصفات الفنية لعدة ورش متوافقة وقارن عروض الأسعار الرسمية بوضوح.',
    },
    {
      icon: Clock,
      titleEn: 'Time-Saving Discovery',
      titleAr: 'توفير أسابيع من البحث',
      descEn: 'Skip weeks of phone calls and factory visits—match your CAD file with verified machine envelopes in seconds.',
      descAr: 'اختصر أسابيع من المكالمات والزيارات بمطابقة ملفك مع قدرات الماكينات في ثوانٍ.',
    },
  ];

  return (
    <div className="space-y-24 pb-16">
      {/* 1. HERO SECTION (V2 Live Studio by default; V1 preserved at ?hero=1) */}
      {heroVariant === 'v2' ? (
        <HeroLiveStudio />
      ) : (
      <section className="max-w-[1280px] mx-auto px-4 sm:px-8 pt-10 sm:pt-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Copy Column */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-burgundy-container border border-burgundy/15 text-burgundy-dark text-xs font-heading font-semibold">
              <span className="w-2 h-2 rounded-full bg-burgundy" />
              <span>{t('Masna3ak • AI Manufacturing Marketplace in Egypt', 'مصنعك • سوق التصنيع الذكي في مصر')}</span>
            </div>

            <h1 className="text-3xl sm:text-[50px] font-heading font-extrabold text-charcoal tracking-[-0.025em] leading-[1.12]">
              {language === 'ar' ? (
                <>
                  تصميمك. <span className="text-burgundy">ذكاؤنا الاصطناعي.</span> تصنيع حقيقي.
                </>
              ) : (
                <>
                  Your Design. <span className="text-burgundy">Our AI.</span> Real Manufacturing.
                </>
              )}
            </h1>

            <p className="text-base sm:text-[17px] text-charcoal-muted leading-[1.6] max-w-xl">
              {t(
                'Upload your design, let AI inspect it, estimate its manufacturing cost, and connect with the best manufacturers across Egypt.',
                'ارفع تصميمك، ودع الذكاء الاصطناعي يفحصه، يقدر تكلفة تصنيعه بالجنيه المصري، ويربطك بأفضل المصانع والورش في مصر.'
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                onClick={handleStartManufacturing}
                className="px-6 py-3.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-sm flex items-center gap-2.5 transition-colors duration-150 shadow-subtle"
              >
                <Upload className="w-4 h-4 text-sand" />
                <span>{t('Start Manufacturing', 'ابدأ التصنيع')}</span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </button>

              <button
                onClick={() => navigateTo('marketplace')}
                className="px-6 py-3.5 rounded-xl bg-white border border-outline hover:border-burgundy text-charcoal font-heading font-bold text-sm transition-colors duration-150"
              >
                {t('Explore Manufacturers', 'استكشف المصانع')}
              </button>
            </div>

            {/* Precision Metrics Strip */}
            <div className="pt-6 border-t border-outline-variant grid grid-cols-3 gap-6">
              <div>
                <div className="font-mono font-bold text-xl text-charcoal tabular-nums">3</div>
                <div className="text-xs text-charcoal-muted mt-0.5">
                  {t('Core Disciplines MVP', 'مسارات تصنيع رئيسية')}
                </div>
              </div>
              <div>
                <div className="font-mono font-bold text-xl text-charcoal tabular-nums">EGP</div>
                <div className="text-xs text-charcoal-muted mt-0.5">
                  {t('Transparent Costing', 'تسعير شفاف بالجنيه')}
                </div>
              </div>
              <div>
                <div dir="ltr" className="font-mono font-bold text-xl text-burgundy tabular-nums inline-block">±0.005 mm</div>
                <div className="text-xs text-charcoal-muted mt-0.5">
                  {t('5-Axis CNC Tolerances', 'دقة تشغيل حتى 5 ميكرون')}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive CAD-to-Product Transformation Visual */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl bg-white border border-outline-variant shadow-elevated p-4 space-y-3">
              {/* Top Transformation Pipeline Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTransformStage('wireframe')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-semibold flex items-center gap-1.5 transition-colors duration-150 ${
                      transformStage === 'wireframe'
                        ? 'bg-burgundy text-white'
                        : 'bg-canvas text-charcoal-muted hover:text-charcoal'
                    }`}
                  >
                    <Grid3X3 className="w-3 h-3" />
                    <span>{t('1. Digital CAD', '١. تصميم رقمي')}</span>
                  </button>
                  <ArrowRight className="w-3 h-3 text-outline rtl:rotate-180" />
                  <button
                    type="button"
                    onClick={() => setTransformStage('heatmap')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-semibold flex items-center gap-1.5 transition-colors duration-150 ${
                      transformStage === 'heatmap'
                        ? 'bg-burgundy text-white'
                        : 'bg-canvas text-charcoal-muted hover:text-charcoal'
                    }`}
                  >
                    <Flame className="w-3 h-3" />
                    <span>{t('2. AI Inspection', '٢. فحص ذكي')}</span>
                  </button>
                  <ArrowRight className="w-3 h-3 text-outline rtl:rotate-180" />
                  <button
                    type="button"
                    onClick={() => setTransformStage('solid')}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-heading font-semibold flex items-center gap-1.5 transition-colors duration-150 ${
                      transformStage === 'solid'
                        ? 'bg-burgundy text-white'
                        : 'bg-canvas text-charcoal-muted hover:text-charcoal'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>{t('3. Real Product', '٣. منتج حقيقي')}</span>
                  </button>
                </div>

                {/* Category switcher */}
                <div className="flex items-center gap-1 bg-canvas p-1 rounded-lg border border-outline-variant">
                  <button
                    type="button"
                    onClick={() => setHeroCategory('cnc-machining')}
                    className={`px-2 py-1 rounded text-[10px] font-mono font-bold ${
                      heroCategory === 'cnc-machining' ? 'bg-burgundy text-white' : 'text-charcoal-muted'
                    }`}
                  >
                    CNC
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroCategory('3d-printing')}
                    className={`px-2 py-1 rounded text-[10px] font-mono font-bold ${
                      heroCategory === '3d-printing' ? 'bg-burgundy text-white' : 'text-charcoal-muted'
                    }`}
                  >
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroCategory('tshirt-printing')}
                    className={`px-2 py-1 rounded text-[10px] font-mono font-bold ${
                      heroCategory === 'tshirt-printing' ? 'bg-burgundy text-white' : 'text-charcoal-muted'
                    }`}
                  >
                    TEE
                  </button>
                </div>
              </div>

              <ErrorBoundary compact>
                <Suspense
                  fallback={
                    <div className="w-full h-[350px] rounded-2xl bg-canvas border border-outline-variant flex items-center justify-center">
                      <div className="w-6 h-6 border-2 border-burgundy border-t-transparent rounded-full animate-spin" />
                    </div>
                  }
                >
                  <LazyModel3DViewer
                    category={heroCategory}
                    initialMode={transformStage}
                    height="350px"
                  />
                </Suspense>
              </ErrorBoundary>

              {/* CAD Telemetry Bar */}
              <div className="p-3 rounded-xl bg-canvas border border-outline-variant flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-mono text-[11px] text-charcoal">
                  <CheckCircle2 className="w-3.5 h-3.5 text-mfg-success shrink-0" />
                  <span dir="ltr">
                    {heroCategory === 'cnc-machining'
                      ? '120.0 × 95.0 × 45.0 mm • Al 6061-T6 • Est. 1,500 EGP'
                      : heroCategory === '3d-printing'
                      ? '145.2 × 38.6 × 22.0 mm • PA-CF • Est. 495 EGP'
                      : '300 × 400 mm • 300 DPI • 220 GSM Cotton • Est. 145 EGP'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('analysis')}
                  className="text-burgundy font-heading font-bold text-xs hover:underline flex items-center gap-1"
                >
                  <span>{t('Inspect Report', 'تقرير الفحص')}</span>
                  <ArrowRight className="w-3 h-3 rtl:rotate-180" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* 2. HOW IT WORKS (5 Steps on Sand Beige Band) */}
      <section id="how-it-works" className="bg-sand border-y border-outline py-16 sm:py-24">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 space-y-10">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-heading font-bold text-burgundy uppercase tracking-wider">
              {t('End-to-End Workflow', 'سير العمل المتكامل')}
            </span>
            <h2 className="text-2xl sm:text-4xl font-heading font-bold text-charcoal tracking-tight">
              {t('How It Works', 'كيف تعمل منصة مصنعك؟')}
            </h2>
            <p className="text-sm text-sand-dark">
              {t(
                'Five deterministic steps from raw digital design file to physical production in Egypt.',
                'خمس خطوات واضحة من ملف التصميم الرقمي حتى استلام المنتج المصنّع.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {steps.map((step) => (
              <div
                key={step.num}
                className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-lg font-bold text-burgundy tabular-nums">{step.num}</span>
                    <span className="w-2 h-2 rounded-full bg-sand" />
                  </div>
                  <h3 className="font-heading font-bold text-sm text-charcoal">
                    {language === 'ar' ? step.titleAr : step.titleEn}
                  </h3>
                  <p className="text-xs text-charcoal-muted leading-relaxed">
                    {language === 'ar' ? step.descAr : step.descEn}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. MANUFACTURING CATEGORIES */}
      <section id="categories" className="max-w-[1280px] mx-auto px-4 sm:px-8 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="text-xs font-heading font-bold text-burgundy uppercase tracking-wider">
              {t('Manufacturing Categories', 'مسارات التصنيع المدعومة')}
            </span>
            <h2 className="text-2xl sm:text-4xl font-heading font-bold text-charcoal tracking-tight">
              {t('Three Core Processes. Built to Expand.', 'ثلاث تقنيات تصنيع أساسية قابلة للتوسع')}
            </h2>
          </div>
          <p className="text-xs text-charcoal-muted max-w-sm">
            {t(
              'Modular architecture supporting 3D printing, CNC, CO2/Fiber laser cutting, and Egyptian cotton apparel.',
              'بنية متكاملة تدعم الطباعة ثلاثية الأبعاد، التفريز CNC، قص الليزر CO2 وفايبر، وطباعة الملابس القطنية.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* 3D Printing */}
          <div className="p-7 rounded-2xl bg-white border border-outline-variant shadow-subtle hover:border-burgundy transition-colors duration-150 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center">
                  <Box className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-canvas border border-outline-variant text-charcoal">
                  STL • OBJ • 3MF
                </span>
              </div>
              <h3 className="text-lg font-heading font-bold text-charcoal">
                {t('3D Printing', 'الطباعة ثلاثية الأبعاد')}
              </h3>
              <p className="text-xs text-charcoal-muted leading-relaxed">
                {t(
                  'Automated watertightness, overhang, and wall-thickness inspection for FDM, SLA resin, and Carbon Fiber Nylon parts.',
                  'فحص آلي لسلامة الشبكة والزوايا المائلة وسماكة الجدران لطباعة PLA وPA-CF والريزن.'
                )}
              </p>
              <div className="pt-2 space-y-1.5 text-xs font-mono text-charcoal">
                <div>• {t('Layer resolution: 0.025 – 0.20 mm', 'دقة الطبقات: 0.025 – 0.20 مم')}</div>
                <div>• {t('Starting from 75 EGP / unit (Economy from 60 EGP)', 'تبدأ من ٧٥ ج.م / للقطعة (اقتصادي من ٦٠ ج.م)')}</div>
              </div>
            </div>
            <button
              onClick={() => {
                setSelectedCategoryFilter('3d-printing');
                navigateTo('marketplace');
              }}
              className="w-full py-2.5 rounded-xl bg-canvas hover:bg-burgundy hover:text-white border border-outline-variant text-xs font-heading font-bold text-charcoal transition-colors duration-150 flex items-center justify-center gap-2"
            >
              <span>{t('Find 3D Printing Labs', 'استعرض معامل الطباعة')}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>

          {/* CNC Machining */}
          <div className="p-7 rounded-2xl bg-white border border-outline-variant shadow-subtle hover:border-burgundy transition-colors duration-150 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center">
                  <Cpu className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-canvas border border-outline-variant text-charcoal">
                  STEP • STP • STL
                </span>
              </div>
              <h3 className="text-lg font-heading font-bold text-charcoal">
                {t('CNC Machining & Laser Cutting', 'التفريز الآلي CNC وقص الليزر')}
              </h3>
              <p className="text-xs text-charcoal-muted leading-relaxed">
                {t(
                  'Machinability inspection for Aluminum 6061, Steel 1045, Stainless 316L, Brass, plus CO2 Laser (Acrylic/MDF) & Fiber Laser sheet metal.',
                  'فحص قابلية التفريز للألومنيوم والصلب والنحاس بالإضافة إلى قص الليزر CO2 (أكريليك/MDF) والفايبر ليزر للمعادن.'
                )}
              </p>
              <div className="pt-2 space-y-1.5 text-xs font-mono text-charcoal">
                <div>• {t('Precision: ±0.005 mm (CMM) • Laser ±0.05 mm', 'دقة التشغيل: ±0.005 مم • ليزر ±0.05 مم')}</div>
                <div>• {t('CNC from 350 EGP • Laser from 55 EGP (Demo)', 'تفريز CNC من ٣٥٠ ج.م • ليزر من ٥٥ ج.م (تجريبي)')}</div>
              </div>
            </div>
            <button
              onClick={() => {
                setSelectedCategoryFilter('cnc-machining');
                navigateTo('marketplace');
              }}
              className="w-full py-2.5 rounded-xl bg-canvas hover:bg-burgundy hover:text-white border border-outline-variant text-xs font-heading font-bold text-charcoal transition-colors duration-150 flex items-center justify-center gap-2"
            >
              <span>{t('Find CNC Workshops', 'استعرض ورش الـ CNC')}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>

          {/* T-shirt Printing */}
          <div className="p-7 rounded-2xl bg-white border border-outline-variant shadow-subtle hover:border-burgundy transition-colors duration-150 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="w-11 h-11 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center">
                  <Shirt className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-canvas border border-outline-variant text-charcoal">
                  PNG • SVG • PDF
                </span>
              </div>
              <h3 className="text-lg font-heading font-bold text-charcoal">
                {t('T-Shirt Printing', 'طباعة التيشرتات والملابس')}
              </h3>
              <p className="text-xs text-charcoal-muted leading-relaxed">
                {t(
                  'DPI resolution, transparency, and color count analysis recommending DTG, DTF, Screen Printing, or Sublimation on Egyptian cotton.',
                  'فحص دقة التصميم والشفافية وعدد الألوان لاختيار تقنية DTG أو DTF أو السلك سكرين على القطن المصري.'
                )}
              </p>
              <div className="pt-2 space-y-1.5 text-xs font-mono text-charcoal">
                <div>• {t('Fabric: 220 GSM Cotton • 340 GSM Fleece', 'الخامة: قطن 220 GSM • فليس 340 GSM')}</div>
                <div>• {t('Tee from 175 EGP • Hoodie from 325 EGP (Demo)', 'تيشيرت من ١٧٥ ج.م • هودي من ٣٢٥ ج.م (تجريبي)')}</div>
              </div>
            </div>
            <button
              onClick={() => {
                setSelectedCategoryFilter('tshirt-printing');
                navigateTo('marketplace');
              }}
              className="w-full py-2.5 rounded-xl bg-canvas hover:bg-burgundy hover:text-white border border-outline-variant text-xs font-heading font-bold text-charcoal transition-colors duration-150 flex items-center justify-center gap-2"
            >
              <span>{t('Find Apparel Printers', 'استعرض مطابع الملابس')}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </section>

      {/* 4. WHY MASNA3AK */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-8 space-y-10">
        <div className="max-w-2xl space-y-2">
          <span className="text-xs font-heading font-bold text-burgundy uppercase tracking-wider">
            {t('Why Masna3ak?', 'لماذا مصنعك؟')}
          </span>
          <h2 className="text-2xl sm:text-4xl font-heading font-bold text-charcoal tracking-tight">
            {t('Built for Engineers, Startups & Egyptian Factories', 'مصممة للمهندسين والشركات الناشئة ومصانع مصر')}
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {whyPillars.map((item) => (
            <div
              key={item.titleEn}
              className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle space-y-3"
            >
              <div className="w-10 h-10 rounded-xl bg-burgundy-container text-burgundy flex items-center justify-center">
                <item.icon className="w-5 h-5" />
              </div>
              <h3 className="font-heading font-bold text-base text-charcoal">
                {language === 'ar' ? item.titleAr : item.titleEn}
              </h3>
              <p className="text-xs text-charcoal-muted leading-relaxed">
                {language === 'ar' ? item.descAr : item.descEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. FEATURED MANUFACTURERS */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <span className="text-xs font-heading font-bold text-burgundy uppercase tracking-wider">
              {t('Sample Marketplace Directory', 'نماذج المصانع المسجلة')}
            </span>
            <h2 className="text-2xl sm:text-3xl font-heading font-bold text-charcoal">
              {t('Featured Manufacturers in Egypt', 'مصانع وورش مميزة في مصر')}
            </h2>
          </div>
          <button
            onClick={() => navigateTo('marketplace')}
            className="text-xs font-heading font-bold text-burgundy hover:underline flex items-center gap-1.5"
          >
            <span>{t('Browse Full Marketplace', 'تصفح كل المصانع')}</span>
            <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {manufacturers.slice(0, 3).map((mfg) => (
            <div
              key={mfg.id}
              className="p-6 rounded-2xl bg-white border border-outline-variant shadow-subtle flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-sand text-sand-dark text-[10px] font-heading font-bold">
                    {mfg.isDemo ? t('Demo Sample Profile', 'ملف تجريبي للعرض') : t('Verified Workshop', 'ورشة معتمدة')}
                  </span>
                  <div className="flex items-center gap-1 text-mfg-warning text-xs font-mono font-bold">
                    <Star className="w-3.5 h-3.5 fill-mfg-warning" />
                    <span>{mfg.rating}</span>
                  </div>
                </div>

                <div>
                  <h3 className="font-heading font-bold text-sm text-charcoal">
                    {language === 'ar' ? mfg.nameAr : mfg.name}
                  </h3>
                  <p className="text-xs text-charcoal-muted flex items-center gap-1.5 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-burgundy shrink-0" />
                    <span>{language === 'ar' ? mfg.cityAr : mfg.city}</span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {mfg.categories.map((cat) => (
                    <span
                      key={cat}
                      className="px-2 py-0.5 rounded-md bg-canvas border border-outline-variant text-[10px] font-mono text-charcoal"
                    >
                      {categoryTagLabel(cat)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-outline-variant flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-charcoal-muted block">{t('Starting from', 'تبدأ من')}</span>
                  <span className="font-mono font-bold text-sm text-charcoal tabular-nums">
                    {mfg.indicativeStartingPriceEgp} EGP
                  </span>
                </div>
                <button
                  onClick={() => navigateTo('marketplace')}
                  className="px-3.5 py-2 rounded-xl bg-burgundy-container hover:bg-burgundy hover:text-white text-burgundy text-xs font-heading font-bold transition-colors duration-150"
                >
                  {t('Inspect Capabilities', 'عرض القدرات')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 6. ABOUT & FINAL CTA BAND */}
      <section id="about-masna3ak" className="max-w-[1280px] mx-auto px-4 sm:px-8">
        <div className="rounded-2xl bg-sand border border-outline p-8 sm:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-outline-variant text-xs font-heading font-bold text-burgundy">
              <Zap className="w-3.5 h-3.5" />
              <span>{t('About Masna3ak', 'عن مصنعك')}</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-heading font-extrabold text-charcoal tracking-tight">
              {t('Turn your idea into reality.', 'حوّل فكرتك إلى منتج حقيقي.')}
            </h2>
            <p className="text-sm text-sand-dark leading-relaxed">
              {t(
                'Masna3ak bridges digital product design and local Egyptian industrial capacity—empowering hardware founders, engineers, and apparel brands to manufacture locally with confidence.',
                'تربط منصة مصنعك بين التصميم الهندسي الرقمي والطاقة التصنيعية المحلية في مصر، لتمكين المهندسين ورواد الأعمال والعلامات التجارية من التصنيع محلياً بثقة.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={handleStartManufacturing}
              className="px-6 py-3.5 rounded-xl bg-burgundy hover:bg-burgundy-hover text-white font-heading font-bold text-sm flex items-center gap-2 transition-colors duration-150 shadow-subtle"
            >
              <Upload className="w-4 h-4 text-sand" />
              <span>{t('Start Manufacturing', 'ابدأ التصنيع الآن')}</span>
            </button>
            <button
              onClick={() => openAuth('login')}
              className="px-6 py-3.5 rounded-xl bg-white border border-outline hover:border-burgundy text-charcoal font-heading font-bold text-sm transition-colors duration-150"
            >
              {t('Sign In', 'تسجيل الدخول')}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
