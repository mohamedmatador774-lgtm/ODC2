import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Response } from 'express';
import multer from 'multer';
import { getDb } from '../db/database.js';
import { requireAuth, type AuthenticatedRequest } from '../utils/auth.js';
import {
  parse3mfBuffer,
  parseArtworkBuffer,
  parseObjBuffer,
  parseStepBuffer,
  parseStlBuffer,
  type ParsedImageMetrics,
  type ParsedMeshMetrics,
  type ParsedStepMetrics,
} from '../services/meshParser.js';
import { calculateCostEstimateEgp } from '../services/costEngine.js';
import { analyzeUploadedDesign } from '../services/aiService.js';

const router = Router();

const MAX_MB = Number(process.env.UPLOAD_MAX_MB) || 60;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MB * 1024 * 1024,
    fieldSize: 15 * 1024 * 1024,
  },
});

const CATEGORY_ALLOWED_EXT: Record<string, string[]> = {
  '3d-printing': ['.stl', '.obj', '.3mf', '.step', '.stp', '.ste'],
  'cnc-machining': ['.ste', '.step', '.stp', '.stl'],
  'tshirt-printing': ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.pdf'],
};

function sanitizeFilename(name: string): string {
  const base = path.basename(name);
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'design_file';
}

/** POST /api/projects/upload — Secure multipart CAD/artwork upload, inspection, and EGP estimation. */
router.post(
  '/upload',
  requireAuth,
  upload.single('file'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No design file provided.' });
        return;
      }

      const category = String(req.body.category || '') as '3d-printing' | 'cnc-machining' | 'tshirt-printing';
      if (!CATEGORY_ALLOWED_EXT[category]) {
        res.status(400).json({ error: 'Invalid manufacturing category selected.' });
        return;
      }

      const originalName = file.originalname || 'design';
      const ext = path.extname(originalName).toLowerCase();
      if (!CATEGORY_ALLOWED_EXT[category].includes(ext)) {
        res.status(400).json({
          error: `Unsupported file extension ${ext || '(none)'} for ${category}. Allowed: ${CATEGORY_ALLOWED_EXT[category].join(', ')}`,
        });
        return;
      }

      const title = String(req.body.title || '').trim() || originalName.replace(ext, '');
      const description = String(req.body.description || '').trim();
      const quantity = Math.max(1, Math.min(10000, parseInt(String(req.body.quantity || '1'), 10) || 1));
      const material = String(req.body.material || 'PLA+ High Speed').trim();
      const color = String(req.body.color || '').trim();
      const instructions = String(req.body.instructions || '').trim();
      const categorySpecsRaw = String(req.body.categorySpecs || '{}');

      let categorySpecs: Record<string, unknown> = {};
      try {
        categorySpecs = JSON.parse(categorySpecsRaw);
      } catch {
        categorySpecs = {};
      }

      // Inspect actual file bytes (never trust extension alone)
      let meshMetrics: ParsedMeshMetrics | undefined;
      let stepMetrics: ParsedStepMetrics | undefined;
      let imageMetrics: ParsedImageMetrics | undefined;
      let detectedFormat = ext.replace('.', '').toUpperCase();

      if (ext === '.stl') {
        meshMetrics = parseStlBuffer(file.buffer);
        detectedFormat = 'STL';
      } else if (ext === '.obj') {
        meshMetrics = parseObjBuffer(file.buffer);
        detectedFormat = 'OBJ';
      } else if (ext === '.3mf') {
        stepMetrics = parse3mfBuffer(file.buffer);
        detectedFormat = '3MF';
      } else if (ext === '.step' || ext === '.stp' || ext === '.ste') {
        const fmt = ext === '.ste' ? 'STE' : ext === '.stp' ? 'STP' : 'STEP';
        stepMetrics = parseStepBuffer(file.buffer, fmt);
        detectedFormat = fmt;
      } else if (ext === '.png') {
        imageMetrics = parseArtworkBuffer(file.buffer, 'PNG');
        detectedFormat = 'PNG';
      } else if (ext === '.jpg' || ext === '.jpeg') {
        imageMetrics = parseArtworkBuffer(file.buffer, 'JPG');
        detectedFormat = 'JPG';
      } else if (ext === '.webp') {
        imageMetrics = parseArtworkBuffer(file.buffer, 'WEBP');
        detectedFormat = 'WEBP';
      } else if (ext === '.svg') {
        imageMetrics = parseArtworkBuffer(file.buffer, 'SVG');
        detectedFormat = 'SVG';
      } else if (ext === '.pdf') {
        imageMetrics = parseArtworkBuffer(file.buffer, 'PDF');
        detectedFormat = 'PDF';
      }

      const projectId = `PRJ-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      const sanitizedName = sanitizeFilename(originalName);
      const uploadDir = path.resolve(process.cwd(), 'server', 'uploads', projectId);
      fs.mkdirSync(uploadDir, { recursive: true });
      const storagePath = path.join(uploadDir, sanitizedName);
      fs.writeFileSync(storagePath, file.buffer);

      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

      const analysis = await analyzeUploadedDesign({
        category,
        fileName: sanitizedName,
        material,
        quantity,
        meshMetrics,
        stepMetrics,
        imageMetrics,
        apparelMeta:
          categorySpecs && typeof categorySpecs.apparelMeta === 'object' && categorySpecs.apparelMeta !== null
            ? (categorySpecs.apparelMeta as Record<string, unknown>)
            : undefined,
        imageBuffer:
          ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp'
            ? file.buffer
            : undefined,
        imageMimeType: file.mimetype,
      });

      const sizeFactor = Number(categorySpecs.sizeFactor) || 1;
      const sizeSurchargeEgp =
        typeof categorySpecs.sizeSurchargeEgp === 'number'
          ? categorySpecs.sizeSurchargeEgp
          : undefined;
      const costEstimate = calculateCostEstimateEgp({
        category,
        material,
        quantity,
        volumeCm3: analysis.geometry.volumeCm3 || undefined,
        triangleCount: analysis.geometry.triangleCount || undefined,
        numberOfColors: Number(categorySpecs.numberOfColors) || 3,
        printSize: String(categorySpecs.printSize || ''),
        sizeFactor,
        sizeSurchargeEgp,
      });

      const db = getDb();
      const nowIso = new Date().toISOString().replace('T', ' ').substring(0, 16);

      db.prepare(`
        INSERT INTO projects (id, customer_id, title, description, category, quantity, preferred_material, color, instructions, category_specs_json, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'analyzed', ?, ?)
      `).run(
        projectId,
        req.user!.userId,
        title,
        description,
        category,
        quantity,
        material,
        color || null,
        instructions || null,
        JSON.stringify(categorySpecs),
        nowIso,
        nowIso
      );

      db.prepare(`
        INSERT INTO uploaded_files (id, project_id, uploader_id, original_filename, sanitized_filename, storage_path, mime_type, detected_format, size_bytes, sha256_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `FILE-${crypto.randomUUID().slice(0, 8)}`,
        projectId,
        req.user!.userId,
        originalName,
        sanitizedName,
        storagePath,
        file.mimetype || 'application/octet-stream',
        detectedFormat,
        file.size,
        sha256
      );

      db.prepare(`
        INSERT INTO ai_analysis (
          id, project_id, engine_mode, manufacturability_score, geometry_metrics_json, issues_json,
          recommended_method, recommended_method_ar, alternative_method, alternative_method_ar,
          recommendation_explanation, recommendation_explanation_ar, limitations_disclaimer, limitations_disclaimer_ar, tshirt_specs_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `ANA-${crypto.randomUUID().slice(0, 8)}`,
        projectId,
        analysis.engineMode,
        analysis.manufacturabilityScore,
        JSON.stringify(analysis.geometry),
        JSON.stringify(analysis.issues),
        analysis.recommendedMethod,
        analysis.recommendedMethodAr,
        analysis.alternativeMethod,
        analysis.alternativeMethodAr,
        analysis.recommendationExplanation,
        analysis.recommendationExplanationAr,
        analysis.limitationsDisclaimer,
        analysis.limitationsDisclaimerAr,
        analysis.tshirtSpecs ? JSON.stringify(analysis.tshirtSpecs) : null
      );

      db.prepare(`
        INSERT INTO cost_estimates (
          id, project_id, material_cost_egp, machine_time_cost_egp, setup_cost_egp,
          finishing_cost_egp, volume_discount_egp, unit_price_egp, total_price_egp, estimated_lead_days, assumptions_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `EST-${crypto.randomUUID().slice(0, 8)}`,
        projectId,
        costEstimate.materialCostEgp,
        costEstimate.machineTimeCostEgp,
        costEstimate.setupCostEgp,
        costEstimate.finishingCostEgp,
        costEstimate.volumeDiscountEgp,
        costEstimate.unitPriceEgp,
        costEstimate.totalPriceEgp,
        costEstimate.estimatedLeadDays,
        JSON.stringify(costEstimate.assumptions)
      );

      res.status(201).json({
        project: {
          id: projectId,
          name: title,
          description,
          category,
          fileName: sanitizedName,
          fileSize: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
          uploadedAt: nowIso,
          quantity,
          material,
          color: color || undefined,
          status: 'analyzed',
          hasRealFile: true,
          customApparel: categorySpecs.customApparel || undefined,
          previewThumbnail:
            typeof categorySpecs.previewThumbnail === 'string'
              ? categorySpecs.previewThumbnail
              : undefined,
          engineMode: analysis.engineMode,
          analysis: {
            projectId,
            category,
            fileName: sanitizedName,
            fileSizeBytes: file.size,
            uploadedAt: nowIso,
            ...analysis,
          },
          costEstimate,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'File validation or analysis failed.';
      res.status(400).json({ error: msg });
    }
  }
);

/** PATCH /api/projects/:id/estimate — Live parameter update & EGP cost recalculation. */
router.patch('/:id/estimate', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  const db = getDb();

  const proj = db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as
    | { id: string; customer_id: string; category: '3d-printing' | 'cnc-machining' | 'tshirt-printing'; preferred_material: string; quantity: number; category_specs_json?: string | null }
    | undefined;

  if (!proj) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (proj.customer_id !== req.user!.userId && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to update this project.' });
    return;
  }

  const newMaterial = String(req.body.material || proj.preferred_material);
  const newQuantity = Math.max(1, Math.min(10000, Number(req.body.quantity || proj.quantity)));

  const analysisRow = db
    .prepare('SELECT geometry_metrics_json FROM ai_analysis WHERE project_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(id) as { geometry_metrics_json: string } | undefined;

  let volumeCm3 = 50;
  let triangleCount = 50000;
  if (analysisRow) {
    try {
      const geo = JSON.parse(analysisRow.geometry_metrics_json);
      volumeCm3 = geo.volumeCm3 || 50;
      triangleCount = geo.triangleCount || 50000;
    } catch {
      // ignore
    }
  }

  let savedSizeFactor = 1;
  let savedSizeSurchargeEgp: number | undefined;
  if (proj.category_specs_json) {
    try {
      const specs = JSON.parse(proj.category_specs_json);
      savedSizeFactor = Number(specs.sizeFactor || specs.customApparel?.sizeFactor) || 1;
      const rawSur = specs.sizeSurchargeEgp ?? specs.customApparel?.sizeSurchargeEgp;
      if (typeof rawSur === 'number' && Number.isFinite(rawSur)) {
        savedSizeSurchargeEgp = rawSur;
      }
    } catch {
      // ignore
    }
  }
  const reqSizeFactor = Number(req.body.sizeFactor) || savedSizeFactor;

  const newEstimate = calculateCostEstimateEgp({
    category: proj.category,
    material: newMaterial,
    quantity: newQuantity,
    volumeCm3,
    triangleCount,
    sizeFactor: reqSizeFactor,
    sizeSurchargeEgp: savedSizeSurchargeEgp,
  });

  db.prepare('UPDATE projects SET preferred_material = ?, quantity = ?, updated_at = datetime(\'now\') WHERE id = ?')
    .run(newMaterial, newQuantity, id);

  db.prepare(`
    UPDATE cost_estimates
    SET material_cost_egp = ?, machine_time_cost_egp = ?, setup_cost_egp = ?,
        finishing_cost_egp = ?, volume_discount_egp = ?, unit_price_egp = ?, total_price_egp = ?, estimated_lead_days = ?
    WHERE project_id = ?
  `).run(
    newEstimate.materialCostEgp,
    newEstimate.machineTimeCostEgp,
    newEstimate.setupCostEgp,
    newEstimate.finishingCostEgp,
    newEstimate.volumeDiscountEgp,
    newEstimate.unitPriceEgp,
    newEstimate.totalPriceEgp,
    newEstimate.estimatedLeadDays,
    id
  );

  res.json({
    material: newMaterial,
    quantity: newQuantity,
    costEstimate: newEstimate,
  });
});

/** GET /api/projects/:id/file — Authorized download/preview stream for private CAD & artwork files. */
router.get('/:id/file', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = String(req.params.id);
  const db = getDb();

  const fileRow = db
    .prepare(`
      SELECT uf.*, p.customer_id
      FROM uploaded_files uf
      JOIN projects p ON p.id = uf.project_id
      WHERE uf.project_id = ?
      LIMIT 1
    `)
    .get(id) as
    | { storage_path: string; sanitized_filename: string; mime_type: string; customer_id: string }
    | undefined;

  if (!fileRow) {
    res.status(404).json({ error: 'File record not found.' });
    return;
  }

  const user = req.user!;
  let authorized = user.role === 'admin' || fileRow.customer_id === user.userId;

  if (!authorized && user.role === 'manufacturer' && user.manufacturerId) {
    const hasQuo = db
      .prepare('SELECT id FROM quotations WHERE project_id = ? AND manufacturer_id = ? LIMIT 1')
      .get(id, user.manufacturerId);
    authorized = Boolean(hasQuo);
  }

  if (!authorized) {
    res.status(403).json({ error: 'Access denied to private engineering file.' });
    return;
  }

  if (fileRow.storage_path.startsWith('demo://') || !fs.existsSync(fileRow.storage_path)) {
    res.status(404).json({ error: 'Demo record uses procedural 3D preview (no binary file on disk).' });
    return;
  }

  res.setHeader('Content-Disposition', `inline; filename="${fileRow.sanitized_filename}"`);
  res.setHeader('Content-Type', fileRow.mime_type || 'application/octet-stream');
  fs.createReadStream(fileRow.storage_path).pipe(res);
});

export default router;
