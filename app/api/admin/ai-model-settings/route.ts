import { NextRequest, NextResponse } from 'next/server';
import { createDatabaseAdapter } from '@/lib/database-adapter';
import { getSessionFromRequest } from '@/lib/edge-auth';
import { parseAiModelSettingsInput } from '@/lib/ai-model-config';
import { getAiModelSettings, saveAiModelSettings } from '@/lib/ai-model-settings';

export const runtime = 'edge';

async function isAdmin(request: NextRequest): Promise<boolean> {
  const session = await getSessionFromRequest(request);
  return session?.user?.role === 'admin';
}

export async function GET(request: NextRequest) {
  if (!(await isAdmin(request))) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = await createDatabaseAdapter();
    return NextResponse.json({ success: true, data: await getAiModelSettings(db) });
  } catch (error) {
    console.error('Failed to get AI model settings:', error);
    return NextResponse.json({ success: false, error: '모델 설정을 불러오지 못했습니다.' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  if (!(await isAdmin(request))) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: '요청 형식이 올바르지 않습니다.' }, { status: 400 });
  }

  const parsed = parseAiModelSettingsInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ success: false, error: parsed.error }, { status: 400 });
  }

  try {
    const db = await createDatabaseAdapter();
    await saveAiModelSettings(db, parsed.value);
    return NextResponse.json({ success: true, message: '모델 설정이 저장되었습니다.', data: parsed.value });
  } catch (error) {
    console.error('Failed to save AI model settings:', error);
    return NextResponse.json(
      { success: false, error: '모델 설정을 저장하지 못했습니다. DB 마이그레이션(0003_ai_model_settings.sql) 적용 여부를 확인하세요.' },
      { status: 500 },
    );
  }
}
