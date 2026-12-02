import {
  CncDesignSpec,
  CncFinish,
  CncMaterial,
  CncPreset,
  DesignSpec,
  Print3dDesignSpec,
  Print3dMaterial,
  Print3dPreset,
  TshirtDesignSpec,
  TshirtFontKey,
  TshirtGarment,
  TshirtGraphicKey,
  TshirtPlacement,
  TshirtPrintMethod,
  TshirtTextLine,
} from '../types';

const VALID_TSHIRT_GARMENTS: readonly TshirtGarment[] = ['tee', 'hoodie'];
const VALID_TSHIRT_FONTS: readonly TshirtFontKey[] = ['display', 'sans', 'mono', 'arabic', 'slab'];
const VALID_TSHIRT_PLACEMENTS: readonly TshirtPlacement[] = ['chest-center', 'chest-left', 'full-front', 'back'];
const VALID_TSHIRT_GRAPHICS: readonly TshirtGraphicKey[] = [
  'shark-fin',
  'wave',
  'gear',
  'star',
  'compass',
  'shield',
  'none',
];
const VALID_TSHIRT_PRINTS: readonly TshirtPrintMethod[] = ['DTG', 'DTF', 'Screen', 'Sublimation'];

const VALID_3D_PRESETS: readonly Print3dPreset[] = ['bracket', 'enclosure', 'gear', 'vase', 'phone-stand'];
const VALID_3D_MATERIALS: readonly Print3dMaterial[] = ['PLA', 'PETG', 'ABS', 'Nylon PA-CF', 'Resin'];

const VALID_CNC_PRESETS: readonly CncPreset[] = ['flange', 'bracket', 'plate', 'housing'];
const VALID_CNC_MATERIALS: readonly CncMaterial[] = ['Al 6061-T6', 'Steel 1045', 'Brass', 'Stainless 304'];
const VALID_CNC_FINISHES: readonly CncFinish[] = [
  'as-machined',
  'bead-blasted',
  'anodized-black',
  'anodized-burgundy',
];

/** IP-safety blocklist: never render copyrighted brands, logos, or show titles. */
const COPYRIGHTED_TERMS_REGEX =
  /\b(nike|adidas|puma|gucci|supreme|chanel|dior|louis\s*vuitton|balenciaga|apple|google|microsoft|marvel|disney|pixar|batman|spiderman|spider-man|superman|avengers|star\s*wars|harry\s*potter|stranger\s*things|breaking\s*bad|game\s*of\s*thrones|friends\s*tv|squid\s*game|one\s*piece|naruto|pokemon|pikachu|coca-cola|pepsi|ferrari|lamborghini|porsche|netflix|fifa|uefa|real\s*madrid|barcelona|al\s*ahly|zamalek)\b/gi;

const HEX_6_REGEX = /^#[0-9A-Fa-f]{6}$/;
const HEX_3_REGEX = /^#[0-9A-Fa-f]{3}$/;

export function sanitizeHexColor(raw: unknown, fallback = '#1B2A49'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (HEX_6_REGEX.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (HEX_3_REGEX.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function sanitizeArtworkText(raw: unknown): { text: string; ipFiltered: boolean } {
  if (typeof raw !== 'string') return { text: '', ipFiltered: false };
  let cleaned = raw
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/[\u0000-\u001F\u007F<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  let ipFiltered = false;
  if (COPYRIGHTED_TERMS_REGEX.test(cleaned)) {
    ipFiltered = true;
    COPYRIGHTED_TERMS_REGEX.lastIndex = 0;
    cleaned = cleaned.replace(COPYRIGHTED_TERMS_REGEX, 'ORIGINAL').trim();
  }

  return {
    text: cleaned.slice(0, 24),
    ipFiltered,
  };
}

function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Number(num.toFixed(2))));
}

function pickAllowed<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof raw === 'string') {
    const exact = allowed.find((item) => item.toLowerCase() === raw.trim().toLowerCase());
    if (exact) return exact;
  }
  return fallback;
}

export interface ValidationResult {
  valid: boolean;
  spec: DesignSpec | null;
  ipFiltered?: boolean;
  reason?: string;
}

/**
 * Strictly validates an untrusted JSON object against the DesignSpec schema.
 * Strips all unknown keys (by constructing a fresh object), clamps numeric ranges,
 * strips HTML/XSS vectors, and blocks copyrighted brand/show names.
 */
