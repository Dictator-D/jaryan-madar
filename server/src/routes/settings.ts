import { Router } from 'express';
import { z } from 'zod';
import { getPublicAISettings, testAIConnection, updateAISettings } from '../services/llmService.js';

export const settingsRouter = Router();

const updateSchema = z.object({
  provider: z.enum(['gemini', 'openai_compatible']).optional(),
  geminiModel: z.string().max(120).optional(),
  geminiApiKey: z.string().nullable().optional(),
  compatBaseUrl: z.string().max(300).optional(),
  compatModel: z.string().max(160).optional(),
  compatApiKey: z.string().nullable().optional(),
});

const testSchema = z.object({
  provider: z.enum(['gemini', 'openai_compatible']).optional(),
  model: z.string().max(160).optional(),
  apiKey: z.string().optional(),
  baseUrl: z.string().max(300).optional(),
});

settingsRouter.get('/ai', (_req, res) => {
  res.json({ settings: getPublicAISettings() });
});

settingsRouter.put('/ai', (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid AI settings payload', details: parsed.error.flatten() });
  }
  const updated = updateAISettings(parsed.data);
  res.json({ settings: updated });
});

settingsRouter.post('/ai/test', async (req, res) => {
  const parsed = testSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid test payload' });
  }
  const result = await testAIConnection(parsed.data);
  res.json({ result });
});
