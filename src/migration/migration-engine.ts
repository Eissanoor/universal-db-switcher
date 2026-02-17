/**
 * Universal DB Switcher - Migration Engine
 * v1.1: Data transformation pipeline (flatten nested objects, array→JSON)
 */

import type { IDatabaseAdapter } from '../core/base-adapter.js';
import type {
  SchemaDefinition,
  DatabaseType,
  TableSchema,
  CollectionSchema,
} from '../core/types.js';
import { convertSchema } from '../schema-mapper/schema-mapper.js';
import { transformDocuments } from '../transformers/index.js';

export interface MigrationOptions {
  batchSize?: number;
  skipSchemaCreation?: boolean;
  tables?: string[];
  /** Disable transformation pipeline for Mongo→SQL (default: false) */
  skipTransformation?: boolean;
}

export interface MigrationResult {
  success: boolean;
  tablesProcessed: string[];
  rowsMigrated: number;
  errors: string[];
}

export class MigrationEngine {
  constructor(
    private sourceAdapter: IDatabaseAdapter,
    private targetAdapter: IDatabaseAdapter,
    private sourceType: DatabaseType,
    private targetType: DatabaseType
  ) {}

  async migrate(options: MigrationOptions = {}): Promise<MigrationResult> {
    const result: MigrationResult = {
      success: true,
      tablesProcessed: [],
      rowsMigrated: 0,
      errors: [],
    };

    try {
      await this.sourceAdapter.connect();
      await this.targetAdapter.connect();

      const sourceSchema = await this.sourceAdapter.getSchema();
      const targetSchema = convertSchema(
        sourceSchema,
        this.sourceType,
        this.targetType
      );

      const entities = this.getEntityNames(sourceSchema, options.tables);

      for (const entityName of entities) {
        try {
          const count = await this.migrateEntity(
            entityName,
            sourceSchema,
            targetSchema,
            options
          );
          result.tablesProcessed.push(entityName);
          result.rowsMigrated += count;
        } catch (error) {
          result.success = false;
          result.errors.push(
            `Failed to migrate ${entityName}: ${(error as Error).message}`
          );
        }
      }
    } catch (error) {
      result.success = false;
      result.errors.push((error as Error).message);
    } finally {
      await this.sourceAdapter.disconnect();
      await this.targetAdapter.disconnect();
    }

    return result;
  }

  private getEntityNames(
    schema: SchemaDefinition,
    filter?: string[]
  ): string[] {
    const names = this.isTableSchema(schema)
      ? schema.map((t) => t.name)
      : schema.map((c) => c.name);

    if (filter && filter.length > 0) {
      return names.filter((n) => filter.includes(n));
    }
    return names;
  }

  private isTableSchema(
    schema: SchemaDefinition
  ): schema is TableSchema[] {
    return (
      schema.length > 0 &&
      'columns' in schema[0]
    );
  }

  private async migrateEntity(
    entityName: string,
    sourceSchema: SchemaDefinition,
    targetSchema: SchemaDefinition,
    options: MigrationOptions
  ): Promise<number> {
    const batchSize = options.batchSize ?? 1000;
    let totalMigrated = 0;
    let offset = 0;

    const targetEntityName = this.getTargetEntityName(
      entityName,
      sourceSchema,
      targetSchema
    );

    if (
      !options.skipSchemaCreation &&
      this.targetType !== 'mongodb' &&
      'createTable' in this.targetAdapter &&
      typeof this.targetAdapter.createTable === 'function'
    ) {
      const tableSchema = (targetSchema as TableSchema[]).find(
        (t) => t.name === targetEntityName
      );
      if (tableSchema) {
        await (this.targetAdapter as { createTable: (t: TableSchema) => Promise<void> }).createTable(tableSchema);
      }
    }

    while (true) {
      let data = await this.sourceAdapter.fetchData(entityName, {
        limit: batchSize,
        offset,
      });

      if (data.length === 0) break;

      if (
        !options.skipTransformation &&
        this.sourceType === 'mongodb' &&
        this.targetType !== 'mongodb'
      ) {
        data = transformDocuments(data, {
          flatten: { separator: '_', maxDepth: 10 },
          arrayHandler: { stringify: true },
        });
      }

      const inserted = await this.targetAdapter.insertData(
        targetEntityName,
        data,
        targetSchema
      );

      totalMigrated += inserted;
      offset += batchSize;

      if (data.length < batchSize) break;
    }

    return totalMigrated;
  }

  private getTargetEntityName(
    sourceName: string,
    sourceSchema: SchemaDefinition,
    targetSchema: SchemaDefinition
  ): string {
    if (this.sourceType === 'mongodb' && this.targetType !== 'mongodb') {
      const targetTable = (targetSchema as TableSchema[]).find(
        (t) => t.name.toLowerCase() === sourceName.toLowerCase().replace(/[^a-z0-9]/g, '_')
      );
      return targetTable?.name ?? sourceName.replace(/[^a-zA-Z0-9_]/g, '_');
    }
    return sourceName;
  }
}
