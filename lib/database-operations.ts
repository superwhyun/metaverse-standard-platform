// Database operations using the adapter pattern

import { DatabaseAdapter, SqlValue } from './database-adapter';

interface ConferenceRow {
  id: number;
  title: string;
  organization: string;
  location: string | null;
  description: string | null;
  start_date: string;
  end_date: string;
  is_multi_day: number;
  start_time: string | null;
  end_time: string | null;
  created_at: string;
  updated_at: string;
}

interface ConferenceReportRow {
  id: number;
  title: string;
  conference_id: number;
}

// Category operations
export const createCategoryOperations = (db: DatabaseAdapter) => ({
  getAll: async () => {
    const stmt = db.prepare('SELECT * FROM categories ORDER BY name ASC');
    return await stmt.all();
  },
  getById: async (id: number) => {
    const stmt = db.prepare('SELECT * FROM categories WHERE id = ?');
    return await stmt.get([id]);
  },
  create: async (category: { name: string; description?: string }) => {
    const stmt = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
    const result = await stmt.run([category.name, category.description]);
    return { id: result.lastInsertRowid, ...category };
  },
  update: async (id: number, category: { name: string; description?: string }) => {
    const stmt = db.prepare('UPDATE categories SET name = ?, description = ? WHERE id = ?');
    const result = await stmt.run([category.name, category.description, id]);
    if ((result.changes || 0) === 0) {
      throw new Error('Category not found or no changes made');
    }
    return { id, ...category };
  },
  delete: async (id: number) => {
    const stmt = db.prepare('DELETE FROM categories WHERE id = ?');
    const result = await stmt.run([id]);
    return (result.changes || 0) > 0;
  }
});

// Tech Analysis Report operations
export const createTechAnalysisReportOperations = (db: DatabaseAdapter) => ({
  getPaginated: async (limit: number, offset: number, search?: string, categoryName?: string) => {
    let query = 'SELECT * FROM tech_analysis_reports';
    const params: SqlValue[] = [];
    const conditions: string[] = [];

    if (search && search.trim()) {
      conditions.push('(title LIKE ? OR summary LIKE ?)');
      const searchPattern = `%${search.trim()}%`;
      params.push(searchPattern, searchPattern);
    }

    if (categoryName && categoryName !== 'all') {
      conditions.push('category_name = ?');
      params.push(categoryName);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const stmt = db.prepare(query);
    return await stmt.all(params);
  },
  getById: async (id: number) => {
    const stmt = db.prepare('SELECT * FROM tech_analysis_reports WHERE id = ?');
    return await stmt.get([id]);
  },
  getByIds: async (ids: number[]) => {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    return await db.prepare(`SELECT * FROM tech_analysis_reports WHERE id IN (${placeholders})`).all(ids);
  },
  create: async (report: { url: string; title: string; summary?: string | null; image_url?: string | null; category_name?: string | null; status?: string | null }) => {
    // Explicitly handle undefined values
    const params = [
      report.url,
      report.title,
      report.summary === undefined ? null : report.summary,
      report.image_url === undefined ? null : report.image_url,
      report.category_name === undefined ? null : report.category_name,
      report.status === undefined ? 'completed' : report.status
    ];

    const stmt = db.prepare('INSERT INTO tech_analysis_reports (url, title, summary, image_url, category_name, status) VALUES (?, ?, ?, ?, ?, ?)');
    const result = await stmt.run(params);
    return { id: result.lastInsertRowid, ...report };
  },
  update: async (id: number, report: { title?: string; summary?: string; url?: string; image_url?: string; category_name?: string; status?: string }) => {
    const fields = Object.keys(report).filter(key => report[key as keyof typeof report] !== undefined);
    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => report[field as keyof typeof report]);

    const stmt = db.prepare(`UPDATE tech_analysis_reports SET ${setClause} WHERE id = ?`);
    const result = await stmt.run([...values, id]);
    if ((result.changes || 0) === 0) {
      throw new Error('Report not found or no changes made');
    }
    return { id, ...report };
  },
  delete: async (id: number) => {
    const stmt = db.prepare('DELETE FROM tech_analysis_reports WHERE id = ?');
    const result = await stmt.run([id]);
    return (result.changes || 0) > 0;
  },
});

// Organization operations
export const createOrganizationOperations = (db: DatabaseAdapter) => ({
  getAll: async () => {
    const stmt = db.prepare('SELECT * FROM organizations ORDER BY name ASC');
    return await stmt.all();
  },
  create: async (organization: { name: string }) => {
    const stmt = db.prepare('INSERT INTO organizations (name) VALUES (?)');
    const result = await stmt.run([organization.name]);
    return { id: result.lastInsertRowid, ...organization };
  },
  delete: async (id: number) => {
    const stmt = db.prepare('DELETE FROM organizations WHERE id = ?');
    const result = await stmt.run([id]);
    return (result.changes || 0) > 0;
  }
});

