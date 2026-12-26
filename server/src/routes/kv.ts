import { Router } from 'express';
import { z } from 'zod';
import { kvRepo } from '../db/repositories/kvRepo.js';

export const kvRouter = Router();

const setSchema = z.object({
  key: z.string().min(1).max(200),
  value: z.any(),
});

kvRouter.get('/', (req, res) => {
  const prefix = typeof req.query.prefix === 'string' ? req.query.prefix : '';
  res.json({ entries: kvRepo.list(prefix) });
});

kvRouter.post('/', (req, res) => {
  const parsed = setSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid KV entry' });
  }
  const entry = kvRepo.set(parsed.data.key, parsed.data.value);
  res.status(201).json({ entry });
});

kvRouter.delete('/:key', (req, res) => {
  const ok = kvRepo.delete(decodeURIComponent(req.params.key));
  if (!ok) return res.status(404).json({ error: 'Key not found' });
  res.json({ deleted: true });
});
