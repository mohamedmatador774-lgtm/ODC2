import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from '../utils/auth.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dataDir = path.resolve(process.cwd(), 'server', 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'masna3ak.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  initializeSchema(db);
  seedInitialData(db);
  migrateMultiTierWorkshops(db);

  dbInstance = db;
  return db;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('customer', 'manufacturer', 'admin')),
      phone TEXT,
      company_name TEXT,
      governorate TEXT,
      city TEXT,
      preferred_language TEXT NOT NULL DEFAULT 'en',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS manufacturers (
      id TEXT PRIMARY KEY,
      owner_profile_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
      business_name TEXT NOT NULL,
      business_name_ar TEXT NOT NULL,
      badge_title TEXT NOT NULL,
      badge_title_ar TEXT NOT NULL,
      about TEXT NOT NULL,
      about_ar TEXT NOT NULL,
      governorate TEXT NOT NULL,
      governorate_ar TEXT NOT NULL,
      city TEXT NOT NULL,
      city_ar TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      min_order_qty INTEGER NOT NULL DEFAULT 1,
      indicative_starting_price_egp REAL NOT NULL DEFAULT 100,
      lead_time_days INTEGER NOT NULL DEFAULT 3,
      rating REAL NOT NULL DEFAULT 4.8,
      review_count INTEGER NOT NULL DEFAULT 0,
      approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
      is_demo INTEGER NOT NULL DEFAULT 1,
      price_tier TEXT NOT NULL DEFAULT 'standard',
      price_multiplier REAL NOT NULL DEFAULT 1.0,
      contact_phone TEXT,
      contact_whatsapp TEXT,
      contact_email TEXT,
      banner_image_url TEXT,
      logo_emoji TEXT DEFAULT '🏭',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS manufacturer_services (
      id TEXT PRIMARY KEY,
      manufacturer_id TEXT NOT NULL REFERENCES manufacturers(id) ON DELETE CASCADE,
      category_slug TEXT NOT NULL,
      supported_formats_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS manufacturer_machines (
      id TEXT PRIMARY KEY,
      manufacturer_id TEXT NOT NULL REFERENCES manufacturers(id) ON DELETE CASCADE,
      machine_name TEXT NOT NULL,
      specs TEXT NOT NULL,
      max_envelope_mm TEXT,
      tolerance_mm REAL
    );

    CREATE TABLE IF NOT EXISTS manufacturer_materials (
      id TEXT PRIMARY KEY,
      manufacturer_id TEXT NOT NULL REFERENCES manufacturers(id) ON DELETE CASCADE,
      category_slug TEXT NOT NULL,
      material_name TEXT NOT NULL,
      unit_rate_egp REAL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      preferred_material TEXT,
      color TEXT,
      instructions TEXT,
      category_specs_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'analyzed',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS uploaded_files (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      uploader_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      original_filename TEXT NOT NULL,
      sanitized_filename TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      detected_format TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256_hash TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_analysis (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      engine_mode TEXT NOT NULL DEFAULT 'deterministic',
      manufacturability_score INTEGER NOT NULL,
      geometry_metrics_json TEXT NOT NULL,
      issues_json TEXT NOT NULL,
      recommended_method TEXT NOT NULL,
      recommended_method_ar TEXT,
      alternative_method TEXT,
      alternative_method_ar TEXT,
      recommendation_explanation TEXT,
      recommendation_explanation_ar TEXT,
      limitations_disclaimer TEXT NOT NULL,
      limitations_disclaimer_ar TEXT,
      tshirt_specs_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cost_estimates (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      currency TEXT NOT NULL DEFAULT 'EGP',
      material_cost_egp REAL NOT NULL,
      machine_time_cost_egp REAL NOT NULL,
      setup_cost_egp REAL NOT NULL,
      finishing_cost_egp REAL NOT NULL,
      volume_discount_egp REAL NOT NULL DEFAULT 0,
      unit_price_egp REAL NOT NULL,
      total_price_egp REAL NOT NULL,
      estimated_lead_days INTEGER NOT NULL,
      assumptions_json TEXT NOT NULL DEFAULT '{}',
      is_estimate INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quotations (
      id TEXT PRIMARY KEY,
      quote_code TEXT UNIQUE NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      manufacturer_id TEXT NOT NULL REFERENCES manufacturers(id) ON DELETE CASCADE,
      requested_quantity INTEGER NOT NULL,
      customer_notes TEXT,
      unit_price_egp REAL,
      total_price_egp REAL,
      duration_days INTEGER,
      material TEXT,
      finishing TEXT,
      additional_fees_egp REAL DEFAULT 0,
      valid_until TEXT,
      manufacturer_notes TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
      quotation_id TEXT REFERENCES quotations(id) ON DELETE SET NULL,
      customer_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
      manufacturer_id TEXT NOT NULL REFERENCES manufacturers(id) ON DELETE RESTRICT,
      quantity INTEGER NOT NULL,
      final_price_egp REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_confirmation',
      shipping_partner TEXT,
      tracking_code TEXT,
      delivery_address TEXT,
      estimated_delivery_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      provider TEXT NOT NULL,
      amount_egp REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      reference_code TEXT,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      manufacturer_id TEXT NOT NULL REFERENCES manufacturers(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL,
      comment TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      type TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pricing_rules (
      id TEXT PRIMARY KEY,
      category_slug TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      display_name_ar TEXT NOT NULL,
      base_setup_fee_egp REAL NOT NULL,
      machine_hour_rate_egp REAL NOT NULL,
      material_multiplier REAL NOT NULL DEFAULT 1.0,
      finishing_fee_egp REAL NOT NULL DEFAULT 50,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe incremental schema migrations for existing SQLite databases
  const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  const colNames = new Set(orderCols.map((c) => c.name));
  if (!colNames.has('stage_history_json')) {
    db.exec('ALTER TABLE orders ADD COLUMN stage_history_json TEXT');
  }
  if (!colNames.has('shipment_updates_json')) {
    db.exec('ALTER TABLE orders ADD COLUMN shipment_updates_json TEXT');
  }
  if (!colNames.has('shipped_at')) {
    db.exec('ALTER TABLE orders ADD COLUMN shipped_at TEXT');
  }

  const mfgCols = db.prepare('PRAGMA table_info(manufacturers)').all() as Array<{ name: string }>;
  const mfgColNames = new Set(mfgCols.map((c) => c.name));
  if (!mfgColNames.has('price_tier')) {
    db.exec("ALTER TABLE manufacturers ADD COLUMN price_tier TEXT NOT NULL DEFAULT 'standard'");
  }
  if (!mfgColNames.has('price_multiplier')) {
    db.exec('ALTER TABLE manufacturers ADD COLUMN price_multiplier REAL NOT NULL DEFAULT 1.0');
  }
}

interface SeedWorkshopDef {
  id: string;
  ownerId: string | null;
  name: string;
  nameAr: string;
  badge: string;
  badgeAr: string;
  priceTier: 'economy' | 'standard' | 'premium';
  priceMultiplier: number;
  about: string;
  aboutAr: string;
  gov: string;
  govAr: string;
  city: string;
  cityAr: string;
  lat: number;
  lng: number;
  moq: number;
  price: number;
  lead: number;
  rating: number;
  reviews: number;
  status: 'approved' | 'pending';
  phone: string;
  wa: string;
  email: string;
  img: string;
  logo: string;
  services: Array<{ cat: string; fmts: string[] }>;
  machines: Array<{ name: string; specs: string; env: string; tol: number }>;
  materials: string[];
}

const MULTI_TIER_WORKSHOPS: SeedWorkshopDef[] = [
  // A. Apparel Printing Factories
  {
    id: 'mfg-apparel-eco',
    ownerId: null,
    name: 'Shoubra Textile & Screen Print Hub (Demo)',
    nameAr: 'مطبعة شبرا للمنسوجات والسلك سكرين (نموذج تجريبي)',
    badge: 'Economy • Budget',
    badgeAr: 'اقتصادي • أقل سعر',
    priceTier: 'economy',
    priceMultiplier: 0.80,
    about: 'Cost-effective textile printing hub in Shoubra El-Kheima specializing in bulk Screen Printing, DTF transfers, 220 GSM Egyptian cotton tees, and 340 GSM hoodies.',
    aboutAr: 'مطبعة منسوجات اقتصادية في شبرا الخيمة متخصصة في السلك سكرين والـ DTF للتيشرتات القطن 220 جرام والهودي 340 جرام.',
    gov: 'Qalyubia', govAr: 'القليوبية',
    city: 'Shoubra El-Kheima, Cairo', cityAr: 'شبرا الخيمة، القاهرة',
    lat: 30.1286, lng: 31.2422,
    moq: 1, price: 140, lead: 6, rating: 4.74, reviews: 198, status: 'approved',
    phone: '+20 11 2233 4455', wa: '+20 11 2233 4455', email: 'orders@shoubratextile-demo.eg',
    img: 'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=800&q=80',
    logo: '👕',
    services: [{ cat: 'tshirt-printing', fmts: ['PNG', 'JPG', 'SVG', 'PDF'] }],
    machines: [
      { name: 'M&R Sportsman EX 8-Color Screen Press', specs: 'Bulk screen printing up to 5,000 units/day', env: '450x550', tol: 0.3 },
      { name: 'Audley 60cm Dual-Head DTF Line', specs: 'High-opacity white underbase for cotton & fleece', env: '400x500', tol: 0.25 },
    ],
    materials: ['100% Combed Egyptian Cotton (220 GSM)', 'Heavyweight Brushed Egyptian Fleece (340 GSM)', 'Active Dri-Fit Sports Mesh'],
  },
  {
    id: 'mfg-003',
    ownerId: null,
    name: '10th of Ramadan Apparel & DTF Works (Demo)',
    nameAr: 'مصنع العاشر للملابس والطباعة الرقمية (نموذج تجريبي)',
    badge: 'Standard • Balanced',
    badgeAr: 'متوازن • أفضل قيمة',
    priceTier: 'standard',
    priceMultiplier: 1.00,
    about: 'Balanced commercial apparel workshop in 10th of Ramadan City delivering high-wash DTF & DTG printing, custom woven neck labels, and startup capsule batches.',
    aboutAr: 'مصنع ملابس وطباعة رقمية بالعاشر من رمضان يقدم طباعة DTF وDTG عالية الثبات وتيكت مخصص للبراندات والشركات.',
    gov: 'Sharqia', govAr: 'الشرقية',
    city: '10th of Ramadan City', cityAr: 'مدينة العاشر من رمضان',
    lat: 30.2952, lng: 31.7418,
    moq: 1, price: 175, lead: 4, rating: 4.86, reviews: 310, status: 'approved',
    phone: '+20 11 4455 6677', wa: '+20 11 4455 6677', email: 'production@ramadanapparel-demo.eg',
    img: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80',
    logo: '🧵',
    services: [{ cat: 'tshirt-printing', fmts: ['PNG', 'JPG', 'SVG', 'PDF'] }],
    machines: [
      { name: 'Brother GTXpro B Industrial DTG', specs: '1200 DPI direct-to-garment digital print', env: '400x500', tol: 0.2 },
      { name: 'Mimaki Tx300P + Hot-Peel DTF Shaker', specs: '60+ wash cycle durability + custom neck labels', env: '420x520', tol: 0.2 },
    ],
    materials: ['100% Combed Egyptian Cotton (220 GSM)', 'Heavyweight Brushed Egyptian Fleece (340 GSM)', 'Active Dri-Fit Sports Mesh'],
  },
  {
    id: 'mfg-apparel-prem',
    ownerId: null,
    name: 'Borg El-Arab Export Garment Factory (Demo)',
    nameAr: 'مصنع برج العرب للملابس والتصدير (نموذج تجريبي)',
    badge: 'Premium • Express ISO',
    badgeAr: 'احترافي • جودة وسرعة',
    priceTier: 'premium',
    priceMultiplier: 1.28,
    about: 'Export-grade apparel factory in Borg El-Arab featuring Kornit HD DTG systems, OEKO-TEX certified inks, heavyweight Egyptian combed fleece, and 48h express dispatch.',
    aboutAr: 'مصنع ملابس بمواصفات التصدير في برج العرب مزود بطابعات Kornit HD وأحبار معتمدة وخامات قطن ثقيلة مع تسليم سريع.',
    gov: 'Alexandria', govAr: 'الإسكندرية',
    city: 'Borg El-Arab, Alexandria', cityAr: 'برج العرب، الإسكندرية',
    lat: 30.8856, lng: 29.5752,
    moq: 1, price: 225, lead: 2, rating: 4.94, reviews: 185, status: 'approved',
    phone: '+20 3 459 9920', wa: '+20 10 5566 7788', email: 'export@borgelgarment-demo.eg',
    img: 'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=800&q=80',
    logo: '✨',
    services: [{ cat: 'tshirt-printing', fmts: ['PNG', 'JPG', 'SVG', 'PDF'] }],
    machines: [
      { name: 'Kornit Atlas MAX HD DTG', specs: 'Export Pantone color matching & 48h express', env: '500x700', tol: 0.1 },
      { name: 'Tajima 12-Head Embroidery & Finishing Line', specs: 'ISO 9001 export QC & polybagging', env: '400x450', tol: 0.15 },
    ],
    materials: ['100% Combed Egyptian Cotton (220 GSM)', 'Heavyweight Brushed Egyptian Fleece (340 GSM)', 'Active Dri-Fit Sports Mesh'],
  },

  // B. 3D Printing & Rapid Prototyping Workshops
  {
    id: 'mfg-3d-eco',
    ownerId: null,
    name: 'Aswan Maker & Additive Lab (Demo)',
    nameAr: 'ورشة أسوان للطباعة ثلاثية الأبعاد (نموذج تجريبي)',
    badge: 'Economy • Budget',
    badgeAr: 'اقتصادي • أقل سعر',
    priceTier: 'economy',
    priceMultiplier: 0.80,
    about: 'Student- and maker-friendly 3D printing workshop in Aswan offering budget PLA+ and PETG functional prototypes with nationwide Bosta delivery.',
    aboutAr: 'ورشة طباعة ثلاثية الأبعاد اقتصادية في أسوان لخدمة الطلاب والمبتكرين بخامات PLA+ وPETG مع شحن لجميع المحافظات.',
    gov: 'Aswan', govAr: 'أسوان',
    city: 'Aswan', cityAr: 'أسوان',
    lat: 24.0889, lng: 32.8998,
    moq: 1, price: 60, lead: 5, rating: 4.76, reviews: 92, status: 'approved',
    phone: '+20 97 230 4411', wa: '+20 10 4433 2211', email: 'lab@aswanmaker-demo.eg',
    img: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    logo: '🖨️',
    services: [{ cat: '3d-printing', fmts: ['STL', 'OBJ', '3MF'] }],
    machines: [
      { name: 'Creality K1 Max Cluster (10 Units)', specs: '300x300x300mm budget rapid FDM', env: '300x300x300', tol: 0.15 },
    ],
    materials: ['PLA+ Standard', 'PETG Structural', 'ABS Industrial'],
  },
  {
    id: 'mfg-002',
    ownerId: 'usr-mfg-2',
    name: 'Helwan Industrial 3D Farm (Demo)',
    nameAr: 'مزرعة حلوان للطباعة الصناعية 3D (نموذج تجريبي)',
    badge: 'Standard • Balanced',
    badgeAr: 'متوازن • أفضل قيمة',
    priceTier: 'standard',
    priceMultiplier: 1.00,
    about: 'Industrial FDM & engineering polymer print farm in Helwan running 20+ Bambu & Raise3D machines for ABS, PETG, and Nylon PA-CF batch production.',
    aboutAr: 'مزرعة طباعة ثلاثية الأبعاد صناعية في حلوان تضم أكثر من 20 طابعة لإنتاج دفعات ABS وPETG ونايلون ألياف الكربون.',
    gov: 'Cairo', govAr: 'القاهرة',
    city: 'Helwan, Cairo', cityAr: 'حلوان، القاهرة',
    lat: 29.8500, lng: 31.3333,
    moq: 1, price: 75, lead: 3, rating: 4.88, reviews: 215, status: 'approved',
    phone: '+20 2 3539 1200', wa: '+20 12 7744 8899', email: 'orders@helwan3dfarm-demo.eg',
    img: 'https://images.unsplash.com/photo-1631556097152-c39479bcffec?auto=format&fit=crop&w=800&q=80',
    logo: '🖨️',
    services: [{ cat: '3d-printing', fmts: ['STL', 'OBJ', '3MF', 'STEP'] }],
    machines: [
      { name: 'Bambu Lab X1-Carbon Farm (16 Units)', specs: 'Dual LIDAR, 0.08mm layer resolution', env: '256x256x256', tol: 0.08 },
      { name: 'Raise3D Pro3 Plus Dual Extruder', specs: '300x300x605mm engineering polymers', env: '300x300x605', tol: 0.1 },
    ],
    materials: ['PLA+ Standard', 'PETG Structural', 'ABS Industrial', 'Nylon PA-CF', 'Carbon Fiber Nylon (PA-CF)'],
  },
  {
    id: 'mfg-006',
    ownerId: null,
    name: 'Maadi Precision SLA & Engineering Studio (Demo)',
    nameAr: 'مركز المعادي للنماذج الهندسية الدقيقة (نموذج تجريبي)',
    badge: 'Premium • Express ISO',
    badgeAr: 'احترافي • جودة وسرعة',
    priceTier: 'premium',
    priceMultiplier: 1.32,
    about: 'High-precision additive lab in Maadi specializing in 25µm Engineering Resin SLA, annealed Nylon PA-CF, and 24–48h express hardware prototyping.',
    aboutAr: 'مركز نماذج هندسية بالمعادي متخصص في طباعة الريزن بدقة 25 ميكرون والنايلون الكربوني مع تسليم سريع خلال 24-48 ساعة.',
    gov: 'Cairo', govAr: 'القاهرة',
    city: 'Maadi, Cairo', cityAr: 'المعادي، القاهرة',
    lat: 29.9585, lng: 31.2752,
    moq: 1, price: 100, lead: 2, rating: 4.93, reviews: 167, status: 'approved',
    phone: '+20 10 9988 7766', wa: '+20 10 9988 7766', email: 'hello@maadislastudio-demo.eg',
    img: 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=800&q=80',
    logo: '💎',
    services: [{ cat: '3d-printing', fmts: ['STL', 'OBJ', '3MF', 'STEP'] }],
    machines: [
      { name: 'Formlabs Form 4 / Form 3+ SLA', specs: '25-micron optical engineering resin precision', env: '200x125x210', tol: 0.025 },
      { name: 'Markforged Mark Two Continuous CF', specs: 'Carbon-fiber reinforced aerospace composites', env: '320x132x154', tol: 0.05 },
    ],
    materials: ['Engineering Resin SLA', 'Nylon PA-CF', 'Carbon Fiber Nylon (PA-CF)', 'ABS Industrial', 'PETG Structural'],
  },

  // C. CNC Machining & Laser Cutting Workshops
  {
    id: 'mfg-005',
    ownerId: null,
    name: 'Helwan Metal & CO2 Laser Workshop (Demo)',
    nameAr: 'ورشة حلوان لتشغيل المعادن وقص الليزر (نموذج تجريبي)',
    badge: 'Economy • Budget',
    badgeAr: 'اقتصادي • أقل سعر',
    priceTier: 'economy',
    priceMultiplier: 0.82,
    about: 'Affordable workshop in Helwan offering CO2 laser cutting (Acrylic/MDF/Birch) and 3-axis CNC machining for Aluminum 6061 and Carbon Steel 1045.',
    aboutAr: 'ورشة اقتصادية في حلوان تقدم قص الليزر CO2 للأكريليك والأخشاب وتشغيل CNC ثلاثي المحاور للألومنيوم والصلب.',
    gov: 'Cairo', govAr: 'القاهرة',
    city: 'Helwan, Cairo', cityAr: 'حلوان، القاهرة',
    lat: 29.8500, lng: 31.3333,
    moq: 1, price: 55, lead: 6, rating: 4.72, reviews: 94, status: 'approved',
    phone: '+20 2 2710 4488', wa: '+20 12 3344 5566', email: 'helwan.laser@masna3ak-demo.eg',
    img: 'https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=800&q=80',
    logo: '🔧',
    services: [{ cat: 'cnc-machining', fmts: ['STEP', 'STP', 'STE', 'STL', 'DXF', 'SVG'] }],
    machines: [
      { name: '150W CO2 Laser Cutter 1300×900mm', specs: 'Cast Acrylic & MDF/Birch ±0.1mm kerf', env: '1300x900x50', tol: 0.1 },
      { name: 'Doosan DNM 4500 3-Axis VMC', specs: 'Aluminum 6061 & Carbon Steel 1045', env: '800x450x510', tol: 0.02 },
    ],
    materials: [
      'CO2 Laser — Cast Acrylic (3–5mm)',
      'CO2 Laser — MDF / Birch Wood (3–6mm)',
      'Aluminum 6061-T6',
      'Carbon Steel 1045',
      'Delrin / POM Plastic',
    ],
  },
  {
    id: 'mfg-004',
    ownerId: null,
    name: '10th of Ramadan CNC & Fiber Laser Co. (Demo)',
    nameAr: 'ورشة العاشر للتفريز والفايبر ليزر (نموذج تجريبي)',
    badge: 'Standard • Balanced',
    badgeAr: 'متوازن • أفضل قيمة',
    priceTier: 'standard',
    priceMultiplier: 1.00,
    about: 'Balanced 4-axis CNC milling and 3kW Fiber Laser sheet-metal cutting facility in 10th of Ramadan Industrial City.',
    aboutAr: 'منشأة صناعية بالعاشر من رمضان تجمع بين التفريز رباعي المحاور وقص ألواح المعادن بالفايبر ليزر 3 كيلووات.',
    gov: 'Sharqia', govAr: 'الشرقية',
    city: '10th of Ramadan City', cityAr: 'مدينة العاشر من رمضان',
    lat: 30.2952, lng: 31.7418,
    moq: 1, price: 160, lead: 4, rating: 4.83, reviews: 128, status: 'approved',
    phone: '+20 15 459 8812', wa: '+20 10 1122 3344', email: 'sales@ramadancnc-demo.eg',
    img: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?auto=format&fit=crop&w=800&q=80',
    logo: '🏭',
    services: [{ cat: 'cnc-machining', fmts: ['STEP', 'STP', 'STE', 'STL', 'DXF'] }],
    machines: [
      { name: 'Hartford 4-Axis Machining Center', specs: 'X: 1020mm Y: 600mm Z: 600mm, ±0.01mm', env: '1020x600x600', tol: 0.01 },
      { name: 'Bodor 3kW Fiber Laser Cutter', specs: 'Sheet metal steel, stainless & aluminum up to 16mm', env: '3000x1500x20', tol: 0.05 },
    ],
    materials: [
      'Aluminum 6061-T6',
      'Carbon Steel 1045',
      'Brass C360',
      'Fiber Laser — Sheet Metal (Steel / Stainless / Al)',
      'Stainless Steel 304/316L',
    ],
  },
  {
    id: 'mfg-001',
    ownerId: 'usr-mfg-1',
    name: '6th of October 5-Axis Aerospace & Precision CNC (Demo)',
    nameAr: 'مركز أكتوبر للتفريز الخماسي الدقيق (نموذج تجريبي)',
    badge: 'Premium • Express ISO',
    badgeAr: 'احترافي • جودة وسرعة',
    priceTier: 'premium',
    priceMultiplier: 1.35,
    about: 'ISO-certified 5-axis precision CNC & CMM inspection center in 6th of October City specializing in Stainless 316L, Aluminum 7075, Type II/III anodizing, and ±0.005mm aerospace tolerances.',
    aboutAr: 'مركز تفريز خماسي المحاور معتمد في مدينة ٦ أكتوبر متخصص في الستانلس 316L وألومنيوم 7075 والأنودايز وفحص CMM بدقة ±0.005 مم.',
    gov: 'Giza', govAr: 'الجيزة',
    city: '6th of October City', cityAr: 'مدينة ٦ أكتوبر',
    lat: 29.9737, lng: 30.9510,
    moq: 1, price: 470, lead: 2, rating: 4.95, reviews: 142, status: 'approved',
    phone: '+20 15 389 4410', wa: '+20 10 9823 4455', email: 'engineering@october5axis-demo.eg',
    img: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=800&q=80',
    logo: '⚙️',
    services: [{ cat: 'cnc-machining', fmts: ['STEP', 'STP', 'STE', 'STL'] }],
    machines: [
      { name: 'DMG MORI DMU 50 (5-Axis High Precision)', specs: 'Tolerance ±0.005mm, Max 500x450x400mm', env: '500x450x400', tol: 0.005 },
      { name: 'Zeiss DuraMax CMM + Anodizing Line', specs: 'Full optical dimensional inspection report', env: '500x500x500', tol: 0.002 },
    ],
    materials: [
      'Aluminum 6061-T6',
      'Aluminum 7075-T6',
      'Stainless Steel 304/316L',
      'Brass C360',
      'Delrin / POM Plastic',
    ],
  },
];

function upsertWorkshopRecord(db: DatabaseSync, m: SeedWorkshopDef, preserveExistingCapabilities = false): void {
  const existing = db.prepare('SELECT id FROM manufacturers WHERE id = ?').get(m.id) as { id: string } | undefined;

  if (!existing) {
    db.prepare(`
      INSERT INTO manufacturers (
        id, owner_profile_id, business_name, business_name_ar, badge_title, badge_title_ar,
        about, about_ar, governorate, governorate_ar, city, city_ar, latitude, longitude,
        min_order_qty, indicative_starting_price_egp, lead_time_days, rating, review_count,
        approval_status, is_demo, price_tier, price_multiplier,
        contact_phone, contact_whatsapp, contact_email, banner_image_url, logo_emoji
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      m.id, m.ownerId, m.name, m.nameAr, m.badge, m.badgeAr, m.about, m.aboutAr,
      m.gov, m.govAr, m.city, m.cityAr, m.lat, m.lng, m.moq, m.price, m.lead,
      m.rating, m.reviews, m.status, m.priceTier, m.priceMultiplier,
      m.phone, m.wa, m.email, m.img, m.logo
    );
  } else {
    db.prepare(`
      UPDATE manufacturers
      SET price_tier = ?, price_multiplier = ?, approval_status = 'approved',
          business_name = ?, business_name_ar = ?, badge_title = ?, badge_title_ar = ?,
          about = ?, about_ar = ?, governorate = ?, governorate_ar = ?, city = ?, city_ar = ?,
          latitude = ?, longitude = ?, min_order_qty = ?, indicative_starting_price_egp = ?,
          lead_time_days = ?, rating = ?, review_count = ?
      WHERE id = ?
    `).run(
      m.priceTier, m.priceMultiplier,
      m.name, m.nameAr, m.badge, m.badgeAr,
      m.about, m.aboutAr, m.gov, m.govAr, m.city, m.cityAr,
      m.lat, m.lng, m.moq, m.price, m.lead, m.rating, m.reviews,
      m.id
    );
  }

  const hasSvc = (db.prepare('SELECT COUNT(*) as c FROM manufacturer_services WHERE manufacturer_id = ?').get(m.id) as { c: number }).c > 0;
  if (!preserveExistingCapabilities || !hasSvc) {
    db.prepare('DELETE FROM manufacturer_services WHERE manufacturer_id = ?').run(m.id);
    const insService = db.prepare('INSERT INTO manufacturer_services (id, manufacturer_id, category_slug, supported_formats_json) VALUES (?, ?, ?, ?)');
    m.services.forEach((s, idx) => {
      insService.run(`${m.id}-svc-${idx}`, m.id, s.cat, JSON.stringify(s.fmts));
    });

    db.prepare('DELETE FROM manufacturer_machines WHERE manufacturer_id = ?').run(m.id);
    const insMachine = db.prepare('INSERT INTO manufacturer_machines (id, manufacturer_id, machine_name, specs, max_envelope_mm, tolerance_mm) VALUES (?, ?, ?, ?, ?, ?)');
    m.machines.forEach((mc, idx) => {
      insMachine.run(`${m.id}-mac-${idx}`, m.id, mc.name, mc.specs, mc.env, mc.tol);
    });

    db.prepare('DELETE FROM manufacturer_materials WHERE manufacturer_id = ?').run(m.id);
    const insMaterial = db.prepare('INSERT INTO manufacturer_materials (id, manufacturer_id, category_slug, material_name, unit_rate_egp) VALUES (?, ?, ?, ?, ?)');
    m.materials.forEach((mat, idx) => {
      const cat = m.services[0]?.cat || 'cnc-machining';
      insMaterial.run(`${m.id}-mat-${idx}`, m.id, cat, mat, m.price);
    });
  }
}

function migrateMultiTierWorkshops(db: DatabaseSync): void {
  const hasNewApparel = db.prepare("SELECT id FROM manufacturers WHERE id = 'mfg-apparel-eco'").get();
  if (hasNewApparel) return;

  for (const w of MULTI_TIER_WORKSHOPS) {
    // Preserve user-customized capabilities on mfg-001 if already present; seed/upgrade the 9-workshop multi-tier catalog
    const preserve = w.id === 'mfg-001';
    upsertWorkshopRecord(db, w, preserve);
  }

  // Keep pricing_rules synced with 2026 Egyptian market baseline
  db.prepare('UPDATE pricing_rules SET base_setup_fee_egp = 25, machine_hour_rate_egp = 20, finishing_fee_egp = 5 WHERE category_slug = ?').run('3d-printing');
  db.prepare('UPDATE pricing_rules SET base_setup_fee_egp = 250, machine_hour_rate_egp = 450, finishing_fee_egp = 50 WHERE category_slug = ?').run('cnc-machining');
  db.prepare('UPDATE pricing_rules SET base_setup_fee_egp = 150, machine_hour_rate_egp = 55, finishing_fee_egp = 10 WHERE category_slug = ?').run('tshirt-printing');
}

function seedInitialData(db: DatabaseSync): void {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM profiles').get() as { count: number };
  if (existingUsers.count > 0) return;

  const defaultPassHash = hashPassword('Masna3ak2026!');

  // 1. Seed Demo Profiles (Customer, Manufacturer, Admin)
  const insertProfile = db.prepare(`
    INSERT INTO profiles (id, email, password_hash, full_name, role, phone, company_name, governorate, city, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertProfile.run('usr-customer-1', 'customer@masna3ak.eg', defaultPassHash, 'Karim Mostafa', 'customer', '+20 10 2345 6789', 'AeroMech Startup', 'Cairo', 'Maadi');
  insertProfile.run('usr-mfg-1', 'nile.cnc@masna3ak.eg', defaultPassHash, 'Eng. Tarek El-Masry', 'manufacturer', '+20 15 389 4410', 'Nile Precision Engineering & CNC', 'Sharqia', '10th of Ramadan Zone B3');
  insertProfile.run('usr-mfg-2', 'cairo3d@masna3ak.eg', defaultPassHash, 'Eng. Salma Hassan', 'manufacturer', '+20 2 3539 1200', 'Cairo 3D Rapid Labs', 'Giza', '6th of October');
  insertProfile.run('usr-admin-1', 'admin@masna3ak.eg', defaultPassHash, 'Nourhan El-Sherif', 'admin', '+20 10 0000 0001', 'Masna3ak Platform Ops', 'Giza', 'Smart Village');

  // 2. Seed Pricing Rules
  const insertRule = db.prepare(`
    INSERT INTO pricing_rules (id, category_slug, display_name, display_name_ar, base_setup_fee_egp, machine_hour_rate_egp, material_multiplier, finishing_fee_egp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertRule.run('rule-3d', '3d-printing', '3D Printing', 'الطباعة ثلاثية الأبعاد', 25, 20, 1.0, 5);
  insertRule.run('rule-cnc', 'cnc-machining', 'CNC Machining', 'التشغيل والتفريز الآلي CNC', 250, 450, 1.0, 50);
  insertRule.run('rule-tshirt', 'tshirt-printing', 'T-shirt Printing', 'طباعة التيشرتات والملابس', 150, 55, 1.0, 10);

  // 3. Seed 9 Multi-Tier Demo Manufacturers across Egypt
  for (const m of MULTI_TIER_WORKSHOPS) {
    upsertWorkshopRecord(db, m, false);
  }

  // 4. Seed Sample Projects, Analyses, Cost Estimates, Quotations, Orders
  const insertProject = db.prepare(`
    INSERT INTO projects (id, customer_id, title, description, category, quantity, preferred_material, color, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertFile = db.prepare(`
    INSERT INTO uploaded_files (id, project_id, uploader_id, original_filename, sanitized_filename, storage_path, mime_type, detected_format, size_bytes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAnalysis = db.prepare(`
    INSERT INTO ai_analysis (
      id, project_id, engine_mode, manufacturability_score, geometry_metrics_json, issues_json,
      recommended_method, recommended_method_ar, alternative_method, alternative_method_ar,
      recommendation_explanation, recommendation_explanation_ar, limitations_disclaimer, limitations_disclaimer_ar, tshirt_specs_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertEstimate = db.prepare(`
    INSERT INTO cost_estimates (
      id, project_id, material_cost_egp, machine_time_cost_egp, setup_cost_egp,
      finishing_cost_egp, volume_discount_egp, unit_price_egp, total_price_egp, estimated_lead_days
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Sample Project 1: Drone Motor Arm
  insertProject.run('PRJ-8821', 'usr-customer-1', 'Aerospace Drone Motor Arm & Strut', 'High-strength structural mounting arm for autonomous quadcopter telemetry payload.', '3d-printing', 4, 'Carbon Fiber Nylon (PA-CF)', 'Matte Tactical Black', 'analyzed', '2026-11-28 14:20');
  insertFile.run('FILE-8821', 'PRJ-8821', 'usr-customer-1', 'Quadcopter_Motor_Arm_Rev3.stl', 'Quadcopter_Motor_Arm_Rev3.stl', 'demo://Quadcopter_Motor_Arm_Rev3.stl', 'model/stl', 'STL', 15518976);
  insertAnalysis.run(
    'ANA-8821', 'PRJ-8821', 'deterministic', 92,
    JSON.stringify({
      dimensions: { x: 145.2, y: 38.6, z: 22.0, unit: 'mm' },
      volumeCm3: 42.8, surfaceAreaCm2: 128.4, meshStatus: 'Watertight (Manifold)',
      triangleCount: 84320, nonManifoldEdges: 0, degenerateFaces: 0,
      overhangAreaPercentage: 18.4, minWallThicknessMm: 0.85, boundingBoxMm: '145.2 × 38.6 × 22.0 mm'
    }),
    JSON.stringify([
      {
        id: 'ISSUE-01', name: 'Thin Wall Section Near Motor Boss', titleAr: 'سُمك جدار نحيف قرب قاعدة المحرك',
        severity: 'warning', location: 'Motor Mount Flange (Z: +18mm)',
        description: 'Wall thickness measures 0.85 mm at the inner counterbore. Carbon Fiber Nylon prints optimally at minimum 1.20 mm.',
        descriptionAr: 'يبلغ سُمك الجدار الداخلي 0.85 مم فقط عند تجويف المحرك. يُوصى بحد أدنى 1.20 مم.',
        whyItMatters: 'High-RPM brushless motor vibrations can cause micro-fractures along layer orientation below 1.0 mm.',
        whyItMattersAr: 'اهتزازات المحرك قد تسبب شروخاً على مسار الطبقات.',
        suggestedCorrection: 'Thicken cylindrical wall to 1.40 mm or set 5 perimeters.',
        suggestedCorrectionAr: 'زيادة سُمك الجدار إلى 1.40 مم أو 5 محيطات للطباعة.',
        hotspotCoordinates: [1.8, 0.4, 0.9]
      }
    ]),
    'Industrial FDM 3D Printing (PA-CF)', 'الطباعة ثلاثية الأبعاد بألياف الكربون (FDM PA-CF)',
    '5-Axis CNC Milling (Aluminum 6061-T6)', 'التفريز الآلي CNC خماسي المحاور',
    'PA-CF provides 80% stiffness of aluminum at 1/3 the weight and 40% lower prototype cost.',
    'يوفر النايلون الكربوني صلابة عالية بثلث الوزن وتكلفة أقل للنماذج.',
    'Automated mesh check verified manifold geometry. Mechanical strength depends on print orientation and infill.',
    'الفحص الآلي يؤكد سلامة الشبكة؛ المتانة النهائية تعتمد على اتجاه الطبقات.',
    null
  );
  insertEstimate.run('EST-8821', 'PRJ-8821', 180, 260, 60, 40, 45, 495, 1980, 2);

  // Sample Project 2: CNC Manifold
  insertProject.run('PRJ-9042', 'usr-customer-1', 'Precision Hydraulic Valve Manifold Block', 'Custom CNC machined 6061 manifold with O-ring grooves and high-pressure ports.', 'cnc-machining', 10, 'Aluminum 6061-T6', 'Clear Anodized', 'quoted', '2026-11-29 09:15');
  insertFile.run('FILE-9042', 'PRJ-9042', 'usr-customer-1', 'Hydraulic_Manifold_Block_6061.step', 'Hydraulic_Manifold_Block_6061.step', 'demo://Hydraulic_Manifold_Block_6061.step', 'application/step', 'STEP', 33973862);
  insertAnalysis.run(
    'ANA-9042', 'PRJ-9042', 'deterministic', 78,
    JSON.stringify({
      dimensions: { x: 120.0, y: 95.0, z: 45.0, unit: 'mm' },
      volumeCm3: 312.4, surfaceAreaCm2: 448.2, meshStatus: 'Watertight (Manifold)',
      triangleCount: 142000, nonManifoldEdges: 0, degenerateFaces: 0,
      overhangAreaPercentage: 0, minWallThicknessMm: 3.2, boundingBoxMm: '120.0 × 95.0 × 45.0 mm'
    }),
    JSON.stringify([
      {
        id: 'CNC-ISSUE-01', name: 'Sharp Internal Pocket Corner (Radius < 1mm)', titleAr: 'زاوية داخلية حادة (نصف القطر < 1 مم)',
        severity: 'critical', location: 'Recessed sensor cavity',
        description: 'Square 90-degree internal corner detected inside deep pocket. Rotating cylindrical end-mills require corner fillets.',
        descriptionAr: 'تم رصد زاوية داخلية قائمة 90 درجة في تجويف عميق.',
        whyItMatters: 'Requires EDM machining, increasing cycle cost up to 3x.',
        whyItMattersAr: 'يتطلب تفريغاً كهربياً EDM مكلفاً.',
        suggestedCorrection: 'Add internal fillet radius R >= 2.0 mm.',
        suggestedCorrectionAr: 'إضافة نصف قطر داخلي لا يقل عن 2.0 مم.',
        hotspotCoordinates: [0.8, -0.6, 0.4]
      }
    ]),
    '4-Axis CNC Milling (Aluminum 6061-T6)', 'تفريز آلي CNC رباعي المحاور',
    'Metal 3D Printing (DMLS)', 'طباعة المعادن بالليزر',
    'Billet Aluminum CNC guarantees zero porosity under 210 bar hydraulic pressure.',
    'التفريز من سبيكة صلبة يضمن انعدام المسامية تحت الضغط المرتفع.',
    'STEP dimensional preview shown; thread pitch tolerances require 2D engineering drawing confirmation.',
    'مواصفات القلاووظ والخشونة تحتاج تأكيداً عبر المخطط الهندسي.',
    null
  );
  insertEstimate.run('EST-9042', 'PRJ-9042', 420, 780, 350, 180, 230, 1500, 15000, 5);

  // Sample Project 3: T-Shirt
  insertProject.run('PRJ-7719', 'usr-customer-1', 'Hackathon Cairo 2026 Official Tech Tee', 'Bilingual typography and circuitry vector artwork for attendee t-shirts.', 'tshirt-printing', 100, '100% Egyptian Combed Cotton (220 GSM)', 'Deep Space Navy', 'ordered', '2026-11-29 18:30');
  insertFile.run('FILE-7719', 'PRJ-7719', 'usr-customer-1', 'Masna3ak_Hackathon_Print.png', 'Masna3ak_Hackathon_Print.png', 'demo://Masna3ak_Hackathon_Print.png', 'image/png', 'PNG', 8598320);
  insertAnalysis.run(
    'ANA-7719', 'PRJ-7719', 'deterministic', 94,
    JSON.stringify({
      dimensions: { x: 300, y: 400, z: 0.2, unit: 'mm' },
      volumeCm3: 24.0, surfaceAreaCm2: 1200.0, meshStatus: 'Optimized',
      triangleCount: 0, nonManifoldEdges: 0, degenerateFaces: 0,
      overhangAreaPercentage: 0, minWallThicknessMm: 0.2, boundingBoxMm: '300 × 400 mm (Chest Print)'
    }),
    JSON.stringify([
      {
        id: 'TSHIRT-01', name: 'Semi-Transparent Drop Shadow on Dark Cotton', titleAr: 'ظلال شبه شفافة على القماش الداكن',
        severity: 'warning',
        description: 'Soft alpha transparency gradients on dark navy fabric may create white underbase halos.',
        descriptionAr: 'التدرجات الشفافة على القماش الداكن قد تسبب هالة بيضاء.',
        whyItMatters: 'White underbase ink shows beneath low-opacity pixels.',
        whyItMattersAr: 'طبقة الأساس البيضاء تظهر تحت الشفافيات الخفيفة.',
        suggestedCorrection: 'Convert alpha fades to halftone dithering.',
        suggestedCorrectionAr: 'تحويل التدرجات الشفافة إلى نقاط Halftone.'
      }
    ]),
    'Industrial DTG (Direct-to-Garment)', 'الطباعة المباشرة DTG',
    'DTF (Direct-to-Film) Transfer', 'الطباعة بالنقل الحراري DTF',
    'DTG preserves soft breathable cotton feel on 220 GSM Giza cotton.',
    'تقنية DTG تحافظ على نعومة وتهوية القطن المصري.',
    'Screen RGB preview may vary ±5% Delta-E from cured textile pigment.',
    'قد يختلف تشبع الألوان بنسبة طفيفة عن شاشات العرض.',
    JSON.stringify({
      imageResolution: '3600 × 4800 px (300 DPI)',
      dominantColors: ['#FFFFFF', '#7A0F2E', '#E8DCC6', '#24865B'],
      hasTransparency: true,
      recommendedTechnique: 'DTG (Direct-to-Garment)',
      vectorQuality: 'High'
    })
  );
  insertEstimate.run('EST-7719', 'PRJ-7719', 95, 45, 15, 10, 20, 145, 14500, 3);

  // 5. Seed Quotations
  const insertQuote = db.prepare(`
    INSERT INTO quotations (
      id, quote_code, project_id, customer_id, manufacturer_id, requested_quantity,
      unit_price_egp, total_price_egp, duration_days, material, finishing, valid_until, manufacturer_notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertQuote.run('QUO-301', 'QUO-301', 'PRJ-8821', 'usr-customer-1', 'mfg-002', 4, 460, 1840, 2, 'Bambu Lab PA-CF', 'Matte Vapor Smoothing + M3 Brass Inserts', '2026-12-15', 'Fresh PA-CF spools ready on Bambu X1C farm. 24h express option available.', 'pending');
  insertQuote.run('QUO-302', 'QUO-302', 'PRJ-8821', 'usr-customer-1', 'mfg-004', 4, 520, 2080, 3, 'PA-CF + Thermal Annealing', 'Oven annealed 80°C for 6h', '2026-12-12', 'Includes post-curing thermal stress relief cycle.', 'pending');
  insertQuote.run('QUO-303', 'QUO-303', 'PRJ-9042', 'usr-customer-1', 'mfg-001', 10, 1420, 14200, 4, 'Aluminum 6061-T6 Billet', 'Bead Blasted + Type II Anodized', '2026-12-20', 'Will machine internal corners with 2mm bull-nose cutter and include CMM report.', 'accepted');

  // 6. Seed Orders & Payments
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      id, order_number, project_id, quotation_id, customer_id, manufacturer_id,
      quantity, final_price_egp, status, shipping_partner, tracking_code, delivery_address, estimated_delivery_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertOrder.run('ORD-5501', 'MSN-2026-0091', 'PRJ-9042', 'QUO-303', 'usr-customer-1', 'mfg-001', 10, 14200, 'in_production', 'Bosta Express Logistics', 'BST-EG-998231', 'Smart Village, Building B12, Giza', '2026-12-06');
  insertOrder.run('ORD-5502', 'MSN-2026-0084', 'PRJ-7719', null, 'usr-customer-1', 'mfg-003', 100, 14500, 'quality_check', 'Aramex Egypt Priority', 'ARM-EG-774021', 'Degla, Maadi, Cairo', '2026-12-03');

  const insertPayment = db.prepare(`
    INSERT INTO payments (id, order_id, provider, amount_egp, status, reference_code, is_simulated, paid_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, datetime('now'))
  `);
  insertPayment.run('PAY-001', 'ORD-5501', 'paymob', 14200, 'paid', 'PMB-SIM-99210');
  insertPayment.run('PAY-002', 'ORD-5502', 'instapay', 14500, 'paid', 'IPA-SIM-77412');

  // 7. Seed Initial Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertNotif.run('notif-1', 'usr-customer-1', 'success', 'Quotation Received (QUO-301)', 'Cairo 3D Rapid Labs submitted a binding quote of 1,840 EGP for Aerospace Drone Motor Arm.');
  insertNotif.run('notif-2', 'usr-customer-1', 'info', 'Order MSN-2026-0091 In Production', 'Nile Precision Engineering started 5-axis CNC machining for your manifold block.');
}
