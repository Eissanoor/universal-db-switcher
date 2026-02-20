/**
 * Universal DB Switcher - API Server
 * Express backend using core-engine
 */

import express from 'express';
import cors from 'cors';
import { switchDB, extractSchema } from '@universal-db-switcher/core-engine';
import type { ConnectionConfig } from '@universal-db-switcher/core-engine';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '2.0.0' });
});

app.post('/api/migrate', async (req, res) => {
  try {
    const { sourceConfig, targetConfig, options } = req.body;
    const result = await switchDB(
      sourceConfig as ConnectionConfig,
      targetConfig as ConnectionConfig,
      options
    );
    res.json(result);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: (error as Error).message,
    });
  }
});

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

app.listen(PORT, () => {
  console.log(`API Server running on http://localhost:${PORT}`);
});
