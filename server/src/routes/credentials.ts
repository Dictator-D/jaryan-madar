import { Router } from 'express';
import { z } from 'zod';
import { credentialRepo } from '../db/repositories/credentialRepo.js';
import type { CredentialType } from '@jaryan-madar/shared';

export const credentialsRouter = Router();

const credTypeSchema = z.enum([
  'bearer_token',
  'api_key',
  'basic_auth',
  'telegram_bot',
  'github_token',
  'discord_bot',
  'smtp',
  'ai_key',
  'google_oauth',
  'custom',
]);

const createSchema = z.object({
  name: z.string().min(1).max(160),
  type: credTypeSchema,
  metadata: z.record(z.string()).optional(),
  secret: z.record(z.string()),
});

const updateSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  type: credTypeSchema.optional(),
  metadata: z.record(z.string()).optional(),
  secret: z.record(z.string()).optional(),
});

// NEVER return decrypted secrets in any endpoint!
credentialsRouter.get('/', (_req, res) => {
  res.json({ credentials: credentialRepo.listPublic() });
});

credentialsRouter.post('/', (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid credential payload', details: parsed.error.flatten() });
  }
  const created = credentialRepo.create({
    name: parsed.data.name,
    type: parsed.data.type as CredentialType,
    metadata: parsed.data.metadata,
    secret: parsed.data.secret,
  });
  res.status(201).json({ credential: created });
});

credentialsRouter.put('/:id', (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid credential update', details: parsed.error.flatten() });
  }
  const updated = credentialRepo.update(req.params.id, parsed.data);
  if (!updated) return res.status(404).json({ error: 'Credential not found' });
  res.json({ credential: updated });
});

credentialsRouter.delete('/:id', (req, res) => {
  const ok = credentialRepo.delete(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Credential not found' });
  res.json({ deleted: true });
});
