export interface MatchInput {
  category: string;
  material: string;
  fileFormat: string;
  quantity: number;
  estimatedUnitPriceEgp: number;
  userCoords?: { lat: number; lng: number } | null;
}

export interface HydratedManufacturerForMatch {
  id: string;
  name: string;
  nameAr: string;
  badgeTitle: string;
  badgeTitleAr: string;
  priceTier?: 'economy' | 'standard' | 'premium';
  priceMultiplier?: number;
  logo: string;
  bannerImage: string;
  governorate: string;
  governorateAr: string;
  city: string;
  cityAr: string;
  latitude: number | null;
  longitude: number | null;
  rating: number;
  reviewCount: number;
  verified: boolean;
  isDemo: boolean;
  approvalStatus: string;
  categories: string[];
  supportedMaterials: string[];
  supportedFormats: string[];
  machines: { name: string; specs: string }[];
  minOrderQty: number;
  indicativeStartingPriceEgp: number;
  leadTimeDays: number;
  contact: { phone: string; whatsapp: string; email: string };
  about: string;
  aboutAr: string;
}

export interface MatchedManufacturerResult extends HydratedManufacturerForMatch {
  matchScore: number;
  distanceKm: number | null;
  matchReasons: string[];
  matchReasonsAr: string[];
}

export const EGYPT_HUB_COORDS: Record<string, { lat: number; lng: number }> = {
  Cairo: { lat: 30.0444, lng: 31.2357 },
  Giza: { lat: 30.0131, lng: 31.2089 },
  Sharqia: { lat: 30.2952, lng: 31.7418 },
  Qalyubia: { lat: 30.1286, lng: 31.2422 },
  Alexandria: { lat: 31.2001, lng: 29.9187 },
  Suez: { lat: 29.9668, lng: 32.5498 },
  Aswan: { lat: 24.0889, lng: 32.8998 },
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * 7-Factor Weighted Compatibility Matching Algorithm:
 * 1. Category Support (30 pts)
 * 2. Material Support (20 pts)
 * 3. File Format Support (15 pts)
 * 4. MOQ Capacity (15 pts)
 * 5. Price Competitiveness (8 pts)
 * 6. Customer Rating (7 pts)
 * 7. Geographic Proximity in Egypt (5 pts)
 */
export function scoreAndRankManufacturers(
  manufacturers: HydratedManufacturerForMatch[],
  criteria: MatchInput
): MatchedManufacturerResult[] {
  const normalizedMat = criteria.material.toLowerCase();
  const normalizedFmt = criteria.fileFormat.replace('.', '').toUpperCase();

  return manufacturers
    .map((mfg) => {
      let score = 0;
      const reasons: string[] = [];
      const reasonsAr: string[] = [];

      // 1. Category Match (30 pts)
      if (mfg.categories.includes(criteria.category)) {
        score += 30;
        reasons.push(`Supports ${criteria.category.replace('-', ' ')}`);
        reasonsAr.push(`يدعم تصنيف ${criteria.category}`);
      }

      // 2. Material Match (20 pts)
      const matMatch = mfg.supportedMaterials.some((m) => {
        const lm = m.toLowerCase();
        return (
          lm === normalizedMat ||
          lm.includes(normalizedMat.split(' ')[0]) ||
          normalizedMat.includes(lm.split(' ')[0])
        );
      });
      if (matMatch) {
        score += 20;
        reasons.push(`Stocks ${criteria.material}`);
        reasonsAr.push(`يوفر خامة ${criteria.material}`);
      }

      // 3. File Format Match (15 pts)
      const fmtMatch =
        !normalizedFmt || mfg.supportedFormats.some((f) => f.toUpperCase() === normalizedFmt);
      if (fmtMatch) {
        score += 15;
        reasons.push(`Accepts .${normalizedFmt || 'CAD'} files`);
        reasonsAr.push(`يقبل صيغة .${normalizedFmt || 'CAD'}`);
      }

      // 4. Quantity >= MOQ (15 pts)
      if (criteria.quantity >= mfg.minOrderQty) {
        score += 15;
        reasons.push(`Quantity (${criteria.quantity}) meets MOQ (${mfg.minOrderQty})`);
        reasonsAr.push(`الكمية (${criteria.quantity}) تستوفي الحد الأدنى (${mfg.minOrderQty})`);
      } else {
        score += 4;
      }

      // 5. Price Competitiveness (8 pts)
      if (
        criteria.estimatedUnitPriceEgp <= 0 ||
        mfg.indicativeStartingPriceEgp <= criteria.estimatedUnitPriceEgp * 1.1
      ) {
        score += 8;
        reasons.push('Competitive indicative pricing');
        reasonsAr.push('تسعير مبدئي تنافسي');
      } else {
        score += 3;
      }

      // 6. Rating (7 pts)
      score += Math.round((Math.min(5, Math.max(0, mfg.rating)) / 5) * 7);

      // 7. Geographic Proximity (5 pts)
      let distanceKm: number | null = null;
      if (criteria.userCoords && mfg.latitude != null && mfg.longitude != null) {
        distanceKm = haversineKm(
          criteria.userCoords.lat,
          criteria.userCoords.lng,
          mfg.latitude,
          mfg.longitude
        );
        if (distanceKm <= 35) {
          score += 5;
          reasons.push(`Nearby (${distanceKm} km away)`);
          reasonsAr.push(`قريب جغرافياً (${distanceKm} كم)`);
        } else if (distanceKm <= 90) {
          score += 3;
        } else {
          score += 1;
        }
      } else {
        score += 3;
      }

      return {
        ...mfg,
        matchScore: Math.min(100, score),
        distanceKm,
        matchReasons: reasons,
        matchReasonsAr: reasonsAr,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore);
}
