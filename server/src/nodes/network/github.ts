import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';

export const githubNode: ServerNodeModule = {
  meta: {
    type: 'github_api',
    category: 'network',
    nameFa: 'گیت‌هاب (GitHub API)',
    nameEn: 'GitHub',
    descriptionFa: 'خواندن مخازن، ایشوها، کامیت‌ها و ساخت ایشوی جدید با توکن رمزنگاری‌شده',
    descriptionEn: 'Real GitHub REST API integration (read repos, issues, commits, create issue)',
    icon: 'Github',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'github_token',
        labelFa: 'توکن دسترسی گیت‌هاب (PAT)',
        labelEn: 'GitHub Personal Access Token',
        required: true,
      },
      {
        key: 'operation',
        type: 'select',
        labelFa: 'عملیات',
        labelEn: 'Operation',
        defaultValue: 'getRepo',
        options: [
          { value: 'getRepo', labelFa: 'دریافت اطلاعات مخزن', labelEn: 'Get Repository' },
          { value: 'listIssues', labelFa: 'لیست ایشوها', labelEn: 'List Issues' },
          { value: 'listCommits', labelFa: 'لیست کامیت‌ها', labelEn: 'List Commits' },
          { value: 'createIssue', labelFa: 'ساخت ایشوی جدید', labelEn: 'Create Issue' },
        ],
      },
      {
        key: 'owner',
        type: 'string',
        labelFa: 'مالک مخزن (Owner)',
        labelEn: 'Repository Owner',
        supportsExpression: true,
        placeholder: 'octocat',
        required: true,
      },
      {
        key: 'repo',
        type: 'string',
        labelFa: 'نام مخزن (Repo)',
        labelEn: 'Repository Name',
        supportsExpression: true,
        placeholder: 'hello-world',
        required: true,
      },
      {
        key: 'issueTitle',
        type: 'string',
        labelFa: 'عنوان ایشو',
        labelEn: 'Issue Title',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['createIssue'] },
      },
      {
        key: 'issueBody',
        type: 'textarea',
        labelFa: 'متن ایشو',
        labelEn: 'Issue Body',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['createIssue'] },
      },
    ],
    defaultConfig: {
      operation: 'getRepo',
      owner: '',
      repo: '',
      issueTitle: '',
      issueBody: '',
    },
  },
  async execute(config, ctx) {
    const cred = ctx.getCredential(String(config.credentialId || ''));
    const token = cred?.secret.token || cred?.secret.value || '';
    const first = ctx.inputItems[0] || {};
    const owner = String(ctx.resolveExpression(config.owner || '', first, 0)).trim();
    const repo = String(ctx.resolveExpression(config.repo || '', first, 0)).trim();
    if (!owner || !repo) throw new Error('GitHub owner and repo are required.');

    const op = String(config.operation || 'getRepo');
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Jaryan-Madar-Workflow-Engine',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    let url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    let method = 'GET';
    let body: string | undefined;

    if (op === 'listIssues') url += '/issues?per_page=20';
    else if (op === 'listCommits') url += '/commits?per_page=20';
    else if (op === 'createIssue') {
      if (!token) throw new Error('GitHub token credential is required to create an issue.');
      url += '/issues';
      method = 'POST';
      body = JSON.stringify({
        title: String(ctx.resolveExpression(config.issueTitle || 'New Issue', first, 0)),
        body: String(ctx.resolveExpression(config.issueBody || '', first, 0)),
      });
    }

    const resp = await fetch(url, { method, headers, body });
    ctx.setMeta({ httpStatus: resp.status });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(`GitHub API ${resp.status}: ${JSON.stringify(data).slice(0, 300)}`);
    }

    const out: WorkflowItem[] = Array.isArray(data) ? (data as WorkflowItem[]) : [data as WorkflowItem];
    return { outputs: { main: out }, httpStatus: resp.status };
  },
};