export function validateDesignSpec(input: unknown): ValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, spec: null, reason: 'Payload must be a plain JSON object.' };
  }

  const record = input as Record<string, unknown>;
  const category = typeof record.category === 'string' ? record.category.trim().toLowerCase() : '';

  if (category === 'tshirt') {
    const garment = pickAllowed(record.garment, VALID_TSHIRT_GARMENTS, 'tee');
    const color = sanitizeHexColor(record.color, '#1B2A49');
    const placement = pickAllowed(record.placement, VALID_TSHIRT_PLACEMENTS, 'chest-center');
    const graphic = pickAllowed(record.graphic, VALID_TSHIRT_GRAPHICS, 'none');
    const print = pickAllowed(record.print, VALID_TSHIRT_PRINTS, 'DTF');

    let ipFiltered = false;
    const rawLines = Array.isArray(record.lines) ? record.lines.slice(0, 3) : [];
    const lines: TshirtTextLine[] = [];

    for (const item of rawLines) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const lineObj = item as Record<string, unknown>;
      const sanitized = sanitizeArtworkText(lineObj.text);
      if (sanitized.ipFiltered) ipFiltered = true;
      if (!sanitized.text) continue;

      const hasArabic = /[\u0600-\u06FF]/.test(sanitized.text);
      lines.push({
        text: sanitized.text,
        font: pickAllowed(lineObj.font, VALID_TSHIRT_FONTS, hasArabic ? 'arabic' : 'display'),
        color: sanitizeHexColor(lineObj.color, '#FFFFFF'),
        size: clampNumber(lineObj.size, 0.5, 1.5, 1),
      });
    }

    const spec: TshirtDesignSpec = {
      category: 'tshirt',
      garment,
      color,
      lines,
      placement,
      graphic,
      print,
    };
    return { valid: true, spec, ipFiltered };
  }

  if (category === '3d') {
    const spec: Print3dDesignSpec = {
      category: '3d',
      preset: pickAllowed(record.preset, VALID_3D_PRESETS, 'bracket'),
      material: pickAllowed(record.material, VALID_3D_MATERIALS, 'Nylon PA-CF'),
      color: sanitizeHexColor(record.color, '#2F343A'),
    };
    return { valid: true, spec };
  }

  if (category === 'cnc') {
    const spec: CncDesignSpec = {
      category: 'cnc',
      preset: pickAllowed(record.preset, VALID_CNC_PRESETS, 'flange'),
      material: pickAllowed(record.material, VALID_CNC_MATERIALS, 'Al 6061-T6'),
      finish: pickAllowed(record.finish, VALID_CNC_FINISHES, 'as-machined'),
    };
    return { valid: true, spec };
  }

  return { valid: false, spec: null, reason: `Unsupported category "${String(record.category)}".` };
}

export interface ExtractedChatSpec {
  cleanText: string;
  spec: DesignSpec | null;
  hadSpecTag: boolean;
  ipFiltered: boolean;
  validationReason?: string;
}

const COMPLETE_SPEC_REGEX = /<design_spec>([\s\S]*?)<\/design_spec>/gi;
const PARTIAL_TRAILING_SPEC_REGEX = /<design_spec>[\s\S]*$/i;

interface JsonSpan {
  start: number;
  end: number;
  raw: string;
}

/** Finds balanced `{...}` object substrings outside JSON string literals. */
function findJsonObjectCandidates(text: string): JsonSpan[] {
  const spans: JsonSpan[] = [];
  let i = 0;

  while (i < text.length) {
    const startIdx = text.indexOf('{', i);
    if (startIdx === -1) break;

    let depth = 0;
    let inString = false;
    let escaped = false;
    let matchedEnd = -1;

    for (let j = startIdx; j < text.length; j++) {
      const ch = text[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
        continue;
      }

      if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          matchedEnd = j + 1;
          break;
        }
      }
    }

    if (matchedEnd !== -1) {
      spans.push({
        start: startIdx,
        end: matchedEnd,
        raw: text.slice(startIdx, matchedEnd),
      });
      i = matchedEnd;
    } else {
      i = startIdx + 1;
    }
  }

  return spans;
}

/**
 * Extracts and validates `<design_spec>{...}</design_spec>` (or raw/fenced JSON specs
 * when an external host like Botpress strips XML-like tags) from AI Agent replies,
 * stripping spec payloads so raw XML/JSON never leaks into the chat UI.
 */
