/**
 * Universal DB Switcher - Main Switch Function
 */

import type { ConnectionConfig, DatabaseType } from './core/types.js';
import { createAdapter } from './core/adapter-factory.js';
import type { IDatabaseAdapter } from './core/base-adapter.js';
import { MigrationEngine } from './migration/migration-engine.js';
import { convertSchema } from './schema-mapper/schema-mapper.js';
import type { MigrationOptions, MigrationResult } from './migration/migration-engine.js';

export interface SwitchDBOptions extends MigrationOptions {
  /** Only extract and convert schema, don't migrate data */
  schemaOnly?: boolean;
}

export interface SwitchDBResult {
  success: boolean;
  schemaExtracted?: unknown;
  schemaConverted?: unknown;
  migration?: MigrationResult;
  error?: string;
}

/**
 * Switch database: extract schema, convert, and migrate data from source to target
 */
export async function switchDB(
  sourceConfig: ConnectionConfig,
  targetConfig: ConnectionConfig,
  options: SwitchDBOptions = {}
): Promise<SwitchDBResult> {
  const result: SwitchDBResult = { success: false };

  let sourceAdapter: IDatabaseAdapter | null = null;
  let targetAdapter: IDatabaseAdapter | null = null;

  try {
    sourceAdapter = createAdapter(sourceConfig);
    targetAdapter = createAdapter(targetConfig);

    await sourceAdapter.connect();
    const sourceSchema = await sourceAdapter.getSchema();
    result.schemaExtracted = sourceSchema;

    const convertedSchema = convertSchema(
      sourceSchema,
      sourceConfig.type,
      targetConfig.type
    );
    result.schemaConverted = convertedSchema;

    if (options.schemaOnly) {
      result.success = true;
      return result;
    }

    await sourceAdapter.disconnect();

    const engine = new MigrationEngine(
      sourceAdapter,
      targetAdapter,
      sourceConfig.type,
      targetConfig.type
    );

    const migrationResult = await engine.migrate({
      batchSize: options.batchSize,
      skipSchemaCreation: options.skipSchemaCreation,
      skipTransformation: options.skipTransformation,
      detectRelationships: options.detectRelationships,
      generateJoinTables: options.generateJoinTables,
      migrateIndexes: options.migrateIndexes,
      applyConstraints: options.applyConstraints,
      incremental: options.incremental,
      changeField: options.changeField,
      lastSyncTimestamp: options.lastSyncTimestamp,
      tables: options.tables,
    });

    result.migration = migrationResult;
    result.success = migrationResult.success;
  } catch (error) {
    result.error = (error as Error).message;
    result.success = false;
  } finally {
    if (sourceAdapter?.isConnected()) {
      await sourceAdapter.disconnect();
    }
    if (targetAdapter?.isConnected()) {
      await targetAdapter.disconnect();
    }
  }

  return result;
}

/**
 * Extract schema from a database
 */
export async function extractSchema(
  config: ConnectionConfig
): Promise<unknown> {
  const adapter = createAdapter(config);
  try {
    await adapter.connect();
    const schema = await adapter.getSchema();
    return schema;
  } finally {
    await adapter.disconnect();
  }
}

/**
 * Run a raw query against a database
 */
export async function runQuery(
  config: ConnectionConfig,
  query: string,
  params?: unknown[]
): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
  const adapter = createAdapter(config);
  try {
    await adapter.connect();
    const result = await adapter.runQuery(query, params);
    return result;
  } finally {
    await adapter.disconnect();
  }
}
