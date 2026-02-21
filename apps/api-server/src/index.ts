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
    const schema = await extractSchema(config as ConnectionConfig);
    res.json({ schema });
  } catch (error) {
    res.status(500).json({
      error: (error as Error).message,
    });
  }
});

const httpServer = http.createServer(app);
initSocketServer(httpServer);

httpServer.listen(PORT, () => {
  console.log(`API Server running on http://localhost:${PORT}`);
});
