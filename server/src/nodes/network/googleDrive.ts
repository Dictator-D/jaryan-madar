import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { getValidGoogleAccessToken } from '../../services/googleOAuthService.js';

export const googleDriveNode: ServerNodeModule = {
  meta: {
    type: 'google_drive',
    category: 'network',
    nameFa: 'گوگل درایو',
    nameEn: 'Google Drive',
    descriptionFa: 'لیست، جستجو، ساخت پوشه، دانلود متادیتا/متن و آپلود فایل با Drive v3 API',
    descriptionEn: 'List, search, create folders, download text/metadata, and upload files via Drive v3 API',
    icon: 'FolderOpen',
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
        defaultValue: 'list',
        options: [
          { value: 'list', labelFa: 'لیست / جستجوی فایل‌ها', labelEn: 'List / Search Files' },
          { value: 'create_folder', labelFa: 'ساخت پوشه جدید', labelEn: 'Create Folder' },
          { value: 'upload_text', labelFa: 'آپلود فایل متنی', labelEn: 'Upload Text File' },
          { value: 'get_file', labelFa: 'دریافت فایل / متادیتا', labelEn: 'Get File Metadata' },
        ],
      },
      {
        key: 'query',
        type: 'string',
        labelFa: 'جستجو (Drive q)',
        labelEn: 'Query (Drive q)',
        supportsExpression: true,
        placeholder: "trashed = false and name contains 'report'",
        showWhen: { field: 'operation', values: ['list'] },
      },
      {
        key: 'pageSize',
        type: 'number',
        labelFa: 'تعداد نتیجه',
        labelEn: 'Page Size',
        min: 1,
        max: 100,
        defaultValue: 20,
        showWhen: { field: 'operation', values: ['list'] },
      },
      {
        key: 'name',
        type: 'string',
        labelFa: 'نام فایل یا پوشه',
        labelEn: 'File / Folder Name',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['create_folder', 'upload_text'] },
      },
      {
        key: 'content',
        type: 'textarea',
        labelFa: 'محتوای متنی فایل',
        labelEn: 'Text Content',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['upload_text'] },
      },
      {
        key: 'fileId',
        type: 'string',
        labelFa: 'شناسه فایل (File ID)',
        labelEn: 'File ID',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['get_file'] },
      },
    ],
    defaultConfig: {
      operation: 'list',
      query: 'trashed = false',
      pageSize: 20,
      name: '',
      content: '',
      fileId: '',
    },
  },
  async execute(config, ctx) {
    const credentialId = String(config.credentialId || '').trim();
    if (!credentialId) throw new Error('Google OAuth2 credential is required for Drive node.');
    const token = await getValidGoogleAccessToken(credentialId);
    const op = String(config.operation || 'list');
    const first = ctx.inputItems[0] || {};
    const base = 'https://www.googleapis.com/drive/v3';

    if (op === 'list') {
      const q = String(ctx.resolveExpression(config.query || '', first, 0)).trim();
      const pageSize = Math.max(1, Math.min(100, Number(config.pageSize || 20)));
      const url = new URL(`${base}/files`);
      url.searchParams.set('pageSize', String(pageSize));
      url.searchParams.set('fields', 'files(id,name,mimeType,size,modifiedTime,webViewLink)');
      if (q) url.searchParams.set('q', q);

      const resp = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${token}` },
      });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as { files?: WorkflowItem[]; error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Drive API ${resp.status}`);
      return { outputs: { main: data.files || [] }, httpStatus: resp.status };
    }

    if (op === 'create_folder') {
      const name = String(ctx.resolveExpression(config.name || 'New Folder', first, 0)).trim();
      const resp = await fetch(`${base}/files`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          mimeType: 'application/vnd.google-apps.folder',
        }),
      });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Drive API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    if (op === 'upload_text') {
      const name = String(ctx.resolveExpression(config.name || 'file.txt', first, 0)).trim();
      const content = String(ctx.resolveExpression(config.content || '', first, 0));
      const boundary = 'jaryan_madar_boundary';
      const body =
        `--${boundary}\r\n` +
        `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
        `${JSON.stringify({ name })}\r\n` +
        `--${boundary}\r\n` +
        `Content-Type: text/plain; charset=UTF-8\r\n\r\n` +
        `${content}\r\n--${boundary}--`;

      const resp = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Drive API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    if (op === 'get_file') {
      const fileId = String(ctx.resolveExpression(config.fileId || '', first, 0)).trim();
      if (!fileId) throw new Error('Drive fileId is required.');
      const resp = await fetch(
        `${base}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Drive API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    throw new Error(`Unsupported Drive operation: ${op}`);
  },
};
