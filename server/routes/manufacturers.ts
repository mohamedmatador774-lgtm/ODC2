import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../utils/auth.js';
import {
  EGYPT_HUB_COORDS,
  scoreAndRankManufacturers,
  type HydratedManufacturerForMatch,
} from '../services/matchingEngine.js';

const router = Router();

interface ManufacturerRow {
  id: string;
  owner_profile_id: string | null;
  business_name: string;
  business_name_ar: string;
  badge_title: string;
  badge_title_ar: string;
  about: string;
  about_ar: string;
  governorate: string;
  governorate_ar: string;
  city: string;
  city_ar: string;
  latitude: number | null;
  longitude: number | null;
  min_order_qty: number;
  indicative_starting_price_egp: number;
  lead_time_days: number;
  rating: number;
  review_count: number;
  approval_status: string;
  is_demo: number;
  price_tier?: string | null;
  price_multiplier?: number | null;
  contact_phone: string;
  contact_whatsapp: string;
  contact_email: string;
  banner_image_url: string;
  logo_emoji: string;
}

export function hydrateManufacturerRow(m: ManufacturerRow): HydratedManufacturerForMatch {
  const db = getDb();
  const services = db
    .prepare('SELECT category_slug, supported_formats_json FROM manufacturer_services WHERE manufacturer_id = ?')
    .all(m.id) as { category_slug: string; supported_formats_json: string }[];

  const machines = db
    .prepare('SELECT machine_name, specs FROM manufacturer_machines WHERE manufacturer_id = ?')
    .all(m.id) as { machine_name: string; specs: string }[];

  const materials = db
    .prepare('SELECT material_name FROM manufacturer_materials WHERE manufacturer_id = ?')
    .all(m.id) as { material_name: string }[];

  const formatSet = new Set<string>();
  const categories = services.map((s) => {
    try {
      const fmts = JSON.parse(s.supported_formats_json) as string[];
      fmts.forEach((f) => formatSet.add(f));
    } catch {
      // ignore
    }
    return s.category_slug === 't-shirt' ? 'tshirt-printing' : s.category_slug;
  });

  const rawTier = (m.price_tier || 'standard').toLowerCase();
  const priceTier: 'economy' | 'standard' | 'premium' =
    rawTier === 'economy' || rawTier === 'premium' ? rawTier : 'standard';

  return {
    id: m.id,
    name: m.business_name,
    nameAr: m.business_name_ar,
    badgeTitle: m.badge_title,
    badgeTitleAr: m.badge_title_ar,
    priceTier,
    priceMultiplier: Number(m.price_multiplier) > 0 ? Number(m.price_multiplier) : 1.0,
    logo: 'factory',
    bannerImage:
      m.banner_image_url ||
      'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=800&q=80',
    governorate: m.governorate,
    governorateAr: m.governorate_ar,
    city: m.city,
    cityAr: m.city_ar,
    latitude: m.latitude,
    longitude: m.longitude,
    rating: m.rating,
    reviewCount: m.review_count,
    verified: m.approval_status === 'approved',
    isDemo: Boolean(m.is_demo),
    approvalStatus: m.approval_status,
    categories,
    supportedMaterials: [...new Set(materials.map((mat) => mat.material_name))],
    supportedFormats: [...formatSet],
    machines: machines.map((mc) => ({ name: mc.machine_name, specs: mc.specs })),
    minOrderQty: m.min_order_qty,
    indicativeStartingPriceEgp: m.indicative_starting_price_egp,
    leadTimeDays: m.lead_time_days,
    contact: {
      phone: m.contact_phone || '+20 10 0000 0000',
      whatsapp: m.contact_whatsapp || '+20 10 0000 0000',
      email: m.contact_email || 'contact@masna3ak.eg',
    },
    about: m.about,
    aboutAr: m.about_ar,
  };
}

const DEFAULT_CATEGORY_CONFIG: Record<
  string,
  { formats: string[]; materials: string[]; machineName: string; machineSpecs: string }
