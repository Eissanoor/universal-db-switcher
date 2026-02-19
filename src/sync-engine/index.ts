/**
 * Universal DB Switcher - Sync Engine
 * v2.0: Keep source and target databases synchronized
 */

import type { IDatabaseAdapter } from '../core/base-adapter.js';
import type { DatabaseType } from '../core/types.js';
import { transformDocuments } from '../transformers/index.js';

export interface SyncOptions {
  /** Polling interval in milliseconds (default: 5000) */
  interval?: number;
  /** Track field for detecting changes (default: 'updatedAt' or '_id') */
  changeField?: string;
  /** Stop syncing after this many errors */
  maxErrors?: number;
}

export interface SyncStatus {
  running: boolean;
  lastSync?: Date;
  recordsSynced: number;
  errors: string[];
}

export class SyncEngine {
  private status: SyncStatus = {
    running: false,
    recordsSynced: 0,
    errors: [],
  };
  private intervalId?: NodeJS.Timeout;
  private lastSyncTimestamps: Map<string, Date> = new Map();

  constructor(
    private sourceAdapter: IDatabaseAdapter,
    private targetAdapter: IDatabaseAdapter,
    private sourceType: DatabaseType,
    private targetType: DatabaseType,
    private options: SyncOptions = {}
  ) {}

  /**
   * Start live synchronization
   */
  async start(): Promise<void> {
    if (this.status.running) {
      throw new Error('Sync engine is already running');
    }

    this.status.running = true;
    const interval = this.options.interval ?? 5000;

    // Initial sync
    await this.sync();

    // Set up polling
    this.intervalId = setInterval(async () => {
      if (!this.status.running) return;
      try {
        await this.sync();
      } catch (error) {
        this.status.errors.push((error as Error).message);
        if (
          this.options.maxErrors &&
          this.status.errors.length >= this.options.maxErrors
        ) {
          this.stop();
        }
      }
    }, interval);
  }

  /**
   * Stop synchronization
   */
  stop(): void {
    this.status.running = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
    }
  }

  /**
   * Get current sync status
   */
  getStatus(): SyncStatus {
    return { ...this.status };
  }

  /**
   * Perform one synchronization cycle
   */
  private async sync(): Promise<void> {
    if (!this.sourceAdapter.isConnected()) {
      await this.sourceAdapter.connect();
    }
    if (!this.targetAdapter.isConnected()) {
      await this.targetAdapter.connect();
    }

    const sourceSchema = await this.sourceAdapter.getSchema();
    const entities = this.getEntityNames(sourceSchema);

    for (const entityName of entities) {
      await this.syncEntity(entityName);
    }

    this.status.lastSync = new Date();
  }

  private async syncEntity(entityName: string): Promise<void> {
    const changeField = this.options.changeField ?? this.detectChangeField();
    const lastSync = this.lastSyncTimestamps.get(entityName);

    const query = lastSync
      ? { [changeField]: { $gt: lastSync } }
      : {};

    const data = await this.sourceAdapter.fetchData(entityName, {
      limit: 1000,
      query,
    });

    if (data.length === 0) return;

    // Transform if needed
    let transformedData = data;
    if (
      this.sourceType === 'mongodb' &&
      this.targetType !== 'mongodb'
    ) {
      transformedData = transformDocuments(data, {
        flatten: { separator: '_', maxDepth: 10 },
        arrayHandler: { stringify: true },
      });
    }

    // Upsert data (insert or update)
    await this.upsertData(entityName, transformedData);

    this.status.recordsSynced += data.length;
    this.lastSyncTimestamps.set(entityName, new Date());
  }

  private async upsertData(
    entityName: string,
    data: Record<string, unknown>[]
  ): Promise<void> {
    // For simplicity, delete and reinsert
    // In production, use proper UPSERT (INSERT ... ON DUPLICATE KEY UPDATE)
    for (const record of data) {
      try {
        await this.targetAdapter.insertData(entityName, [record]);
      } catch (error) {
        // If insert fails, try update (would need update method in adapter)
        this.status.errors.push(
          `Failed to sync ${entityName}: ${(error as Error).message}`
        );
      }
    }
  }

  private getEntityNames(schema: unknown): string[] {
    if (Array.isArray(schema)) {
      if (schema.length > 0 && 'name' in schema[0]) {
        return schema.map((s: { name: string }) => s.name);
      }
    }
    return [];
  }

  private detectChangeField(): string {
    if (this.sourceType === 'mongodb') return 'updatedAt';
    return 'updated_at';
  }
}
