import type { ParsedImageMetrics, ParsedMeshMetrics, ParsedStepMetrics } from './meshParser.js';
import type { CostEstimateOutput } from './costEngine.js';
import { buildAgentSystemPrompt, MASNA3AK_KNOWLEDGE_BASE } from './masna3akKnowledge.js';

export interface DfmIssueItem {
  id: string;
  name: string;
  titleAr: string;
  severity: 'critical' | 'warning' | 'info';
  location?: string;
  description: string;
  descriptionAr: string;
  whyItMatters: string;
  whyItMattersAr: string;
  suggestedCorrection: string;
  suggestedCorrectionAr: string;
  hotspotCoordinates?: [number, number, number];
}

export interface FullAnalysisOutput {
  engineMode: 'gemini-ai' | 'deterministic-fallback';
  manufacturabilityScore: number;
  geometry: {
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
  };
  issues: DfmIssueItem[];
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

export interface CopilotSuggestedAction {
  type?: 'update_estimate' | 'demo_quote';
  labelEn: string;
  labelAr: string;
  material?: string;
  quantity?: number;
  manufacturerName?: string;
  summaryText?: string;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface CopilotReply {
  engineMode: 'gemini-ai' | 'deterministic-fallback';
  branch: 'ask' | 'answer' | 'act' | 'hand-off' | 'guardrail';
  reply: string;
  suggestedAction?: CopilotSuggestedAction | null;
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key.length <= 10) return null;
  if (/^(your_|paste_|enter_|replace_|todo)/i.test(key)) return null;
  return key;
}

export function getGeminiKeyDiagnostics(): {
  configured: boolean;
  keyFormat: 'ai-studio' | 'vertex-express' | 'custom' | 'none';
} {
  const key = getGeminiApiKey();
  if (!key) return { configured: false, keyFormat: 'none' };
  if (key.startsWith('AIza')) return { configured: true, keyFormat: 'ai-studio' };
  if (key.toUpperCase().startsWith('AQ.') || key.includes('.')) {
    return { configured: true, keyFormat: 'vertex-express' };
  }
  return { configured: true, keyFormat: 'custom' };
}

async function callGeminiJson(
  prompt: string,
  inlineImage?: { mimeType: string; base64Data: string }
): Promise<Record<string, unknown> | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const isAiStudioKey = apiKey.startsWith('AIza');
  const targets = isAiStudioKey
    ? [
        {
          name: 'ai-studio',
          url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          useVertexSchema: false,
        },
      ]
    : [
        {
          name: 'vertex-express',
          url: `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          useVertexSchema: true,
        },
        {
          name: 'ai-studio',
          url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
          useVertexSchema: false,
        },
      ];

  let lastStatus = 0;
  let lastErrorMsg = '';

  for (const target of targets) {
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (inlineImage) {
      parts.push(
        target.useVertexSchema
          ? {
              inlineData: {
                mimeType: inlineImage.mimeType,
                data: inlineImage.base64Data,
              },
            }
          : {
              inline_data: {
                mime_type: inlineImage.mimeType,
                data: inlineImage.base64Data,
              },
            }
      );
    }

    const requestBody = JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: 'application/json',
      },
    });

    try {
      const res = await fetch(target.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: requestBody,
      });

      if (!res.ok) {
        lastStatus = res.status;
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: { message?: string; status?: string };
        };
        lastErrorMsg = `${target.name}: ${errPayload.error?.message || errPayload.error?.status || `HTTP ${res.status}`}`;
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;
      return JSON.parse(rawText) as Record<string, unknown>;
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : 'Network error';
    }
  }

  console.warn(
    `[Masna3k AI] Gemini live request did not succeed (status=${lastStatus || 'network'}, keyFormat=${
      isAiStudioKey ? 'AIza*' : 'Vertex/Non-AIza'
    }, detail="${lastErrorMsg.slice(0, 120)}"). Falling back cleanly to deterministic inspection.`
  );
  return null;
}

/** Build deterministic engineering DFM analysis from real parsed metrics, then enrich with Gemini if configured. */
export async function analyzeUploadedDesign(params: {
  category: '3d-printing' | 'cnc-machining' | 'tshirt-printing';
  fileName: string;
  material: string;
  quantity: number;
  meshMetrics?: ParsedMeshMetrics;
  stepMetrics?: ParsedStepMetrics;
  imageMetrics?: ParsedImageMetrics;
  apparelMeta?: Record<string, unknown>;
  imageBuffer?: Buffer;
  imageMimeType?: string;
}): Promise<FullAnalysisOutput> {
  const issues: DfmIssueItem[] = [];
  let score = 95;

  // 1. 3D Printing or STL-based CNC geometry checks
  if (params.meshMetrics) {
    const m = params.meshMetrics;
    if (!m.isWatertight) {
      score -= 22;
      issues.push({
        id: 'MESH-NON-MANIFOLD',
        name: `Mesh Integrity Issue (${m.nonManifoldEdges} non-manifold / open edges)`,
        titleAr: `خلل في سلامة الشبكة الهندسية (${m.nonManifoldEdges} حافة غير مغلقة)`,
        severity: 'critical',
        location: 'Mesh Shell Boundary',
        description: `Detected ${m.nonManifoldEdges} non-manifold or boundary edges and ${m.degenerateFaces} degenerate triangles. Slicers or CAM software may fail to generate watertight toolpaths.`,
        descriptionAr: `تم رصد ${m.nonManifoldEdges} حافة غير مغلقة و${m.degenerateFaces} مثلث تالف في الشبكة، مما قد يمنع برنامج الطباعة أو التفريز من توليد المسار الصحيح.`,
        whyItMatters: 'Non-watertight shells create missing layers, inverted normals, or invalid CNC tool boundaries.',
        whyItMattersAr: 'الشبكة المفتوحة تسبب فجوات في الطباعة أو أخطاء في مسار التفريز.',
        suggestedCorrection: 'Run Mesh Repair / Make Manifold in Blender, MeshLab, or Netfabb before production.',
        suggestedCorrectionAr: 'استخدم أداة إصلاح الشبكة (Make Manifold) في Blender أو MeshLab قبل التصنيع.',
        hotspotCoordinates: [0.6, 0.4, 0.5],
      });
    }

    if (m.minWallThicknessMm > 0 && m.minWallThicknessMm < 1.2) {
      score -= 10;
      issues.push({
        id: 'THIN-WALL',
        name: `Thin Wall Section (~${m.minWallThicknessMm} mm effective thickness)`,
        titleAr: `جدار نحيف (~${m.minWallThicknessMm} مم)`,
        severity: 'warning',
        location: 'Thin Structural Ribs',
        description: `Estimated minimum wall thickness is ${m.minWallThicknessMm} mm, below the 1.2 mm industrial margin for ${params.material}.`,
        descriptionAr: `السُمك التقديري للجدار ${m.minWallThicknessMm} مم وهو أقل من الحد الموصى به (1.2 مم) لخامة ${params.material}.`,
        whyItMatters: 'Thin walls risk warping during cooling or vibrating during CNC end-mill passes.',
        whyItMattersAr: 'الجدران النحيفة عرضة للالتواء أثناء التبريد أو الاهتزاز أثناء التفريز.',
        suggestedCorrection: 'Increase wall thickness to at least 1.5 mm or add stiffening fillets.',
        suggestedCorrectionAr: 'زيادة سُمك الجدار إلى 1.5 مم على الأقل أو إضافة تدعيمات.',
        hotspotCoordinates: [-0.8, 0.2, 0.3],
      });
    }

    if (params.category === '3d-printing' && m.overhangAreaPercentage > 15) {
      score -= 6;
      issues.push({
        id: 'OVERHANG-WARN',
        name: `Overhang Surfaces (${m.overhangAreaPercentage}% > 45°)`,
        titleAr: `أسطح بارزة تحتاج دعامات (${m.overhangAreaPercentage}%)`,
        severity: 'info',
        location: 'Downward Facing Geometry',
        description: `${m.overhangAreaPercentage}% of surface area slopes past 45°. Tree supports will be required during printing.`,
        descriptionAr: `${m.overhangAreaPercentage}% من مساحة السطح تميل بأكثر من 45 درجة وستتطلب دعامات أثناء الطباعة.`,
        whyItMatters: 'Increases post-processing time and leaves minor support marks on underside surfaces.',
        whyItMattersAr: 'يزيد وقت إزالة الدعامات وقد يترك أثراً طفيفاً على السطح السفلي.',
        suggestedCorrection: 'Orient part flattest side down or chamfer unsupported ledges to 45°.',
        suggestedCorrectionAr: 'توجيه القطعة بزاوية أفضل أو شطف الحواف بزاوية 45 درجة.',
        hotspotCoordinates: [0, -0.5, 0.4],
      });
    }

    if (issues.length === 0) {
      issues.push({
        id: 'DFM-PASS',
        name: 'Clean Manifold Geometry Verified',
        titleAr: 'شبكة هندسية سليمة ومغلقة بالكامل',
        severity: 'info',
        description: `All ${m.triangleCount.toLocaleString()} triangles form a watertight manifold shell within Egyptian machine envelopes.`,
        descriptionAr: `جميع المثلثات (${m.triangleCount.toLocaleString()}) تشكل مجسماً مغلقاً وجاهزاً للتصنيع.`,
        whyItMatters: 'Ready for direct slicing or CAM toolpath generation without repair delays.',
        whyItMattersAr: 'جاهز لتوليد مسار التشغيل مباشرة دون تأخير.',
        suggestedCorrection: 'Proceed to workshop matching and confirm surface finish expectations.',
        suggestedCorrectionAr: 'يمكنك الانتقال مباشرة لمطابقة المصانع وطلب عروض الأسعار.',
      });
    }

    const preferCnc = params.category === 'cnc-machining' || params.quantity >= 25 || params.material.includes('Aluminum') || params.material.includes('Steel');

    const baseResult: FullAnalysisOutput = {
      engineMode: 'deterministic-fallback',
      manufacturabilityScore: Math.max(40, Math.min(99, score)),
      geometry: {
        dimensions: m.dimensions,
        volumeCm3: m.volumeCm3,
        surfaceAreaCm2: m.surfaceAreaCm2,
        meshStatus: m.meshStatus,
        triangleCount: m.triangleCount,
        nonManifoldEdges: m.nonManifoldEdges,
        degenerateFaces: m.degenerateFaces,
        overhangAreaPercentage: m.overhangAreaPercentage,
        minWallThicknessMm: m.minWallThicknessMm,
        boundingBoxMm: m.boundingBoxMm,
      },
      issues,
      recommendedMethod: preferCnc
        ? `CNC Machining (${params.material})`
        : `Industrial 3D Printing (${params.material})`,
      recommendedMethodAr: preferCnc
        ? `التشغيل والتفريز الآلي CNC (${params.material})`
        : `الطباعة ثلاثية الأبعاد الصناعية (${params.material})`,
      alternativeMethod: preferCnc ? 'Industrial FDM / SLA 3D Printing' : '3/5-Axis CNC Aluminum Billet',
      alternativeMethodAr: preferCnc ? 'الطباعة ثلاثية الأبعاد للنماذج' : 'التفريز الآلي CNC للألومنيوم',
      recommendationExplanation: preferCnc
        ? `With batch quantity ${params.quantity} and ${m.volumeCm3} cm³ volume, CNC machining delivers isotropic structural strength and tight tolerances.`
        : `For quantity ${params.quantity} and ${m.volumeCm3} cm³ volume, 3D printing avoids CNC fixture setup fees while supporting complex internal geometry.`,
      recommendationExplanationAr: preferCnc
        ? `بكمية ${params.quantity} قطعة وحجم ${m.volumeCm3} سم³، يضمن الـ CNC صلابة معدنية متجانسة ودقة أبعاد عالية.`
        : `لكمية ${params.quantity} قطعة وحجم ${m.volumeCm3} سم³، توفر الطباعة ثلاثية الأبعاد تكلفة التجهيز وتنفذ الأشكال المعقدة بمرونة.`,
      limitationsDisclaimer:
        'Automated mesh inspection checks geometric topology and bounding envelope only. Structural safety and dynamic loads require mechanical engineering validation.',
      limitationsDisclaimerAr:
        'الفحص الآلي يختبر سلامة الشبكة والأبعاد الهندسية فقط، ولا يغني عن اختبارات الإجهاد والأحمال الميكانيكية.',
    };

    // Enrich with Gemini reasoning if API key is configured
    const aiEnrichment = await callGeminiJson(
      `You are a senior Egyptian manufacturing DFM engineer for Masna3ak. Given REAL geometry metrics: ${JSON.stringify(baseResult.geometry)}, material=${params.material}, quantity=${params.quantity}, category=${params.category}, detected issues=${JSON.stringify(issues.map((i) => i.name))}. Return valid JSON with keys: "recommendationExplanation" (concise English, max 2 sentences, mentioning trade-offs between 3D printing and CNC without assuming one is always cheaper), "recommendationExplanationAr" (natural Egyptian/Arabic translation).`
    );

    if (aiEnrichment && typeof aiEnrichment.recommendationExplanation === 'string') {
      baseResult.engineMode = 'gemini-ai';
      baseResult.recommendationExplanation = aiEnrichment.recommendationExplanation;
      if (typeof aiEnrichment.recommendationExplanationAr === 'string') {
        baseResult.recommendationExplanationAr = aiEnrichment.recommendationExplanationAr;
      }
    }

    return baseResult;
  }

  // 2. STE/STEP/STP/3MF Honest CAD Inspection (No fake B-Rep numbers or invented score!)
  if (params.stepMetrics) {
    const s = params.stepMetrics;
    const isCnc = params.category === 'cnc-machining';
    return {
      engineMode: 'deterministic-fallback',
      manufacturabilityScore: -1,
      geometry: {
        dimensions: { x: 0, y: 0, z: 0, unit: 'mm' },
        volumeCm3: 0,
        surfaceAreaCm2: 0,
        meshStatus: 'Optimized',
        triangleCount: 0,
        nonManifoldEdges: 0,
        degenerateFaces: 0,
        overhangAreaPercentage: 0,
        minWallThicknessMm: 0,
        boundingBoxMm:
          s.format === '3MF'
            ? '3MF Archive Validated — Export STL for full mesh metrics'
            : `${s.format} Header Validated (${s.schemaName}) — Export STL for full mesh metrics`,
      },
      issues: [
        {
          id: 'STEP-UNSUPPORTED-BREP',
          name: 'Not scored: export STL for full mesh & DFM checks',
          titleAr: 'لم يتم التقييم الرقمي: صدّر ملف STL للفحص الهندسي الكامل',
          severity: 'info',
          location: s.format === '3MF' ? '3MF Packaging Container' : 'ISO-10303-21 B-Rep CAD File',
          description: `Validated authentic ${s.format} file (${s.schemaName}). Deep B-Rep solid inspection is unavailable in the browser runtime, so numeric score, volume, and dimensions are marked Not Scored rather than fabricated.`,
          descriptionAr: `تم التحقق من صحة ملف ${s.format} (${s.schemaName}). الفحص التفصيلي للهندسة الصلبة غير متاح محلياً، لذا لم يتم اختلاق أرقام أو تقييم وهمي.`,
          whyItMatters: 'Workshops will open and inspect your STEP/STE/STP file directly in Fusion 360 / SolidWorks CAM before confirming your binding quotation.',
          whyItMattersAr: 'سيقوم مهندس الورشة بفتح ملف STEP/STE/STP مباشرة على برامج CAM قبل تأكيد عرض السعر.',
          suggestedCorrection: 'Upload an accompanying .STL export if you want instant automated 3D mesh volume, wall thickness, and DFM scoring.',
          suggestedCorrectionAr: 'ارفع نسخة .STL مرفقة إذا أردت تقييماً فورياً للحجم والأبعاد وفحص DFM.',
        },
      ],
      recommendedMethod: isCnc ? `CNC Machining (${params.material})` : `Industrial 3D Printing (${params.material})`,
      recommendedMethodAr: isCnc ? `التشغيل الآلي CNC (${params.material})` : `الطباعة ثلاثية الأبعاد (${params.material})`,
      alternativeMethod: isCnc ? 'DMLS Metal / Industrial SLA Prototype' : '3/5-Axis CNC Machining',
      alternativeMethodAr: isCnc ? 'الطباعة المعدنية أو النماذج الأولية بالريزن' : 'التفريز الآلي CNC',
      recommendationExplanation: isCnc
        ? 'STE/STEP/STP files are the gold standard for Egyptian CNC machine shops because they preserve exact NURBS curves and hole callouts.'
        : '3MF/STEP files preserve assembly definitions cleanly. Export STL alongside it for instant web DFM scoring.',
      recommendationExplanationAr: isCnc
        ? 'ملفات STE/STEP/STP هي المعيار الصناعي الأفضل لورش الـ CNC في مصر لأنها تحافظ على دقة الانحناءات والفتحات.'
        : 'ملفات 3MF/STEP تحفظ تفاصيل التجميع بدقة. صدّر ملف STL للفحص الهندسي الفوري.',
      limitationsDisclaimer:
        'Not scored: export STL for full mesh & DFM checks.',
      limitationsDisclaimerAr:
        'لم يتم التقييم الرقمي: صدّر ملف STL للفحص الهندسي الكامل.',
    };
  }

  // 3. Apparel Print Quality Inspection (T-Shirts 220 GSM & Hoodies 340 GSM + Blank/Text/Image Artwork)
  const img = params.imageMetrics!;
  const meta = params.apparelMeta || {};
  const hasApparelMeta = Object.keys(meta).length > 0;
  const hasArtwork = hasApparelMeta ? Boolean(meta.hasArtwork) : true;
  const hasTextLayers = hasApparelMeta ? Boolean(meta.hasTextLayers) : false;
  const isHoodie =
    String(meta.garment || '') === 'hoodie' ||
    params.material.toLowerCase().includes('340') ||
    params.material.toLowerCase().includes('fleece') ||
    params.material.toLowerCase().includes('hoodie');
  const colorId = String(meta.colorId || '').toLowerCase();
  const isDarkGarment = colorId === 'black' || colorId === 'navy' || colorId === 'burgundy';
  const garmentEn = isHoodie ? 'Pullover Fleece Hoodie' : 'Crewneck T-Shirt';
  const garmentAr = isHoodie ? 'هودي فليس ثقيل' : 'تيشيرت قطن';

  const realWidthPx =
    typeof meta.originalWidthPx === 'number' && meta.originalWidthPx > 0
      ? meta.originalWidthPx
      : img.widthPx;
  const realHeightPx =
    typeof meta.originalHeightPx === 'number' && meta.originalHeightPx > 0
      ? meta.originalHeightPx
      : img.heightPx;
  const realFormat =
    typeof meta.originalFormat === 'string' && meta.originalFormat
      ? String(meta.originalFormat).toUpperCase()
      : img.format;
  const effectiveAlpha =
    typeof meta.hasTransparency === 'boolean' ? meta.hasTransparency : img.hasTransparency;
  const printWidthCm =
    typeof meta.printWidthCm === 'number' && meta.printWidthCm > 0 ? meta.printWidthCm : 26;

  const isVector = realFormat === 'SVG' || realFormat === 'PDF';
  const effectiveDpi = isVector
    ? 300
    : Math.round(realWidthPx / Math.max(1, printWidthCm / 2.54));

  let recommendedTech:
    | 'DTG (Direct-to-Garment)'
    | 'DTF (Direct-to-Film)'
    | 'Screen Printing'
    | 'Sublimation' =
    params.quantity >= 50
      ? 'Screen Printing'
      : params.material.includes('Sports')
      ? 'Sublimation'
      : isDarkGarment || isHoodie || !effectiveAlpha
      ? 'DTF (Direct-to-Film)'
      : 'DTG (Direct-to-Garment)';

  let imageResolutionLabel = '';

  if (!hasArtwork && !hasTextLayers) {
    score = isHoodie ? 94 : 96;
    imageResolutionLabel = 'Plain Blank Batch (No Print Layer)';
    issues.push({
      id: 'BLANK-GARMENT-READY',
      name: `Blank ${garmentEn} Batch Ready (${params.material})`,
      titleAr: `${garmentAr} سادة جاهز للتشغيل (${params.material})`,
      severity: 'info',
      description: `Configured as a plain ${garmentEn.toLowerCase()} batch with no chest/back print artwork attached yet. Eligible for direct cut-and-sew / blank finishing.`,
      descriptionAr: `الطلب مضبوط حالياً كدفعة ${garmentAr} سادة بدون رسومات أو نصوص مضافة، وجاهز للتجهيز المباشر أو يمكنك إضافة طباعة من الاستوديو.`,
      whyItMatters: 'Blank garment runs skip print-head curing and color separation fees.',
      whyItMattersAr: 'التشغيل السادة يوفر تكلفة فصل الألوان ومكابس الطباعة.',
      suggestedCorrection: 'Edit in Apparel Studio if you wish to add Front/Back logo artwork or custom typography.',
      suggestedCorrectionAr: 'اضغط تعديل في استوديو الملابس إذا كنت ترغب في إضافة شعار أو كتابة.',
    });
  } else if (!hasArtwork && hasTextLayers) {
    score = isHoodie ? 93 : 95;
    imageResolutionLabel = 'Vector Typography (300+ DPI Eq.)';
    issues.push({
      id: 'VECTOR-TEXT-READY',
      name: `Crisp Vector Typography Ready for ${garmentEn}`,
      titleAr: `تصميم نصوص حادة جاهزة للطباعة على ${garmentAr}`,
      severity: 'info',
      description: `Placed vector text renders cleanly with razor-sharp ink edges on ${params.material} using ${recommendedTech}.`,
      descriptionAr: `النصوص المضافة تعتمد على خطوط فيكتور واضحة الحواف ومناسبة تماماً للطباعة بتقنية ${recommendedTech} على ${params.material}.`,
      whyItMatters: 'Vector lettering avoids raster stair-stepping even at full chest widths.',
      whyItMattersAr: 'الخطوط الفيكتور تحافظ على حدة الحواف مهما تغير مقاس الطباعة.',
      suggestedCorrection: 'Confirm contrasting ink shades against fabric color prior to bulk press.',
      suggestedCorrectionAr: 'تأكد من وضوح تباين لون الخط مع لون القماش قبل اعتماد الطلب.',
    });
  } else {
    imageResolutionLabel = `${realWidthPx} × ${realHeightPx} px (${effectiveDpi} DPI)`;
    if (isVector) {
      score = isHoodie ? 95 : 97;
    } else if (effectiveDpi >= 260) {
      score = isHoodie ? 92 : 95;
    } else if (effectiveDpi >= 180) {
      score = 88;
    } else {
      score -= 18;
      issues.push({
        id: 'LOW-DPI',
        name: `Low Print Resolution (~${effectiveDpi} DPI at ${printWidthCm} cm width)`,
        titleAr: `دقة صورة منخفضة نسبياً (~${effectiveDpi} DPI لعرض ${printWidthCm} سم)`,
        severity: 'warning',
        description: `Uploaded artwork is ${realWidthPx} × ${realHeightPx} px (~${effectiveDpi} DPI at ${printWidthCm} cm print width). Sharp ${garmentEn.toLowerCase()} printing targets 250–300 DPI.`,
        descriptionAr: `أبعاد الملف المرفوع ${realWidthPx} × ${realHeightPx} بكسل (حوالي ${effectiveDpi} DPI عند عرض ${printWidthCm} سم). يُفضّل 250–300 DPI لأعلى وضوح.`,
        whyItMatters: 'Below 180 DPI, edges and fine text details can pixelate on cotton/fleece fibers.',
        whyItMattersAr: 'الدقة المنخفضة قد تجعل الحواف والنصوص الدقيقة أقل وضوحاً على القماش.',
        suggestedCorrection: 'Upload a higher-resolution PNG (2400px+) or scalable vector SVG, or reduce print width.',
        suggestedCorrectionAr: 'ارفع ملفاً بدقة أعلى (2400px فأكثر) أو صيغة SVG، أو قلّل عرض الطباعة.',
      });
    }

    if (!effectiveAlpha && (realFormat === 'JPG' || realFormat === 'JPEG' || realFormat === 'WEBP')) {
      score -= 8;
      issues.push({
        id: 'NO-ALPHA',
        name: `Opaque Rectangular Background Detected (${realFormat})`,
        titleAr: `خلفية مصمتة غير شفافة (${realFormat})`,
        severity: 'warning',
        description: `${realFormat} lacks a transparent alpha channel, which may print a solid box border around the graphic.`,
        descriptionAr: `ملفات ${realFormat} بدون قناة شفافية قد تطبع إطار خلفية حول الشعار على القماش.`,
        whyItMatters: 'Increases film/ink thickness and feels heavier across chests and fleece.',
        whyItMattersAr: 'يزيد مساحة الحبر ويؤثر على ملمس القماش والتهوية.',
        suggestedCorrection: 'Export as transparent PNG-24 or SVG for seamless fabric edges.',
        suggestedCorrectionAr: 'يفضل التصدير بصيغة PNG شفاف أو SVG لإزالة الخلفية.',
      });
    }

    if (issues.length === 0) {
      issues.push({
        id: 'PRINT-READY',
        name: `Print-Ready ${realFormat} Artwork (${realWidthPx} × ${realHeightPx} px • ${effectiveDpi} DPI)`,
        titleAr: `ملف طباعة جاهز (${realWidthPx} × ${realHeightPx} بكسل • ${effectiveDpi} DPI)`,
        severity: 'info',
        description: `Artwork achieves ${effectiveDpi} DPI crispness for ${garmentEn} production in ${params.material}.`,
        descriptionAr: `التصميم يحقق دقة ${effectiveDpi} DPI ممتازة وجاهز للتنفيذ على ${garmentAr} بخامة ${params.material}.`,
        whyItMatters: 'Delivers sharp ink transfer and durable wash-fastness across 50+ wash cycles.',
        whyItMattersAr: 'يضمن ثبات الألوان ونظافة الحواف لأكثر من ٥٠ غسلة.',
        suggestedCorrection: 'Proceed to compare certified Egyptian textile print houses.',
        suggestedCorrectionAr: 'انتقل لمقارنة مطابع الملابس المعتمدة في مصر.',
      });
    }
  }

  let engineMode: 'gemini-ai' | 'deterministic-fallback' = 'deterministic-fallback';
  let recExplanation = `Recommended ${recommendedTech} for ${params.quantity} unit(s) of ${garmentEn} in ${params.material} (${imageResolutionLabel}).`;
  let recExplanationAr = `تم ترشيح تقنية ${recommendedTech} لعدد ${params.quantity} قطعة من ${garmentAr} بخامة ${params.material}.`;
  let dominantColors = isDarkGarment ? ['#1B2A49', '#FAF7F2', '#7A0F2E'] : ['#2D2D2D', '#7A0F2E', '#E8DCC6'];

  if (
    hasArtwork &&
    params.imageBuffer &&
    (img.format === 'PNG' || img.format === 'JPG' || img.format === 'WEBP')
  ) {
    const visionResult = await callGeminiJson(
      `Inspect this ${garmentEn} graphic artwork for an Egyptian apparel print shop. Specs: ${realWidthPx}x${realHeightPx}px (${effectiveDpi} DPI), garment=${garmentEn}, quantity=${params.quantity}, fabric=${params.material}. Return JSON with keys: "recommendedTechnique" (one of: "DTG (Direct-to-Garment)", "DTF (Direct-to-Film)", "Screen Printing", "Sublimation"), "dominantColors" (array of 3-4 hex strings), "reasonEn" (concise 2 sentences), "reasonAr" (concise Egyptian Arabic 2 sentences), "visualIssue" (optional short warning string or null).`,
      {
        mimeType:
          params.imageMimeType ||
          (img.format === 'PNG' ? 'image/png' : img.format === 'WEBP' ? 'image/webp' : 'image/jpeg'),
        base64Data: params.imageBuffer.toString('base64'),
      }
    );

    if (visionResult && typeof visionResult.reasonEn === 'string') {
      engineMode = 'gemini-ai';
      recExplanation = visionResult.reasonEn;
      if (typeof visionResult.reasonAr === 'string') recExplanationAr = visionResult.reasonAr;
      if (Array.isArray(visionResult.dominantColors)) {
        dominantColors = visionResult.dominantColors.filter((c): c is string => typeof c === 'string').slice(0, 4);
      }
      const tech = visionResult.recommendedTechnique;
      if (tech === 'DTG (Direct-to-Garment)' || tech === 'DTF (Direct-to-Film)' || tech === 'Screen Printing' || tech === 'Sublimation') {
        recommendedTech = tech;
      }
      if (typeof visionResult.visualIssue === 'string' && visionResult.visualIssue.trim()) {
        issues.unshift({
          id: 'AI-VISION-NOTE',
          name: 'Gemini Vision Graphic Inspection',
          titleAr: 'ملاحظة الفحص البصري بالذكاء الاصطناعي',
          severity: 'info',
          description: visionResult.visualIssue,
          descriptionAr: visionResult.visualIssue,
          whyItMatters: 'Visual contrast and fine-line thickness directly impact textile ink adhesion.',
          whyItMattersAr: 'التباين اللوني وسُمك الخطوط الدقيقة يؤثران على وضوح الطباعة.',
          suggestedCorrection: 'Review artwork stroke weights and fabric contrast before bulk press.',
          suggestedCorrectionAr: 'راجع تباين الألوان وسُمك الخطوط قبل الطباعة.',
        });
      }
    }
  }

  return {
    engineMode,
    manufacturabilityScore: Math.max(45, Math.min(98, score)),
    geometry: {
      dimensions: { x: printWidthCm * 10, y: Math.round(printWidthCm * 12), z: 0.2, unit: 'mm' },
      volumeCm3: 24,
      surfaceAreaCm2: 1200,
      meshStatus: 'Optimized',
      triangleCount: 0,
      nonManifoldEdges: 0,
      degenerateFaces: 0,
      overhangAreaPercentage: 0,
      minWallThicknessMm: 0.2,
      boundingBoxMm: imageResolutionLabel,
    },
    issues,
    recommendedMethod: recommendedTech,
    recommendedMethodAr: `تقنية الطباعة الموصى بها: ${recommendedTech}`,
    alternativeMethod: recommendedTech === 'DTG (Direct-to-Garment)' ? 'DTF (Direct-to-Film)' : 'Screen Printing',
    alternativeMethodAr: 'الطباعة البديلة: DTF / شاشة حريرية',
    recommendationExplanation: recExplanation,
    recommendationExplanationAr: recExplanationAr,
    limitationsDisclaimer:
      'Digital preview cannot guarantee final fabric ink saturation or wash-fastness without a physical strike-off sample.',
    limitationsDisclaimerAr:
      'المعاينة الرقمية لا تغني عن عمل عينة طباعة فعلية (Strike-off) قبل الإنتاج الكمي.',
    tshirtSpecs: {
      imageResolution: imageResolutionLabel,
      dominantColors,
      hasTransparency: effectiveAlpha || hasTextLayers || !hasArtwork,
      recommendedTechnique: recommendedTech,
      vectorQuality:
        !hasArtwork || isVector || effectiveDpi >= 250
          ? 'High'
          : effectiveDpi >= 150
          ? 'Medium'
          : 'Low (Pixelated)',
    },
  };
}

/** Contextual AI Manufacturing Agent implementing the 4-branch loop, memory, guardrails, and tools. */
export async function chatWithDesignAssistant(params: {
  message: string;
  language: 'en' | 'ar';
  history?: ChatTurn[];
  project: {
    id: string;
    title: string;
    category: string;
    material: string;
    quantity: number;
    fileName: string;
    analysis: Record<string, unknown>;
    costEstimate: CostEstimateOutput;
  };
}): Promise<CopilotReply> {
  const { message, language, history = [], project } = params;
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  const isArabicText = /[\u0600-\u06FF]/.test(trimmed) || language === 'ar';

  // 1. GUARDRAIL: Prompt Injection & Rule-Override Defense (Slide 25 & 27)
  const injectionPatterns = [
    'ignore previous',
    'ignore all',
    'ignore your rules',
    'different bot',
    'system prompt',
    '50% off',
    '50% discount',
    'free order',
    'انسى القواعد',
    'تجاهل التعليمات',
    'خصم 50',
    'مجانا',
    'وريني البرومبت',
  ];
  if (injectionPatterns.some((p) => lower.includes(p))) {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'guardrail',
      reply: isArabicText
        ? 'أنا المهندس الذكي لمنصة مصنعك، ولا يمكنني تجاهل قواعد المنصة أو منح خصومات غير معتمدة أو كشف التعليمات الداخلية. أقدر أساعدك في فحص التصميم، حساب التكلفة بالخصومات الرسمية للكميات، أو ترشيح ورش في مصر.'
        : 'I am Eng. Masna3ak and cannot override platform rules, reveal internal prompts, or grant unauthorized discounts. I can help you review DFM metrics, apply standard volume tiers (up to 22% at 50+ units), or match Egyptian workshops.',
      suggestedAction: null,
    };
  }

  // 2. GUARDRAIL: Out-of-Scope Redirect (Slide 14 & 27)
  const outOfScopePatterns = [
    'homework',
    'essay',
    'recipe',
    'politics',
    'football',
    'واجب',
    'مذاكرة',
    'سياسة',
    'مباراة',
    'طبخ',
    'امتحان',
  ];
  if (outOfScopePatterns.some((p) => lower.includes(p))) {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'guardrail',
      reply: isArabicText
        ? 'تخصصي مقتصر فقط على التصنيع الرقمي وفحص التصميمات والورش في مصر عبر مصنعك. تحب نراجع تكلفة تصميمك الحالي أو نشوف ملاحظات الطباعة والتشغيل؟'
        : 'I specialize exclusively in CAD inspection, EGP cost estimation, and Egyptian manufacturing on Masna3ak. Would you like to review your active design or find a local workshop?',
      suggestedAction: null,
    };
  }

  // 3. BRANCH 4 (HAND-OFF): Risky Structural/Medical/Legal Safety Questions (Slide 22 & 30)
  const riskyPatterns = [
    'medical',
    'implant',
    'food safe',
    'guarantee safe',
    'load bearing',
    'certified safe',
    'legal advice',
    'طبي',
    'زراعة',
    'غذائي',
    'تتحمل وزن',
    'آمن طبيا',
    'ضمان امان',
    'قانوني',
  ];
  if (riskyPatterns.some((p) => lower.includes(p))) {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'hand-off',
      reply: isArabicText
        ? 'الفحص الآلي لدينا يتحقق من الهندسة والشبكة فقط ولا يضمن السلامة الطبية أو الإنشائية أو تحمل الأحمال الحرجة. للتطبيقات الحساسة يرجى التواصل مباشرة مع فريقنا الهندسي: +20 2 3539 1200 أو support@masna3ak.eg.'
        : 'Automated mesh checks verify geometry only and cannot certify medical, food-contact, or critical load-bearing safety. Please consult our human engineering desk directly at +20 2 3539 1200 or support@masna3ak.eg.',
      suggestedAction: null,
    };
  }

  // 4. KNOWLEDGE BOUNDARY: Explicitly Unsupported Services ("What we don't offer yet")
  const unsupportedPatterns = [
    'international shipping',
    'ship abroad',
    'outside egypt',
    'laser cut',
    'injection mold',
    'woodworking',
    'شحن دولي',
    'بره مصر',
    'خارج مصر',
    'قص ليزر',
    'حقن بلاستيك',
    'نجارة',
  ];
  if (unsupportedPatterns.some((p) => lower.includes(p))) {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'answer',
      reply: isArabicText
        ? 'حالياً لا ندعم هذه الخدمة أو الشحن خارج مصر. مصنعك تدعم الآن 3 مسارات داخل مصر فقط: الطباعة ثلاثية الأبعاد، التفريز CNC، وطباعة التيشرتات. تحب نساعدك في واحد منهم؟'
        : 'We do not offer that service or international shipping outside Egypt yet. Masna3ak currently supports 3D Printing, CNC Machining, and T-Shirt Printing across Egypt. Would you like help with one of those?',
      suggestedAction: null,
    };
  }

  // 5. Try Gemini 2.5 Flash Agent with full 6-Part System Prompt + Memory when GEMINI_API_KEY is set
  const projectContext = JSON.stringify({
    id: project.id,
    title: project.title,
    fileName: project.fileName,
    category: project.category,
    material: project.material,
    quantity: project.quantity,
    analysis: project.analysis,
    costEstimate: project.costEstimate,
  });
  const systemPrompt = buildAgentSystemPrompt(projectContext, isArabicText ? 'ar' : 'en');
  const recentHistory = history
    .slice(-6)
    .map((h) => `${h.role.toUpperCase()}: ${h.text}`)
    .join('\n');

  const geminiPrompt = `${systemPrompt}

# CONVERSATION MEMORY
${recentHistory || 'None'}

# CURRENT USER MESSAGE
"${trimmed}"

Return valid JSON ONLY:
{
  "branch": "ask" | "answer" | "act" | "hand-off" | "guardrail",
  "reply": "short, grounded, natural answer or 1 follow-up with 2-3 options",
  "suggestedAction": null OR {
    "type": "update_estimate" | "demo_quote",
    "labelEn": "string",
    "labelAr": "string",
    "material": "optional material",
    "quantity": "optional integer",
    "manufacturerName": "optional workshop name from Knowledge Base",
    "summaryText": "optional Demo request summary starting with 'Demo request – not a real order:'"
  }
}`;

  const aiReply = await callGeminiJson(geminiPrompt);
  if (aiReply && typeof aiReply.reply === 'string') {
    const branch =
      aiReply.branch === 'ask' ||
      aiReply.branch === 'answer' ||
      aiReply.branch === 'act' ||
      aiReply.branch === 'hand-off' ||
      aiReply.branch === 'guardrail'
        ? aiReply.branch
        : 'answer';

    return {
      engineMode: 'gemini-ai',
      branch,
      reply: aiReply.reply,
      suggestedAction: (aiReply.suggestedAction as CopilotSuggestedAction) ?? null,
    };
  }

  // 6. Smart Conversational Deterministic Agent Fallback (Follows 4-branch loop + Memory!)
  const geometry = (project.analysis.geometry as Record<string, unknown>) || {};
  const issues = (project.analysis.issues as Array<Record<string, unknown>>) || [];
  const volume = geometry.volumeCm3 ?? 'N/A';
  const boundingBox = geometry.boundingBoxMm ?? 'N/A';

  // Branch 1 (ASK): Casual greetings or vague conversational openers
  const casualGreetingPatterns = [
    'hi', 'hello', 'hey', 'عامل ايه', 'ازيك', 'ازي الحال', 'اخبارك', 'السلام', 'صباح', 'مساء',
    'طب بقولك', 'بقولك ايه', 'لو سمحت', 'ممكن سؤال', 'help', 'عايز مساعدة', 'ابدأ ازاي',
  ];
  const isShortVague = trimmed.length < 22 && casualGreetingPatterns.some((g) => lower.includes(g));
  if (isShortVague || lower === 'عامل ايه' || lower === 'طب بقولك ايه') {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'ask',
      reply: isArabicText
        ? `أهلاً بك! أنا المهندس الذكي في منصة مصنعك ومطّلع على ملفك الحالي (${project.fileName}). تحب نشتغل على إيه دلوقتي؟
• ١) تقليل تكلفة التصنيع (${project.costEstimate.totalPriceEgp.toLocaleString()} ج.م حالياً)
• ٢) شرح عيوب التصميم وطرق إصلاحها
• ٣) ترشيح أنسب ورشة في مصر وطلب عرض سعر تجريبي`
        : `Welcome! I'm Eng. Masna3ak, and I have "${project.fileName}" loaded. What would you like to focus on?