> = {
  'tshirt-printing': {
    formats: ['PNG', 'JPG', 'SVG', 'PDF'],
    materials: ['220 GSM Egyptian Cotton', '340 GSM Heavy Fleece'],
    machineName: 'DTF & Screen Apparel Line',
    machineSpecs: 'DTF, DTG & Screen Printing',
  },
  '3d-printing': {
    formats: ['STL', 'OBJ', '3MF'],
    materials: ['PLA+', 'PETG', 'ABS', 'Nylon PA-CF'],
    machineName: 'Industrial FDM / SLA Printer',
    machineSpecs: '250x250x250 mm build envelope',
  },
  'cnc-machining': {
    formats: ['STEP', 'STP', 'STL', 'IGES'],
    materials: ['Al 6061-T6', 'Steel 1045', 'Brass'],
    machineName: '3-Axis CNC Machining Center',
    machineSpecs: '±0.05 mm industrial tolerance',
  },
};

/** Seeds default services, materials, machines, and hub coordinates if a workshop has none yet. */
export function ensureManufacturerDefaultCapabilities(
  db: ReturnType<typeof getDb>,
  manufacturerId: string,
  requestedCategories?: unknown[],
  governorate?: string
): void {
  const existingCount = (
    db
      .prepare('SELECT COUNT(*) as c FROM manufacturer_services WHERE manufacturer_id = ?')
      .get(manufacturerId) as { c: number }
  ).c;

  if (existingCount === 0) {
    const validRequested = Array.isArray(requestedCategories)
      ? [
          ...new Set(
            requestedCategories
              .map((c) => {
                const trimmed = String(c).trim();
                return trimmed === 't-shirt' ? 'tshirt-printing' : trimmed;
              })
              .filter((c) => c in DEFAULT_CATEGORY_CONFIG)
          ),
        ]
      : [];
    const categories = validRequested.length > 0 ? validRequested : Object.keys(DEFAULT_CATEGORY_CONFIG);

    const insSvc = db.prepare(
      'INSERT INTO manufacturer_services (id, manufacturer_id, category_slug, supported_formats_json) VALUES (?, ?, ?, ?)'
    );
    const insMat = db.prepare(
      'INSERT INTO manufacturer_materials (id, manufacturer_id, category_slug, material_name, unit_rate_egp) VALUES (?, ?, ?, ?, ?)'
    );
    const insMac = db.prepare(
      'INSERT INTO manufacturer_machines (id, manufacturer_id, machine_name, specs) VALUES (?, ?, ?, ?)'
    );

    const seenMaterials = new Set<string>();
    categories.forEach((cat, idx) => {
      const cfg = DEFAULT_CATEGORY_CONFIG[cat];
      insSvc.run(`${manufacturerId}-svc-${idx}-${crypto.randomUUID().slice(0, 4)}`, manufacturerId, cat, JSON.stringify(cfg.formats));
      insMac.run(`${manufacturerId}-mac-${idx}-${crypto.randomUUID().slice(0, 4)}`, manufacturerId, cfg.machineName, cfg.machineSpecs);
      cfg.materials.forEach((mat, mIdx) => {
        if (seenMaterials.has(mat)) return;
        seenMaterials.add(mat);
        insMat.run(`${manufacturerId}-mat-${idx}-${mIdx}-${crypto.randomUUID().slice(0, 4)}`, manufacturerId, cat, mat, 150);
      });
    });
  }

  if (governorate) {
    const coords = EGYPT_HUB_COORDS[governorate] || EGYPT_HUB_COORDS.Cairo;
    db.prepare(
      'UPDATE manufacturers SET latitude = COALESCE(latitude, ?), longitude = COALESCE(longitude, ?) WHERE id = ?'
    ).run(coords.lat, coords.lng, manufacturerId);
  }
}

/** GET /api/manufacturers — Public approved Egyptian manufacturers directory. */
router.get('/manufacturers', (_req, res: Response) => {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM manufacturers WHERE approval_status = 'approved' ORDER BY rating DESC")
    .all() as unknown as ManufacturerRow[];
  res.json({ manufacturers: rows.map(hydrateManufacturerRow) });
});

