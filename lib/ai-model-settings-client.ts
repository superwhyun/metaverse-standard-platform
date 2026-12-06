import type { AiFeature, AiModelSetting, AiModelSettings } from './ai-model-config';

/** Browser-side lookup of the admin-configured model for one feature. */
export async function fetchAiModelSetting(feature: AiFeature): Promise<AiModelSetting> {
  const response = await fetch('/api/admin/ai-model-settings', { cache: 'no-store' });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.error || `모델 설정을 불러오지 못했습니다. (HTTP ${response.status})`);
  }
  return (result.data as AiModelSettings)[feature];
}
