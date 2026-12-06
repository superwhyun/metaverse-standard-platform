// Per-feature AI model configuration shared by the server, the admin settings
// UI and the client-side report forms. Kept free of imports so it can run in
// the browser, the edge runtime and node:test alike.

export const AI_FEATURES = ['classification', 'standard_search', 'report_generation'] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export interface AiModelSetting {
  model: string;
  reasoningEffort: ReasoningEffort;
}

export type AiModelSettings = Record<AiFeature, AiModelSetting>;

export const AI_FEATURE_LABELS: Record<AiFeature, { label: string; description: string }> = {
  classification: {
    label: '기술 소식 분류',
    description: '기술 소식 등록·재분류 시 카테고리를 자동으로 고릅니다.',
  },
  standard_search: {
    label: 'AI 표준 검색',
    description: '표준 카탈로그(Vector Store)에서 요구사항에 맞는 표준을 찾습니다. file_search를 지원하는 모델이어야 합니다.',
  },
  report_generation: {
    label: '보고서 생성',
    description: '회의록 파일(VTT/PDF/DOCX)로 보고서 초안을 만듭니다. 단건·일괄 생성 모두 적용됩니다.',
  },
};

// gpt-5 / gpt-5-mini / gpt-5-nano shut down on 2026-12-11; these are OpenAI's listed replacements.
export const MODEL_SUGGESTIONS = ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol'] as const;

export const DEFAULT_AI_MODEL_SETTINGS: AiModelSettings = {
  classification: { model: 'gpt-6-luna', reasoningEffort: 'low' },
  standard_search: { model: 'gpt-6-luna', reasoningEffort: 'low' },
  report_generation: { model: 'gpt-6.2-sol', reasoningEffort: 'medium' },
};

const MODEL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/;

export function isAiFeature(value: unknown): value is AiFeature {
  return typeof value === 'string' && (AI_FEATURES as readonly string[]).includes(value);
}

export function isReasoningEffort(value: unknown): value is ReasoningEffort {
  return typeof value === 'string' && (REASONING_EFFORTS as readonly string[]).includes(value);
}

export function normalizeModelName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return MODEL_NAME_PATTERN.test(trimmed) ? trimmed : null;
}

function toSetting(model: unknown, effort: unknown): AiModelSetting | null {
  const normalizedModel = normalizeModelName(model);
  if (!normalizedModel || !isReasoningEffort(effort)) return null;
  return { model: normalizedModel, reasoningEffort: effort };
}

/** Overlay stored DB rows ({ feature, model, reasoning_effort }) on the defaults. */
export function mergeAiModelSettings(rows: readonly unknown[]): AiModelSettings {
  return rows.reduce<AiModelSettings>((settings, row) => {
    if (!row || typeof row !== 'object') return settings;
    const { feature, model, reasoning_effort: effort } = row as Record<string, unknown>;
    if (!isAiFeature(feature)) return settings;
    const setting = toSetting(model, effort);
    return setting ? { ...settings, [feature]: setting } : settings;
  }, { ...DEFAULT_AI_MODEL_SETTINGS });
}

export type ParseResult =
  | { ok: true; value: AiModelSettings }
  | { ok: false; error: string };

/** Validate an admin-submitted payload. Every feature must be present. */
export function parseAiModelSettingsInput(input: unknown): ParseResult {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '설정 값이 올바르지 않습니다.' };
  }
  const source = input as Record<string, unknown>;
  const entries: [AiFeature, AiModelSetting][] = [];

  for (const feature of AI_FEATURES) {
    const raw = source[feature];
    const { label } = AI_FEATURE_LABELS[feature];
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: `${label} 설정이 없습니다.` };
    }
    const { model, reasoningEffort } = raw as Record<string, unknown>;
    if (!normalizeModelName(model)) {
      return { ok: false, error: `${label}: 모델 이름이 올바르지 않습니다.` };
    }
    if (!isReasoningEffort(reasoningEffort)) {
      return { ok: false, error: `${label}: reasoning 값이 올바르지 않습니다.` };
    }
    entries.push([feature, toSetting(model, reasoningEffort) as AiModelSetting]);
  }

  return { ok: true, value: Object.fromEntries(entries) as AiModelSettings };
}
