import { Router, type Response } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, type AuthenticatedRequest } from '../utils/auth.js';
import { chatWithDesignAssistant, type ChatTurn } from '../services/aiService.js';
import { MASNA3AK_KNOWLEDGE_BASE } from '../services/masna3akKnowledge.js';

const router = Router();

/** GET /api/ai/knowledge — Expose structured Knowledge Base for Botpress / Agent audit. */
router.get('/knowledge', (_req, res: Response) => {
  res.json({ knowledgeBase: MASNA3AK_KNOWLEDGE_BASE });
});

/** POST /api/ai/chat — Contextual AI Manufacturing Agent with memory, tools & guardrails. */
router.post('/chat', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { projectId, message, language = 'en', history = [] } = req.body ?? {};
  if (!projectId || !message || typeof message !== 'string') {
    res.status(400).json({ error: 'projectId and message are required.' });
    return;
  }

  const db = getDb();
  const project = db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .get(String(projectId)) as
    | { id: string; customer_id: string; title: string; category: string; preferred_material: string; quantity: number }
    | undefined;

  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  const user = req.user!;
  if (project.customer_id !== user.userId && user.role !== 'admin' && user.role !== 'manufacturer') {
    res.status(403).json({ error: 'Access denied for this project assistant.' });
    return;
  }

  const fileRow = db
    .prepare('SELECT original_filename FROM uploaded_files WHERE project_id = ? LIMIT 1')
    .get(project.id) as { original_filename: string } | undefined;

  const analysisRow = db
    .prepare('SELECT geometry_metrics_json, issues_json, manufacturability_score, recommended_method FROM ai_analysis WHERE project_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(project.id) as
    | { geometry_metrics_json: string; issues_json: string; manufacturability_score: number; recommended_method: string }
    | undefined;

  const estimateRow = db
    .prepare('SELECT * FROM cost_estimates WHERE project_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(project.id) as Record<string, number> | undefined;

  const safeHistory: ChatTurn[] = Array.isArray(history)
    ? history
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
        .slice(-8)
    : [];

  const reply = await chatWithDesignAssistant({
    message: message.trim(),
    language: language === 'ar' ? 'ar' : 'en',
    history: safeHistory,
    project: {
      id: project.id,
      title: project.title,
      category: project.category,
      material: project.preferred_material || 'Standard',
      quantity: project.quantity,
      fileName: fileRow?.original_filename || 'design.stl',
      analysis: analysisRow
        ? {
            geometry: JSON.parse(analysisRow.geometry_metrics_json),
            issues: JSON.parse(analysisRow.issues_json),
            manufacturabilityScore: analysisRow.manufacturability_score,
            recommendedMethod: analysisRow.recommended_method,
          }
        : {},
      costEstimate: estimateRow
        ? {
            materialCostEgp: estimateRow.material_cost_egp,
            machineTimeCostEgp: estimateRow.machine_time_cost_egp,
            setupCostEgp: estimateRow.setup_cost_egp,
            finishingCostEgp: estimateRow.finishing_cost_egp,
            volumeDiscountEgp: estimateRow.volume_discount_egp,
            unitPriceEgp: estimateRow.unit_price_egp,
            totalPriceEgp: estimateRow.total_price_egp,
            estimatedLeadDays: estimateRow.estimated_lead_days,
            currency: 'EGP',
            assumptions: {},
          }
        : {
            materialCostEgp: 0,
            machineTimeCostEgp: 0,
            setupCostEgp: 0,
            finishingCostEgp: 0,
            volumeDiscountEgp: 0,
            unitPriceEgp: 0,
            totalPriceEgp: 0,
            estimatedLeadDays: 3,
            currency: 'EGP',
            assumptions: {},
          },
    },
  });

  res.json(reply);
});

export default router;
