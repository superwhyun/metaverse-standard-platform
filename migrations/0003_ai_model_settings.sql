-- Per-feature AI model / reasoning settings edited in 관리자 설정 > API 설정.
-- Features without a row fall back to DEFAULT_AI_MODEL_SETTINGS in lib/ai-model-config.ts.
CREATE TABLE IF NOT EXISTS ai_model_settings (
  feature TEXT PRIMARY KEY,
  model TEXT NOT NULL,
  reasoning_effort TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