export function extractDesignSpecFromMessage(rawMessage: string): ExtractedChatSpec {
  if (!rawMessage || typeof rawMessage !== 'string') {
    return { cleanText: '', spec: null, hadSpecTag: false, ipFiltered: false };
  }

  let latestValidSpec: DesignSpec | null = null;
  let hadSpecTag = false;
  let ipFiltered = false;
  let validationReason: string | undefined;

  COMPLETE_SPEC_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = COMPLETE_SPEC_REGEX.exec(rawMessage)) !== null) {
    hadSpecTag = true;
    const jsonCandidate = match[1].trim();
    try {
      const parsed = JSON.parse(jsonCandidate);
      const res = validateDesignSpec(parsed);
      if (res.valid && res.spec) {
        latestValidSpec = res.spec;
        if (res.ipFiltered) ipFiltered = true;
      } else {
        validationReason = res.reason;
      }
    } catch {
      validationReason = 'Malformed JSON inside <design_spec>.';
    }
  }

  let workingText = rawMessage;

  // Fallback for hosts (e.g. Botpress AutonomousNode) that strip `<design_spec>` tags
  // and emit bare or fenced JSON objects directly.
  if (!hadSpecTag && !/<design_spec>/i.test(rawMessage) && rawMessage.includes('"category"')) {
    const matchedSpans: Array<{ start: number; end: number }> = [];
    for (const candidate of findJsonObjectCandidates(rawMessage)) {
      if (!candidate.raw.includes('"category"')) continue;
      try {
        const parsed = JSON.parse(candidate.raw);
        const res = validateDesignSpec(parsed);
        if (res.valid && res.spec) {
          latestValidSpec = res.spec;
          if (res.ipFiltered) ipFiltered = true;
          matchedSpans.push({ start: candidate.start, end: candidate.end });
        }
      } catch {
        // Ignore non-JSON or malformed candidates outside `<design_spec>` tags
      }
    }

    if (matchedSpans.length > 0) {
      let rebuilt = '';
      let cursor = 0;
      for (const span of matchedSpans) {
        rebuilt += rawMessage.slice(cursor, span.start);
        cursor = span.end;
      }
      rebuilt += rawMessage.slice(cursor);
      workingText = rebuilt.replace(/```(?:xml|json)?\s*```/gi, '');
    }
  }

  const cleanText = workingText
    .replace(/```(?:xml|json)?\s*<design_spec>[\s\S]*?<\/design_spec>\s*```/gi, '')
    .replace(COMPLETE_SPEC_REGEX, '')
    .replace(PARTIAL_TRAILING_SPEC_REGEX, '')
    .replace(/<\/?design_spec>/gi, '')
    .trim();

  return {
    cleanText,
    spec: latestValidSpec,
    hadSpecTag,
    ipFiltered,
    validationReason,
  };
}

/** Built-in verification suite for Acceptance Checklist #3 (3 malicious/malformed payloads). */
export function verifyMaliciousPayloadsSanitized(): Array<{
  caseName: string;
  passed: boolean;
  detail: string;
}> {
  const p1 = extractDesignSpecFromMessage(
    `Check this <design_spec>{"category":"tshirt","garment":"tee","color":"url(javascript:alert(1))","lines":[{"text":"<script>alert('xss')</script>Nike Air","font":"evil","color":"#fff","size":999}],"placement":"chest-center","graphic":"none","print":"DTF","__proto__":{"polluted":true},"extraSecret":"123"}</design_spec>`
  );
  const p1Spec = p1.spec as TshirtDesignSpec | null;
  const p1Passed =
    Boolean(p1Spec) &&
    !p1.cleanText.includes('<design_spec>') &&
    p1Spec!.color === '#1B2A49' &&
    !p1Spec!.lines[0].text.includes('<script>') &&
    !p1Spec!.lines[0].text.toLowerCase().includes('nike') &&
    p1Spec!.lines[0].size === 1.5 &&
    !('extraSecret' in (p1Spec as unknown as Record<string, unknown>));

  const p2 = extractDesignSpecFromMessage(
    `Result: <design_spec>{"category":"tshirt","garment":"cape","color":"#7A0F2E","lines":[{"text":"ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890","font":"mono","color":"#FFFFFF","size":-42},{"text":"L2","font":"sans","color":"#000","size":0.8},{"text":"L3","font":"sans","color":"#000","size":1},{"text":"L4_OVERFLOW","font":"sans","color":"#000","size":1}],"placement":"sleeve-illegal","graphic":"dragon","print":"Laser"}</design_spec>`
  );
  const p2Spec = p2.spec as TshirtDesignSpec | null;
  const p2Passed =
    Boolean(p2Spec) &&
    p2Spec!.garment === 'tee' &&
    p2Spec!.lines.length === 3 &&
    p2Spec!.lines[0].text.length === 24 &&
    p2Spec!.lines[0].size === 0.5 &&
    p2Spec!.placement === 'chest-center' &&
    p2Spec!.graphic === 'none' &&
    p2Spec!.print === 'DTF';

  const p3a = extractDesignSpecFromMessage(
    `Broken tag <design_spec>{"category":"nuclear-reactor","power":9000}</design_spec>`
  );
  const p3b = extractDesignSpecFromMessage(
    `Malformed JSON <design_spec>{"category":"cnc","preset":UNQUOTED_CRASH`
  );
  const p3Passed =
    p3a.spec === null &&
    !p3a.cleanText.includes('<design_spec>') &&
    p3b.spec === null &&
    !p3b.cleanText.includes('<design_spec>');

  return [
    { caseName: 'XSS + CSS url() + IP Brand + Unknown Keys', passed: p1Passed, detail: JSON.stringify(p1Spec) },
    { caseName: 'Out-of-range size + >3 lines + >24 chars + invalid enums', passed: p2Passed, detail: JSON.stringify(p2Spec) },
    { caseName: 'Unknown category + truncated/malformed JSON', passed: p3Passed, detail: `p3a=${p3a.cleanText} | p3b=${p3b.cleanText}` },
  ];
}
