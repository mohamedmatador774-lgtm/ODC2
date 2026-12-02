import { getDb } from '../db/database.js';

export interface PricingRuleRow {
  category_slug: string;
  base_setup_fee_egp: number;
  machine_hour_rate_egp: number;
  material_multiplier: number;
  finishing_fee_egp: number;
}

export interface CostEstimateInput {
  category: '3d-printing' | 'cnc-machining' | 'tshirt-printing';
  material: string;
  quantity: number;
  volumeCm3?: number;
  triangleCount?: number;
  numberOfColors?: number;
  printSize?: string;
  sizeFactor?: number;
  sizeSurchargeEgp?: number;
}

export interface CostEstimateOutput {
  materialCostEgp: number;
  machineTimeCostEgp: number;
  setupCostEgp: number;
  finishingCostEgp: number;
  volumeDiscountEgp: number;
  unitPriceEgp: number;
  totalPriceEgp: number;
  estimatedLeadDays: number;
  currency: 'EGP';
  assumptions: Record<string, string | number>;
}

const MATERIAL_COST_FACTORS: Record<string, number> = {
  // 3D Printing (EGP/cm³)
  'PLA+ Standard': 3.5,
  'PLA+ High Speed': 3.5,
  'PETG Structural': 5.5,
  'ABS Industrial': 7.0,
  'Nylon PA-CF': 15.0,
  'Carbon Fiber Nylon (PA-CF)': 15.0,
  'Engineering Resin SLA': 14.0,
  'Engineering Tough Resin': 14.0,
  'TPU 95A': 8.5,

  // CNC Machining (EGP/cm³)
  'Aluminum 6061-T6': 20.0,
  'Aluminum 7075-T6': 26.0,
  'Carbon Steel 1045': 16.0,
  'Steel 1045': 16.0,
  'Stainless Steel 304/316L': 30.0,
  'Stainless Steel 316L': 30.0,
  'Stainless Steel 304': 30.0,
  'Brass C360': 36.0,
  'Delrin / POM': 12.0,
  'Delrin / POM Plastic': 12.0,

  // Laser Cutting (EGP/cm³ equivalent)
  'CO2 Laser — Cast Acrylic (3–5mm)': 4.5,
  'CO2 Laser — MDF / Birch Wood (3–6mm)': 3.0,
  'Fiber Laser — Sheet Metal (Steel / Stainless / Al)': 14.0,

  // Apparel Base Garment Cost (EGP/unit)
  '100% Egyptian Combed Cotton (220 GSM)': 120,
  '100% Combed Egyptian Cotton (220 GSM)': 120,
  'Heavyweight French Terry (320 GSM)': 205,
  'Heavyweight Brushed Egyptian Fleece (340 GSM)': 260,
  'Active Dri-Fit Sports Mesh': 110,
};

function resolve3dRate(material: string): { ratePerCm3: number; isResin: boolean } {
  const exact = MATERIAL_COST_FACTORS[material];
  const lower = material.toLowerCase();
  const isResin = lower.includes('resin') || lower.includes('sla');
  if (exact !== undefined) return { ratePerCm3: exact, isResin };
  if (lower.includes('pa-cf') || lower.includes('carbon')) return { ratePerCm3: 15.0, isResin: false };
  if (isResin) return { ratePerCm3: 14.0, isResin: true };
  if (lower.includes('abs')) return { ratePerCm3: 7.0, isResin: false };
  if (lower.includes('petg')) return { ratePerCm3: 5.5, isResin: false };
  return { ratePerCm3: 3.5, isResin: false };
}

function resolveCncOrLaser(material: string): {
  mode: 'co2-acrylic' | 'co2-wood' | 'fiber-metal' | 'cnc';
  ratePerCm3: number;
} {
  const lower = material.toLowerCase();
  if (lower.includes('acrylic') || (lower.includes('co2') && !lower.includes('mdf') && !lower.includes('wood'))) {
    return { mode: 'co2-acrylic', ratePerCm3: 4.5 };
  }
  if (lower.includes('mdf') || lower.includes('birch') || lower.includes('wood')) {
    return { mode: 'co2-wood', ratePerCm3: 3.0 };
  }
  if (lower.includes('fiber laser') || lower.includes('sheet metal')) {
    return { mode: 'fiber-metal', ratePerCm3: 14.0 };
  }
  const exact = MATERIAL_COST_FACTORS[material];
  if (exact !== undefined) return { mode: 'cnc', ratePerCm3: exact };
  if (lower.includes('brass')) return { mode: 'cnc', ratePerCm3: 36.0 };
  if (lower.includes('stainless') || lower.includes('316') || lower.includes('304')) return { mode: 'cnc', ratePerCm3: 30.0 };
  if (lower.includes('7075')) return { ratePerCm3: 26.0, mode: 'cnc' };
  if (lower.includes('1045') || lower.includes('steel')) return { mode: 'cnc', ratePerCm3: 16.0 };
  if (lower.includes('delrin') || lower.includes('pom')) return { mode: 'cnc', ratePerCm3: 12.0 };
  return { mode: 'cnc', ratePerCm3: 20.0 };
}

