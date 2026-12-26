import { Router, type Request, type Response } from 'express';
import { workflowRepo } from '../db/repositories/workflowRepo.js';
import { webhookService } from '../services/webhookService.js';
import { executeWorkflow } from '../engine/dagEngine.js';

export const webhooksRouter = Router();

webhooksRouter.get('/:webhookId/latest', (req, res) => {
  const capture = webhookService.getLatestCapture(req.params.webhookId);
  res.json({ capture });
});

async function handleIncomingWebhook(req: Request, res: Response): Promise<void> {
  const webhookId = req.params.webhookId;
  const wf = workflowRepo.getByWebhookId(webhookId);
  if (!wf) {
    res.status(404).json({ error: 'Webhook endpoint not found' });
    return;
  }

  const whNode = wf.nodes.find((n) => n.data?.nodeType === 'webhook_trigger');
  const allowedMethod = String(whNode?.data?.config?.allowedMethod || 'ANY').toUpperCase();
  if (allowedMethod !== 'ANY' && req.method.toUpperCase() !== allowedMethod) {
    res.status(405).json({ error: `Method ${req.method} not allowed. Expected ${allowedMethod}.` });
    return;
  }

  const secretName = String(whNode?.data?.config?.secretHeaderName || '').trim().toLowerCase();
  const secretVal = String(whNode?.data?.config?.secretHeaderValue || '');
  if (secretName && secretVal) {
    const incomingVal = String(req.headers[secretName] || '');
    if (incomingVal !== secretVal) {
      res.status(401).json({ error: 'Invalid webhook secret header.' });
      return;
    }
  }

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    headers[k] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
  }
  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.query)) {
    query[k] = Array.isArray(v) ? v.join(', ') : String(v ?? '');
  }

  const capture = webhookService.recordCapture({
    webhookId,
    method: req.method,
    headers,
    query,
    body: req.body ?? {},
  });

  const shouldRun = req.query.run !== 'false';
  if (shouldRun && wf.nodes.length > 0) {
    const exec = await executeWorkflow(wf, {
      triggerType: 'webhook',
      triggerPayload: {
        method: capture.method,
        query: capture.query,
        headers: capture.headers,
        body: capture.body,
        receivedAt: capture.receivedAt,
      },
    });
    res.status(200).json({
      received: true,
      webhookId,
      executionId: exec.id,
      status: exec.status,
      durationMs: exec.durationMs,
    });
    return;
  }

  res.status(200).json({ received: true, webhookId, captured: true });
}

webhooksRouter.get('/:webhookId', handleIncomingWebhook);
webhooksRouter.post('/:webhookId', handleIncomingWebhook);
webhooksRouter.put('/:webhookId', handleIncomingWebhook);
