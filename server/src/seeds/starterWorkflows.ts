import { workflowRepo } from '../db/repositories/workflowRepo.js';

export function seedStarterWorkflows(): void {
  const existing = workflowRepo.list();
  if (existing.length > 0) return;

  workflowRepo.create({
    name: 'پردازش و امتیازدهی سفارش‌ها',
    description:
      'نمونه آماده: بررسی مبلغ سفارش با IF، اجرای محاسبه جاوااسکریپت، افزودن تاریخ شمسی (Asia/Tehran) و ذخیره شمارنده در حافظه ماندگار SQLite.',
    active: false,
    nodes: [
      {
        id: 'trigger_1',
        type: 'workflowNode',
        position: { x: 60, y: 180 },
        data: {
          nodeType: 'manual_trigger',
          label: 'شروع سفارش تستی',
          config: {
            payloadJson: JSON.stringify(
              {
                orderId: 'ORD-2026-409',
                customer: 'سارا محمدی',
                amount: 1450000,
                itemsCount: 3,
              },
              null,
              2
            ),
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
      {
        id: 'if_1',
        type: 'workflowNode',
        position: { x: 350, y: 180 },
        data: {
          nodeType: 'if_condition',
          label: 'سفارش ویژه (بالای ۵۰۰ هزار)؟',
          config: {
            combinator: 'AND',
            rules: [{ field: 'amount', operator: 'greaterThan', value: '500000' }],
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
      {
        id: 'code_1',
        type: 'workflowNode',
        position: { x: 650, y: 80 },
        data: {
          nodeType: 'code_js',
          label: 'محاسبه تخفیف VIP',
          config: {
            code: 'return $items.map(item => ({\n  ...item,\n  tier: "VIP",\n  discount: Math.round(Number(item.amount) * 0.1),\n  finalAmount: Math.round(Number(item.amount) * 0.9)\n}));',
            timeoutMs: 3000,
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
      {
        id: 'date_1',
        type: 'workflowNode',
        position: { x: 950, y: 80 },
        data: {
          nodeType: 'date_time',
          label: 'ثبت زمان شمسی (تهران)',
          config: {
            operation: 'format',
            inputDate: '',
            timeZone: 'Asia/Tehran',
            outputField: 'persianDate',
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
      {
        id: 'kv_1',
        type: 'workflowNode',
        position: { x: 1240, y: 80 },
        data: {
          nodeType: 'kv_storage',
          label: 'افزایش شمارنده سفارش VIP',
          config: {
            operation: 'increment',
            key: 'vip_orders_count',
            delta: 1,
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
      {
        id: 'set_1',
        type: 'workflowNode',
        position: { x: 650, y: 290 },
        data: {
          nodeType: 'edit_fields',
          label: 'برچسب سفارش عادی',
          config: {
            keepExisting: true,
            fields: [{ key: 'tier', value: 'STANDARD' }],
            removeFields: '',
            renameMap: [],
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
    ],
    edges: [
      { id: 'e1', source: 'trigger_1', sourceHandle: 'main', target: 'if_1', targetHandle: 'main', type: 'animatedEdge' },
      { id: 'e2', source: 'if_1', sourceHandle: 'true', target: 'code_1', targetHandle: 'main', type: 'animatedEdge' },
      { id: 'e3', source: 'code_1', sourceHandle: 'main', target: 'date_1', targetHandle: 'main', type: 'animatedEdge' },
      { id: 'e4', source: 'date_1', sourceHandle: 'main', target: 'kv_1', targetHandle: 'main', type: 'animatedEdge' },
      { id: 'e5', source: 'if_1', sourceHandle: 'false', target: 'set_1', targetHandle: 'main', type: 'animatedEdge' },
    ],
  });

  workflowRepo.create({
    name: 'دریافت داده API و تبدیل به Markdown',
    description:
      'نمونه آماده: ارسال درخواست واقعی HTTP سمت سرور، ویرایش فیلدها با عبارت‌های {{...}} و تبدیل نتیجه به جدول Markdown.',
    active: false,
    nodes: [
      {
        id: 't1',
        type: 'workflowNode',
        position: { x: 80, y: 180 },
        data: {
          nodeType: 'manual_trigger',
          label: 'شروع دستی',
          config: {
            payloadJson: '{\n  "postId": 1\n}',
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
      {
        id: 'h1',
        type: 'workflowNode',
        position: { x: 370, y: 180 },
        data: {
          nodeType: 'http_request',
          label: 'دریافت Todo از API',
          config: {
            preset: 'json_api',
            method: 'GET',
            url: 'https://jsonplaceholder.typicode.com/todos/{{$json.postId}}',
            authMode: 'none',
            queryParams: [],
            headers: [],
            bodyType: 'json',
            body: '',
            graphqlQuery: '',
            timeoutMs: 10000,
            failOnHttpError: true,
          },
          errorConfig: { mode: 'continue_error_branch', maxRetries: 1, retryDelayMs: 500 },
        },
      },
      {
        id: 'f1',
        type: 'workflowNode',
        position: { x: 670, y: 180 },
        data: {
          nodeType: 'edit_fields',
          label: 'استخراج عنوان و وضعیت',
          config: {
            keepExisting: false,
            fields: [
              { key: 'id', value: '{{$json.body.id}}' },
              { key: 'title', value: '{{$json.body.title}}' },
              { key: 'completed', value: '{{$json.body.completed}}' },
            ],
            removeFields: '',
            renameMap: [],
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
      {
        id: 'm1',
        type: 'workflowNode',
        position: { x: 960, y: 180 },
        data: {
          nodeType: 'format_converter',
          label: 'تبدیل به جدول Markdown',
          config: {
            mode: 'json_to_md',
            sourceField: 'data',
          },
          errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
        },
      },
    ],
    edges: [
      { id: 'ed1', source: 't1', sourceHandle: 'main', target: 'h1', targetHandle: 'main', type: 'animatedEdge' },
      { id: 'ed2', source: 'h1', sourceHandle: 'main', target: 'f1', targetHandle: 'main', type: 'animatedEdge' },
      { id: 'ed3', source: 'f1', sourceHandle: 'main', target: 'm1', targetHandle: 'main', type: 'animatedEdge' },
    ],
  });
}