// Conference operations
export const createConferenceOperations = (db: DatabaseAdapter) => {
  // Batch report lookups by conference ID instead of issuing N+1 queries.
  const attachReports = async (conferences: ConferenceRow[]) => {
    if (conferences.length === 0) return [];

    const reportsByConferenceId = new Map<number, { id: number; title: string }[]>();
    // D1 permits at most 100 bound parameters in one query.
    for (let offset = 0; offset < conferences.length; offset += 100) {
      const ids = conferences.slice(offset, offset + 100).map((conference) => conference.id);
      const placeholders = ids.map(() => '?').join(',');
      const reportStmt = db.prepare(`
        SELECT id, title, conference_id FROM reports WHERE conference_id IN (${placeholders})
      `);
      const reports = await reportStmt.all(ids) as ConferenceReportRow[];

      for (const report of reports) {
        const list = reportsByConferenceId.get(report.conference_id) ?? [];
        list.push({ id: report.id, title: report.title });
        reportsByConferenceId.set(report.conference_id, list);
      }
    }

    return conferences.map((conference) => {
      const reports = reportsByConferenceId.get(conference.id) ?? [];
      return {
        ...conference,
        startDate: conference.start_date,
        endDate: conference.end_date,
        isMultiDay: Boolean(conference.is_multi_day),
        hasReport: reports.length > 0,
        startTime: conference.start_time,
        endTime: conference.end_time,
        reports
      };
    });
  };

  return {
  getAll: async () => {
    const stmt = db.prepare(`
      SELECT * FROM conferences
      ORDER BY start_date DESC
    `);
    const conferences = await stmt.all();
    return attachReports(conferences);
  },
  getByDateRange: async (startDate: string, endDate: string) => {
    const stmt = db.prepare(`
      SELECT * FROM conferences
      WHERE (start_date <= ? AND end_date >= ?)
         OR (start_date >= ? AND start_date <= ?)
      ORDER BY start_date ASC
    `);
    const conferences = await stmt.all([endDate, startDate, startDate, endDate]);
    return attachReports(conferences);
  },
  getByMonth: async (year: number, month: number) => {
    const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
    const monthEnd = `${year}-${String(month).padStart(2, '0')}-31`;
    const stmt = db.prepare(`
      SELECT * FROM conferences
      WHERE (start_date <= ? AND end_date >= ?)
         OR (start_date >= ? AND start_date <= ?)
      ORDER BY start_date ASC
    `);
    const conferences = await stmt.all([monthEnd, monthStart, monthStart, monthEnd]);
    return attachReports(conferences);
  },
  getById: async (id: number) => {
    const stmt = db.prepare(`
      SELECT * FROM conferences WHERE id = ?
    `);
    const conference = await stmt.get([id]);
    if (conference) {
      const reportStmt = db.prepare(`
        SELECT id, title FROM reports WHERE conference_id = ?
      `);
      const reports = await reportStmt.all([conference.id]);
      return {
        ...conference,
        startDate: conference.start_date,
        endDate: conference.end_date,
        isMultiDay: Boolean(conference.is_multi_day),
        hasReport: reports.length > 0,
        startTime: conference.start_time,
        endTime: conference.end_time,
        reports: reports
      };
    }
    return conference;
  },
  create: async (conference: {
    title: string;
    organization: string;
    location?: string;
    description?: string;
    start_date: string;
    end_date: string;
    is_multi_day: boolean;
    start_time?: string;
    end_time?: string;
  }) => {
    const stmt = db.prepare(`
      INSERT INTO conferences (
        title, organization, location, description, 
        start_date, end_date, is_multi_day, start_time, end_time,
        updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);
    const result = await stmt.run([
      conference.title,
      conference.organization,
      conference.location || null,
      conference.description || null,
      conference.start_date,
      conference.end_date,
      conference.is_multi_day ? 1 : 0,
      conference.start_time || null,
      conference.end_time || null
    ]);
    return { id: result.lastInsertRowid, ...conference };
  },
  update: async (id: number, conference: Partial<{
    title: string;
    organization: string;
    location: string;
    description: string;
    start_date: string;
    end_date: string;
    is_multi_day: boolean;
    start_time: string;
    end_time: string;
  }>) => {
    const fields = Object.keys(conference).filter(key => conference[key as keyof typeof conference] !== undefined);
    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => {
      const value = conference[field as keyof typeof conference];
      if (field === 'is_multi_day') {
        return value ? 1 : 0;
      }
      return value;
    });
    const stmt = db.prepare(`
      UPDATE conferences 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);
    const result = await stmt.run([...values, id]);
    return (result.changes || 0) > 0;
  },
  delete: async (id: number) => {
    const stmt = db.prepare('DELETE FROM conferences WHERE id = ?');
    const result = await stmt.run([id]);
    return (result.changes || 0) > 0;
  }
  };
};

