export type RedactionSummary = {
  sanitizedText: string;
  redactionCount: number;
  detectedKinds: string[];
};

const PII_PATTERNS: Array<{ kind: string; regex: RegExp; replacement: string }> = [
  {
    kind: "email",
    regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    replacement: "[REDACTED_EMAIL]",
  },
  {
    kind: "indian_phone_or_mobile",
    regex: /(?:\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/g,
    replacement: "[REDACTED_PHONE]",
  },
  {
    kind: "intl_phone",
    regex: /\+\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g,
    replacement: "[REDACTED_PHONE]",
  },
  {
    kind: "aadhaar_12digit",
    regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    replacement: "[REDACTED_GOV_ID]",
  },
  {
    kind: "pan_token",
    regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
    replacement: "[REDACTED_GOV_ID]",
  },
  {
    kind: "hospital_record_id",
    regex: /\b(?:MRN|UHID|CRN|IP\s*No|OPD\s*No|Hospital\s*(?:No|ID|#)|Patient\s*ID)\s*[:#-]?\s*[A-Z0-9/-]{3,20}\b/gi,
    replacement: "[REDACTED_RECORD_ID]",
  },
  {
    kind: "explicit_name_field",
    regex: /\b(?:Patient\s*Name|Name|Father'?s?\s*Name|Mother'?s?\s*Name|Spouse)\s*[:=-]\s*[^\n,;]{2,60}/gi,
    replacement: "[REDACTED_NAME]",
  },
  {
    kind: "salutation_name",
    regex: /\b(?:Mr|Mrs|Ms|Miss|Shri|Smt|Kumari)\.?\s+[A-Z][a-z]{1,30}(?:\s+[A-Z][a-z]{1,30}){0,2}/g,
    replacement: "[REDACTED_NAME]",
  },
  {
    kind: "dob_field",
    regex: /\b(?:DOB|Date of Birth|Born)\s*[:=-]?\s*\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/gi,
    replacement: "[REDACTED_DOB]",
  },
  {
    kind: "address_field",
    regex: /\b(?:Address|Residence|House\s*No)\s*[:=-]\s*[^\n]{4,100}/gi,
    replacement: "[REDACTED_ADDRESS]",
  },
  {
    kind: "age_90_plus",
    regex: /\b(?:9\d|10\d|11\d)\s*(?:-?\s*years?\s*-?\s*old|yrs?\s*old|yo|y\/o)\b/gi,
    replacement: "[AGE_90_PLUS]",
  },
];

/**
 * ADR-008 De-identification / PII Stripping Gate.
 * Strips patient identifiers before any payload is persisted for external AI dispatch.
 * Never logs or returns raw matched identifier text.
 */
export function deidentifyText(input: string): RedactionSummary {
  if (!input) {
    return { sanitizedText: "", redactionCount: 0, detectedKinds: [] };
  }
  let sanitized = input;
  let redactionCount = 0;
  const detectedKinds = new Set<string>();

  for (const rule of PII_PATTERNS) {
    sanitized = sanitized.replace(rule.regex, () => {
      redactionCount += 1;
      detectedKinds.add(rule.kind);
      return rule.replacement;
    });
  }

  return {
    sanitizedText: sanitized,
    redactionCount,
    detectedKinds: Array.from(detectedKinds),
  };
}

/**
 * Recursively sanitises arbitrary plain strings inside a JSON-compatible object before AI dispatch.
 */
export function deidentifyPayload<T>(payload: T): { sanitized: T; redactionCount: number; detectedKinds: string[] } {
  let totalCount = 0;
  const kinds = new Set<string>();

  const walk = (val: unknown): unknown => {
    if (typeof val === "string") {
      const res = deidentifyText(val);
      totalCount += res.redactionCount;
      for (const k of res.detectedKinds) kinds.add(k);
      return res.sanitizedText;
    }
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        out[k] = walk(v);
      }
      return out;
    }
    return val;
  };

  return {
    sanitized: walk(payload) as T,
    redactionCount: totalCount,
    detectedKinds: Array.from(kinds),
  };
}

/** Quick pre-submit warning check for forms without modifying user input cleanly. */
export function detectIdentifierWarnings(fields: string[]): string[] {
  const kinds = new Set<string>();
  for (const f of fields) {
    if (!f) continue;
    const res = deidentifyText(f);
    for (const k of res.detectedKinds) kinds.add(k);
  }
  return Array.from(kinds);
}
