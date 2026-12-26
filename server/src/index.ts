import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { closeDb, getDb } from './db/connection.js';
import { checkStorageHealth, getStorageBackend, supabaseSync } from './db/adapter.js';
import { listNodeTypes } from './nodes/registry.js';
import { workflowRepo } from './db/repositories/workflowRepo.js';
import { cronService } from './services/cronService.js';
import { executeWorkflow } from './engine/dagEngine.js';
import { seedStarterWorkflows } from './seeds/starterWorkflows.js';
import { nodesRouter } from './routes/nodes.js';
import { workflowsRouter } from './routes/workflows.js';
import { executionsRouter } from './routes/executions.js';
import { webhooksRouter } from './routes/webhooks.js';
import { credentialsRouter } from './routes/credentials.js';
import { kvRouter } from './routes/kv.js';
import { settingsRouter } from './routes/settings.js';
import { aiRouter } from './routes/ai.js';
import { oauthRouter } from './routes/oauth.js';

const app = express();

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Initialize SQLite, optionally hydrate from Supabase, and seed starter workflows
getDb();
void supabaseSync.hydrateLocalCache().then((res) => {
  if (res.hydrated) {
    console.log(
      `[SupabaseSync] Hydrated workflows=${res.workflows}, credentials=${res.credentials}, kv=${res.kv}`
    );
  }
  seedStarterWorkflows();
});

// Start node-cron scheduler for active schedule-triggered workflows
cronService.init(async (workflowId, payload) => {
  const wf = workflowRepo.getById(workflowId);
  if (wf && wf.active) {
    await executeWorkflow(wf, { triggerType: 'schedule', triggerPayload: payload });
  }
});

// API Routes
app.get('/api/health', async (_req, res) => {
  const dbHealth = await checkStorageHealth();
  res.json({
    ok: dbHealth.ok,
    service: 'jaryan-madar',
    storage: getStorageBackend(),
    dbHealth,
    nodesCount: listNodeTypes().length,
    scheduledJobs: cronService.getScheduledCount(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/nodes', nodesRouter);
app.use('/api/workflows', workflowsRouter);
app.use('/api/executions', executionsRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/credentials', credentialsRouter);
app.use('/api/kv', kvRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/oauth', oauthRouter);

// Serve production frontend bundle if built
if (fs.existsSync(config.clientDistPath)) {
  app.use(express.static(config.clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(config.clientDistPath, 'index.html'));
  });
}

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Jaryan Madar backend running on http://localhost:${config.port}`);
});

function shutdown() {
  cronService.stopAll();
  server.close(() => {
    closeDb();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
