import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Language,
  UserRole,
  Project,
  EgyptianManufacturer,
  Quotation,
  OrderItem,
  OrderLifecycleStage,
  ManufacturingCategory,
  OrderStatus,
  AuthUser,
  AppView,
  AuthMode,
  AuthPromptReason,
  DesignSpec,
  ApparelCustomizationPayload,
  UploadPrefillState,
  PendingWorkshopAuditItem,
} from '../types';
import { EGYPTIAN_MANUFACTURERS, SAMPLE_PROJECTS, SAMPLE_QUOTATIONS, SAMPLE_ORDERS, ORDER_STATUS_STEPS, normalizeOrderStage } from '../data/mockData';
import { computeLocalEstimateEgp } from '../data/catalogConstants';
import { authApi, platformApi, getStoredToken, setStoredToken } from '../services/api';
import {
  buildApparelPayloadFromSpec,
  evaluateApparelSpecManufacturability,
  renderApparelCompositeThumbnail,
} from '../components/apparel/apparelCatalog';

interface NotificationMessage {
  id: string;
  type: 'success' | 'info' | 'warning';
  title: string;
  message: string;
  time: string;
}

const VALID_VIEWS: AppView[] = [
  'landing',
  'auth',
  'apparel-studio',
  'analysis',
  'marketplace',
  'quotations',
  'orders',
  'dashboard',
  'manufacturer',
  'admin',
];

function getRoleHomeView(role: UserRole): AppView {
  if (role === 'admin') return 'admin';
  if (role === 'manufacturer') return 'manufacturer';
  return 'dashboard';
}

function isViewAllowedForRole(view: AppView, role: UserRole | 'guest'): boolean {
  if (role === 'guest') {
    return ['landing', 'auth', 'marketplace', 'apparel-studio', 'analysis'].includes(view);
  }
  if (role === 'admin') {
    return ['landing', 'marketplace', 'admin'].includes(view);
  }
  if (role === 'manufacturer') {
    return ['landing', 'marketplace', 'manufacturer'].includes(view);
  }
  // customer
  return ['landing', 'marketplace', 'dashboard', 'apparel-studio', 'analysis', 'quotations', 'orders'].includes(view);
}

const INITIAL_PENDING_WORKSHOPS: PendingWorkshopAuditItem[] = [
  {
    id: 'mfg-audit-01',
    name: 'Suez Gulf Metal Casting & CNC',
    nameAr: 'الخليج للسباكة المعدنية والتفريز الآلي CNC',
    locationEn: 'Ain Sokhna Industrial Belt, Suez',
    locationAr: 'المنطقة الصناعية بالعين السخنة، السويس',
    capabilitiesEn: '4-Axis Haas CNC & Bronze/Aluminum Billet Machining',
    capabilitiesAr: 'ماكينات Haas رباعية المحاور وتشغيل الألومنيوم والبرونز',
    governorate: 'Suez',
    governorateAr: 'السويس',
    categories: ['cnc-machining'],
    startingPriceEgp: 430,
  },
  {
    id: 'mfg-audit-02',
    name: 'Mansoura Additive & Medical Polymer Lab',
    nameAr: 'مختبر المنصورة للتصنيع الإضافي والبوليمرات الهندسية',
    locationEn: 'New Mansoura Tech Zone, Dakahlia',
    locationAr: 'المنطقة التكنولوجية بالمنصورة الجديدة، الدقهلية',
    capabilitiesEn: 'SLA 12K Resin & Carbon-Filled PETG/PA-CF Enclosures',
    capabilitiesAr: 'طباعة ريزن 12K ونايلون مقوى بألياف الكربون',
    governorate: 'Dakahlia',
    governorateAr: 'الدقهلية',
    categories: ['3d-printing'],
    startingPriceEgp: 110,
  },
];

function mapManufacturerToPendingAudit(mfg: EgyptianManufacturer): PendingWorkshopAuditItem {
  const cats =
    mfg.categories.length > 0
      ? mfg.categories
      : (['tshirt-printing', '3d-printing', 'cnc-machining'] as ManufacturingCategory[]);
  const catSummary = cats.join(', ');
  return {
    id: mfg.id,
    name: mfg.name,
    nameAr: mfg.nameAr || mfg.name,
    locationEn: `${mfg.city}, ${mfg.governorate}`,
    locationAr: `${mfg.cityAr || mfg.city}، ${mfg.governorateAr || mfg.governorate}`,
    capabilitiesEn: mfg.machines.map((mc) => mc.name).join(' • ') || catSummary,
    capabilitiesAr: mfg.aboutAr || catSummary,
    governorate: mfg.governorate,
    governorateAr: mfg.governorateAr || mfg.governorate,
    categories: cats,
    startingPriceEgp: mfg.indicativeStartingPriceEgp || 150,
  };
}

