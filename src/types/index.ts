export type ManufacturingCategory = '3d-printing' | 'cnc-machining' | 'tshirt-printing';

export type UserRole = 'customer' | 'manufacturer' | 'admin';

export type Language = 'en' | 'ar';

export type Severity = 'critical' | 'warning' | 'info';

export type AppView =
  | 'landing'
  | 'auth'
  | 'apparel-studio'
  | 'analysis'
  | 'marketplace'
  | 'quotations'
  | 'orders'
  | 'dashboard'
  | 'manufacturer'
  | 'admin';

export type AuthMode = 'login' | 'signup' | 'forgot-password';
export type AuthPromptReason = 'upload' | 'apparel' | 'order' | null;

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone?: string | null;
  companyName?: string | null;
  governorate?: string | null;
  city?: string | null;
  preferredLanguage?: string;
  isDemo?: boolean;
  manufacturerId?: string | null;
}

export interface DfmIssue {
  id: string;
  name: string;
  severity: Severity;
  titleAr: string;
  location?: string;
  description: string;
  descriptionAr: string;
  whyItMatters: string;
  whyItMattersAr: string;
  suggestedCorrection: string;
  suggestedCorrectionAr: string;
  hotspotCoordinates?: [number, number, number];
}

export interface GeometricAnalysis {
  dimensions: { x: number; y: number; z: number; unit: 'mm' };
  volumeCm3: number;
  surfaceAreaCm2: number;
  meshStatus: 'Watertight (Manifold)' | 'Defective' | 'Repaired' | 'Optimized';
  triangleCount: number;
  nonManifoldEdges: number;
  degenerateFaces: number;
  overhangAreaPercentage: number;
  minWallThicknessMm: number;
  boundingBoxMm: string;
}

export interface AiAnalysisReportData {
  projectId: string;
  category: ManufacturingCategory;
  fileName: string;
  fileSizeBytes: number;
  uploadedAt: string;
  engineMode?: 'gemini-ai' | 'deterministic-fallback' | string;
  geometry: GeometricAnalysis;
  issues: DfmIssue[];
  manufacturabilityScore: number;
  recommendedMethod: string;
  recommendedMethodAr: string;
  alternativeMethod: string;
  alternativeMethodAr: string;
  recommendationExplanation: string;
  recommendationExplanationAr: string;
  limitationsDisclaimer: string;
  limitationsDisclaimerAr: string;
  tshirtSpecs?: {
    imageResolution: string;
    dominantColors: string[];
    hasTransparency: boolean;
    recommendedTechnique: 'DTG (Direct-to-Garment)' | 'DTF (Direct-to-Film)' | 'Screen Printing' | 'Sublimation';
    vectorQuality: 'High' | 'Medium' | 'Low (Pixelated)';
  };
}

export interface CostEstimateBreakdown {
  materialCostEgp: number;
  machineTimeCostEgp: number;
  setupCostEgp: number;
  finishingCostEgp: number;
  volumeDiscountEgp: number;
  unitPriceEgp: number;
  totalPriceEgp: number;
  estimatedLeadDays: number;
  currency: 'EGP';
}

export type PriceTier = 'economy' | 'standard' | 'premium';

export interface EgyptianManufacturer {
  id: string;
  name: string;
  nameAr: string;
  badgeTitle: string;
  badgeTitleAr: string;
  priceTier?: PriceTier;
  priceMultiplier?: number;
  logo: string;
  bannerImage: string;
  governorate: 'Cairo' | 'Giza' | 'Alexandria' | 'Sharqia' | 'Qalyubia' | 'Port Said' | 'Suez' | string;
  governorateAr: string;
  city: string;
  cityAr: string;
  latitude?: number | null;
  longitude?: number | null;
  rating: number;
  reviewCount: number;
  verified: boolean;
  isDemo?: boolean;
  approvalStatus?: string;
  categories: ManufacturingCategory[];
  supportedMaterials: string[];
  supportedFormats: string[];
  machines: { name: string; specs: string }[];
  minOrderQty: number;
  indicativeStartingPriceEgp: number;
  matchScore?: number;
  distanceKm?: number | null;
  matchReasons?: string[];
  matchReasonsAr?: string[];
  leadTimeDays: number;
  contact: {
    phone: string;
    whatsapp: string;
    email: string;
  };
  about: string;
  aboutAr: string;
}

