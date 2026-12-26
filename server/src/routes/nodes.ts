import { Router } from 'express';
import { listNodeCatalog } from '../nodes/registry.js';

export const nodesRouter = Router();

nodesRouter.get('/', (_req, res) => {
  res.json({ nodes: listNodeCatalog() });
});