export function calculateCostEstimateEgp(input: CostEstimateInput): CostEstimateOutput {
  // Read optional admin pricing_rules override only for display diagnostics; use 2026 unified rates
  const db = getDb();
  const rule = db
    .prepare('SELECT * FROM pricing_rules WHERE category_slug = ?')
    .get(input.category) as unknown as PricingRuleRow | undefined;

  const qty = Math.max(1, Math.round(input.quantity || 1));
  const discountRate = qty >= 50 ? 0.22 : qty >= 20 ? 0.15 : qty >= 10 ? 0.1 : qty >= 5 ? 0.05 : 0;

  let baseSetup = 150;
  let materialCostPerUnit = 120;
  let machineTimePerUnit = 55;
  let finishingPerUnit = 10;
  let estimatedLeadDays = 3;
  let hourlyRate = 20;

  if (input.category === '3d-printing') {
    const vol = Math.max(8, input.volumeCm3 || 40);
    const { ratePerCm3, isResin } = resolve3dRate(input.material);
    hourlyRate = isResin ? 30 : 20;
    baseSetup = 25;
    materialCostPerUnit = Math.round(vol * ratePerCm3);
    const printHours = Math.max(0.6, vol / 18);
    machineTimePerUnit = Math.round(printHours * hourlyRate);
    finishingPerUnit = isResin ? 15 : 5;
    estimatedLeadDays = qty > 15 ? 4 : 2;
  } else if (input.category === 'cnc-machining') {
    const vol = Math.max(12, input.volumeCm3 || 100);
    const spec = resolveCncOrLaser(input.material);
    if (spec.mode === 'co2-acrylic') {
      baseSetup = 50;
      hourlyRate = 600; // 10 EGP/min
      materialCostPerUnit = Math.round(vol * spec.ratePerCm3);
      const cutMinutes = Math.max(2, Math.round(vol / 10));
      machineTimePerUnit = cutMinutes * 10;
      finishingPerUnit = 5;
      estimatedLeadDays = qty > 30 ? 4 : 2;
    } else if (spec.mode === 'co2-wood') {
      baseSetup = 40;
      hourlyRate = 600; // 10 EGP/min
      materialCostPerUnit = Math.round(vol * spec.ratePerCm3);
      const cutMinutes = Math.max(2, Math.round(vol / 10));
      machineTimePerUnit = cutMinutes * 10;
      finishingPerUnit = 5;
      estimatedLeadDays = qty > 30 ? 4 : 2;
    } else if (spec.mode === 'fiber-metal') {
      baseSetup = 100;
      hourlyRate = 1800; // 30 EGP/min
      materialCostPerUnit = Math.round(vol * spec.ratePerCm3);
      const cutMinutes = Math.max(2, Math.round(vol / 12));
      machineTimePerUnit = cutMinutes * 30;
      finishingPerUnit = 15;
      estimatedLeadDays = qty > 25 ? 5 : 3;
    } else {
      baseSetup = 250;
      hourlyRate = 450; // 450 EGP/hr CNC milling/turning
      materialCostPerUnit = Math.round(vol * spec.ratePerCm3);
      const complexityFactor = (input.triangleCount || 50000) > 100000 ? 1.25 : 1.0;
      const machineHours = Math.max(0.5, (vol / 110) * complexityFactor);
      machineTimePerUnit = Math.round(machineHours * hourlyRate);
      finishingPerUnit = 50;
      estimatedLeadDays = qty > 20 ? 6 : 4;
    }
  } else {
    // Apparel Printing (T-Shirts 220 GSM from 175 EGP & Hoodies 340 GSM from 325 EGP)
    const matLower = input.material.toLowerCase();
    const isHoodie = matLower.includes('340') || matLower.includes('fleece') || matLower.includes('hoodie');
    const rawGarmentCost =
      MATERIAL_COST_FACTORS[input.material] ?? (isHoodie ? 260 : 120);
    const surcharge =
      typeof input.sizeSurchargeEgp === 'number' && Number.isFinite(input.sizeSurchargeEgp)
        ? Math.round(input.sizeSurchargeEgp)
        : input.sizeFactor
        ? Math.round((input.sizeFactor - 1) * 180)
        : 0;
    baseSetup = 150;
    materialCostPerUnit = Math.max(60, Math.round(rawGarmentCost + surcharge));
    // Screen Print 28 EGP/unit for 50+ qty on T-Shirts; DTG/DTF 55 EGP (Tee) / 65 EGP (Hoodie)
    machineTimePerUnit = isHoodie ? 65 : qty >= 50 ? 28 : 55;
    finishingPerUnit = isHoodie ? 15 : 10;
    hourlyRate = machineTimePerUnit;
    estimatedLeadDays = qty >= 50 ? 5 : 3;
  }

  const setupPerUnit = Math.round(baseSetup / qty);
  const rawUnitSubtotal = materialCostPerUnit + machineTimePerUnit + setupPerUnit + finishingPerUnit;
  const volumeDiscountPerUnit = Math.round(rawUnitSubtotal * discountRate);
  const unitPriceEgp = Math.max(45, rawUnitSubtotal - volumeDiscountPerUnit);
  const totalPriceEgp = unitPriceEgp * qty;

  return {
    materialCostEgp: materialCostPerUnit,
    machineTimeCostEgp: machineTimePerUnit,
    setupCostEgp: baseSetup,
    finishingCostEgp: finishingPerUnit,
    volumeDiscountEgp: volumeDiscountPerUnit,
    unitPriceEgp,
    totalPriceEgp,
    estimatedLeadDays,
    currency: 'EGP',
    assumptions: {
      pricingSource: rule ? 'Masna3ak 2026 Egyptian Market Pricing Engine' : 'Masna3ak 2026 Egyptian Market Fallback',
      material: input.material,
      quantityDiscountApplied: `${Math.round(discountRate * 100)}%`,
      hourlyRateEgp: hourlyRate,
    },
  };
}
