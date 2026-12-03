import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { getDb } from '../db/database.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
  type AuthenticatedRequest,
  type UserRole,
} from '../utils/auth.js';
import { ensureManufacturerDefaultCapabilities } from './manufacturers.js';
import { EGYPT_HUB_COORDS } from '../services/matchingEngine.js';

const router = Router();

interface ProfileRow {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  company_name: string | null;
  governorate: string | null;
  city: string | null;
  preferred_language: string;
  is_demo: number;
}

function formatUserResponse(row: ProfileRow, manufacturerId?: string | null) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    phone: row.phone,
    companyName: row.company_name,
    governorate: row.governorate,
    city: row.city,
    preferredLanguage: row.preferred_language,
    isDemo: Boolean(row.is_demo),
    manufacturerId: manufacturerId ?? null,
  };
}

/** POST /api/auth/signup — Register a Customer or Manufacturer account. */
router.post('/signup', (req, res: Response) => {
  const {
    email,
    password,
    fullName,
    role = 'customer',
    phone = '',
    companyName = '',
    governorate = 'Cairo',
    city = 'Maadi',
    categories = [],
  } = req.body ?? {};

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!password || typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (role !== 'customer' && role !== 'manufacturer') {
    res.status(400).json({ error: 'Public registration is allowed for customer or manufacturer roles only.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const db = getDb();

  const existing = db.prepare('SELECT id FROM profiles WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const passwordHash = hashPassword(password);

  db.prepare(`
    INSERT INTO profiles (id, email, password_hash, full_name, role, phone, company_name, governorate, city, is_demo)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
  `).run(userId, normalizedEmail, passwordHash, fullName.trim(), role, phone, companyName, governorate, city);

  let manufacturerId: string | null = null;
  if (role === 'manufacturer') {
    manufacturerId = `mfg-${crypto.randomUUID().slice(0, 8)}`;
    const bizName = companyName.trim() || `${fullName.trim()} Workshop`;
    const coords = EGYPT_HUB_COORDS[String(governorate)] || EGYPT_HUB_COORDS.Cairo;
    db.prepare(`
      INSERT INTO manufacturers (
        id, owner_profile_id, business_name, business_name_ar, badge_title, badge_title_ar,
        about, about_ar, governorate, governorate_ar, city, city_ar,
        latitude, longitude, approval_status, is_demo, contact_email, contact_phone, logo_emoji
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, '🏭')
    `).run(
      manufacturerId,
      userId,
      bizName,
      bizName,
      'Pending Verification',
      'بانتظار اعتماد المنصة',
      'Newly registered Egyptian manufacturing partner on Masna3ak.',
      'شريك تصنيع مصري مسجل حديثاً على منصة مصنعك.',
      governorate,
      governorate,
      city,
      city,
      coords.lat,
      coords.lng,
      normalizedEmail,
      phone || '+20 10 0000 0000'
    );
    ensureManufacturerDefaultCapabilities(
      db,
      manufacturerId,
      Array.isArray(categories) ? categories : undefined,
      String(governorate)
    );
  }

  const token = signToken({
    userId,
    email: normalizedEmail,
    fullName: fullName.trim(),
    role,
    manufacturerId,
  });

  const createdRow = db.prepare('SELECT * FROM profiles WHERE id = ?').get(userId) as unknown as ProfileRow;
  res.status(201).json({
    token,
    user: formatUserResponse(createdRow, manufacturerId),
  });
});

/** POST /api/auth/login — Authenticate with email & password. */
router.post('/login', (req, res: Response) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const db = getDb();
  const row = db.prepare('SELECT * FROM profiles WHERE email = ?').get(normalizedEmail) as unknown as ProfileRow | undefined;

  if (!row || !verifyPassword(String(password), row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  let manufacturerId: string | null = null;
  if (row.role === 'manufacturer') {
    const mfg = db
      .prepare('SELECT id FROM manufacturers WHERE owner_profile_id = ? LIMIT 1')
      .get(row.id) as { id: string } | undefined;
    manufacturerId = mfg?.id ?? null;
  }

  const token = signToken({
    userId: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    manufacturerId,
  });

  res.json({
    token,
    user: formatUserResponse(row, manufacturerId),
  });
});

/** GET /api/auth/me — Return current authenticated user profile. */
router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(req.user!.userId) as unknown as ProfileRow | undefined;
  if (!row) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }
  res.json({ user: formatUserResponse(row, req.user?.manufacturerId) });
});

/** POST /api/auth/forgot-password — Simulated password reset confirmation for MVP. */
router.post('/forgot-password', (req, res: Response) => {
  const { email } = req.body ?? {};
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }

  res.json({
    message:
      'If an account exists for that email, password reset instructions have been queued (Hackathon demo mode: email delivery is simulated).',
    isSimulated: true,
  });
});

export default router;