function readInitialQuery(): { view: AppView; lang: Language; heroV1: boolean } {
  if (typeof window === 'undefined') {
    return { view: 'landing', lang: 'en', heroV1: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view') as AppView | null;
  const rawLang = params.get('lang');
  const heroParam = params.get('hero');
  return {
    view: rawView && VALID_VIEWS.includes(rawView) ? rawView : 'landing',
    lang: rawLang === 'ar' ? 'ar' : 'en',
    heroV1: heroParam === '1',
  };
}

function buildProjectFromDesignSpec(spec: DesignSpec): Project {
  const nowIso = new Date().toISOString().replace('T', ' ').substring(0, 16);
  const id = `PRJ-SPEC-${Math.floor(1000 + Math.random() * 9000)}`;

  if (spec.category === 'tshirt') {
    const labelText = spec.lines.map((l) => l.text).filter(Boolean).join(' / ') || 'Custom Graphic';
    const cat: ManufacturingCategory = 'tshirt-printing';
    const material = spec.garment === 'hoodie'
      ? 'Heavyweight Brushed Egyptian Fleece (340 GSM)'
      : '100% Combed Egyptian Cotton (220 GSM)';
    const quantity = 25;
    const costEstimate = computeLocalEstimateEgp({ category: cat, material, quantity, volumeCm3: 24 });
    const customApparel = buildApparelPayloadFromSpec(spec);
    const evalRes = evaluateApparelSpecManufacturability(spec);
    const activeW = customApparel.frontPrintWidthCm || customApparel.backPrintWidthCm || 24;
    const activeH = customApparel.frontPrintHeightCm || customApparel.backPrintHeightCm || 16;

    return {
      id,
      name: `${spec.garment === 'hoodie' ? 'Custom Hoodie' : 'Custom Cotton Tee'} — ${labelText}`,
      description: `Concept preview (${spec.placement}, ${spec.print} print, garment ${customApparel.colorHex}).`,
      category: cat,
      fileName: `Masna_Concept_${spec.garment}_${spec.print}.png`,
      fileSize: '2.4 MB',
      uploadedAt: nowIso,
      quantity,
      material,
      color: customApparel.colorHex,
      status: 'analyzed',
      isConceptPreview: true,
      designSpec: spec,
      customApparel,
      engineMode: 'deterministic-fallback',
      analysis: {
        projectId: id,
        category: cat,
        fileName: `Masna_Concept_${spec.garment}_${spec.print}.png`,
        fileSizeBytes: 2516582,
        uploadedAt: nowIso,
        engineMode: 'deterministic-fallback',
        geometry: {
          dimensions: { x: Math.round(activeW * 10), y: Math.round(activeH * 10), z: 0.2, unit: 'mm' },
          volumeCm3: 22.8,
          surfaceAreaCm2: Math.round(activeW * activeH),
          meshStatus: 'Optimized',
          triangleCount: 0,
          nonManifoldEdges: 0,
          degenerateFaces: 0,
          overhangAreaPercentage: 0,
          minWallThicknessMm: 0.2,
          boundingBoxMm: `${Math.round(activeW * 10)} × ${Math.round(activeH * 10)} mm (${spec.placement})`,
        },
        issues: evalRes.issues,
        tshirtSpecs: {
          imageResolution: '2048 × 2048 px Vector/Concept Canvas (300 DPI Export Ready)',
          dominantColors: [customApparel.colorHex, ...(spec.lines.map((l) => l.color).slice(0, 2))],
          hasTransparency: evalRes.hasTransparency,
          recommendedTechnique: evalRes.recommendedTechnique,
          vectorQuality: evalRes.vectorQuality,
        },
        manufacturabilityScore: evalRes.score,
        recommendedMethod: evalRes.recommendedMethod,
        recommendedMethodAr: evalRes.recommendedMethodAr,
        alternativeMethod: evalRes.alternativeMethod,
        alternativeMethodAr: evalRes.alternativeMethodAr,
        recommendationExplanation: evalRes.explanation,
        recommendationExplanationAr: evalRes.explanationAr,
        limitationsDisclaimer: 'Concept preview, not a final print file. Physical Pantone/CMYK strike-off recommended.',
        limitationsDisclaimerAr: 'معاينة مبدئية للتصميم وليست ملف طباعة نهائي. يُنصح بعينة فعلية قبل الإنتاج الكمي.',
      },
      costEstimate,
    };
  }

  if (spec.category === 'cnc') {
    const cat: ManufacturingCategory = 'cnc-machining';
    const materialMap: Record<typeof spec.material, string> = {
      'Al 6061-T6': 'Aluminum 6061-T6',
      'Steel 1045': 'Steel 1045',
      Brass: 'Brass C360',
      'Stainless 304': 'Stainless Steel 316L',
    };
    const material = materialMap[spec.material];
    const quantity = 5;
    const volumeCm3 = spec.preset === 'housing' ? 185 : spec.preset === 'flange' ? 142 : 78;
    const costEstimate = computeLocalEstimateEgp({ category: cat, material, quantity, volumeCm3 });

    return {
      id,
      name: `CNC ${spec.preset.toUpperCase()} — ${spec.material} (${spec.finish})`,
      description: `Machined ${spec.material} ${spec.preset} with ${spec.finish} surface treatment.`,
      category: cat,
      fileName: `Masna_CNC_${spec.preset}_${spec.material.replace(/\s+/g, '_')}.step`,
      fileSize: '6.8 MB',
      uploadedAt: nowIso,
      quantity,
      material,
      color: spec.finish,
      status: 'analyzed',
      isConceptPreview: true,
      designSpec: spec,
      engineMode: 'deterministic-fallback',
      analysis: {
        projectId: id,
        category: cat,
        fileName: `Masna_CNC_${spec.preset}.step`,
        fileSizeBytes: 7130316,
        uploadedAt: nowIso,
        engineMode: 'deterministic-fallback',
        geometry: {
          dimensions: { x: 118, y: 118, z: 42, unit: 'mm' },
          volumeCm3,
          surfaceAreaCm2: 340,
          meshStatus: 'Watertight (Manifold)',
          triangleCount: 48200,
          nonManifoldEdges: 0,
          degenerateFaces: 0,
          overhangAreaPercentage: 0,
          minWallThicknessMm: 3.4,
          boundingBoxMm: '118.0 × 118.0 × 42.0 mm',
        },
        issues: [
          {
            id: 'SPEC-CNC-TOL',
            name: 'Specify Thread Callouts & Bore Fit Class on 2D Drawing',
            titleAr: 'تأكيد مقاسات القلاووظ وتفاوتات الثقوب في المخطط الهندسي',
            severity: 'warning',
            location: 'Counterbore Bolt Circle',
            description: `Parametric ${spec.preset} includes chamfered bores and ${spec.finish} finish. Add H7/g6 bearing fit or M6 thread callouts for workshop CAM setup.`,
            descriptionAr: `يتضمن المجسم ثقوب تثبيت مشطوفة وتشطيب ${spec.finish}. يُرجى تحديد درجة التفاوت والقلاووظ لبرمجة الماكينة.`,
            whyItMatters: 'Anodizing adds ~15–25 microns per surface, affecting tight press-fit bores.',
            whyItMattersAr: 'الأكسدة الأنودية تضيف ١٥–٢٥ ميكرون للسطح مما يؤثر على الثقوب الدقيقة.',
            suggestedCorrection: 'Upload your final STEP + PDF tolerance sheet before releasing production.',
            suggestedCorrectionAr: 'ارفع ملف STEP النهائي مع جدول التفاوتات قبل بدء التشغيل.',
          },
        ],
        manufacturabilityScore: 91,
        recommendedMethod: `3/5-Axis CNC Machining (${material}, ${spec.finish})`,
        recommendedMethodAr: `تفريز آلي CNC (${material} — تشطيب ${spec.finish})`,
        alternativeMethod: 'DMLS Metal Additive / SLA Fit-Check Prototype',
        alternativeMethodAr: 'نموذج اختبار مقاسات بالطباعة ثلاثية الأبعاد قبل التفريز',
        recommendationExplanation: `Billet ${material} provides full isotropic strength and crisp chamfer/bore precision across Egyptian ISO-certified machine shops.`,
        recommendationExplanationAr: `سبيكة ${material} تمنح صلابة معدنية متكاملة ودقة عالية للتشغيل لدى ورش العاشر من رمضان وبرج العرب.`,
        limitationsDisclaimer: 'Concept preview, not a final print/CAM file. Upload exact STEP B-Rep geometry for binding quote.',
        limitationsDisclaimerAr: 'معاينة مبدئية للتصميم وليست ملف تشغيل نهائي. يلزم رفع ملف STEP الفعلي للتسعير الملزم.',
      },
      costEstimate,
    };
  }

  const cat: ManufacturingCategory = '3d-printing';
  const matMap: Record<typeof spec.material, string> = {
    PLA: 'PLA+ High Speed',
    PETG: 'PETG Structural',
    ABS: 'ABS Industrial',
    'Nylon PA-CF': 'Carbon Fiber Nylon (PA-CF)',
    Resin: 'Engineering Tough Resin',
  };
  const material = matMap[spec.material];
  const quantity = 4;
  const volumeCm3 = spec.preset === 'enclosure' ? 68 : spec.preset === 'vase' ? 54 : 38;
  const costEstimate = computeLocalEstimateEgp({ category: cat, material, quantity, volumeCm3 });

  return {
    id,
    name: `3D Printed ${spec.preset.replace('-', ' ').toUpperCase()} — ${spec.material}`,
    description: `Additive ${spec.material} ${spec.preset} concept (${spec.color}).`,
    category: cat,
    fileName: `Masna_3D_${spec.preset}_${spec.material.replace(/\s+/g, '_')}.stl`,
    fileSize: '4.1 MB',
    uploadedAt: nowIso,
    quantity,
    material,
    color: spec.color,
    status: 'analyzed',
    isConceptPreview: true,
    designSpec: spec,
    engineMode: 'deterministic-fallback',
    analysis: {
      projectId: id,
      category: cat,
      fileName: `Masna_3D_${spec.preset}.stl`,
      fileSizeBytes: 4299161,
      uploadedAt: nowIso,
      engineMode: 'deterministic-fallback',
      geometry: {
        dimensions: { x: 112, y: 64, z: 48, unit: 'mm' },
        volumeCm3,
        surfaceAreaCm2: 196,
        meshStatus: 'Watertight (Manifold)',
        triangleCount: 36400,
        nonManifoldEdges: 0,
        degenerateFaces: 0,
        overhangAreaPercentage: 11.5,
        minWallThicknessMm: 2.0,
        boundingBoxMm: '112.0 × 64.0 × 48.0 mm',
      },
      issues: [
        {
          id: 'SPEC-3D-ORIENT',
          name: 'Align Layer Orientation Perpendicular to Bending Load',
          titleAr: 'توجيه طبقات الطباعة عمودياً على اتجاه الحمل الميكانيكي',
          severity: 'info',
          location: 'Primary Structural Rib',
          description: `Concept ${spec.preset} in ${spec.material} maintains ≥2.0 mm wall thickness and self-supporting 45° gussets.`,
          descriptionAr: `المجسم المقترح بخامة ${spec.material} يحافظ على سُمك جدار ≥ 2.0 مم مع دعامات ذاتية بزاوية 45 درجة.`,
          whyItMatters: 'Maximizes Z-axis tensile strength and minimizes support scarring.',
          whyItMattersAr: 'يرفع متانة القطعة ويقلل الحاجة للدعامات المؤقتة.',
          suggestedCorrection: 'Upload final watertight STL/3MF mesh for exact slicer runtime calculation.',
          suggestedCorrectionAr: 'ارفع ملف STL النهائي لحساب زمن الطباعة الفعلي بدقة.',
        },
      ],
      manufacturabilityScore: 95,
      recommendedMethod:
        spec.material === 'Resin' ? 'SLA Optical Resin Printing (25µm)' : `Industrial FDM 3D Printing (${spec.material})`,
      recommendedMethodAr:
        spec.material === 'Resin' ? 'الطباعة الضوئية بالريزن SLA' : `الطباعة ثلاثية الأبعاد FDM (${spec.material})`,
      alternativeMethod: 'CNC Machined Delrin / Aluminum 6061',
      alternativeMethodAr: 'التفريز الآلي CNC لخامة الدلرين أو الألومنيوم',
      recommendationExplanation: `${spec.material} delivers fast 48-hour turnaround in Cairo & 6th of October print farms with zero tooling setup cost.`,
      recommendationExplanationAr: `توفر خامة ${spec.material} تنفيذاً سريعاً خلال ٤٨ ساعة في معامل القاهرة و٦ أكتوبر بدون تكاليف قوالب.`,
      limitationsDisclaimer: 'Concept preview, not a final print file. Upload manifold STL/OBJ mesh before production.',
      limitationsDisclaimerAr: 'معاينة مبدئية للتصميم وليست ملف طباعة نهائي. ارفع ملف STL المغلق قبل التنفيذ.',
    },
    costEstimate,
  };
}

interface AppContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  heroVariant: 'v1' | 'v2';
  setHeroVariant: (variant: 'v1' | 'v2') => void;
  currentUser: AuthUser | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  authMode: AuthMode;
  setAuthMode: (mode: AuthMode) => void;
  authPromptReason: AuthPromptReason;
  clearAuthPromptReason: () => void;
  requireAuthForAction: (
    reason: Exclude<AuthPromptReason, null>,
    redirectTarget?: { view?: AppView; openUpload?: UploadPrefillState | null }
  ) => void;
  userRole: UserRole;
  setUserRole: (role: UserRole) => void;
  switchDemoRole: (role: UserRole) => Promise<void>;
  activeView: AppView;
  setActiveView: (view: AppView) => void;
  navigateTo: (view: AppView) => void;
  openAuth: (mode?: AuthMode) => void;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'customer' | 'manufacturer';
    phone?: string;
    companyName?: string;
    governorate?: string;
    city?: string;
    categories?: string[];
  }) => Promise<void>;
  logout: () => void;
  projects: Project[];
  activeProject: Project;
  setActiveProject: (project: Project) => void;
  manufacturers: EgyptianManufacturer[];
  upsertManufacturer: (mfg: EgyptianManufacturer) => void;
  pendingWorkshops: PendingWorkshopAuditItem[];
  approveWorkshop: (id: string) => void;
  rejectWorkshop: (id: string) => void;
  selectedCategoryFilter: ManufacturingCategory | 'all';
  setSelectedCategoryFilter: (cat: ManufacturingCategory | 'all') => void;
  rfqPrefillNote: string;
  setRfqPrefillNote: (note: string) => void;
  quotations: Quotation[];
  orders: OrderItem[];
  isUploadOpen: boolean;
  setIsUploadOpen: (open: boolean) => void;
  uploadPrefill: UploadPrefillState | null;
  openUploadWithPrefill: (prefill?: UploadPrefillState | null) => void;
  activeApparelDraft: ApparelCustomizationPayload | null;
  setActiveApparelDraft: (draft: ApparelCustomizationPayload | null) => void;
  openApparelStudio: (initialDraft?: ApparelCustomizationPayload | null) => void;
  isAskAiOpen: boolean;
  setIsAskAiOpen: (open: boolean) => void;
  /* Masna Chat + Live Studio Preview Bridge */
  isMasnaChatOpen: boolean;
  setIsMasnaChatOpen: (open: boolean) => void;
  pendingMasnaPrompt: string | null;
  openMasnaChat: (starterPrompt?: string) => void;
  clearPendingMasnaPrompt: () => void;
  activeStudioSpec: DesignSpec | null;
  setActiveStudioSpec: (spec: DesignSpec | null) => void;
  isStudioDrawerOpen: boolean;
  setIsStudioDrawerOpen: (open: boolean) => void;
  openStudioWithSpec: (spec: DesignSpec) => void;
  inspectDesignSpec: (spec: DesignSpec) => void;
  requestQuotesFromSpec: (spec: DesignSpec) => void;
  notifications: NotificationMessage[];
  addNotification: (notif: Omit<NotificationMessage, 'id' | 'time'>) => void;
  addNewProject: (project: Project) => void;
  updateProjectEstimate: (projectId: string, payload: { material?: string; quantity?: number }) => Promise<void>;
  requestQuote: (projectId: string, manufacturerId: string) => void;
  sendQuoteRequests: (projectId: string, manufacturerIds: string[], customerNotes?: string) => Promise<void>;
  ensureMultiTierQuotesForProject: (project: Project) => void;
  refreshWorkspaceData: () => Promise<void>;
  acceptQuote: (quotationId: string) => void;
  updateOrderStatus: (
    orderId: string,
    newStatus: OrderStatus,
    details?: { shippingPartner?: string; trackingCode?: string; note?: string }
  ) => void;
  t: (en: string, ar: string) => string;
}