export interface Quotation {
  id: string;
  projectId: string;
  projectName: string;
  projectCategory?: ManufacturingCategory;
  projectFileName?: string;
  hasRealFile?: boolean;
  manufacturerId: string;
  manufacturerName: string;
  manufacturerCity: string;
  requestedQuantity?: number;
  customerNotes?: string;
  unitPriceEgp: number;
  totalPriceEgp: number;
  additionalFeesEgp?: number;
  durationDays: number;
  material: string;
  finishing: string;
  validUntil: string;
  manufacturerNotes: string;
  status: 'requested' | 'pending' | 'accepted' | 'rejected';
  submittedDate: string;
  priceTier?: PriceTier;
}

export type OrderLifecycleStage =
  | 'order_placed'
  | 'order_confirmed'
  | 'in_production'
  | 'quality_check'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered';

export type OrderStatus =
  | OrderLifecycleStage
  | 'pending_confirmation'
  | 'awaiting_payment'
  | 'confirmed'
  | 'ready_for_delivery'
  | 'cancelled';

export interface OrderShipmentUpdate {
  timestamp: string;
  stage: OrderLifecycleStage | 'cancelled';
  titleEn: string;
  titleAr: string;
  detailEn?: string;
  detailAr?: string;
}

export interface OrderItem {
  id: string;
  orderNumber: string;
  projectId: string;
  projectName: string;
  category: ManufacturingCategory;
  customerId: string;
  customerName: string;
  manufacturerId: string;
  manufacturerName: string;
  manufacturerCity: string;
  quantity: number;
  totalPriceEgp: number;
  status: OrderStatus;
  statusUpdatedAt: string;
  shippingPartner: string;
  trackingCode: string;
  deliveryAddress?: string;
  shippedAt?: string;
  stageHistory?: Partial<Record<OrderLifecycleStage, string>>;
  shipmentUpdates?: OrderShipmentUpdate[];
  previewThumbnail?: string;
  paymentMethod: 'Paymob Card' | 'Fawry Pay' | 'InstaPay' | 'Cash on Delivery';
  paymentStatus: 'paid' | 'pending' | 'refunded';
  createdAt: string;
  estimatedDeliveryDate: string;
}

export type ApparelGarmentType = 'tshirt' | 'hoodie';
export type ApparelColorId = 'white' | 'black' | 'gray' | 'navy' | 'beige' | 'burgundy' | 'custom';
export type ApparelPrintMethod = 'DTG' | 'DTF' | 'Screen';
export type ApparelSide = 'front' | 'back';
export type ApparelGarmentSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';
export type ApparelSizeBreakdown = Record<ApparelGarmentSize, number>;

export interface ApparelArtworkLayer {
  id: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  /** Normalized center X (0..1 within garment print zone, 0.5 centered). */
  x: number;
  /** Normalized center Y (0..1 within garment print zone). */
  y: number;
  /** Normalized width fraction relative to print zone width (0.15..1.0). */
  scale: number;
  /** Rotation in degrees (-180..180). */
  rotationDeg: number;
}

export interface ApparelTextLayer {
  id: string;
  text: string;
  font: TshirtFontKey;
  color: string;
  size: number; // font pixel multiplier 0.6..2.0
  bold: boolean;
  outline: boolean;
  x: number;
  y: number;
  scale: number;
  rotationDeg: number;
}