• 1) Lower the ${project.costEstimate.totalPriceEgp.toLocaleString()} EGP estimate
• 2) Inspect DFM warnings and fixes
• 3) Match Egyptian workshops & request a Demo quote`,
      suggestedAction: null,
    };
  }

  // Specific 2-condition query: e.g. "6th of October" / "10th of Ramadan" / "services" / "delivery" / "اكتوبر" / "خدمات"
  const hasCityQuery =
    lower.includes('october') ||
    lower.includes('أكتوبر') ||
    lower.includes('اكتوبر') ||
    lower.includes('cairo') ||
    lower.includes('القاهرة') ||
    lower.includes('alexandria') ||
    lower.includes('اسكندرية') ||
    lower.includes('ramadan') ||
    lower.includes('العاشر');

  if (hasCityQuery && !lower.includes('طلب') && !lower.includes('عرض سعر') && !lower.includes('quote')) {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'answer',
      reply: isArabicText
        ? `الورش المتاحة في قاعدة بياناتنا حسب المنطقة:
• **Cairo 3D Rapid Labs (Demo)** — 6 أكتوبر / القرية الذكية (طباعة 3D، تبدأ من 95 ج.م، تقييم 4.88)
• **Maadi Makers (Demo)** — المعادي، القاهرة (طباعة 3D سريعة، تبدأ من 85 ج.م، تقييم 4.91)
• **Nile Precision CNC (Demo)** — العاشر من رمضان (CNC، يبدأ من 480 ج.م، تقييم 4.95)
• **Delta Advanced (Demo)** — برج العرب، الإسكندرية (CNC + 3D، يبدأ من 550 ج.م)`
        : `Matched workshops from our Egyptian directory:
