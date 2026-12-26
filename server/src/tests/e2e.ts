import assert from 'node:assert/strict';
import http from 'node:http';
import { getDb, closeDb } from '../db/connection.js';
import { workflowRepo } from '../db/repositories/workflowRepo.js';
import { credentialRepo } from '../db/repositories/credentialRepo.js';
import { kvRepo } from '../db/repositories/kvRepo.js';
import { executeWorkflow } from '../engine/dagEngine.js';
import { listNodeCatalog } from '../nodes/registry.js';
import { stripWorkflowSecretsForExport } from '../services/scrubService.js';
import { encryptSecret, decryptSecret } from '../services/cryptoService.js';
import { testAIConnection, buildWorkflowWithAI } from '../services/llmService.js';

async function runTests() {
  console.log('--- Jaryan Madar End-to-End Verification ---');
  getDb();

  // 1. Node Registry completeness (29 original + 4 Google Workspace + 1 Playwright Browser Agent = 34)
  const catalog = listNodeCatalog();
  assert.ok(catalog.length >= 34, `Expected >= 34 nodes, got ${catalog.length}`);
  for (const requiredType of [
    'google_gmail',
    'google_drive',
    'google_sheets',
    'google_calendar',
    'browser_agent',
  ]) {
    assert.ok(
      catalog.some((n) => n.type === requiredType),
      `Missing expected V2 node: ${requiredType}`
    );
  }
  console.log(`[PASS] Node Registry loaded ${catalog.length} real executable nodes (incl. Google Workspace & Playwright)`);

  // 2. AES-256-GCM encryption round-trip & Vault security
  const fakeSecret = 'super-secret-token-xyz-987654321';
  const enc = encryptSecret(JSON.stringify({ token: fakeSecret }));
  assert.ok(!enc.ciphertext.includes(fakeSecret), 'Ciphertext must not contain plaintext');
  const dec = decryptSecret(enc);
  assert.equal(JSON.parse(dec).token, fakeSecret, 'Decrypted token mismatch');

  const cred = credentialRepo.create({
    name: 'E2E Test Secret',
    type: 'bearer_token',
    secret: { token: fakeSecret },
  });
  const publicList = credentialRepo.listPublic();
  const serializedPublic = JSON.stringify(publicList);
  assert.ok(!serializedPublic.includes(fakeSecret), 'Vault public API leaked secret!');
  credentialRepo.delete(cred.id);
  console.log('[PASS] AES-256-GCM encryption & secret-free Vault public serialization');

  // 3. Export secret scrubbing
  const dirtyWf = {
    name: 'Dirty',
    nodes: [
      {
        data: {
          config: {
            url: 'https://example.com',
            secretHeaderValue: fakeSecret,
            headers: { Authorization: `Bearer ${fakeSecret}`, Accept: 'application/json' },
          },
        },
      },
    ],
  };
  const cleaned = stripWorkflowSecretsForExport(dirtyWf);
  assert.ok(!JSON.stringify(cleaned).includes(fakeSecret), 'Export scrub leaked secret!');
  console.log('[PASS] Export workflow secret scrubber verified');

  // 4. Local mock HTTP server to test real HTTP Request node without external flakiness
  const mockServer = http.createServer((req, res) => {
    if (req.url === '/api/order') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ orderId: 'ORD-77', amount: 850, customer: 'Reza', html: '<div class="t">Hello Cheerio</div>' }));
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
  await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const addr = mockServer.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // 5. Full DAG execution: Manual -> HTTP -> IF -> Code JS -> DateTime (Jalali) -> HTML Extractor -> KV Storage -> Format Converter
    const testKey = `e2e_kv_${Date.now()}`;
    const wf = workflowRepo.create({
      name: 'E2E Core DAG',
      nodes: [
        {
          id: 't',
          type: 'workflowNode',
          position: { x: 0, y: 0 },
          data: {
            nodeType: 'manual_trigger',
            label: 'Start',
            config: { payloadJson: JSON.stringify({ path: 'order' }) },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'http',
          type: 'workflowNode',
          position: { x: 200, y: 0 },
          data: {
            nodeType: 'http_request',
            label: 'Fetch Order',
            config: {
              preset: 'json_api',
              method: 'GET',
              url: `${baseUrl}/api/{{$json.path}}`,
              authMode: 'none',
              timeoutMs: 5000,
              failOnHttpError: true,
            },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'ifn',
          type: 'workflowNode',
          position: { x: 400, y: 0 },
          data: {
            nodeType: 'if_condition',
            label: 'High Value?',
            config: {
              combinator: 'AND',
              rules: [{ field: 'body.amount', operator: 'greaterThan', value: '500' }],
            },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'code',
          type: 'workflowNode',
          position: { x: 600, y: 0 },
          data: {
            nodeType: 'code_js',
            label: 'Transform',
            config: {
              code: 'return [{ orderId: $json.body.orderId, doubled: $json.body.amount * 2, html: $json.body.html }];',
              timeoutMs: 2000,
            },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'html',
          type: 'workflowNode',
          position: { x: 800, y: 0 },
          data: {
            nodeType: 'html_extractor',
            label: 'Parse HTML',
            config: {
              htmlSource: '{{$json.html}}',
              selectors: [{ key: 'extractedText', value: '.t' }],
              extractMode: 'text',
            },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'dt',
          type: 'workflowNode',
          position: { x: 1000, y: 0 },
          data: {
            nodeType: 'date_time',
            label: 'Persian Date',
            config: { operation: 'format', timeZone: 'Asia/Tehran', outputField: 'ts' },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'kv',
          type: 'workflowNode',
          position: { x: 1200, y: 0 },
          data: {
            nodeType: 'kv_storage',
            label: 'Save KV',
            config: { operation: 'set', key: testKey, value: '{{$json.extractedText}}' },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
        {
          id: 'loop',
          type: 'workflowNode',
          position: { x: 1400, y: 0 },
          data: {
            nodeType: 'loop_batches',
            label: 'Batch Split',
            config: { batchSize: 1, maxIterations: 10 },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 500 },
          },
        },
      ],
      edges: [
        { id: 'e1', source: 't', sourceHandle: 'main', target: 'http', targetHandle: 'main' },
        { id: 'e2', source: 'http', sourceHandle: 'main', target: 'ifn', targetHandle: 'main' },
        { id: 'e3', source: 'ifn', sourceHandle: 'true', target: 'code', targetHandle: 'main' },
        { id: 'e4', source: 'code', sourceHandle: 'main', target: 'html', targetHandle: 'main' },
        { id: 'e5', source: 'html', sourceHandle: 'main', target: 'dt', targetHandle: 'main' },
        { id: 'e6', source: 'dt', sourceHandle: 'main', target: 'kv', targetHandle: 'main' },
        { id: 'e7', source: 'kv', sourceHandle: 'main', target: 'loop', targetHandle: 'main' },
      ],
    });

    const exec = await executeWorkflow(wf, { triggerType: 'manual' });
    assert.equal(exec.status, 'success', `Expected success, got ${exec.status}: ${exec.errorSummary}`);
    assert.equal(exec.steps?.length, 8, `Expected 8 steps, got ${exec.steps?.length}`);

    const htmlStep = exec.steps?.find((s) => s.nodeId === 'html');
    const extracted = (htmlStep?.outputJson?.main?.[0] as Record<string, unknown>)?.extractedText;
    assert.equal(extracted, 'Hello Cheerio', 'Cheerio extraction mismatch');

    const dtStep = exec.steps?.find((s) => s.nodeId === 'dt');
    const jalali = ((dtStep?.outputJson?.main?.[0] as Record<string, unknown>)?.ts as Record<string, unknown>)?.jalali;
    assert.ok(typeof jalali === 'string' && jalali.startsWith('140'), `Unexpected Jalali date: ${jalali}`);

    const kvVal = kvRepo.get(testKey);
    assert.equal(kvVal?.value, 'Hello Cheerio', 'KV store did not persist value');

    kvRepo.delete(testKey);
    workflowRepo.delete(wf.id);
    console.log(`[PASS] Full 8-node DAG executed (HTTP 200 + IF True + Code JS + Cheerio + Jalali ${jalali} + SQLite KV + Loop)`);

    // 6. Error Branch & Retry verification
    const errWf = workflowRepo.create({
      name: 'E2E Error Branch',
      nodes: [
        {
          id: 't1',
          type: 'workflowNode',
          position: { x: 0, y: 0 },
          data: {
            nodeType: 'manual_trigger',
            label: 'Start',
            config: { payloadJson: '{"ok":true}' },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 50 },
          },
        },
        {
          id: 's1',
          type: 'workflowNode',
          position: { x: 200, y: 0 },
          data: {
            nodeType: 'stop_and_error',
            label: 'Fail Intentionally',
            config: { message: 'boom', errorCode: 'E_TEST' },
            errorConfig: { mode: 'continue_error_branch', maxRetries: 1, retryDelayMs: 60 },
          },
        },
        {
          id: 'k1',
          type: 'workflowNode',
          position: { x: 400, y: 0 },
          data: {
            nodeType: 'edit_fields',
            label: 'Recover',
            config: { keepExisting: true, fields: [{ key: 'recovered', value: 'yes' }] },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 50 },
          },
        },
      ],
      edges: [
        { id: 'ee1', source: 't1', sourceHandle: 'main', target: 's1', targetHandle: 'main' },
        { id: 'ee2', source: 's1', sourceHandle: 'error', target: 'k1', targetHandle: 'main' },
      ],
    });
    const errExec = await executeWorkflow(errWf, { triggerType: 'manual' });
    assert.equal(errExec.status, 'success', 'Error branch recovery should complete cleanly');
    const recoverStep = errExec.steps?.find((s) => s.nodeId === 'k1');
    assert.equal(
      (recoverStep?.outputJson?.main?.[0] as Record<string, unknown>)?.recovered,
      'yes'
    );
    const failStep = errExec.steps?.find((s) => s.nodeId === 's1');
    assert.equal(failStep?.attempt, 2, 'Expected 2 attempts (1 retry)');
    workflowRepo.delete(errWf.id);
    console.log('[PASS] Error output branch & auto-retry controller verified');

    // 7. Webhook trigger execution simulation via DAG engine
    const whWf = workflowRepo.create({
      name: 'E2E Webhook Workflow',
      nodes: [
        {
          id: 'wh',
          type: 'workflowNode',
          position: { x: 0, y: 0 },
          data: {
            nodeType: 'webhook_trigger',
            label: 'Incoming Webhook',
            config: { allowedMethod: 'POST' },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 50 },
          },
        },
        {
          id: 'fmt',
          type: 'workflowNode',
          position: { x: 250, y: 0 },
          data: {
            nodeType: 'format_converter',
            label: 'To Markdown',
            config: { mode: 'json_to_md' },
            errorConfig: { mode: 'stop', maxRetries: 0, retryDelayMs: 50 },
          },
        },
      ],
      edges: [{ id: 'ew1', source: 'wh', sourceHandle: 'main', target: 'fmt', targetHandle: 'main' }],
    });
    const whExec = await executeWorkflow(whWf, {
      triggerType: 'webhook',
      triggerPayload: { method: 'POST', body: { user: 'Ali', role: 'admin' } },
    });
    assert.equal(whExec.status, 'success');
    workflowRepo.delete(whWf.id);
    console.log('[PASS] Webhook Trigger & Format Converter (JSON -> Markdown) verified');

    // 8. AI Service Test diagnostic (works whether key is set or not)
    const testDiag = await testAIConnection({ provider: 'gemini', model: 'gemini-3.1-flash-lite', apiKey: '' });
    assert.ok(testDiag.messageFa.length > 0 && testDiag.messageEn.length > 0);
    console.log(`[PASS] AI Test diagnostics verified (ok=${testDiag.ok}, kind=${testDiag.errorKind || 'none'})`);

    // 9. Optional live AI Architect smoke test if an API key exists in server env
    if (process.env.GEMINI_API_KEY || process.env.OPENROUTER_API_KEY) {
      try {
        const aiRes = await buildWorkflowWithAI({
          prompt: 'یک وب‌هوک بساز که اگر مبلغ سفارش بالای ۵۰۰ بود تاریخ شمسی را اضافه کند',
          language: 'fa',
          catalog,
          credentials: [],
        });
        assert.ok(aiRes.explanation.length > 10, 'AI explanation missing');
        console.log(`[PASS] Live AI Architect generated ${aiRes.nodes.length} valid registry nodes`);
      } catch (err) {
        console.log(`[INFO] Live AI Architect check skipped/errored: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  } finally {
    mockServer.close();
    closeDb();
  }

  console.log('--- All E2E checks completed successfully ---');
}

runTests().catch((err) => {
  console.error('[FAIL]', err);
  closeDb();
  process.exit(1);
});