// Report operations
export const createReportOperations = (db: DatabaseAdapter) => ({
  // List endpoints must never pull the potentially large report body from D1.
  getSummaries: async (options: { year?: number; month?: number; limit?: number; offset?: number } = {}) => {
    const conditions: string[] = [];
    const params: SqlValue[] = [];
    if (options.year !== undefined && options.month !== undefined) {
      const start = `${options.year}-${String(options.month).padStart(2, '0')}-01`;
      const endMonth = new Date(Date.UTC(options.year, options.month, 1));
      const end = `${endMonth.getUTCFullYear()}-${String(endMonth.getUTCMonth() + 1).padStart(2, '0')}-01`;
      conditions.push('date >= ? AND date < ?');
      params.push(start, end);
    }
    const where = conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '';
    let query = `SELECT id, title, date, summary, category, organization, tags, download_url, conference_id FROM reports${where} ORDER BY date DESC, id DESC`;
    if (options.limit !== undefined) {
      query += ' LIMIT ? OFFSET ?';
      params.push(options.limit, options.offset ?? 0);
    }
    return await db.prepare(query).all(params);
  },
  countSummaries: async (options: { year?: number; month?: number } = {}) => {
    if (options.year !== undefined && options.month !== undefined) {
      const start = `${options.year}-${String(options.month).padStart(2, '0')}-01`;
      const endMonth = new Date(Date.UTC(options.year, options.month, 1));
      const end = `${endMonth.getUTCFullYear()}-${String(endMonth.getUTCMonth() + 1).padStart(2, '0')}-01`;
      const row = await db.prepare('SELECT COUNT(*) AS total FROM reports WHERE date >= ? AND date < ?').get([start, end]);
      return row?.total ?? 0;
    }
    const row = await db.prepare('SELECT COUNT(*) AS total FROM reports').get();
    return row?.total ?? 0;
  },
  getAll: async () => {
    const stmt = db.prepare('SELECT * FROM reports ORDER BY created_at DESC');
    return await stmt.all();
  },
  getById: async (id: number) => {
    const stmt = db.prepare('SELECT * FROM reports WHERE id = ?');
    return await stmt.get([id]);
  },
  create: async (report: {
    title: string;
    date?: string;
    summary?: string;
    content?: string;
    category?: string;
    organization?: string;
    tags?: string;
    download_url?: string;
    conference_id?: number;
  }) => {
    const stmt = db.prepare(`
      INSERT INTO reports (
        title, date, summary, content, category, organization, tags,
        download_url, conference_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `);
    const result = await stmt.run([
      report.title,
      report.date || null,
      report.summary || null,
      report.content || null,
      report.category || null,
      report.organization || null,
      report.tags || null,
      report.download_url || null,
      report.conference_id || null
    ]);
    return { id: result.lastInsertRowid, ...report };
  },
  update: async (id: number, report: Partial<{
    title: string;
    date: string;
    summary: string;
    content: string;
    category: string;
    organization: string;
    tags: string;
    download_url: string;
    conference_id: number;
  }>) => {
    const fields = Object.keys(report).filter(key => report[key as keyof typeof report] !== undefined);
    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => report[field as keyof typeof report]);
    const stmt = db.prepare(`
      UPDATE reports 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);
    const result = await stmt.run([...values, id]);
    if ((result.changes || 0) > 0) {
      const selectStmt = db.prepare('SELECT * FROM reports WHERE id = ?');
      return await selectStmt.get([id]);
    }
    return null;
  },
  delete: async (id: number) => {
    const stmt = db.prepare('DELETE FROM reports WHERE id = ?');
    const result = await stmt.run([id]);
    return (result.changes || 0) > 0;
  }
});

// WordCloud Stopwords operations
export const createWordcloudStopwordsOperations = (db: DatabaseAdapter) => ({
  getByLanguage: async (language: 'korean' | 'english') => {
    const stmt = db.prepare('SELECT * FROM wordcloud_stopwords WHERE language = ?');
    const result = await stmt.get([language]);
    return result;
  },
  getAll: async () => {
    const stmt = db.prepare('SELECT * FROM wordcloud_stopwords ORDER BY language');
    return await stmt.all();
  },
  updateWords: async (language: 'korean' | 'english', words: string) => {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO wordcloud_stopwords (language, words, created_at, updated_at) 
      VALUES (?, ?, COALESCE((SELECT created_at FROM wordcloud_stopwords WHERE language = ?), CURRENT_TIMESTAMP), CURRENT_TIMESTAMP)
    `);
    const result = await stmt.run([language, words, language]);
    return result.changes && result.changes > 0;
  },
  getWordsArray: async (language: 'korean' | 'english') => {
    const record = await db.prepare('SELECT words FROM wordcloud_stopwords WHERE language = ?').get([language]);
    if (record && record.words) {
      return (record.words as string).split(',').map(word => word.trim()).filter(word => word.length > 0);
    }
    return [];
  }
});