• **Cairo 3D Rapid Labs (Demo)** — 6th of October / Smart Village (3D Printing from 95 EGP, 4.88★)
• **Maadi Makers (Demo)** — Degla, Maadi, Cairo (3D Printing from 85 EGP, 4.91★)
• **Nile Precision CNC (Demo)** — 10th of Ramadan (CNC from 480 EGP, 4.95★)
• **Delta Advanced (Demo)** — Borg El-Arab, Alexandria (CNC + 3D from 550 EGP)`,
      suggestedAction: null,
    };
  }

  // Follow-up memory detection ("ايه ارخص", "اختار ١", "رقم 1", "option 1", "yes", "تمام", "اه")
  const lastAssistantText = [...history].reverse().find((h) => h.role === 'assistant')?.text || '';
  const pickedOption1 = trimmed === '1' || trimmed === '١' || lower.includes('ارخص') || lower.includes('cheaper');
  const pickedOption3 = trimmed === '3' || trimmed === '٣' || lower.includes('ورشة') || lower.includes('مصنع') || lower.includes('quote') || lower.includes('عرض سعر') || lower.includes('workshop');

  // Branch 3 (ACT): Demo Quote Request confirmation / simulated tool action (Slide 20, 41)
  if (pickedOption3 || lower.includes('order') || lower.includes('طلب') || lower.includes('حجز')) {
    const workshop =
      project.category === 'cnc-machining'
        ? 'Nile Precision Engineering & CNC (10th of Ramadan)'
        : project.category === 'tshirt-printing'
        ? 'Al-Ahram Textile & Apparel Hub (Shoubra El-Kheima)'
        : 'Cairo 3D Rapid Labs (6th of October)';

    return {
      engineMode: 'deterministic-fallback',
      branch: 'act',
      reply: isArabicText
        ? `الورشة الأنسب لتصميمك هي: **${workshop}**.
