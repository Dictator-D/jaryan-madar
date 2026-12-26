import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { getValidGoogleAccessToken } from '../../services/googleOAuthService.js';

export const googleCalendarNode: ServerNodeModule = {
  meta: {
    type: 'google_calendar',
    category: 'network',
    nameFa: 'تقویم گوگل',
    nameEn: 'Google Calendar',
    descriptionFa: 'دریافت رویدادهای پیش‌رو و ساخت رویداد جدید با Calendar v3 API',
    descriptionEn: 'List upcoming events and create new calendar events via Calendar v3 API',
    icon: 'CalendarDays',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'google_oauth',
        labelFa: 'حساب گوگل (OAuth2)',
        labelEn: 'Google OAuth2 Credential',
        required: true,
      },
      {
        key: 'operation',
        type: 'select',
        labelFa: 'عملیات',
        labelEn: 'Operation',
        defaultValue: 'list_events',
        options: [
          { value: 'list_events', labelFa: 'لیست رویدادهای پیش‌رو', labelEn: 'List Upcoming Events' },
          { value: 'create_event', labelFa: 'ساخت رویداد جدید', labelEn: 'Create Event' },
        ],
      },
      {
        key: 'calendarId',
        type: 'string',
        labelFa: 'شناسه تقویم',
        labelEn: 'Calendar ID',
        defaultValue: 'primary',
      },
      {
        key: 'maxResults',
        type: 'number',
        labelFa: 'حداکثر تعداد',
        labelEn: 'Max Results',
        min: 1,
        max: 50,
        defaultValue: 10,
        showWhen: { field: 'operation', values: ['list_events'] },
      },
      {
        key: 'summary',
        type: 'string',
        labelFa: 'عنوان رویداد',
        labelEn: 'Event Title',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['create_event'] },
      },
      {
        key: 'description',
        type: 'textarea',
        labelFa: 'توضیحات',
        labelEn: 'Description',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['create_event'] },
      },
      {
        key: 'startIso',
        type: 'string',
        labelFa: 'زمان شروع (ISO 8601)',
        labelEn: 'Start Time (ISO 8601)',
        supportsExpression: true,
        placeholder: '2026-12-27T10:00:00+03:30',
        showWhen: { field: 'operation', values: ['create_event'] },
      },
      {
        key: 'endIso',
        type: 'string',
        labelFa: 'زمان پایان (ISO 8601)',
        labelEn: 'End Time (ISO 8601)',
        supportsExpression: true,
        placeholder: '2026-12-27T11:00:00+03:30',
        showWhen: { field: 'operation', values: ['create_event'] },
      },
    ],
    defaultConfig: {
      operation: 'list_events',
      calendarId: 'primary',
      maxResults: 10,
      summary: '',
      description: '',
      startIso: '',
      endIso: '',
    },
  },
  async execute(config, ctx) {
    const credentialId = String(config.credentialId || '').trim();
    if (!credentialId) throw new Error('Google OAuth2 credential is required for Calendar node.');
    const token = await getValidGoogleAccessToken(credentialId);
    const first = ctx.inputItems[0] || {};
    const calendarId = String(config.calendarId || 'primary').trim();
    const op = String(config.operation || 'list_events');
    const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    if (op === 'list_events') {
      const url = new URL(base);
      url.searchParams.set('maxResults', String(Math.max(1, Math.min(50, Number(config.maxResults || 10)))));
      url.searchParams.set('singleEvents', 'true');
      url.searchParams.set('orderBy', 'startTime');
      url.searchParams.set('timeMin', new Date().toISOString());

      const resp = await fetch(url.toString(), { headers });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as { items?: WorkflowItem[]; error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Calendar API ${resp.status}`);
      return { outputs: { main: data.items || [] }, httpStatus: resp.status };
    }

    if (op === 'create_event') {
      const summary = String(ctx.resolveExpression(config.summary || 'New Event', first, 0)).trim();
      const description = String(ctx.resolveExpression(config.description || '', first, 0));
      const startIso = String(ctx.resolveExpression(config.startIso || '', first, 0)).trim();
      const endIso = String(ctx.resolveExpression(config.endIso || '', first, 0)).trim();
      if (!startIso || !endIso) throw new Error('startIso and endIso are required to create a calendar event.');

      const resp = await fetch(base, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          summary,
          description,
          start: { dateTime: startIso },
          end: { dateTime: endIso },
        }),
      });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Calendar API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    throw new Error(`Unsupported Calendar operation: ${op}`);
  },
};