/** GET /api/admin/manufacturers/pending — Admin list of workshops awaiting verification. */
router.get(
  '/admin/manufacturers/pending',
  requireAuth,
  requireRole('admin'),
  (_req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM manufacturers WHERE approval_status = 'pending' ORDER BY rowid DESC")
      .all() as unknown as ManufacturerRow[];
    res.json({ manufacturers: rows.map(hydrateManufacturerRow) });
  }
);

/** POST /api/manufacturers/match — 7-Factor Weighted Compatibility Matching Engine. */
router.post('/manufacturers/match', (req, res: Response) => {
  const {
    category = '3d-printing',
    material = '',
    fileFormat = 'STL',
    quantity = 1,
    estimatedUnitPriceEgp = 0,
    userCoords = null,
    userGovernorate = '',
  } = req.body ?? {};

  const resolvedCoords =
    userCoords && typeof userCoords.lat === 'number' && typeof userCoords.lng === 'number'
      ? userCoords
      : EGYPT_HUB_COORDS[String(userGovernorate)] || EGYPT_HUB_COORDS.Cairo;

  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM manufacturers WHERE approval_status = 'approved'")
    .all() as unknown as ManufacturerRow[];

  const hydrated = rows.map(hydrateManufacturerRow);
  const ranked = scoreAndRankManufacturers(hydrated, {
    category: String(category),
    material: String(material),
    fileFormat: String(fileFormat),
    quantity: Math.max(1, Number(quantity) || 1),
    estimatedUnitPriceEgp: Number(estimatedUnitPriceEgp) || 0,
    userCoords: resolvedCoords,
  });

  res.json({ manufacturers: ranked, referenceCoords: resolvedCoords });
});

/** GET /api/manufacturers/:id — Detailed manufacturer profile & customer reviews. */
router.get('/manufacturers/:id', (req, res: Response) => {
  const id = String(req.params.id);
  const db = getDb();
  const row = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(id) as unknown as
    | ManufacturerRow
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Manufacturer not found.' });
    return;
  }

  const reviews = db
    .prepare(`
      SELECT r.id, r.rating, r.comment, r.created_at, p.full_name as customer_name
      FROM reviews r
      JOIN profiles p ON p.id = r.customer_id
      WHERE r.manufacturer_id = ?
      ORDER BY r.created_at DESC
    `)
    .all(id);

  res.json({
    manufacturer: hydrateManufacturerRow(row),
    reviews,
  });
});

function findManufacturerForUser(
  db: ReturnType<typeof getDb>,
  user: NonNullable<AuthenticatedRequest['user']>,
  requestedId?: string
): ManufacturerRow | undefined {
  if (requestedId && requestedId !== 'me') {
    const target = db
      .prepare('SELECT * FROM manufacturers WHERE id = ? LIMIT 1')
      .get(requestedId) as unknown as ManufacturerRow | undefined;
    if (!target) return undefined;
    if (
      user.role === 'admin' ||
      target.owner_profile_id === user.userId ||
      user.manufacturerId === target.id ||
      (user.role === 'manufacturer' && Boolean(target.is_demo))
    ) {
      return target;
    }
    return undefined;
  }

  let mfg = db
    .prepare('SELECT * FROM manufacturers WHERE owner_profile_id = ? LIMIT 1')
    .get(user.userId) as unknown as ManufacturerRow | undefined;

  if (!mfg && user.manufacturerId) {
    mfg = db
      .prepare('SELECT * FROM manufacturers WHERE id = ? LIMIT 1')
      .get(user.manufacturerId) as unknown as ManufacturerRow | undefined;
  }

  if (!mfg && user.role === 'manufacturer') {
    mfg = db
      .prepare("SELECT * FROM manufacturers WHERE is_demo = 1 AND approval_status = 'approved' ORDER BY id ASC LIMIT 1")
      .get() as unknown as ManufacturerRow | undefined;
  }

  return mfg;
}

