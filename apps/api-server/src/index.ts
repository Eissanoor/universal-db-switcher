/**
 * Universal DB Switcher - API Server
 * Express backend using core-engine + Socket.IO for migration progress
 */

import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { extractSchema } from '@universal-db-switcher/core-engine';
import type { ConnectionConfig } from '@universal-db-switcher/core-engine';
import migrateRouter from './routes/migrate.js';
import { initSocketServer } from './socket.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ status: 'ok', service: 'api-server', version: '2.0.0' });
});

// Migration job endpoints (/api/migrate, /api/job/:id)
app.use('/api', migrateRouter);

app.post('/api/schema', async (req, res) => {
  try {
    const { config } = req.body;
    if (!config || !config.type) {
      res.status(400).json({ error: 'Body must include config with type' });
      return;
    }
    const schema = await extractSchema(config as ConnectionConfig);
    const database = config.database ?? getDatabaseFromConnectionConfig(config);
    res.json({ database, schema });
  } catch (error) {
    res.status(500).json({
      error: (error as Error).message,
    });
  }
});

function getDatabaseFromConnectionConfig(config: ConnectionConfig): string | undefined {
  const cs = config.connectionString;
  if (!cs) return undefined;
  try {
    const url = new URL(cs.replace(/^mongodb(\+srv)?:\/\//, 'https://'));
    const path = url.pathname?.replace(/^\//, '') || '';
    return path || undefined;
  } catch {
    return undefined;
  }
}

const httpServer = http.createServer(app);
initSocketServer(httpServer);

httpServer.listen(PORT, () => {
  console.log(`API Server running on http://localhost:${PORT}`);
});
