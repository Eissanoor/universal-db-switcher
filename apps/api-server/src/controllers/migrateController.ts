import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import {
  createAdapter,
  MigrationEngine,
  type ConnectionConfig,
  type MigrationOptions,
  type MigrationResult,
} from '@universal-db-switcher/core-engine';
import { emitMigrationProgress } from '../socket.js';

type JobStatus = 'queued' | 'running' | 'completed' | 'failed';

interface MigrationJob {
  id: string;
  status: JobStatus;
  progress: number; // 0–100
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  result?: MigrationResult;
}

const jobs = new Map<string, MigrationJob>();

function createJob(): MigrationJob {
  const id = crypto.randomUUID();
  const job: MigrationJob = {
    id,
    status: 'queued',
    progress: 0,
    createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);
  return job;
}

export function getJob(jobId: string): MigrationJob | undefined {
  return jobs.get(jobId);
}

/**
 * POST /api/migrate
 * Starts a migration job and returns a jobId.
 */
export async function startMigration(
  req: Request,
  res: Response
): Promise<void> {
  const { sourceConfig, targetConfig, options } = req.body ?? {};

  if (!sourceConfig || !targetConfig) {
    res.status(400).json({
      success: false,
      error: 'sourceConfig and targetConfig are required',
    });
    return;
  }

  if (!sourceConfig.type || !targetConfig.type) {
    res.status(400).json({
      success: false,
      error: 'sourceConfig.type and targetConfig.type are required',
    });
    return;
  }

  const job = createJob();

  // Fire-and-forget background migration
  void runMigration(job.id, sourceConfig as ConnectionConfig, targetConfig as ConnectionConfig, options as MigrationOptions | undefined);

  res.status(202).json({ jobId: job.id });
}

async function runMigration(
  jobId: string,
  sourceConfig: ConnectionConfig,
  targetConfig: ConnectionConfig,
  options?: MigrationOptions
): Promise<void> {
  const job = jobs.get(jobId);
  if (!job) return;

  try {
    job.status = 'running';
    job.progress = 10;
    job.startedAt = new Date().toISOString();
    emitMigrationProgress(jobId, 'connecting', 10, 'Connecting to source and target databases');

    const sourceAdapter = createAdapter(sourceConfig);
    const targetAdapter = createAdapter(targetConfig);

    const engine = new MigrationEngine(
      sourceAdapter,
      targetAdapter,
      sourceConfig.type,
      targetConfig.type
    );

    emitMigrationProgress(jobId, 'migrating', 30, 'Running migration');
    const migrationResult = await engine.migrate(options ?? {});

    job.result = migrationResult;
    job.progress = 100;
    job.finishedAt = new Date().toISOString();
    job.status = migrationResult.success ? 'completed' : 'failed';

    const finalStep = migrationResult.success ? 'completed' : 'failed';
    const finalMessage = migrationResult.success
      ? `Migrated ${migrationResult.rowsMigrated} rows across ${migrationResult.tablesProcessed.length} table(s)`
      : migrationResult.errors.join('; ');
    emitMigrationProgress(jobId, finalStep, 100, finalMessage);

    if (!migrationResult.success && migrationResult.errors.length > 0) {
      job.error = migrationResult.errors.join('; ');
    }
  } catch (error) {
    job.status = 'failed';
    job.error = (error as Error).message;
    job.finishedAt = new Date().toISOString();
    emitMigrationProgress(jobId, 'failed', 100, (error as Error).message);
  }
}

/**
 * GET /api/job/:id
 * Returns job progress and status.
 */
export async function getJobStatus(
  req: Request,
  res: Response
): Promise<void> {
  const { id } = req.params;
  const job = getJob(id);

  if (!job) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }

  res.json(job);
}