function saveManufacturerCapabilities(
  db: ReturnType<typeof getDb>,
  mfg: ManufacturerRow,
  body: Record<string, unknown>
): HydratedManufacturerForMatch {
  const rawCategories = Array.isArray(body.categories) ? (body.categories as unknown[]) : [];
  const categories = [...new Set(rawCategories.map((c) => String(c).trim()).filter(Boolean))];
  const effectiveCategories = categories.length > 0 ? categories : ['cnc-machining'];

  const rawFormats = Array.isArray(body.supportedFormats) ? (body.supportedFormats as unknown[]) : [];
  const supportedFormats = [...new Set(rawFormats.map((f) => String(f).trim().toUpperCase()).filter(Boolean))];

  const rawMachines = Array.isArray(body.machines)
    ? (body.machines as Array<{ name?: unknown; specs?: unknown }>)
    : [];

  const rawMaterialsInput = Array.isArray(body.supportedMaterials)
    ? body.supportedMaterials
    : Array.isArray(body.materials)
    ? body.materials
    : [];
  const seenMats = new Set<string>();
  const supportedMaterials: string[] = [];
  for (const m of rawMaterialsInput) {
    const trimmed = String(m ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seenMats.has(key)) {
      seenMats.add(key);
      supportedMaterials.push(trimmed);
    }
  }

  db.prepare('DELETE FROM manufacturer_services WHERE manufacturer_id = ?').run(mfg.id);
  const insSvc = db.prepare(
    'INSERT INTO manufacturer_services (id, manufacturer_id, category_slug, supported_formats_json) VALUES (?, ?, ?, ?)'
  );
  effectiveCategories.forEach((cat, idx) => {
    insSvc.run(`${mfg.id}-svc-${idx}-${crypto.randomUUID().slice(0, 4)}`, mfg.id, cat, JSON.stringify(supportedFormats));
  });

  db.prepare('DELETE FROM manufacturer_machines WHERE manufacturer_id = ?').run(mfg.id);
  const insMac = db.prepare(
    'INSERT INTO manufacturer_machines (id, manufacturer_id, machine_name, specs) VALUES (?, ?, ?, ?)'
  );
  rawMachines.forEach((mc, idx) => {
    const mcName = String(mc?.name ?? '').trim();
    const mcSpecs = String(mc?.specs ?? '').trim();
    if (mcName) {
      insMac.run(`${mfg.id}-mac-${idx}-${crypto.randomUUID().slice(0, 4)}`, mfg.id, mcName, mcSpecs);
    }
  });

  db.prepare('DELETE FROM manufacturer_materials WHERE manufacturer_id = ?').run(mfg.id);
  const insMat = db.prepare(
    'INSERT INTO manufacturer_materials (id, manufacturer_id, category_slug, material_name, unit_rate_egp) VALUES (?, ?, ?, ?, ?)'
  );
  const primaryCat = effectiveCategories[0] || 'cnc-machining';
  supportedMaterials.forEach((mat, idx) => {
    insMat.run(
      `${mfg.id}-mat-${idx}-${crypto.randomUUID().slice(0, 4)}`,
      mfg.id,
      primaryCat,
      mat,
      mfg.indicative_starting_price_egp
    );
  });

  const updated = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(mfg.id) as unknown as ManufacturerRow;
  return hydrateManufacturerRow(updated);
}

/** GET /api/manufacturer/me — Authenticated Manufacturer Portal profile & summary. */
router.get(
  '/manufacturer/me',
  requireAuth,
  requireRole('manufacturer', 'admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const mfg = findManufacturerForUser(db, req.user!);

    if (!mfg) {
      res.status(404).json({ error: 'Manufacturer business profile not linked to this account.' });
      return;
    }

    res.json({ manufacturer: hydrateManufacturerRow(mfg) });
  }
);

