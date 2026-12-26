import { Router } from 'express';
import { executionRepo } from '../db/repositories/executionRepo.js';
import { eventBus } from '../services/eventBus.js';

export const executionsRouter = Router();

executionsRouter.get('/', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  res.json({ executions: executionRepo.list(limit) });
});

executionsRouter.get('/:id', (req, res) => {
  const exec = executionRepo.getById(req.params.id);
  if (!exec) return res.status(404).json({ error: 'Execution not found' });
  res.json({ execution: exec });
});

executionsRouter.delete('/:id', (req, res) => {
  const ok = executionRepo.delete(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Execution not found' });
  res.json({ deleted: true });
});

executionsRouter.get('/:id/stream', (req, res) => {
  const executionId = req.params.id;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();
  res.write(': connected\n\n');

  // If execution already completed before subscriber arrived, replay final snapshot immediately
  const existing = executionRepo.getById(executionId);
  if (existing && existing.status !== 'running' && existing.status !== 'pending') {
    for (const step of existing.steps || []) {
      res.write(
        `event: node:completed\ndata: ${JSON.stringify({
          type: 'node:completed',
          executionId: existing.id,
          nodeId: step.nodeId,
          nodeName: step.nodeName,
          nodeType: step.nodeType,
          status: step.status,
          attempt: step.attempt,
          durationMs: step.durationMs,
          outputJson: step.outputJson,
          outputCount: step.outputCount,
          errorMessage: step.errorMessage,
          httpStatus: step.httpStatus,
          portUsed: step.portUsed,
          finishedAt: step.finishedAt || existing.finishedAt,
        })}\n\n`
      );
    }
    res.write(
      `event: execution:finished\ndata: ${JSON.stringify({
        type: 'execution:finished',
        executionId: existing.id,
        workflowId: existing.workflowId,
        status: existing.status,
        durationMs: existing.durationMs,
        errorSummary: existing.errorSummary,
        finishedAt: existing.finishedAt,
      })}\n\n`
    );
    res.end();
    return;
  }

  const unsub = eventBus.subscribeSSE(executionId, res);
  req.on('close', () => {
    unsub();
  });
});
