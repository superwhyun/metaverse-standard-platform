import type { DatabaseAdapter } from './database-adapter';
import { createAiModelSettingsOperations } from './database-operations';
import {
  AI_FEATURES,
  DEFAULT_AI_MODEL_SETTINGS,
  mergeAiModelSettings,
  type AiFeature,
  type AiModelSetting,
  type AiModelSettings,
} from './ai-model-config';

/**
 * Load all per-feature model settings. If the table is missing (migration
 * 0003 not applied yet) or unreadable, AI features keep working on defaults.
 */
export async function getAiModelSettings(db: DatabaseAdapter): Promise<AiModelSettings> {
  try {
    const rows = await createAiModelSettingsOperations(db).getAll();
    return mergeAiModelSettings(rows);
  } catch (error) {
    console.warn('[ai-model-settings] falling back to defaults:', error instanceof Error ? error.message : error);
    return { ...DEFAULT_AI_MODEL_SETTINGS };
  }
}

export async function getAiModelSetting(db: DatabaseAdapter, feature: AiFeature): Promise<AiModelSetting> {
  const settings = await getAiModelSettings(db);
  return settings[feature];
}

export async function saveAiModelSettings(db: DatabaseAdapter, settings: AiModelSettings): Promise<void> {
  const operations = createAiModelSettingsOperations(db);
  for (const feature of AI_FEATURES) {
    const { model, reasoningEffort } = settings[feature];
    await operations.upsert(feature, model, reasoningEffort);
  }
}