/** PATCH /api/manufacturer/profile — Update manufacturer business profile & pricing assumptions. */
router.patch(
  '/manufacturer/profile',
  requireAuth,
  requireRole('manufacturer', 'admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const mfg = findManufacturerForUser(db, req.user!);

    if (!mfg) {
      res.status(404).json({ error: 'Manufacturer profile not found.' });
      return;
    }

    const {
      name,
      nameAr,
      about,
      aboutAr,
      governorate,
      city,
      minOrderQty,
      indicativeStartingPriceEgp,
      leadTimeDays,
      contactPhone,
      contactWhatsapp,
      contactEmail,
    } = req.body ?? {};

    const govName = String(governorate || mfg.governorate);
    const hubCoords = EGYPT_HUB_COORDS[govName];

    db.prepare(`
      UPDATE manufacturers
      SET business_name = ?, business_name_ar = ?, about = ?, about_ar = ?,
          governorate = ?, governorate_ar = ?, city = ?, city_ar = ?,
          latitude = ?, longitude = ?,
          min_order_qty = ?, indicative_starting_price_egp = ?, lead_time_days = ?,
          contact_phone = ?, contact_whatsapp = ?, contact_email = ?
      WHERE id = ?
    `).run(
      String(name || mfg.business_name),
      String(nameAr || mfg.business_name_ar),
      String(about || mfg.about),
      String(aboutAr || mfg.about_ar),
      govName,
      govName,
      String(city || mfg.city),
      String(city || mfg.city_ar),
      hubCoords?.lat ?? mfg.latitude,
      hubCoords?.lng ?? mfg.longitude,
      Math.max(1, Number(minOrderQty ?? mfg.min_order_qty)),
      Math.max(10, Number(indicativeStartingPriceEgp ?? mfg.indicative_starting_price_egp)),
      Math.max(1, Number(leadTimeDays ?? mfg.lead_time_days)),
      String(contactPhone || mfg.contact_phone || ''),
      String(contactWhatsapp || mfg.contact_whatsapp || ''),
      String(contactEmail || mfg.contact_email || ''),
      mfg.id
    );

    const updated = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(mfg.id) as unknown as ManufacturerRow;
    res.json({ manufacturer: hydrateManufacturerRow(updated) });
  }
);

/** PUT /api/manufacturer/capabilities — Manage supported categories, formats, machines & materials. */
router.put(
  '/manufacturer/capabilities',
  requireAuth,
  requireRole('manufacturer', 'admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const mfg = findManufacturerForUser(db, req.user!);
    if (!mfg) {
      res.status(404).json({ error: 'Manufacturer profile not found.' });
      return;
    }
    const manufacturer = saveManufacturerCapabilities(db, mfg, (req.body ?? {}) as Record<string, unknown>);
    res.json({ manufacturer });
  }
);

/** PATCH /api/manufacturers/:id/capabilities (supports `:id = me` or explicit manufacturer ID). */
router.patch(
  '/manufacturers/:id/capabilities',
  requireAuth,
  requireRole('manufacturer', 'admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const requestedId = String(req.params.id || '');
    const mfg = findManufacturerForUser(db, req.user!, requestedId);
    if (!mfg) {
      res.status(404).json({ error: 'Manufacturer profile not found or unauthorized.' });
      return;
    }
    const manufacturer = saveManufacturerCapabilities(db, mfg, (req.body ?? {}) as Record<string, unknown>);
    res.json({ manufacturer });
  }
);

/** PATCH /api/manufacturers/:id/status — Admin-only manufacturer approval status update. */
router.patch(
  '/manufacturers/:id/status',
  requireAuth,
  requireRole('admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const id = String(req.params.id || '');
    const mfg = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(id) as unknown as ManufacturerRow | undefined;
    if (!mfg) {
      res.status(404).json({ error: 'Manufacturer not found.' });
      return;
    }

    const rawStatus = String(req.body?.approvalStatus ?? req.body?.status ?? '').toLowerCase().trim();
    const normalizedStatus = rawStatus === 'suspended' ? 'rejected' : rawStatus;
    if (!['pending', 'approved', 'rejected'].includes(normalizedStatus)) {
      res.status(400).json({ error: 'Invalid status. Expected pending, approved, or rejected.' });
      return;
    }

    db.prepare('UPDATE manufacturers SET approval_status = ? WHERE id = ?').run(normalizedStatus, mfg.id);
    if (normalizedStatus === 'approved') {
      if (mfg.badge_title === 'Pending Verification') {
        db.prepare(
          "UPDATE manufacturers SET badge_title = 'Verified Workshop', badge_title_ar = 'ورشة معتمدة' WHERE id = ?"
        ).run(mfg.id);
      }
      ensureManufacturerDefaultCapabilities(db, mfg.id, undefined, mfg.governorate);
    }
    const updated = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(mfg.id) as unknown as ManufacturerRow;
    res.json({ manufacturer: hydrateManufacturerRow(updated) });
  }
);

export default router;
