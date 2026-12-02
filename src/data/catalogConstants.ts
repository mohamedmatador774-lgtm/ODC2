import { CostEstimateBreakdown, ManufacturingCategory } from '../types';

export const CONCEPT_PREVIEW_DISCLAIMER = {
  en: 'Concept preview, not a final print file',
  ar: 'معاينة مبدئية للتصميم وليست ملف طباعة نهائي',
} as const;

export const DEMO_BADGE_LABEL = {
  en: 'Demo',
  ar: 'تجريبي',
} as const;

export const CATEGORY_STARTING_PRICES_EGP: Record<ManufacturingCategory, number> = {
  'cnc-machining': 350,
  '3d-printing': 75,
  'tshirt-printing': 175,
};

export interface HeroShowcaseItemConfig {
  id: 'cnc' | '3d' | 'tshirt';
  category: ManufacturingCategory;
  pillLabelEn: string;
  pillLabelAr: string;
  captionEn: string;
  captionAr: string;
  calloutPrimaryEn: string;
  calloutPrimaryAr: string;
  calloutSecondaryEn: string;
  calloutSecondaryAr: string;
  startingEgp: number;
  isDemoPricing: boolean;
}

export const HERO_SHOWCASE_ITEMS: HeroShowcaseItemConfig[] = [
  {
    id: 'cnc',
    category: 'cnc-machining',
    pillLabelEn: 'CNC & Laser',
    pillLabelAr: 'CNC وليزر',
    captionEn: 'CNC · Al 6061-T6 · from 350 EGP (Laser from 55 EGP)',
    captionAr: 'تفريز CNC · ألومنيوم 6061 · من ٣٥٠ ج.م (الليزر من ٥٥ ج.م)',
    calloutPrimaryEn: 'Ø120.0 × 45.0 mm · ±0.005 mm CMM',
    calloutPrimaryAr: 'Ø120.0 × 45.0 mm · دقة ±0.005 مم',
    calloutSecondaryEn: '5-Axis CNC & Fiber Laser · Egypt Hubs',
    calloutSecondaryAr: 'تفريز خماسي وفايبر ليزر · مدن مصر الصناعية',
    startingEgp: 350,
    isDemoPricing: true,
  },
  {
    id: '3d',
    category: '3d-printing',
    pillLabelEn: '3D Print',
    pillLabelAr: 'طباعة 3D',
    captionEn: '3D · PLA+ / PA-CF · from 75 EGP',
    captionAr: 'طباعة 3D · PLA+ / نايلون كربون · من ٧٥ ج.م',
    calloutPrimaryEn: '145.2 × 38.6 mm · 0.08 mm Layer',
    calloutPrimaryAr: '145.2 × 38.6 mm · طبقة 0.08 مم',
    calloutSecondaryEn: 'Economy to SLA Express · Helwan & Maadi',
    calloutSecondaryAr: 'من الاقتصادي للدقة الفائقة · حلوان والمعادي',
    startingEgp: 75,
    isDemoPricing: true,
  },
  {
    id: 'tshirt',
    category: 'tshirt-printing',
    pillLabelEn: 'Apparel',
    pillLabelAr: 'ملابس وتيشيرت',
    captionEn: 'Apparel · 220 GSM Cotton · from 175 EGP (Hoodie 325 EGP)',
    captionAr: 'ملابس · قطن مصري 220 GSM · من ١٧٥ ج.م (الهودي ٣٢٥ ج.م)',
    calloutPrimaryEn: '300 × 400 mm · 300 DPI DTF/DTG',
    calloutPrimaryAr: '300 × 400 mm · طباعة 300 DPI',
    calloutSecondaryEn: 'Combed Egyptian Cotton · Shoubra & 10th Ram.',
    calloutSecondaryAr: 'قطن مصري ممشط · شبرا الخيمة والعاشر',
    startingEgp: 175,
    isDemoPricing: true,
  },
];

export const HERO_TRUST_METRICS = [
  {
    valueEn: '9 Hubs',
    valueAr: '٩ مصانع',
    labelEn: 'Multi-Tier Egyptian Workshops (Demo)',
    labelAr: 'مصانع وورش مصرية متعددة الفئات (تجريبي)',
  },
  {
    valueEn: '±0.005 mm',
    valueAr: '±0.005 mm',
    labelEn: '5-Axis CNC & 25µm SLA Envelope',
    labelAr: 'دقة التفريز الخماسي والطباعة',
    ltrValue: true,
  },
  {
    valueEn: 'EGP',
    valueAr: 'ج.م',
    labelEn: '2026 Market Transparent Pricing',
    labelAr: 'تسعير شفاف بأسعار السوق المصري ٢٠٢٦',
  },
] as const;

