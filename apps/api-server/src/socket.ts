/**
 * Socket.IO service for migration progress events.
 * Multiple clients can subscribe to a job by joining the job room.
 */

import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';

export interface MigrationProgressPayload {
  jobId: string;
  step: string;
  percentage: number;
  message?: string;
  timestamp: string;
}

let io: Server | null = null;

const JOB_ROOM_PREFIX = 'job:';
const EVENT_MIGRATION_PROGRESS = 'migration:progress';

/**
 * Initialize Socket.IO and attach to the HTTP server.
 * Call once from index.ts after creating the HTTP server.
 */
export function initSocketServer(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    path: '/socket.io',
  });

  io.on('connection', (socket) => {
    socket.on('subscribe', (payload: { jobId: string }) => {
      const { jobId } = payload ?? {};
      if (jobId && typeof jobId === 'string') {
        const room = `${JOB_ROOM_PREFIX}${jobId}`;
        socket.join(room);
      }
    });

    socket.on('unsubscribe', (payload: { jobId: string }) => {
      const { jobId } = payload ?? {};
      if (jobId && typeof jobId === 'string') {
        socket.leave(`${JOB_ROOM_PREFIX}${jobId}`);
      }
    });
  });

  return io;
}

/**
 * Get the Socket.IO server instance (after init).
 */
export function getSocketServer(): Server | null {
  return io;
}

/**
 * Emit migration progress to all clients listening to this job.
 * Safe to call when Socket.IO is not initialized (no-op).
 */
export function emitMigrationProgress(
  jobId: string,
  step: string,
  percentage: number,
  message?: string
): void {
  if (!io) return;

  const payload: MigrationProgressPayload = {
    jobId,
    step,
    percentage,
    message,
    timestamp: new Date().toISOString(),
  };

  const room = `${JOB_ROOM_PREFIX}${jobId}`;
  io.to(room).emit(EVENT_MIGRATION_PROGRESS, payload);
}
