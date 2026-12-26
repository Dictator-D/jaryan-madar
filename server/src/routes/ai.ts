import { Router } from 'express';
import { z } from 'zod';
import { listNodeCatalog } from '../nodes/registry.js';
import { credentialRepo } from '../db/repositories/credentialRepo.js';
import { executionRepo } from '../db/repositories/executionRepo.js';
import { buildWorkflowWithAI, diagnoseErrorWithAI } from '../services/llmService.js';

export const aiRouter = Router();

const buildSchema = z.object({
  prompt: z.string().min(4).max(4000),
  language: z.enum(['fa', 'en']).default('fa'),
});

const diagnoseSchema = z.object({
  executionId: z.string().optional(),
  workflowName: z.string().default('Workflow'),
  failedNodeName: z.string().default('Node'),
  failedNodeType: z.string().default('unknown'),
  errorMessage: z.string().default('Unknown error'),
  inputJson: z.any().optional(),
  language: z.enum(['fa', 'en']).default('fa'),
});

aiRouter.post('/build-workflow', async (req, res) => {
  const parsed = buildSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Prompt must be at least 4 characters.' });
  }
  try {
    const result = await buildWorkflowWithAI({
      prompt: parsed.data.prompt,
      language: parsed.data.language,
      catalog: listNodeCatalog(),
      credentials: credentialRepo.listPublic(),
    });
    res.json({ result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.includes('NO_API_KEY') ? 400 : 500;
    res.status(status).json({ error: msg });
  }
});

aiRouter.post('/diagnose-error', async (req, res) => {
  const parsed = diagnoseSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid diagnosis request' });
  }

  let { workflowName, failedNodeName, failedNodeType, errorMessage, inputJson } = parsed.data;

  if (parsed.data.executionId) {
    const exec = executionRepo.getById(parsed.data.executionId);
    if (exec) {
      workflowName = exec.workflowName;
      const errStep = (exec.steps || []).find((s) => s.status === 'error');
      if (errStep) {
        failedNodeName = errStep.nodeName;
        failedNodeType = errStep.nodeType;
        errorMessage = errStep.errorMessage || exec.errorSummary || errorMessage;
        inputJson = errStep.inputJson;
      } else if (exec.errorSummary) {
        errorMessage = exec.errorSummary;
      }
    }
  }

  try {
    const extraSecrets = credentialRepo.getAllRawSecretStrings();
    const diagnosis = await diagnoseErrorWithAI({
      language: parsed.data.language,
      workflowName,
      failedNodeName,
      failedNodeType,
      errorMessage,
      inputJson,
      extraSecrets,
    });
    res.json({ diagnosis });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.includes('NO_API_KEY') ? 400 : 500;
    res.status(status).json({ error: msg });
  }
});
