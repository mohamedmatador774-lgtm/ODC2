import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../utils/auth.js';

const router = Router();

/** POST /api/quotations — Customer dispatches quotation request(s) to one or more manufacturers. */
router.post('/', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { projectId, manufacturerIds = [], customerNotes = '' } = req.body ?? {};
  if (!projectId || !Array.isArray(manufacturerIds) || manufacturerIds.length === 0) {
    res.status(400).json({ error: 'projectId and at least one manufacturerId are required.' });
    return;
  }

  const db = getDb();
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(String(projectId)) as
    | { id: string; customer_id: string; title: string; preferred_material: string; quantity: number }
    | undefined;

  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  if (project.customer_id !== req.user!.userId && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You can only request quotations for your own projects.' });
    return;
  }

  const createdQuotes: Array<Record<string, unknown>> = [];
  const insQuote = db.prepare(`
    INSERT INTO quotations (
      id, quote_code, project_id, customer_id, manufacturer_id, requested_quantity,
      customer_notes, unit_price_egp, total_price_egp, duration_days, material, finishing,
      valid_until, manufacturer_notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 'Pending Workshop Review', ?, ?, 'requested')
  `);

  for (const mfgId of manufacturerIds) {
    const mfg = db
      .prepare('SELECT id, business_name, city, lead_time_days FROM manufacturers WHERE id = ?')
      .get(String(mfgId)) as
      | { id: string; business_name: string; city: string; lead_time_days: number }
      | undefined;

    if (!mfg) continue;

    const quoteId = `QUO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    insQuote.run(
      quoteId,
      quoteId,
      project.id,
      req.user!.userId,
      mfg.id,
      project.quantity,
      String(customerNotes || ''),
      mfg.lead_time_days,
      project.preferred_material || 'Standard',
      '2026-12-30',
      'RFQ received. Workshop engineer reviewing uploaded design.'
    );

    createdQuotes.push({
      id: quoteId,
      projectId: project.id,
      projectName: project.title,
      manufacturerId: mfg.id,
      manufacturerName: mfg.business_name,
      manufacturerCity: mfg.city,
      unitPriceEgp: 0,
      totalPriceEgp: 0,
      durationDays: mfg.lead_time_days,
      material: project.preferred_material || 'Standard',
      finishing: 'Pending Workshop Review',
      validUntil: '2026-12-30',
      manufacturerNotes: String(customerNotes || 'Awaiting manufacturer quotation.'),
      status: 'requested',
      submittedDate: new Date().toISOString().split('T')[0],
    });
  }

  db.prepare("UPDATE projects SET status = 'quoted', updated_at = datetime('now') WHERE id = ?").run(project.id);

  res.status(201).json({ quotations: createdQuotes });
});

/** POST /api/quotations/:id/respond — Manufacturer accepts/rejects RFQ or submits binding quote. */
router.post(
  '/:id/respond',
  requireAuth,
  requireRole('manufacturer', 'admin'),
  (req: AuthenticatedRequest, res: Response) => {
    const quoteId = String(req.params.id);
    const {
      action = 'submit',
      unitPriceEgp,
      durationDays,
      material,
      finishing = 'Standard Industrial QC',
      additionalFeesEgp = 0,
      validUntil = '2026-12-30',
      manufacturerNotes = '',
    } = req.body ?? {};

    const db = getDb();
    const quo = db.prepare('SELECT * FROM quotations WHERE id = ?').get(quoteId) as
      | { id: string; manufacturer_id: string; requested_quantity: number; project_id: string; customer_id: string }
      | undefined;

    if (!quo) {
      res.status(404).json({ error: 'Quotation request not found.' });
      return;
    }
    if (req.user!.role === 'manufacturer' && quo.manufacturer_id !== req.user!.manufacturerId) {
      res.status(403).json({ error: 'This quotation request belongs to another manufacturer.' });
      return;
    }

    if (action === 'reject') {
      db.prepare("UPDATE quotations SET status = 'rejected', manufacturer_notes = ?, updated_at = datetime('now') WHERE id = ?")
        .run(String(manufacturerNotes || 'Declined due to current machine capacity.'), quoteId);
      res.json({ status: 'rejected', id: quoteId });
      return;
    }

    const unit = Number(unitPriceEgp);
    if (!Number.isFinite(unit) || unit <= 0) {
      res.status(400).json({ error: 'Valid unitPriceEgp > 0 is required to submit a quotation.' });
      return;
    }

    const fees = Math.max(0, Number(additionalFeesEgp) || 0);
    const total = Math.round(unit * quo.requested_quantity + fees);
    const leadDays = Math.max(1, Number(durationDays) || 3);

    db.prepare(`
      UPDATE quotations
      SET unit_price_egp = ?, total_price_egp = ?, duration_days = ?, material = ?,
          finishing = ?, additional_fees_egp = ?, valid_until = ?, manufacturer_notes = ?,
          status = 'pending', updated_at = datetime('now')
      WHERE id = ?
    `).run(
      unit,
      total,
      leadDays,
      String(material || 'Standard'),
      String(finishing),
      fees,
      String(validUntil),
      String(manufacturerNotes),
      quoteId
    );

    const row = db.prepare(`
      SELECT q.*, p.title as project_name, m.business_name as manufacturer_name, m.city as manufacturer_city
      FROM quotations q
      JOIN projects p ON p.id = q.project_id
      JOIN manufacturers m ON m.id = q.manufacturer_id
      WHERE q.id = ?
    `).get(quoteId) as Record<string, unknown>;

    res.json({
      quotation: {
        id: row.id,
        projectId: row.project_id,
        projectName: row.project_name,
        manufacturerId: row.manufacturer_id,
        manufacturerName: row.manufacturer_name,
        manufacturerCity: row.manufacturer_city,
        unitPriceEgp: row.unit_price_egp,
        totalPriceEgp: row.total_price_egp,
        durationDays: row.duration_days,
        material: row.material,
        finishing: row.finishing,
        validUntil: row.valid_until,
        manufacturerNotes: row.manufacturer_notes,
        status: row.status,
        submittedDate: row.updated_at,
      },
    });
  }
);

export default router;