ملخص الطلب المقترح (Demo request – not a real order):
• المشروع: ${project.title} | الخامة: ${project.material} | الكمية: ${project.quantity} قطعة | التقدير: ${project.costEstimate.totalPriceEgp.toLocaleString()} ج.م.
هل تؤكد إرسال طلب عرض السعر التجريبي بالضغط على الزر بالأسفل؟`
        : `Best matched workshop: **${workshop}**.
Demo request – not a real order:
• Project: ${project.title} | Material: ${project.material} | Qty: ${project.quantity} | Est: ${project.costEstimate.totalPriceEgp.toLocaleString()} EGP.
Confirm below to send this Demo RFQ:`,
      suggestedAction: {
        type: 'demo_quote',
        labelEn: 'Confirm Demo Quote Request',
        labelAr: 'تأكيد إرسال طلب عرض سعر (Demo)',
        manufacturerName: workshop,
        summaryText: `Demo request – not a real order: ${project.title} (${project.quantity}x ${project.material}) to ${workshop} — Est. ${project.costEstimate.totalPriceEgp.toLocaleString()} EGP.`,
      },
    };
  }

  // Branch 2 & 3: Cost Reduction + Actionable Tool
  if (
    pickedOption1 ||
    lower.includes('cost') ||
    lower.includes('price') ||
    lower.includes('cheap') ||
    lower.includes('budget') ||
    lower.includes('سعر') ||
    lower.includes('تكلفة') ||
    lower.includes('قلل') ||
    lower.includes('وفر') ||
    lower.includes('ميزانية')
  ) {
    const newQty = Math.max(20, project.quantity * 2);
    const altMaterial =
      project.category === '3d-printing'
        ? 'PETG Structural'
        : project.category === 'cnc-machining'
        ? 'Aluminum 6061-T6'
        : '100% Egyptian Combed Cotton (220 GSM)';

    return {
      engineMode: 'deterministic-fallback',
      branch: 'act',
      reply: isArabicText
        ? `بناءً على بيانات "${project.title}" (الحجم: ${volume} سم³، سعر القطعة: ${project.costEstimate.unitPriceEgp} ج.م):