export interface ApparelCustomizationPayload {
  garment: ApparelGarmentType;
  colorId: ApparelColorId;
  colorNameEn: string;
  colorNameAr: string;
  colorHex: string;
  fabricNameEn: string;
  fabricNameAr: string;
  gsm: number;
  recommendedPrintMethod: ApparelPrintMethod;
  frontLayer: ApparelArtworkLayer | null;
  backLayer: ApparelArtworkLayer | null;
  frontTextLayers?: ApparelTextLayer[];
  backTextLayers?: ApparelTextLayer[];
  hasArtwork?: boolean;
  hasTextLayers?: boolean;
  selectedSize?: ApparelGarmentSize;
  sizeBreakdown?: ApparelSizeBreakdown;
  sizeLabelSummary?: string;
  sizeFactor?: number;
  sizeSurchargeEgp?: number;
  frontCompositeThumb?: string;
  backCompositeThumb?: string;
  frontPrintWidthCm?: number;
  frontPrintHeightCm?: number;
  backPrintWidthCm?: number;
  backPrintHeightCm?: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  category: ManufacturingCategory;
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  quantity: number;
  material: string;
  color?: string;
  status: 'analyzed' | 'quoted' | 'ordered';
  hasRealFile?: boolean;
  isConceptPreview?: boolean;
  designSpec?: DesignSpec;
  customApparel?: ApparelCustomizationPayload;
  previewThumbnail?: string;
  engineMode?: 'gemini-ai' | 'deterministic-fallback' | string;
  analysis: AiAnalysisReportData;
  costEstimate: CostEstimateBreakdown;
  selectedManufacturerId?: string;
}

/* --- Live Concept Preview Spec Types (Part A) --- */
export type TshirtGarment = 'tee' | 'hoodie';
export type TshirtFontKey = 'display' | 'sans' | 'mono' | 'arabic' | 'slab';
export type TshirtPlacement = 'chest-center' | 'chest-left' | 'full-front' | 'back';
export type TshirtGraphicKey = 'shark-fin' | 'wave' | 'gear' | 'star' | 'compass' | 'shield' | 'none';
export type TshirtPrintMethod = 'DTG' | 'DTF' | 'Screen' | 'Sublimation';

export interface TshirtTextLine {
  text: string;
  font: TshirtFontKey;
  color: string;
  size: number; // 0.5 - 1.5
}

export interface TshirtDesignSpec {
  category: 'tshirt';
  garment: TshirtGarment;
  color: string;
  lines: TshirtTextLine[];
  placement: TshirtPlacement;
  graphic: TshirtGraphicKey;
  print: TshirtPrintMethod;
}

export type Print3dPreset = 'bracket' | 'enclosure' | 'gear' | 'vase' | 'phone-stand';
export type Print3dMaterial = 'PLA' | 'PETG' | 'ABS' | 'Nylon PA-CF' | 'Resin';

export interface Print3dDesignSpec {
  category: '3d';
  preset: Print3dPreset;
  material: Print3dMaterial;
  color: string;
}

export type CncPreset = 'flange' | 'bracket' | 'plate' | 'housing';
export type CncMaterial = 'Al 6061-T6' | 'Steel 1045' | 'Brass' | 'Stainless 304';
export type CncFinish = 'as-machined' | 'bead-blasted' | 'anodized-black' | 'anodized-burgundy';

export interface CncDesignSpec {
  category: 'cnc';
  preset: CncPreset;
  material: CncMaterial;
  finish: CncFinish;
}

export type DesignSpec = TshirtDesignSpec | Print3dDesignSpec | CncDesignSpec;

export interface UploadPrefillState {
  category: ManufacturingCategory;
  projectName?: string;
  projectDescription?: string;
  material?: string;
  color?: string;
  quantity?: number;
  instructions?: string;
}

export interface PendingWorkshopAuditItem {
  id: string;
  name: string;
  nameAr: string;
  locationEn: string;
  locationAr: string;
  capabilitiesEn: string;
  capabilitiesAr: string;
  governorate: string;
  governorateAr: string;
  categories: ManufacturingCategory[];
  startingPriceEgp: number;
}
