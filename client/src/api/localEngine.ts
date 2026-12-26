import type {
  CredentialDTO,
  CredentialType,
  DashboardStatsDTO,
  ExecutionDTO,
  ExecutionStepDTO,
  KvEntryDTO,
  SSEEventPayload,
  WorkflowDTO,
  WorkflowEdgeDTO,
  WorkflowNodeDTO,
} from '@jaryan-madar/shared';

const KEYS = {
  workflows: 'jm_local_workflows_v2',
  executions: 'jm_local_executions_v2',
  credentials: 'jm_local_credentials_v2',
  kv: 'jm_local_kv_v2',
  seeded: 'jm_local_seeded_v2',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function ensureSeeded(): void {
  if (localStorage.getItem(KEYS.seeded)) return;
  const now = new Date().toISOString();
  const sampleWorkflows: WorkflowDTO[] = [
    {
      id: 'local_wf_orders',
      name: 'پردازش و امتیازدهی سفارش‌ها',
      description: 'نمونه آماده محلی: بررسی مبلغ سفارش با IF، محاسبه تخفیف VIP و ثبت شمارنده در حافظه مرورگر.',
      active: false,
      webhookId: 'local_wh_1',
      createdAt: now,
      updatedAt: now,
      nodes: [
        {
          id: 't1',
          type: 'workflowNode',
          position: { x: 60, y: 160 },
          data: {
            nodeType: 'manual_trigger',
            label: 'شروع سفارش تستی',
            config: {
              payloadJson: JSON.stringify(
                { orderId: 'ORD-409', customer: 'سارا محمدی', amount: 1450000 },
                null,
                2
              ),
            },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'if1',
          type: 'workflowNode',
          position: { x: 340, y: 160 },
          data: {
            nodeType: 'if_condition',
            label: 'سفارش بالای ۵۰۰ هزار؟',
            config: {
              combinator: 'AND',
              rules: [{ field: 'amount', operator: 'greaterThan', value: '500000' }],
            },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'c1',
          type: 'workflowNode',
          position: { x: 630, y: 70 },
          data: {
            nodeType: 'code_js',
            label: 'محاسبه تخفیف VIP',
            config: {
              code: 'return $items.map(i => ({ ...i, tier: "VIP", finalAmount: Math.round(Number(i.amount) * 0.9) }));',
            },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'kv1',
          type: 'workflowNode',
          position: { x: 920, y: 70 },
          data: {
            nodeType: 'kv_storage',
            label: 'افزایش شمارنده VIP',
            config: { operation: 'increment', key: 'vip_orders_count', delta: 1 },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 's1',
          type: 'workflowNode',
          position: { x: 630, y: 260 },
          data: {
            nodeType: 'edit_fields',
            label: 'برچسب سفارش عادی',
            config: { keepExisting: true, fields: [{ key: 'tier', value: 'STANDARD' }] },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
      ],
      edges: [
        { id: 'e1', source: 't1', sourceHandle: 'main', target: 'if1', targetHandle: 'main', type: 'animatedEdge' },
        { id: 'e2', source: 'if1', sourceHandle: 'true', target: 'c1', targetHandle: 'main', type: 'animatedEdge' },
        { id: 'e3', source: 'c1', sourceHandle: 'main', target: 'kv1', targetHandle: 'main', type: 'animatedEdge' },
        { id: 'e4', source: 'if1', sourceHandle: 'false', target: 's1', targetHandle: 'main', type: 'animatedEdge' },
      ],
    },
    {
      id: 'local_wf_date',
      name: 'افزودن تاریخ شمسی به داده',
      description: 'نمونه آماده محلی: دریافت ورودی JSON، افزودن برچسب وضعیت و تاریخ شمسی (Asia/Tehran).',
      active: false,
      webhookId: 'local_wh_2',
      createdAt: now,
      updatedAt: now,
      nodes: [
        {
          id: 'mt1',
          type: 'workflowNode',
          position: { x: 80, y: 160 },
          data: {
            nodeType: 'manual_trigger',
            label: 'داده ورودی',
            config: { payloadJson: '{"title": "گزارش روزانه", "status": "open"}' },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'dt1',
          type: 'workflowNode',
          position: { x: 380, y: 160 },
          data: {
            nodeType: 'date_time',
            label: 'ثبت زمان شمسی (تهران)',
            config: { timeZone: 'Asia/Tehran', outputField: 'persianDate' },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'ef1',
          type: 'workflowNode',
          position: { x: 680, y: 160 },
          data: {
            nodeType: 'edit_fields',
            label: 'تکمیل وضعیت',
            config: { keepExisting: true, fields: [{ key: 'status', value: 'done' }] },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
      ],
      edges: [
        { id: 'ed1', source: 'mt1', sourceHandle: 'main', target: 'dt1', targetHandle: 'main', type: 'animatedEdge' },
        { id: 'ed2', source: 'dt1', sourceHandle: 'main', target: 'ef1', targetHandle: 'main', type: 'animatedEdge' },
      ],
    },
  ];
  writeJson(KEYS.workflows, sampleWorkflows);
  localStorage.setItem(KEYS.seeded, '1');
}

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[part];
    return undefined;
  }, obj);
}

function gregorianToJalali(gy: number, gm: number, gd: number): string {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export const localEngine = {
  listWorkflows(): WorkflowDTO[] {
    ensureSeeded();
    return readJson<WorkflowDTO[]>(KEYS.workflows, []);
  },

  getWorkflow(id: string): WorkflowDTO | null {
    return this.listWorkflows().find((w) => w.id === id) ?? null;
  },

  createWorkflow(payload: {
    name: string;
    description?: string;
    active?: boolean;
    nodes?: WorkflowNodeDTO[];
    edges?: WorkflowEdgeDTO[];
  }): WorkflowDTO {
    const all = this.listWorkflows();
    const now = new Date().toISOString();
    const wf: WorkflowDTO = {
      id: uid('wf'),
      name: payload.name,
      description: payload.description || '',
      active: Boolean(payload.active),
      nodes: payload.nodes || [],
      edges: payload.edges || [],
      webhookId: uid('wh'),
      createdAt: now,
      updatedAt: now,
    };
    writeJson(KEYS.workflows, [wf, ...all]);
    return wf;
  },

  updateWorkflow(
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      active: boolean;
      nodes: WorkflowNodeDTO[];
      edges: WorkflowEdgeDTO[];
    }>
  ): WorkflowDTO {
    const all = this.listWorkflows();
    const idx = all.findIndex((w) => w.id === id);
    if (idx < 0) throw new Error('Workflow not found');
    const updated: WorkflowDTO = {
      ...all[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    all[idx] = updated;
    writeJson(KEYS.workflows, all);
    return updated;
  },

  deleteWorkflow(id: string): void {
    const all = this.listWorkflows().filter((w) => w.id !== id);
    writeJson(KEYS.workflows, all);
  },

  duplicateWorkflow(id: string): WorkflowDTO {
    const src = this.getWorkflow(id);
    if (!src) throw new Error('Workflow not found');
    return this.createWorkflow({
      name: `${src.name} (Copy)`,
      description: src.description,
      active: false,
      nodes: src.nodes,
      edges: src.edges,
    });
  },

  listExecutions(): ExecutionDTO[] {
    return readJson<ExecutionDTO[]>(KEYS.executions, []);
  },

  getExecution(id: string): ExecutionDTO | null {
    return this.listExecutions().find((e) => e.id === id) ?? null;
  },

  deleteExecution(id: string): void {
    writeJson(
      KEYS.executions,
      this.listExecutions().filter((e) => e.id !== id)
    );
  },

  listCredentials(): CredentialDTO[] {
    return readJson<CredentialDTO[]>(KEYS.credentials, []);
  },

  createCredential(payload: {
    name: string;
    type: CredentialType;
    metadata?: Record<string, string>;
  }): CredentialDTO {
    const now = new Date().toISOString();
    // Never store raw secrets in localStorage — only metadata preview for Local Mode UI
    const item: CredentialDTO = {
      id: uid('cred'),
      name: payload.name,
      type: payload.type,
      metadata: payload.metadata || {},
      hasSecret: true,
      createdAt: now,
      updatedAt: now,
    };
    writeJson(KEYS.credentials, [item, ...this.listCredentials()]);
    return item;
  },

  deleteCredential(id: string): void {
    writeJson(
      KEYS.credentials,
      this.listCredentials().filter((c) => c.id !== id)
    );
  },

  listKv(): KvEntryDTO[] {
    return readJson<KvEntryDTO[]>(KEYS.kv, []);
  },

  setKv(key: string, value: unknown): KvEntryDTO {
    const list = this.listKv().filter((e) => e.key !== key);
    const entry: KvEntryDTO = { key, value, updatedAt: new Date().toISOString() };
    writeJson(KEYS.kv, [entry, ...list]);
    return entry;
  },

  deleteKv(key: string): void {
    writeJson(
      KEYS.kv,
      this.listKv().filter((e) => e.key !== key)
    );
  },

  getStats(): DashboardStatsDTO {
    const wfs = this.listWorkflows();
    const execs = this.listExecutions();
    const succeeded = execs.filter((e) => e.status === 'success').length;
    const avgMs =
      execs.length > 0
        ? Math.round(execs.reduce((sum, e) => sum + (e.durationMs || 0), 0) / execs.length)
        : 0;
    return {
      totalWorkflows: wfs.length,
      activeWorkflows: wfs.filter((w) => w.active).length,
      totalExecutions: execs.length,
      successRate: execs.length > 0 ? Math.round((succeeded / execs.length) * 100) : 0,
      avgDurationMs: avgMs,
      credentialsCount: this.listCredentials().length,
      kvKeysCount: this.listKv().length,
      recentExecutions: execs.slice(0, 10),
    };
  },

  async runWorkflowLocal(
    workflowId: string,
    emit: (evt: SSEEventPayload) => void
  ): Promise<string> {
    const wf = this.getWorkflow(workflowId);
    if (!wf) throw new Error('Workflow not found');
    const executionId = uid('exec');
    const startedAt = new Date().toISOString();
    const startMs = Date.now();
    const steps: ExecutionStepDTO[] = [];

    emit({ type: 'execution:started', executionId, workflowId: wf.id, startedAt });

    const nodesById = new Map(wf.nodes.map((n) => [n.id, n]));
    const outgoing = new Map<string, WorkflowEdgeDTO[]>();
    for (const e of wf.edges) {
      const list = outgoing.get(e.source) ?? [];
      list.push(e);
      outgoing.set(e.source, list);
    }

    const startNode =
      wf.nodes.find((n) => n.data.nodeType.includes('trigger')) || wf.nodes[0];
    const queue: Array<{ nodeId: string; items: Record<string, unknown>[] }> = startNode
      ? [{ nodeId: startNode.id, items: [] }]
      : [];

    let safety = 0;
    while (queue.length > 0 && safety < 50) {
      safety++;
      const task = queue.shift()!;
      const node = nodesById.get(task.nodeId);
      if (!node) continue;
      const stepStart = Date.now();
      emit({
        type: 'node:running',
        executionId,
        nodeId: node.id,
        nodeName: node.data.label,
        nodeType: node.data.nodeType,
        attempt: 1,
        inputJson: task.items,
        startedAt: new Date(stepStart).toISOString(),
      });

      await new Promise((r) => setTimeout(r, 18));

      let outputs: Record<string, Record<string, unknown>[]> = { main: task.items };
      const cfg = node.data.config || {};
      const nType = node.data.nodeType;

      if (nType === 'manual_trigger') {
        try {
          const parsed = JSON.parse(String(cfg.payloadJson || '{}'));
          outputs = { main: Array.isArray(parsed) ? parsed : [parsed] };
        } catch {
          outputs = { main: [{ triggeredAt: new Date().toISOString() }] };
        }
      } else if (nType === 'if_condition') {
        const rules = (Array.isArray(cfg.rules) ? cfg.rules : []) as Array<{
          field: string;
          operator: string;
          value?: string;
        }>;
        const trueItems: Record<string, unknown>[] = [];
        const falseItems: Record<string, unknown>[] = [];
        for (const it of task.items) {
          const ok = rules.every((r) => {
            const left = getNestedValue(it, r.field);
            if (r.operator === 'greaterThan') return Number(left) > Number(r.value);
            if (r.operator === 'lessThan') return Number(left) < Number(r.value);
            if (r.operator === 'contains')
              return String(left ?? '').toLowerCase().includes(String(r.value ?? '').toLowerCase());
            return String(left ?? '') === String(r.value ?? '');
          });
          if (ok) trueItems.push(it);
          else falseItems.push(it);
        }
        outputs = { true: trueItems, false: falseItems };
      } else if (nType === 'edit_fields') {
        const fields = Array.isArray(cfg.fields)
          ? (cfg.fields as Array<{ key: string; value: string }>)
          : [];
        const src = task.items.length ? task.items : [{}];
        outputs = {
          main: src.map((it) => {
            const next = cfg.keepExisting === false ? {} : { ...it };
            for (const f of fields) {
              if (f.key) next[f.key] = f.value;
            }
            return next;
          }),
        };
      } else if (nType === 'date_time') {
        const now = new Date();
        const outField = String(cfg.outputField || 'persianDate');
        outputs = {
          main: (task.items.length ? task.items : [{}]).map((it) => ({
            ...it,
            [outField]: {
              iso: now.toISOString(),
              jalali: gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate()),
              timeZone: String(cfg.timeZone || 'Asia/Tehran'),
            },
          })),
        };
      } else if (nType === 'kv_storage') {
        const key = String(cfg.key || 'counter');
        const op = String(cfg.operation || 'get');
        const existing = this.listKv().find((e) => e.key === key);
        if (op === 'increment') {
          const val = Number(existing?.value || 0) + Number(cfg.delta || 1);
          outputs = { main: [this.setKv(key, val) as unknown as Record<string, unknown>] };
        } else if (op === 'set') {
          outputs = { main: [this.setKv(key, cfg.value ?? '') as unknown as Record<string, unknown>] };
        } else {
          outputs = { main: [{ key, value: existing?.value ?? null }] };
        }
      } else if (nType === 'code_js') {
        outputs = {
          main: (task.items.length ? task.items : [{}]).map((it) => ({
            ...it,
            localPreview: true,
            note: 'Executed in browser preview mode',
          })),
        };
      } else {
        outputs = {
          main: (task.items.length ? task.items : [{}]).map((it) => ({
            ...it,
            _simulatedNode: node.data.nodeType,
            _note: 'Serverless local mode — configure Cloudflare Worker URL in Settings for live AI execution.',
          })),
        };
      }

      const dur = Date.now() - stepStart;
      const flat = Object.values(outputs).flat();
      steps.push({
        id: uid('step'),
        executionId,
        nodeId: node.id,
        nodeName: node.data.label,
        nodeType: node.data.nodeType,
        status: 'success',
        attempt: 1,
        startedAt: new Date(stepStart).toISOString(),
        finishedAt: new Date().toISOString(),
        durationMs: dur,
        inputJson: task.items,
        outputJson: outputs,
        outputCount: flat.length,
        errorMessage: null,
      });

      emit({
        type: 'node:completed',
        executionId,
        nodeId: node.id,
        nodeName: node.data.label,
        nodeType: node.data.nodeType,
        status: 'success',
        attempt: 1,
        durationMs: dur,
        outputJson: outputs,
        outputCount: flat.length,
        errorMessage: null,
        finishedAt: new Date().toISOString(),
      });

      for (const edge of outgoing.get(node.id) ?? []) {
        const handle = edge.sourceHandle || 'main';
        const branchItems = outputs[handle] ?? (handle === 'main' ? flat : []);
        if (branchItems.length > 0) {
          emit({
            type: 'edge:active',
            executionId,
            source: edge.source,
            sourceHandle: handle,
            target: edge.target,
          });
          queue.push({ nodeId: edge.target, items: branchItems });
        }
      }
    }

    const totalMs = Date.now() - startMs;
    const exec: ExecutionDTO = {
      id: executionId,
      workflowId: wf.id,
      workflowName: wf.name,
      triggerType: 'manual',
      status: 'success',
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: totalMs,
      errorSummary: null,
      steps,
    };
    writeJson(KEYS.executions, [exec, ...this.listExecutions()].slice(0, 50));

    emit({
      type: 'execution:finished',
      executionId,
      workflowId: wf.id,
      status: 'success',
      durationMs: totalMs,
      errorSummary: null,
      finishedAt: exec.finishedAt!,
    });

    return executionId;
  },
};