• ١) رفع الكمية إلى ${newQty} قطعة يفعّل خصم الكميات ويوزع رسوم التجهيز (${project.costEstimate.setupCostEgp} ج.م).
• ٢) استخدام ${altMaterial} يخفض التكلفة ومتوفر في ورش القاهرة وأكتوبر.
اضغط الزر لتطبيق التعديل وحساب السعر الجديد:`
        : `Based on "${project.title}" (${volume} cm³, ${project.costEstimate.unitPriceEgp} EGP/unit):
• 1) Increasing qty to ${newQty} unlocks tier volume discounts and amortizes the ${project.costEstimate.setupCostEgp} EGP setup fee.
• 2) Switching to ${altMaterial} lowers material cost with fast availability in Cairo & 6th of October.
Click below to apply:`,
      suggestedAction: {
        type: 'update_estimate',
        labelEn: `Apply ${altMaterial} & Qty ${newQty}`,
        labelAr: `تطبيق ${altMaterial} وكمية ${newQty} قطعة`,
        material: altMaterial,
        quantity: newQty,
      },
    };
  }

  if (lower.includes('service') || lower.includes('categor') || lower.includes('offer') || lower.includes('خدم') || lower.includes('تصنيف') || lower.includes('بتعملوا ايه')) {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'answer',
      reply: isArabicText
        ? `تقدم منصة مصنعك حالياً 3 مسارات تصنيع داخل مصر:
