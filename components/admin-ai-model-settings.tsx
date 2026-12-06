'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AI_FEATURES,
  AI_FEATURE_LABELS,
  DEFAULT_AI_MODEL_SETTINGS,
  MODEL_SUGGESTIONS,
  REASONING_EFFORTS,
  isReasoningEffort,
  normalizeModelName,
  type AiFeature,
  type AiModelSettings,
} from '@/lib/ai-model-config';

type Status = { type: 'success' | 'error'; text: string } | null;

const MODEL_DATALIST_ID = 'ai-model-suggestions';

export function AdminAiModelSettings() {
  const [settings, setSettings] = useState<AiModelSettings>(DEFAULT_AI_MODEL_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/admin/ai-model-settings', { cache: 'no-store' });
        const result = await res.json();
        if (!res.ok || !result.success) throw new Error(result.error || `HTTP ${res.status}`);
        setSettings(result.data);
      } catch (error) {
        setStatus({
          type: 'error',
          text: `모델 설정을 불러오지 못했습니다: ${error instanceof Error ? error.message : String(error)}`,
        });
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const update = (feature: AiFeature, patch: Partial<AiModelSettings[AiFeature]>) => {
    setSettings(prev => ({ ...prev, [feature]: { ...prev[feature], ...patch } }));
    setStatus(null);
  };

  const invalidFeatures = AI_FEATURES.filter(feature => !normalizeModelName(settings[feature].model));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidFeatures.length > 0) return;

    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/admin/ai-model-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || `HTTP ${res.status}`);
      setSettings(result.data);
      setStatus({ type: 'success', text: '모델 설정이 저장되었습니다.' });
    } catch (error) {
      setStatus({ type: 'error', text: error instanceof Error ? error.message : '저장에 실패했습니다.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>AI 모델 설정</CardTitle>
        <CardDescription>
          기능별로 사용할 OpenAI 모델과 reasoning 강도를 정합니다. 지원하는 reasoning 값은 모델마다 다르니,
          바꾼 뒤에는 해당 기능을 한 번 실행해 확인하세요.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <datalist id={MODEL_DATALIST_ID}>
              {MODEL_SUGGESTIONS.map(model => <option key={model} value={model} />)}
            </datalist>

            {AI_FEATURES.map(feature => {
              const { label, description } = AI_FEATURE_LABELS[feature];
              const isInvalid = invalidFeatures.includes(feature);
              return (
                <fieldset key={feature} className="space-y-3 rounded-lg border p-4">
                  <legend className="px-1 font-medium">{label}</legend>
                  <p className="text-sm text-muted-foreground">{description}</p>
                  <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
                    <div className="space-y-1.5">
                      <Label htmlFor={`model-${feature}`}>모델</Label>
                      <Input
                        id={`model-${feature}`}
                        list={MODEL_DATALIST_ID}
                        value={settings[feature].model}
                        onChange={e => update(feature, { model: e.target.value })}
                        placeholder={DEFAULT_AI_MODEL_SETTINGS[feature].model}
                        aria-invalid={isInvalid}
                        className={isInvalid ? 'border-red-500' : undefined}
                        disabled={saving}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor={`effort-${feature}`}>Reasoning</Label>
                      <Select
                        value={settings[feature].reasoningEffort}
                        onValueChange={value => {
                          if (isReasoningEffort(value)) update(feature, { reasoningEffort: value });
                        }}
                        disabled={saving}
                      >
                        <SelectTrigger id={`effort-${feature}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {REASONING_EFFORTS.map(effort => (
                            <SelectItem key={effort} value={effort}>{effort}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  {isInvalid && (
                    <p className="text-sm text-red-600">모델 이름을 확인하세요. (영문·숫자·. _ - : / 만, 100자 이내)</p>
                  )}
                </fieldset>
              );
            })}

            {status && (
              <Alert className={status.type === 'error' ? 'border-red-200 bg-red-50' : 'border-green-200 bg-green-50'}>
                {status.type === 'error'
                  ? <AlertCircle className="h-4 w-4 text-red-600" />
                  : <CheckCircle className="h-4 w-4 text-green-600" />}
                <AlertDescription className={status.type === 'error' ? 'text-red-800' : 'text-green-800'}>
                  {status.text}
                </AlertDescription>
              </Alert>
            )}

            <Button type="submit" disabled={saving || invalidFeatures.length > 0}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {saving ? '저장 중...' : '모델 설정 저장'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
