import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { workflowRepo } from '../db/repositories/workflowRepo.js';
import { executionRepo } from '../db/repositories/executionRepo.js';
import { credentialRepo } from '../db/repositories/credentialRepo.js';
import { kvRepo } from '../db/repositories/kvRepo.js';
import { cronService } from '../services/cronService.js';
import { stripWorkflowSecretsForExport } from '../services/scrubService.js';
import { executeWorkflow } from '../engine/dagEngine.js';

export const workflowsRouter = Router();

const workflowBodySchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  active: z.boolean().optional(),
  nodes: z.array(z.any()).optional(),
  edges: z.array(z.any()).optional(),
});

workflowsRouter.get('/stats', (_req, res) => {
  const all = workflowRepo.list();
  const execStats = executionRepo.getStats();
  res.json({
    totalWorkflows: all.length,
    activeWorkflows: all.filter((w) => w.active).length,
    totalExecutions: execStats.totalExecutions,
    successRate: execStats.successRate,
    avgDurationMs: execStats.avgDurationMs,
    credentialsCount: credentialRepo.count(),
    kvKeysCount: kvRepo.count(),
    recentExecutions: executionRepo.list(10),
  });
});

workflowsRouter.get('/', (_req, res) => {
  res.json({ workflows: workflowRepo.list() });
});

workflowsRouter.get('/:id', (req, res) => {
  const wf = workflowRepo.getById(req.params.id);
  if (!wf) return res.status(404).json({ error: 'Workflow not found' });
  res.json({ workflow: wf });
});

workflowsRouter.post('/', (req, res) => {
  const parsed = workflowBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid workflow payload', details: parsed.error.flatten() });
  }
  const wf = workflowRepo.create({
    name: parsed.data.name,
    description: parsed.data.description,
    active: parsed.data.active,
    nodes: parsed.data.nodes || [],
    edges: parsed.data.edges || [],
  });
  cronService.syncWorkflow(wf);
  res.status(201).json({ workflow: wf });
});

workflowsRouter.put('/:id', (req, res) => {
  const parsed = workflowBodySchema.partial().safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid workflow update', details: parsed.error.flatten() });
  }
  const updated = workflowRepo.update(req.params.id, parsed.data);
  if (!updated) return res.status(404).json({ error: 'Workflow not found' });
  cronService.syncWorkflow(updated);
  res.json({ workflow: updated });
});

workflowsRouter.delete('/:id', (req, res) => {
  const ok = workflowRepo.delete(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Workflow not found' });
  cronService.removeWorkflow(req.params.id);
  res.json({ deleted: true });
});

workflowsRouter.post('/:id/duplicate', (req, res) => {
  const wf = workflowRepo.getById(req.params.id);
  if (!wf) return res.status(404).json({ error: 'Workflow not found' });
  const copy = workflowRepo.create({
    name: `${wf.name} (Copy)`,
    description: wf.description,
    active: false,
    nodes: wf.nodes,
    edges: wf.edges,
  });
  res.status(201).json({ workflow: copy });
});

workflowsRouter.get('/:id/export', (req, res) => {
  const wf = workflowRepo.getById(req.params.id);
  if (!wf) return res.status(404).json({ error: 'Workflow not found' });
  const scrubbed = stripWorkflowSecretsForExport(wf);
  res.json({
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    name: scrubbed.name,
    description: scrubbed.description,
    nodes: scrubbed.nodes,
    edges: scrubbed.edges,
  });
});

workflowsRouter.post('/import', (req, res) => {
  const parsed = workflowBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid imported JSON format', details: parsed.error.flatten() });
  }
  const clean = stripWorkflowSecretsForExport({
    nodes: parsed.data.nodes || [],
  });
  const wf = workflowRepo.create({
    name: parsed.data.name,
    description: parsed.data.description || '',
    active: false,
    nodes: clean.nodes,
    edges: parsed.data.edges || [],
  });
  res.status(201).json({ workflow: wf });
});

/** Runs workflow asynchronously while returning executionId immediately for SSE streaming */
workflowsRouter.post('/:id/run', (req, res) => {
  const wf = workflowRepo.getById(req.params.id);
  if (!wf) return res.status(404).json({ error: 'Workflow not found' });

  const executionId = crypto.randomUUID();
  const triggerPayload = req.body?.payload;
  const startNodeId = typeof req.body?.startNodeId === 'string' ? req.body.startNodeId : undefined;
  const syncMode = Boolean(req.body?.sync);

  if (syncMode) {
    executeWorkflow(wf, {
      triggerType: 'manual',
      triggerPayload,
      startNodeId,
      executionId,
    })
      .then((exec) => res.json({ execution: exec }))
      .catch((err) => res.status(500).json({ error: err instanceof Error ? err.message : String(err) }));
    return;
  }

  // Defer execution start slightly so EventSource client can subscribe cleanly
  res.status(202).json({ executionId, workflowId: wf.id });
  setTimeout(() => {
    void executeWorkflow(wf, {
      triggerType: 'manual',
      triggerPayload,
      startNodeId,
      executionId,
    });
  }, 60);
});