/** Deterministic client-side EGP cost calculator mirroring server costEngine.ts (min qty = 1). */
export function computeLocalEstimateEgp(params: {
  category: ManufacturingCategory;
  material: string;
  quantity: number;
  volumeCm3?: number;
  sizeFactor?: number;
  sizeSurchargeEgp?: number;
}): CostEstimateBreakdown {
  const qty = Math.max(1, Math.min(10000, Math.round(params.quantity || 1)));
  const vol = Math.max(8, params.volumeCm3 || 40);
  const matLower = params.material.toLowerCase();

  let baseMaterial = 120;
  let machineTime = 55;
  let setup = 150;
  let finishing = 10;
  let leadDays = 3;

  if (params.category === 'cnc-machining') {
    const volCnc = Math.max(12, params.volumeCm3 || 100);
    if (matLower.includes('acrylic') || (matLower.includes('co2') && !matLower.includes('mdf') && !matLower.includes('wood'))) {
      baseMaterial = Math.round(volCnc * 4.5);
      machineTime = Math.max(2, Math.round(volCnc / 10)) * 10;
      setup = 50;
      finishing = 5;
      leadDays = qty > 30 ? 4 : 2;
    } else if (matLower.includes('mdf') || matLower.includes('birch') || matLower.includes('wood')) {
      baseMaterial = Math.round(volCnc * 3.0);
      machineTime = Math.max(2, Math.round(volCnc / 10)) * 10;
      setup = 40;
      finishing = 5;
      leadDays = qty > 30 ? 4 : 2;
    } else if (matLower.includes('fiber laser') || matLower.includes('sheet metal')) {
      baseMaterial = Math.round(volCnc * 14.0);
      machineTime = Math.max(2, Math.round(volCnc / 12)) * 30;
      setup = 100;
      finishing = 15;
      leadDays = qty > 25 ? 5 : 3;
    } else {
      const ratePerCm3 =
        matLower.includes('brass')
          ? 36.0
          : matLower.includes('stainless') || matLower.includes('316') || matLower.includes('304')
          ? 30.0
          : matLower.includes('7075')
          ? 26.0
          : matLower.includes('1045') || matLower.includes('steel')
          ? 16.0
          : matLower.includes('delrin') || matLower.includes('pom')
          ? 12.0
          : 20.0;
      baseMaterial = Math.round(volCnc * ratePerCm3);
      machineTime = Math.round(Math.max(0.5, volCnc / 110) * 450);
      setup = 250;
      finishing = 50;
      leadDays = qty > 20 ? 6 : 4;
    }
  } else if (params.category === '3d-printing') {
    const isResin = matLower.includes('resin') || matLower.includes('sla');
    const ratePerCm3 =
      matLower.includes('pa-cf') || matLower.includes('carbon')
        ? 15.0
        : isResin
        ? 14.0
        : matLower.includes('abs')
        ? 7.0
        : matLower.includes('petg')
        ? 5.5
        : 3.5;
    baseMaterial = Math.round(vol * ratePerCm3);
    machineTime = Math.round(Math.max(0.6, vol / 18) * (isResin ? 30 : 20));
    setup = 25;
    finishing = isResin ? 15 : 5;
    leadDays = qty > 15 ? 4 : 2;
  } else {
    // Apparel: 220 GSM Combed Cotton Tee (120 mat + 55 print = 175+) & 340 GSM Fleece Hoodie (260 mat + 65 print = 325+)
    const isHoodie = matLower.includes('340') || matLower.includes('fleece') || matLower.includes('hoodie');
    const isTerry = matLower.includes('320') || matLower.includes('terry');
    const rawGarmentBase = isHoodie ? 260 : isTerry ? 205 : matLower.includes('sports') ? 110 : 120;
    const surcharge =
      typeof params.sizeSurchargeEgp === 'number' && Number.isFinite(params.sizeSurchargeEgp)
        ? Math.round(params.sizeSurchargeEgp)
        : params.sizeFactor
        ? Math.round((params.sizeFactor - 1) * 180)
        : 0;
    baseMaterial = Math.max(60, Math.round(rawGarmentBase + surcharge));
    machineTime = isHoodie ? 65 : qty >= 50 ? 28 : 55;
    setup = 150;
    finishing = isHoodie ? 15 : 10;
    leadDays = qty >= 50 ? 5 : 3;
  }

  const discountRate =
    qty >= 50 ? 0.22 : qty >= 20 ? 0.15 : qty >= 10 ? 0.1 : qty >= 5 ? 0.05 : 0;
  const setupPerUnit = Math.round(setup / qty);
  const rawUnit = baseMaterial + machineTime + setupPerUnit + finishing;
  const volumeDiscountEgp = Math.round(rawUnit * discountRate);
  const unitPriceEgp = Math.max(45, rawUnit - volumeDiscountEgp);
  const totalPriceEgp = unitPriceEgp * qty;

  return {
    materialCostEgp: baseMaterial,
    machineTimeCostEgp: machineTime,
    setupCostEgp: setup,
    finishingCostEgp: finishing,
    volumeDiscountEgp,
    unitPriceEgp,
    totalPriceEgp,
    estimatedLeadDays: leadDays,
    currency: 'EGP',
  };
}