const PROTECTED_VIEWS: AppView[] = ['dashboard', 'quotations', 'orders', 'manufacturer', 'admin'];

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = readInitialQuery();
  const [language, setLanguageState] = useState<Language>(initial.lang);
  const [heroVariant, setHeroVariantState] = useState<'v1' | 'v2'>(initial.heroV1 ? 'v1' : 'v2');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authPromptReason, setAuthPromptReason] = useState<AuthPromptReason>(null);
  const pendingAuthRedirectRef = useRef<{
    view?: AppView;
    openUpload?: UploadPrefillState | null;
    acceptQuoteId?: string;
  } | null>(null);
  const [userRole, setUserRole] = useState<UserRole>('customer');
  const [activeView, setActiveView] = useState<AppView>(initial.view);

  const [projects, setProjects] = useState<Project[]>(SAMPLE_PROJECTS);
  const [activeProject, setActiveProject] = useState<Project>(SAMPLE_PROJECTS[0]);
  const [manufacturers, setManufacturers] = useState<EgyptianManufacturer[]>(EGYPTIAN_MANUFACTURERS);
  const [pendingWorkshops, setPendingWorkshops] = useState<PendingWorkshopAuditItem[]>(INITIAL_PENDING_WORKSHOPS);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<ManufacturingCategory | 'all'>('all');
  const [rfqPrefillNote, setRfqPrefillNote] = useState<string>('');
  const [quotations, setQuotations] = useState<Quotation[]>(SAMPLE_QUOTATIONS);
  const [orders, setOrders] = useState<OrderItem[]>(SAMPLE_ORDERS);
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [uploadPrefill, setUploadPrefill] = useState<UploadPrefillState | null>(null);
  const [activeApparelDraft, setActiveApparelDraft] = useState<ApparelCustomizationPayload | null>(null);
  const [isAskAiOpen, setIsAskAiOpen] = useState<boolean>(false);

  const [isMasnaChatOpen, setIsMasnaChatOpen] = useState<boolean>(false);
  const [pendingMasnaPrompt, setPendingMasnaPrompt] = useState<string | null>(null);
  const [activeStudioSpec, setActiveStudioSpec] = useState<DesignSpec | null>(null);
  const [isStudioDrawerOpen, setIsStudioDrawerOpen] = useState<boolean>(false);

  const [notifications, setNotifications] = useState<NotificationMessage[]>([
    {
      id: 'notif-1',
      type: 'info',
      title: 'Masna3ak Workspace Ready',
      message: 'Explore live 3D CAD DFM inspection, Masna AI designer, and Egyptian manufacturer matching.',
      time: 'Just now',
    },
  ]);

  const syncUrlParams = useCallback((nextView: AppView, nextLang: Language, nextHero: 'v1' | 'v2') => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (nextView === 'landing') {
      params.delete('view');
    } else {
      params.set('view', nextView);
    }
    if (nextLang === 'ar') {
      params.set('lang', 'ar');
    } else {
      params.delete('lang');
    }
    if (nextHero === 'v1') {
      params.set('hero', '1');
    } else {
      params.delete('hero');
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search).get('studio');
    if (sp === 'tshirt') {
      setActiveStudioSpec({
        category: 'tshirt',
        garment: 'tee',
        color: '#1B2A49',
        lines: [{ text: 'MASNA3AK', font: 'display', color: '#FFFFFF', size: 1.05 }],
        placement: 'chest-center',
        graphic: 'compass',
        print: 'DTF',
      });
      setIsStudioDrawerOpen(true);
    } else if (sp === 'cnc') {
      setActiveStudioSpec({
        category: 'cnc',
        preset: 'flange',
        material: 'Al 6061-T6',
        finish: 'as-machined',
      });
      setIsStudioDrawerOpen(true);
    } else if (sp === '3d') {
      setActiveStudioSpec({
        category: '3d',
        preset: 'bracket',
        material: 'Nylon PA-CF',
        color: '#2B3036',
      });
      setIsStudioDrawerOpen(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    syncUrlParams(activeView, language, heroVariant);
  }, [language, activeView, heroVariant, syncUrlParams]);

  useEffect(() => {
    const onPopState = () => {
      const q = readInitialQuery();
      setLanguageState(q.lang);
      setHeroVariantState(q.heroV1 ? 'v1' : 'v2');
      setActiveView(q.view);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
  };

  const setHeroVariant = (variant: 'v1' | 'v2') => {
    setHeroVariantState(variant);
  };

  const addNotification = useCallback((notif: Omit<NotificationMessage, 'id' | 'time'>) => {
    const newNotif: NotificationMessage = {
      ...notif,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setNotifications((prev) => [newNotif, ...prev.slice(0, 9)]);
  }, []);

  const loadAuthenticatedData = useCallback(async (roleOverride?: UserRole) => {
    try {
      const [projRes, quoRes, ordRes, mfgRes] = await Promise.all([
        platformApi.getProjects(),
        platformApi.getQuotations(),
        platformApi.getOrders(),
        platformApi.getManufacturers().catch(() => null),
      ]);
      if (projRes.projects.length > 0) {
        setProjects(projRes.projects);
        setActiveProject((prev) => (prev.isConceptPreview ? prev : projRes.projects[0]));
      } else {
        setProjects(SAMPLE_PROJECTS);
      }
      setQuotations(quoRes.quotations);
      setOrders(ordRes.orders);
      if (mfgRes && mfgRes.manufacturers.length > 0) {
        setManufacturers(mfgRes.manufacturers);
      }
      if (roleOverride === 'admin') {
        try {
          const pendingRes = await platformApi.getPendingManufacturers();
          const realPending = pendingRes.manufacturers.map(mapManufacturerToPendingAudit);
          const realIds = new Set(realPending.map((item) => item.id));
          setPendingWorkshops([
            ...realPending,
            ...INITIAL_PENDING_WORKSHOPS.filter((item) => !realIds.has(item.id)),
          ]);
        } catch {
          // Retain current pending queue if endpoint unreachable
        }
      }
    } catch {
      // Retain existing state if API call fails transiently
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      try {
        const mfgRes = await platformApi.getManufacturers();
        if (mounted && mfgRes.manufacturers.length > 0) {
          setManufacturers(mfgRes.manufacturers);
        }
      } catch {
        // Fallback to local mockData if backend isn't running
      }

      const token = getStoredToken();
      if (token) {
        try {
          const { user } = await authApi.me();
          if (mounted) {
            setCurrentUser(user);
            setUserRole(user.role);
            await loadAuthenticatedData(user.role);
          }
        } catch {
          setStoredToken(null);
        }
      }
      if (mounted) {
        setAuthLoading(false);
      }
    };
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [loadAuthenticatedData]);

  const toggleLanguage = () => {
    setLanguageState((prev) => (prev === 'en' ? 'ar' : 'en'));
  };

  useEffect(() => {
    if (authLoading) return;
    const effectiveRole: UserRole | 'guest' = currentUser ? currentUser.role : 'guest';
    if (!isViewAllowedForRole(activeView, effectiveRole)) {
      const target = currentUser ? getRoleHomeView(currentUser.role) : 'landing';
      setActiveView(target);
      if (currentUser) {
        addNotification({
          type: 'warning',
          title: language === 'ar' ? 'تم التوجيه حسب صلاحية الحساب' : 'Redirected to Your Workspace',
          message:
            language === 'ar'
              ? 'هذه الصفحة غير متاحة لدور حسابك الحالي.'
              : 'That page is restricted for your current account role.',
        });
      }
    }
  }, [authLoading, currentUser, activeView, addNotification, language]);

  const navigateTo = (view: AppView) => {
    if (PROTECTED_VIEWS.includes(view) && !currentUser) {
      setAuthMode('login');
      setActiveView('auth');
      addNotification({
        type: 'warning',
        title: language === 'ar' ? 'تسجيل الدخول مطلوب' : 'Sign In Required',
        message:
          language === 'ar'
            ? 'يرجى تسجيل الدخول أو اختيار حساب تجريبي سريع للوصول إلى لوحة التحكم والطلبات.'
            : 'Please sign in or select a 1-click Demo role to access your workspace.',
      });
      return;
    }

    const effectiveRole: UserRole | 'guest' = currentUser ? currentUser.role : 'guest';
    if (!isViewAllowedForRole(view, effectiveRole)) {
      const fallback = currentUser ? getRoleHomeView(currentUser.role) : 'landing';
      setActiveView(fallback);
      addNotification({
        type: 'warning',
        title: language === 'ar' ? 'صلاحية غير كافية' : 'Access Restricted',
        message:
          language === 'ar'
            ? 'هذه الصفحة غير متاحة لدور حسابك الحالي.'
            : 'This view is not available for your current role.',
      });
      return;
    }

    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearAuthPromptReason = () => setAuthPromptReason(null);

  const applyPostAuthRedirect = async (user: AuthUser): Promise<boolean> => {
    const intent = pendingAuthRedirectRef.current;
    pendingAuthRedirectRef.current = null;
    setAuthPromptReason(null);

    if (!intent) return false;

    if (intent.openUpload !== undefined) {
      if (user.role !== 'customer') return false;
      const prefill = intent.openUpload;
      if (prefill?.category === 'tshirt-printing') {
        setIsUploadOpen(false);
        setActiveView('apparel-studio');
      } else {
        setUploadPrefill(prefill);
        setActiveView('analysis');
        setIsUploadOpen(true);
      }
      return true;
    }

    if (intent.acceptQuoteId) {
      if (user.role !== 'customer') return false;
      setActiveView('quotations');
      return true;
    }

    if (intent.view) {
      if (isViewAllowedForRole(intent.view, user.role)) {
        setActiveView(intent.view);
        return true;
      }
      return false;
    }

    return false;
  };

  const requireAuthForAction = (
    reason: Exclude<AuthPromptReason, null>,
    redirectTarget?: { view?: AppView; openUpload?: UploadPrefillState | null }
  ) => {
    pendingAuthRedirectRef.current = redirectTarget || null;
    setAuthPromptReason(reason);
    setAuthMode('login');
    setIsUploadOpen(false);
    setActiveView('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openAuth = (mode: AuthMode = 'login') => {
    setAuthMode(mode);
    setActiveView('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loginWithCredentials = async (email: string, password: string) => {
    const { token, user } = await authApi.login(email, password);
    setStoredToken(token);
    setCurrentUser(user);
    setUserRole(user.role);
    await loadAuthenticatedData(user.role);
    const redirected = await applyPostAuthRedirect(user);
    if (!redirected) {
      setActiveView(getRoleHomeView(user.role));
    }
    addNotification({
      type: 'success',
      title: language === 'ar' ? `مرحباً ${user.fullName}` : `Welcome, ${user.fullName}`,
      message:
        language === 'ar'
          ? 'تم تسجيل الدخول بنجاح وتفعيل صلاحيات حسابك.'
          : `Signed in as ${user.role}. Workspace synchronized.`,
    });
  };

  const switchDemoRole = async (role: UserRole) => {
    pendingAuthRedirectRef.current = null;
    const emailMap: Record<UserRole, string> = {
      customer: 'customer@masna3ak.eg',
      manufacturer: 'nile.cnc@masna3ak.eg',
      admin: 'admin@masna3ak.eg',
    };
    try {
      await loginWithCredentials(emailMap[role], 'Masna3ak2026!');
    } catch {
      // Offline demo fallback if backend server is temporarily unreachable
      const fallbackUser: AuthUser = {
        id: `demo-${role}`,
        email: emailMap[role],
        fullName:
          role === 'admin'
            ? 'Masna3ak Admin (Demo)'
            : role === 'manufacturer'
            ? 'Nile Precision CNC (Demo)'
            : 'Karim Mostafa (Demo)',
        role,
        city: 'Cairo',
        governorate: 'Cairo',
        isDemo: true,
      };
      setCurrentUser(fallbackUser);
      setUserRole(role);
      setActiveView(getRoleHomeView(role));
      addNotification({
        type: 'info',
        title: language === 'ar' ? 'تم تفعيل وضع العرض التجريبي' : 'Demo Role Activated',
        message:
          language === 'ar'
            ? `أنت الآن تتصفح المنصة بصلاحية: ${role === 'admin' ? 'مدير النظام' : role === 'manufacturer' ? 'ورشة تصنيع' : 'عميل'}.`
            : `Switched active workspace role to ${role} (Demo).`,
      });
    }
  };

  const registerAccount = async (payload: {
    email: string;
    password: string;
    fullName: string;
    role: 'customer' | 'manufacturer';
    phone?: string;
    companyName?: string;
    governorate?: string;
    city?: string;
    categories?: string[];
  }) => {
    const { token, user } = await authApi.signup(payload);
    setStoredToken(token);
    setCurrentUser(user);
    setUserRole(user.role);
    await loadAuthenticatedData(user.role);
    const redirected = await applyPostAuthRedirect(user);
    if (!redirected) {
      setActiveView(getRoleHomeView(user.role));
    }
    addNotification({
      type: 'success',
      title: language === 'ar' ? 'تم إنشاء الحساب بنجاح' : 'Account Created',
      message:
        user.role === 'manufacturer'
          ? language === 'ar'
            ? 'تم تسجيل ورشتك بنجاح وهي الآن قيد مراجعة الإدارة.'
            : 'Manufacturer profile registered and queued for admin verification.'
          : language === 'ar'
          ? 'مرحباً بك في مصنعك! يمكنك الآن رفع تصاميمك.'
          : 'Welcome to Masna3ak! You can now upload CAD or apparel designs.',
    });
  };

  const logout = () => {
    setStoredToken(null);
    setCurrentUser(null);
    setUserRole('customer');
    setProjects(SAMPLE_PROJECTS);
    setActiveProject(SAMPLE_PROJECTS[0]);
    setQuotations(SAMPLE_QUOTATIONS);
    setOrders(SAMPLE_ORDERS);
    setActiveView('landing');
    addNotification({
      type: 'info',
      title: language === 'ar' ? 'تم تسجيل الخروج' : 'Signed Out',
      message: language === 'ar' ? 'تم إنهاء جلستك بأمان.' : 'Your session has been securely closed.',
    });
  };

  const openUploadWithPrefill = (prefill: UploadPrefillState | null = null) => {
    if (!currentUser) {
      requireAuthForAction('upload', { openUpload: prefill });
      return;
    }
    if (prefill?.category === 'tshirt-printing') {
      setIsUploadOpen(false);
      setActiveApparelDraft(null);
      setActiveView('apparel-studio');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setUploadPrefill(prefill);
    setIsUploadOpen(true);
  };

  const openApparelStudio = (initialDraft: ApparelCustomizationPayload | null = null) => {
    setIsUploadOpen(false);
    setIsAskAiOpen(false);
    setActiveApparelDraft(initialDraft);
    setActiveView('apparel-studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMasnaChat = (starterPrompt?: string) => {
    setIsAskAiOpen(false);
    setIsMasnaChatOpen(true);
    if (starterPrompt && starterPrompt.trim()) {
      setPendingMasnaPrompt(starterPrompt.trim());
    }
  };

  const clearPendingMasnaPrompt = () => {
    setPendingMasnaPrompt(null);
  };

  const openStudioWithSpec = (spec: DesignSpec) => {
    setActiveStudioSpec(spec);
    setIsStudioDrawerOpen(true);
  };

  const hydrateApparelThumbnails = useCallback((specProject: Project) => {
    const ca = specProject.customApparel;
    if (!ca) return;
    const hasBack = Boolean(ca.backLayer || (ca.backTextLayers && ca.backTextLayers.length > 0));
    void Promise.all([
      renderApparelCompositeThumbnail(
        ca.garment,
        'front',
        ca.colorId,
        ca.frontLayer,
        760,
        ca.frontTextLayers || [],
        ca.colorHex
      ).catch(() => ''),
      hasBack
        ? renderApparelCompositeThumbnail(
            ca.garment,
            'back',
            ca.colorId,
            ca.backLayer,
            760,
            ca.backTextLayers || [],
            ca.colorHex
          ).catch(() => '')
        : Promise.resolve(''),
    ]).then(([frontThumb, backThumb]) => {
      if (!frontThumb && !backThumb) return;
      const applyUpdate = (p: Project): Project =>
        p.id !== specProject.id
          ? p
          : {
              ...p,
              previewThumbnail: frontThumb || p.previewThumbnail,
              customApparel: p.customApparel
                ? {
                    ...p.customApparel,
                    frontCompositeThumb: frontThumb || p.customApparel.frontCompositeThumb,
                    backCompositeThumb: backThumb || p.customApparel.backCompositeThumb,
                  }
                : p.customApparel,
            };
      setProjects((prev) => prev.map(applyUpdate));
      setActiveProject((prev) => applyUpdate(prev));
    });
  }, []);

  const inspectDesignSpec = (spec: DesignSpec) => {
    const specProject = buildProjectFromDesignSpec(spec);
    setProjects((prev) => [specProject, ...prev.filter((p) => p.id !== specProject.id)]);
    setActiveProject(specProject);
    hydrateApparelThumbnails(specProject);
    setIsStudioDrawerOpen(false);
    setActiveView('analysis');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    addNotification({
      type: 'success',
      title: language === 'ar' ? 'تم تجهيز تقرير قابلية التصنيع' : 'Manufacturability Check Ready',
      message:
        language === 'ar'
          ? `تم تحميل المعاينة "${specProject.name}" في استوديو الفحص الهندسي والتسعير.`
          : `Loaded "${specProject.name}" into AI DFM inspection & EGP estimator.`,
    });
  };

  const requestQuotesFromSpec = (spec: DesignSpec) => {
    const specProject = buildProjectFromDesignSpec(spec);
    setProjects((prev) => [specProject, ...prev.filter((p) => p.id !== specProject.id)]);
    setActiveProject(specProject);
    hydrateApparelThumbnails(specProject);
    setSelectedCategoryFilter(specProject.category);
    setRfqPrefillNote(
      language === 'ar'
        ? `طلب عرض سعر لمعاينة تصميم من المساعد الذكي: ${specProject.name} (${specProject.material})`
        : `RFQ from Masna concept preview: ${specProject.name} (${specProject.material})`
    );
    setIsStudioDrawerOpen(false);
    setActiveView('marketplace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    addNotification({
      type: 'info',
      title: language === 'ar' ? 'اختر الورش لإرسال طلب السعر' : 'Select Workshops for Quotation',
      message:
        language === 'ar'
          ? 'تمت فلترة المصانع المتوافقة وتعبئة مواصفات التصميم تلقائياً.'
          : 'Filtered compatible Egyptian workshops with your design specs pre-filled.',
    });
  };

  const approveWorkshop = (id: string) => {
    const item = pendingWorkshops.find((w) => w.id === id);
    if (!item) return;
    setPendingWorkshops((prev) => prev.filter((w) => w.id !== id));

    const applyApprovedManufacturer = (approvedMfg: EgyptianManufacturer) => {
      setManufacturers((prev) => [
        approvedMfg,
        ...prev.filter((existing) => existing.id !== approvedMfg.id),
      ]);
      addNotification({
        type: 'success',
        title: language === 'ar' ? 'تم اعتماد الورشة بنجاح' : 'Workshop Approved',
        message:
          language === 'ar'
            ? `تمت إضافة "${approvedMfg.nameAr || item.nameAr}" إلى دليل المصانع المعتمدة.`
            : `"${approvedMfg.name || item.name}" has been verified and published to the marketplace.`,
      });
    };

    if (!id.startsWith('mfg-audit-')) {
      platformApi
        .updateManufacturerStatus(id, 'approved')
        .then((res) => {
          applyApprovedManufacturer(res.manufacturer);
        })
        .catch(() => {
          setPendingWorkshops((prev) => [item, ...prev]);
          addNotification({
            type: 'warning',
            title: language === 'ar' ? 'تعذر اعتماد الورشة' : 'Approval Failed',
            message:
              language === 'ar'
                ? 'تعذر تحديث حالة الورشة على الخادم.'
                : 'Could not update workshop approval status on the server.',
          });
        });
      return;
    }

    const approvedMfg: EgyptianManufacturer = {
      id: item.id,
      name: item.name,
      nameAr: item.nameAr,
      badgeTitle: 'Verified Workshop',
      badgeTitleAr: 'ورشة معتمدة حديثاً',
      logo: 'factory',
      bannerImage: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=800&q=80',
      governorate: item.governorate,
      governorateAr: item.governorateAr,
      city: item.locationEn,
      cityAr: item.locationAr,
      rating: 4.85,
      reviewCount: 12,
      verified: true,
      isDemo: true,
      categories: item.categories,
      supportedMaterials: ['Aluminum 6061-T6', 'Bronze C932', 'PETG-CF'],
      supportedFormats: ['STEP', 'STL', 'OBJ'],
      machines: [{ name: item.capabilitiesEn, specs: 'ISO 9001 Verified' }],
      minOrderQty: 1,
      indicativeStartingPriceEgp: item.startingPriceEgp,
      leadTimeDays: 3,
      contact: {
        phone: '+20 10 0000 4410',
        whatsapp: '+20 10 0000 4410',
        email: 'verified@masna3ak.eg',
      },
      about: item.capabilitiesEn,
      aboutAr: item.capabilitiesAr,
    };
    applyApprovedManufacturer(approvedMfg);
  };

  const rejectWorkshop = (id: string) => {
    const item = pendingWorkshops.find((w) => w.id === id);
    if (!item) return;
    setPendingWorkshops((prev) => prev.filter((w) => w.id !== id));

    if (!id.startsWith('mfg-audit-')) {
      platformApi.updateManufacturerStatus(id, 'rejected').catch(() => {
        // Ignore if transient error
      });
    }

    addNotification({
      type: 'warning',
      title: language === 'ar' ? 'تم رفض طلب الاعتماد' : 'Workshop Application Declined',
      message:
        language === 'ar'
          ? `تم استبعاد "${item.nameAr}" لحين استكمال شهادات المطابقة.`
          : `Declined "${item.name}" pending ISO/CMM documentation.`,
    });
  };

  const addNewProject = (project: Project) => {
    setProjects((prev) => [project, ...prev]);
    setActiveProject(project);
    setActiveView('analysis');
    addNotification({
      type: 'success',
      title: language === 'ar' ? 'تم اكتمال الفحص بالذكاء الاصطناعي' : 'AI DFM Analysis Completed',
      message:
        language === 'ar'
          ? `تم فحص الملف ${project.fileName} بنجاح وحساب التكلفة التقديرية بالجنيه المصري.`
          : `Inspected ${project.fileName} successfully. Cost estimated in EGP.`,
    });
  };

  const updateProjectEstimate = async (projectId: string, payload: { material?: string; quantity?: number }) => {
    const target = projects.find((p) => p.id === projectId) || activeProject;
    const nextMaterial = payload.material || target.material;
    const nextQty = Math.max(1, payload.quantity ?? target.quantity);

    if (currentUser && !target.isConceptPreview) {
      try {
        const res = await platformApi.recalculateEstimate(projectId, payload);
        setProjects((prev) =>
          prev.map((p) =>
            p.id === projectId
              ? { ...p, material: res.material, quantity: res.quantity, costEstimate: res.costEstimate }
              : p
          )
        );
        setActiveProject((prev) =>
          prev.id === projectId
            ? { ...prev, material: res.material, quantity: res.quantity, costEstimate: res.costEstimate }
            : prev
        );
        addNotification({
          type: 'success',
          title: language === 'ar' ? 'تم تحديث التكلفة التقديرية' : 'Cost Estimate Recalculated',
          message:
            language === 'ar'
              ? `التكلفة الجديدة: ${res.costEstimate.totalPriceEgp.toLocaleString()} ج.م (${res.quantity} قطعة).`
              : `Updated total estimate: ${res.costEstimate.totalPriceEgp.toLocaleString()} EGP (${res.quantity} units).`,
        });
        return;
      } catch {
        // Fall through to deterministic client-side recalculation
      }
    }

    const localEst = computeLocalEstimateEgp({
      category: target.category,
      material: nextMaterial,
      quantity: nextQty,
      volumeCm3: target.analysis.geometry.volumeCm3,
    });
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, material: nextMaterial, quantity: nextQty, costEstimate: localEst } : p
      )
    );
    setActiveProject((prev) =>
      prev.id === projectId ? { ...prev, material: nextMaterial, quantity: nextQty, costEstimate: localEst } : prev
    );
    addNotification({
      type: 'success',
      title: language === 'ar' ? 'تم تحديث التكلفة التقديرية (تجريبي)' : 'Estimate Updated (Demo)',
      message:
        language === 'ar'
          ? `التكلفة الجديدة: ${localEst.totalPriceEgp.toLocaleString()} ج.م (${nextQty} قطعة).`
          : `Updated total estimate: ${localEst.totalPriceEgp.toLocaleString()} EGP (${nextQty} units).`,
    });
  };

  const sendQuoteRequests = async (
    projectId: string,
    manufacturerIds: string[],
    customerNotes = ''
  ) => {
    if (!currentUser) {
      openAuth('login');
      return;
    }

    const target = projects.find((p) => p.id === projectId) || activeProject;
    if (!target.isConceptPreview) {
      try {
        const res = await platformApi.createQuotationRequests({
          projectId,
          manufacturerIds,
          customerNotes,
        });
        setQuotations((prev) => [...res.quotations, ...prev]);
        addNotification({
          type: 'success',
          title: language === 'ar' ? 'تم إرسال طلبات التسعير' : 'Quotation Requests Dispatched',
          message:
            language === 'ar'
              ? `تم إرسال ${res.quotations.length} طلب عرض سعر وحفظه في قاعدة البيانات.`
              : `Sent ${res.quotations.length} RFQ(s) to selected Egyptian workshops.`,
        });
        return;
      } catch {
        // Fall through to demo RFQ creation for concept/offline projects
      }
    }

    const nowDate = new Date().toISOString().split('T')[0];
    const demoQuotes: Quotation[] = manufacturerIds.map((mfgId, idx) => {
      const mfg = manufacturers.find((m) => m.id === mfgId);
      const mult = mfg?.priceMultiplier ?? 1.0;
      const unitEst = Math.max(45, Math.round(target.costEstimate.unitPriceEgp * mult));
      return {
        id: `QUO-DEMO-${Math.floor(100 + Math.random() * 900)}-${idx + 1}`,
        projectId: target.id,
        projectName: target.name,
        projectCategory: target.category,
        projectFileName: target.fileName,
        manufacturerId: mfgId,
        manufacturerName: mfg ? (language === 'ar' ? mfg.nameAr : mfg.name) : 'Egyptian Partner Workshop',
        manufacturerCity: mfg ? (language === 'ar' ? mfg.cityAr : mfg.city) : '10th of Ramadan',
        requestedQuantity: target.quantity,
        customerNotes,
        unitPriceEgp: unitEst,
        totalPriceEgp: unitEst * target.quantity,
        durationDays: mfg?.leadTimeDays || 3,
        material: target.material,
        finishing:
          mfg?.priceTier === 'premium'
            ? language === 'ar'
              ? 'فحص جودة ISO + تسليم سريع (تجريبي)'
              : 'ISO QC + Express Dispatch (Demo)'
            : mfg?.priceTier === 'economy'
            ? language === 'ar'
              ? 'تشطيب اقتصادي قياسي (تجريبي)'
              : 'Economy Standard Finish (Demo)'
            : language === 'ar'
            ? 'تشطيب صناعي متوازن (تجريبي)'
            : 'Standard Workshop QC (Demo)',
        validUntil: '2026-12-30',
        manufacturerNotes:
          customerNotes ||
          (language === 'ar'
            ? 'طلب تسعير تجريبي قيد مراجعة مهندس الورشة.'
            : 'Demo RFQ received — workshop engineer reviewing concept specs.'),
        status: 'pending',
        submittedDate: nowDate,
        priceTier: mfg?.priceTier || 'standard',
      };
    });

    setQuotations((prev) => [...demoQuotes, ...prev]);
    addNotification({
      type: 'success',
      title: language === 'ar' ? 'تم تسجيل طلب عرض السعر (تجريبي)' : 'Demo RFQ Dispatched',
      message:
        language === 'ar'
          ? `تم إنشاء ${demoQuotes.length} طلب عرض سعر تجريبي بنجاح.`
          : `Created ${demoQuotes.length} Demo quotation request(s) for comparison.`,
    });
  };

  const upsertManufacturer = useCallback((mfg: EgyptianManufacturer) => {
    setManufacturers((prev) => {
      const exists = prev.some((m) => m.id === mfg.id);
      return exists ? prev.map((m) => (m.id === mfg.id ? mfg : m)) : [mfg, ...prev];
    });
  }, []);

  const ensureMultiTierQuotesForProject = useCallback(
    (target: Project) => {
      if (userRole !== 'customer') return;
      const categoryMatches = manufacturers.filter((m) => m.categories.includes(target.category));
      const pool = categoryMatches.length > 0 ? categoryMatches : manufacturers;

      const tiers: Array<'economy' | 'standard' | 'premium'> = ['economy', 'standard', 'premium'];
      const nowDate = new Date().toISOString().split('T')[0];

      setQuotations((prev) => {
        const existingForProj = prev.filter((q) => q.projectId === target.id);
        const existingTiers = new Set(
          existingForProj.map((q) => {
            if (q.priceTier) return q.priceTier;
            const m = manufacturers.find((item) => item.id === q.manufacturerId);
            return m?.priceTier || 'standard';
          })
        );

        const additions: Quotation[] = [];
        for (const tier of tiers) {
          if (existingTiers.has(tier)) continue;
          const mfg = pool.find((m) => (m.priceTier || 'standard') === tier);
          if (!mfg) continue;
          const mult = mfg.priceMultiplier ?? (tier === 'economy' ? 0.8 : tier === 'premium' ? 1.3 : 1.0);
          const qty = Math.max(1, target.quantity || 1);
          const unitPrice = Math.max(45, Math.round(target.costEstimate.unitPriceEgp * mult));
          additions.push({
            id: `QUO-${tier.slice(0, 3).toUpperCase()}-${target.id.slice(-4)}`,
            projectId: target.id,
            projectName: target.name,
            projectCategory: target.category,
            projectFileName: target.fileName,
            manufacturerId: mfg.id,
            manufacturerName: language === 'ar' ? mfg.nameAr : mfg.name,
            manufacturerCity: language === 'ar' ? mfg.cityAr : mfg.city,
            requestedQuantity: qty,
            unitPriceEgp: unitPrice,
            totalPriceEgp: unitPrice * qty,
            durationDays: mfg.leadTimeDays,
            material: target.material,
            finishing:
              tier === 'economy'
                ? language === 'ar'
                  ? 'تشطيب اقتصادي قياسي (تجريبي)'
                  : 'Economy Standard Finish (Demo)'
                : tier === 'premium'
                ? language === 'ar'
                  ? 'فحص جودة ISO + تسليم سريع (تجريبي)'
                  : 'Premium ISO QC + Express Dispatch (Demo)'
                : language === 'ar'
                ? 'تشطيب صناعي متوازن (تجريبي)'
                : 'Standard Industrial QC (Demo)',
            validUntil: '2026-12-30',
            manufacturerNotes:
              tier === 'economy'
                ? language === 'ar'
                  ? 'عرض اقتصادي موفر للتكلفة مع جدولة قياسية.'
                  : 'Budget-optimized workshop bid with standard production queue.'
                : tier === 'premium'
                ? language === 'ar'
                  ? 'تشغيل عاجل بدقة فائقة وفحص جودة شامل.'
                  : 'Priority express line with strict tolerance & QC sign-off.'
                : language === 'ar'
                ? 'عرض متوازن يجمع بين السعر المناسب وسرعة التنفيذ.'
                : 'Balanced commercial bid combining competitive EGP rate and fast lead time.',
            status: 'pending',
            submittedDate: nowDate,
            priceTier: tier,
          });
        }

        if (additions.length === 0) return prev;
        return [...additions, ...prev];
      });
    },
    [language, manufacturers, userRole]
  );

  const refreshWorkspaceData = async () => {
    try {
      const mfgRes = await platformApi.getManufacturers();
      if (mfgRes.manufacturers.length > 0) {
        setManufacturers(mfgRes.manufacturers);
      }
    } catch {
      // ignore
    }
    if (currentUser) {
      await loadAuthenticatedData(currentUser.role);
    }
  };

  const requestQuote = (projectId: string, manufacturerId: string) => {
    if (currentUser) {
      void sendQuoteRequests(projectId, [manufacturerId], '');
      return;
    }
    openAuth('login');
  };

  const acceptQuote = (quotationId: string) => {
    if (!currentUser) {
      requireAuthForAction('order', { view: 'quotations' });
      return;
    }
    const quo = quotations.find((q) => q.id === quotationId);
    if (!quo) return;

    setQuotations((prev) => prev.map((q) => (q.id === quotationId ? { ...q, status: 'accepted' } : q)));

    const targetProj = projects.find((p) => p.id === quo.projectId) || activeProject;
    const nowIso = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const trackingCode = `BST-EG-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder: OrderItem = {
      id: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      orderNumber: `MSN-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      projectId: quo.projectId,
      projectName: quo.projectName,
      category: quo.projectCategory || targetProj.category,
      customerId: currentUser?.id || 'usr-101',
      customerName: currentUser?.fullName || 'Engineering Prototype Client',
      manufacturerId: quo.manufacturerId,
      manufacturerName: quo.manufacturerName,
      manufacturerCity: quo.manufacturerCity,
      quantity: quo.requestedQuantity || targetProj.quantity || 1,
      totalPriceEgp: quo.totalPriceEgp,
      status: 'order_confirmed',
      statusUpdatedAt: nowIso,
      shippingPartner: 'Bosta Express Egypt',
      trackingCode,
      deliveryAddress: `${currentUser?.city || 'Maadi'}, ${currentUser?.governorate || 'Cairo'}, Egypt`,
      previewThumbnail: targetProj.previewThumbnail,
      stageHistory: {
        order_placed: nowIso,
        order_confirmed: nowIso,
      },
      shipmentUpdates: [
        {
          timestamp: nowIso,
          stage: 'order_confirmed',
          titleEn: 'Order Confirmed',
          titleAr: 'تم تأكيد الطلب',
          detailEn: `${quo.manufacturerName} scheduled your batch for manufacturing.`,
          detailAr: `قامت ${quo.manufacturerName} بتأكيد الطلب وجدولة التصنيع.`,
        },
      ],
      paymentMethod: 'Paymob Card',
      paymentStatus: 'paid',
      createdAt: nowIso,
      estimatedDeliveryDate: '2026-12-08',
    };

    setOrders((prev) => [newOrder, ...prev]);
    setActiveView('orders');
    addNotification({
      type: 'success',
      title: language === 'ar' ? 'تم تأكيد الطلب والانتقال للتصنيع' : 'Order Confirmed for Production',
      message:
        language === 'ar'
          ? `طلب رقم ${newOrder.orderNumber} معتمد، وبدأ المصنع في التجهيز.`
          : `Order ${newOrder.orderNumber} created. Manufacturer will begin production.`,
    });
  };

  const updateOrderStatus = (
    orderId: string,
    newStatus: OrderStatus,
    details?: { shippingPartner?: string; trackingCode?: string; note?: string }
  ) => {
    const normalized = normalizeOrderStage(newStatus);
    const nowIso = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const stepMeta = ORDER_STATUS_STEPS.find((s) => s.key === normalized);

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const nextHistory: Partial<Record<OrderLifecycleStage, string>> = { ...(o.stageHistory || {}) };
        if (normalized !== 'cancelled') {
          const idx = ORDER_STATUS_STEPS.findIndex((s) => s.key === normalized);
          if (!nextHistory.order_placed) nextHistory.order_placed = o.createdAt || nowIso;
          for (let i = 0; i <= idx; i++) {
            const k = ORDER_STATUS_STEPS[i].key as OrderLifecycleStage;
            if (!nextHistory[k] || i === idx) nextHistory[k] = nowIso;
          }
        }
        const nextCarrier = details?.shippingPartner?.trim() || o.shippingPartner;
        const nextTracking = details?.trackingCode?.trim() || o.trackingCode;
        const nextShippedAt =
          o.shippedAt ||
          (['shipped', 'out_for_delivery', 'delivered'].includes(normalized) ? nowIso : undefined);
        const newUpdate = {
          timestamp: nowIso,
          stage: (normalized === 'cancelled' ? 'cancelled' : normalized) as OrderLifecycleStage | 'cancelled',
          titleEn: normalized === 'cancelled' ? 'Order Cancelled' : stepMeta?.labelEn || normalized,
          titleAr: normalized === 'cancelled' ? 'تم إلغاء الطلب' : stepMeta?.labelAr || normalized,
          detailEn: details?.note?.trim() || `${nextCarrier} • Tracking ${nextTracking}`,
          detailAr: details?.note?.trim() || `${nextCarrier} • رقم التتبع ${nextTracking}`,
        };

        return {
          ...o,
          status: normalized,
          statusUpdatedAt: nowIso,
          shippingPartner: nextCarrier,
          trackingCode: nextTracking,
          shippedAt: nextShippedAt,
          stageHistory: nextHistory,
          shipmentUpdates: [newUpdate, ...(o.shipmentUpdates || [])].slice(0, 15),
        };
      })
    );
    addNotification({
      type: 'info',
      title: language === 'ar' ? 'تم تحديث حالة الطلب' : 'Order Status Updated',
      message:
        language === 'ar'
          ? `تم تحديث مرحلة الطلب إلى: ${stepMeta?.labelAr || normalized}`
          : `Order status changed to: ${stepMeta?.labelEn || normalized}`,
    });
  };

  const t = (en: string, ar: string) => (language === 'ar' ? ar : en);

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        toggleLanguage,
        heroVariant,
        setHeroVariant,
        currentUser,
        isAuthenticated: Boolean(currentUser),
        authLoading,
        authMode,
        setAuthMode,
        authPromptReason,
        clearAuthPromptReason,
        requireAuthForAction,
        userRole,
        setUserRole,
        switchDemoRole,
        activeView,
        setActiveView,
        navigateTo,
        openAuth,
        loginWithCredentials,
        registerAccount,
        logout,
        projects,
        activeProject,
        setActiveProject,
        manufacturers,
        upsertManufacturer,
        pendingWorkshops,
        approveWorkshop,
        rejectWorkshop,
        selectedCategoryFilter,
        setSelectedCategoryFilter,
        rfqPrefillNote,
        setRfqPrefillNote,
        quotations,
        orders,
        isUploadOpen,
        setIsUploadOpen,
        uploadPrefill,
        openUploadWithPrefill,
        activeApparelDraft,
        setActiveApparelDraft,
        openApparelStudio,
        isAskAiOpen,
        setIsAskAiOpen,
        isMasnaChatOpen,
        setIsMasnaChatOpen,
        pendingMasnaPrompt,
        openMasnaChat,
        clearPendingMasnaPrompt,
        activeStudioSpec,
        setActiveStudioSpec,
        isStudioDrawerOpen,
        setIsStudioDrawerOpen,
        openStudioWithSpec,
        inspectDesignSpec,
        requestQuotesFromSpec,
        notifications,
        addNotification,
        addNewProject,
        updateProjectEstimate,
        requestQuote,
        sendQuoteRequests,
        ensureMultiTierQuotesForProject,
        refreshWorkspaceData,
        acceptQuote,
        updateOrderStatus,
        t,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
