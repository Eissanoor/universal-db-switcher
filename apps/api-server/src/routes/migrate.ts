import { Router } from 'express';
import {
  startMigration,
  getJobStatus,
} from '../controllers/migrateController.js';

const router = Router();

// Start a new migration job
router.post('/migrate', startMigration);

// Get job status/progress
router.get('/job/:id', getJobStatus);

export default router;