// Admin API Settings operations (singleton row, id = 1)
export const createAdminApiSettingsOperations = (db: DatabaseAdapter) => ({
  get: async () => {
    const stmt = db.prepare('SELECT * FROM admin_api_settings WHERE id = 1');
    return await stmt.get();
  },
  upsert: async (settings: { openai_api_key?: string }) => {
    const existing = await db.prepare('SELECT * FROM admin_api_settings WHERE id = 1').get();
    const merged = {
      openai_api_key: settings.openai_api_key ?? existing?.openai_api_key ?? null,
    };
    const stmt = db.prepare(`
      INSERT INTO admin_api_settings (id, openai_api_key, updated_at)
      VALUES (1, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        openai_api_key = excluded.openai_api_key,
        updated_at = CURRENT_TIMESTAMP
    `);
    await stmt.run([merged.openai_api_key]);
    return merged;
  }
});

// AI model settings operations (one row per feature, see lib/ai-model-config.ts)
export const createAiModelSettingsOperations = (db: DatabaseAdapter) => ({
  getAll: async () => {
    return await db.prepare('SELECT feature, model, reasoning_effort FROM ai_model_settings').all();
  },
  upsert: async (feature: string, model: string, reasoningEffort: string) => {
    await db.prepare(`
      INSERT INTO ai_model_settings (feature, model, reasoning_effort, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(feature) DO UPDATE SET
        model = excluded.model,
        reasoning_effort = excluded.reasoning_effort,
        updated_at = CURRENT_TIMESTAMP
    `).run([feature, model, reasoningEffort]);
  }
});

// Standard Recommend Settings operations (singleton row, id = 1)
export const createStandardRecommendSettingsOperations = (db: DatabaseAdapter) => ({
  get: async () => {
    const stmt = db.prepare('SELECT * FROM standard_recommend_settings WHERE id = 1');
    return await stmt.get();
  },
  upsert: async (settings: {
    vector_store_id?: string;
    last_synced_at?: string;
    last_sync_status?: string;
  }) => {
    const existing = await db.prepare('SELECT * FROM standard_recommend_settings WHERE id = 1').get();
    const merged = {
      vector_store_id: settings.vector_store_id ?? existing?.vector_store_id ?? null,
      last_synced_at: settings.last_synced_at ?? existing?.last_synced_at ?? null,
      last_sync_status: settings.last_sync_status ?? existing?.last_sync_status ?? null,
    };
    const stmt = db.prepare(`
      INSERT INTO standard_recommend_settings (id, vector_store_id, last_synced_at, last_sync_status, updated_at)
      VALUES (1, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(id) DO UPDATE SET
        vector_store_id = excluded.vector_store_id,
        last_synced_at = excluded.last_synced_at,
        last_sync_status = excluded.last_sync_status,
        updated_at = CURRENT_TIMESTAMP
    `);
    await stmt.run([merged.vector_store_id, merged.last_synced_at, merged.last_sync_status]);
    return merged;
  }
});

// Trend Insight operations
export const createTrendInsightOperations = (db: DatabaseAdapter) => ({
  getAll: async () => {
    const stmt = db.prepare('SELECT * FROM trend_insights ORDER BY created_at DESC');
    return await stmt.all();
  },
  getPaginated: async (limit: number, offset: number) => {
    const stmt = db.prepare('SELECT * FROM trend_insights ORDER BY created_at DESC LIMIT ? OFFSET ?');
    const items = await stmt.all([limit, offset]);
    const countStmt = db.prepare('SELECT COUNT(*) as total FROM trend_insights');
    const { total } = await countStmt.get();
    return { items, total };
  },
  getById: async (id: number) => {
    const stmt = db.prepare('SELECT * FROM trend_insights WHERE id = ?');
    return await stmt.get([id]);
  },
  create: async (insight: { title: string; summary?: string; pdf_url: string; thumbnail_url?: string }) => {
    const stmt = db.prepare('INSERT INTO trend_insights (title, summary, pdf_url, thumbnail_url) VALUES (?, ?, ?, ?)');
    const result = await stmt.run([insight.title, insight.summary || null, insight.pdf_url, insight.thumbnail_url || null]);
    return { id: result.lastInsertRowid, ...insight };
  },
  delete: async (id: number) => {
    const stmt = db.prepare('DELETE FROM trend_insights WHERE id = ?');
    const result = await stmt.run([id]);
    return (result.changes || 0) > 0;
  }
});