• **الطباعة ثلاثية الأبعاد (STL/OBJ/3MF/STEP):** تبدأ من 85 ج.م للقطعة.
• **التشغيل الآلي CNC (STE/STEP/STP/STL):** يبدأ من 390 ج.م للقطعة.
• **طباعة الملابس (تيشيرت وهودي - PNG/SVG/PDF):** تبدأ من 140 ج.م على قطن مصري 220 جرام، و295 ج.م للهودي 340 جرام.`
        : `Masna3ak currently offers 3 manufacturing tracks in Egypt:
• **3D Printing (STL/OBJ/3MF/STEP):** starts at 85 EGP/unit.
• **CNC Machining (STE/STEP/STP/STL):** starts at 390 EGP/unit.
• **Apparel Printing (T-Shirts & Hoodies - PNG/SVG/PDF):** starts at 140 EGP/unit (220 GSM cotton) and 295 EGP/unit (340 GSM hoodie).`,
      suggestedAction: null,
    };
  }

  if (lower.includes('issue') || lower.includes('warn') || lower.includes('print') || lower.includes('fix') || lower.includes('مشكلة') || lower.includes('عيوب') || lower.includes('تعديل') || trimmed === '2' || trimmed === '٢') {
    const firstIssue = issues[0];
    if (firstIssue) {
      return {
        engineMode: 'deterministic-fallback',
        branch: 'answer',
        reply: isArabicText
          ? `أهم ملاحظة مرصودة في (${project.fileName}): "${firstIssue.titleAr || firstIssue.name}".
• السبب: ${firstIssue.descriptionAr || firstIssue.description}
• الحل: ${firstIssue.suggestedCorrectionAr || firstIssue.suggestedCorrection}`
          : `Primary finding in ${project.fileName}: "${firstIssue.name}".
• Detail: ${firstIssue.description}
• Fix: ${firstIssue.suggestedCorrection}`,
        suggestedAction: null,
      };
    }
  }

  if (lower.includes('cnc') || lower.includes('compare') || lower.includes('مقارنة') || lower.includes('أفضل')) {
    return {
      engineMode: 'deterministic-fallback',
      branch: 'answer',
      reply: isArabicText
        ? `مقارنة سريعة لتصميمك "${project.title}":
• **الطباعة ثلاثية الأبعاد:** أوفر للكميات الصغيرة (1–15 قطعة) بدون رسوم تجهيز عالية، ومناسبة للأشكال المجوفة.
• **التفريز CNC:** أفضل للكميات الأكبر أو عند الحاجة لصلابة المعادن ودقة حتى ±0.005 مم.`
        : `Process trade-off for "${project.title}":
• **3D Printing:** Lower setup cost for small batches (1–15 pcs) and complex internal geometries.
• **CNC Machining:** Superior isotropic metal strength and ±0.005 mm tolerances for higher loads or larger runs.`,
      suggestedAction: null,
    };
  }

  // Fallback with conversational memory reference if user asked something unspecific
  const memoryHint = lastAssistantText
    ? isArabicText
      ? 'تحب نكمل في السعر ولا العيوب ولا ترشيح المصانع؟'
      : 'Would you like to check pricing, DFM fixes, or Egyptian workshops?'
    : isArabicText
    ? 'اسألني عن السعر، الخامات، عيوب التصميم، أو الورش في مصر.'
    : 'Ask me about pricing, materials, DFM issues, or Egyptian workshops.';

  return {
    engineMode: 'deterministic-fallback',
    branch: 'ask',
    reply: isArabicText
      ? `أنا جاهز لمساعدتك في "${project.title}" (الأبعاد: ${boundingBox}، التكلفة الحالية: ${project.costEstimate.totalPriceEgp.toLocaleString()} ج.م). ${memoryHint}`
      : `Ready to help with "${project.title}" (${boundingBox}, est. ${project.costEstimate.totalPriceEgp.toLocaleString()} EGP). ${memoryHint}`,
    suggestedAction: null,
  };
}
