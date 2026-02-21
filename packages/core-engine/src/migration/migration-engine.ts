/**
 * Universal DB Switcher - Migration Engine
 * v2.0: Enterprise features - relationships, join tables, indexes, constraints, incremental sync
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
import { detectRelationships, generateForeignKeySQL } from '../relation-detector/index.js';
import {
  generateJoinTables,
  extractArrayFields,
  removeArrayFields,
  generateJoinTableData,
} from '../join-table-generator/index.js';
import { convertMongoIndexes, generateIndexSQL } from '../index-migrator/index.js';
import { mapConstraints, applyRequiredConstraints } from '../constraint-mapper/index.js';

export interface MigrationOptions {
  batchSize?: number;
  skipSchemaCreation?: boolean;
  tables?: string[];
  /** Disable transformation pipeline for Mongo→SQL (default: false) */
  skipTransformation?: boolean;
  /** Enable relationship detection (default: true) */
  detectRelationships?: boolean;
  /** Enable join table generation for arrays (default: true) */
  generateJoinTables?: boolean;
  /** Migrate indexes (default: true) */
  migrateIndexes?: boolean;
  /** Apply constraints (default: true) */
  applyConstraints?: boolean;
  /** Incremental migration: only migrate new/updated records */
  incremental?: boolean;
  /** Field to track for incremental migration */
  changeField?: string;
  /** Last sync timestamp for incremental migration */
  lastSyncTimestamp?: Date;
  /** Ignore duplicate key errors (MySQL: INSERT IGNORE). Default true. */
  ignoreDuplicates?: boolean;
}

export interface MigrationResult {
  success: boolean;
  tablesProcessed: string[];
  rowsMigrated: number;
  joinTablesCreated: string[];
  indexesCreated: string[];
  relationshipsDetected: number;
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
      joinTablesCreated: [],
      indexesCreated: [],
      relationshipsDetected: 0,
      errors: [],
    };

    try {
      await this.sourceAdapter.connect();
      await this.targetAdapter.connect();

      const sourceSchema = await this.sourceAdapter.getSchema();
      let targetSchema = convertSchema(
        sourceSchema,
        this.sourceType,
        this.targetType
      );

      // Apply constraints
      if (options.applyConstraints !== false && this.targetType !== 'mongodb') {
        targetSchema = mapConstraints(
          sourceSchema,
          this.targetType as 'mysql' | 'postgresql' | 'sqlite'
        ) as SchemaDefinition;
      }

      // Detect relationships
      if (options.detectRelationships !== false && this.targetType !== 'mongodb') {
        const relationships = detectRelationships(targetSchema, {});
        result.relationshipsDetected = relationships.length;

        // Apply foreign keys (if adapter supports it)
        if ('addForeignKey' in this.targetAdapter) {
          for (const rel of relationships) {
            try {
              const sql = generateForeignKeySQL(
                rel,
                this.targetType as 'mysql' | 'postgresql' | 'sqlite'
              );
              await (this.targetAdapter as { runQuery: (sql: string) => Promise<unknown> }).runQuery(sql);
            } catch (error) {
              result.errors.push(
                `Failed to add FK ${rel.fromTable}.${rel.fromColumn}: ${(error as Error).message}`
              );
            }
          }
        }
      }

      const entities = this.getEntityNames(sourceSchema, options.tables);

      for (const entityName of entities) {
        try {
          const entityResult = await this.migrateEntity(
            entityName,
            sourceSchema,
            targetSchema,
            options
          );
          result.tablesProcessed.push(entityName);
          result.rowsMigrated += entityResult.rowsMigrated;
          result.joinTablesCreated.push(...entityResult.joinTablesCreated);
          result.indexesCreated.push(...entityResult.indexesCreated);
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
    return schema.length > 0 && 'columns' in schema[0];
  }

  private async migrateEntity(
    entityName: string,
    sourceSchema: SchemaDefinition,
    targetSchema: SchemaDefinition,
    options: MigrationOptions
  ): Promise<{
    rowsMigrated: number;
    joinTablesCreated: string[];
    indexesCreated: string[];
  }> {
    const batchSize = options.batchSize ?? 1000;
    let totalMigrated = 0;
    let offset = 0;
    const joinTablesCreated: string[] = [];
    const indexesCreated: string[] = [];

    const targetEntityName = this.getTargetEntityName(
      entityName,
      sourceSchema,
      targetSchema
    );

    // Create main table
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

    // Migrate indexes
    if (options.migrateIndexes !== false && this.sourceType === 'mongodb') {
      const indexes = await this.getMongoIndexes(entityName);
      if (indexes && indexes.length > 0) {
        const sqlIndexes = convertMongoIndexes(indexes, targetEntityName);
        for (const idx of sqlIndexes) {
          try {
            const sql = generateIndexSQL(
              idx,
              targetEntityName,
              this.targetType as 'mysql' | 'postgresql' | 'sqlite'
            );
            await this.targetAdapter.runQuery(sql);
            indexesCreated.push(idx.name);
          } catch (error) {
            // Index might already exist
          }
        }
      }
    }

    // Build query for incremental migration
    const query = this.buildIncrementalQuery(options);

    while (true) {
      let data = await this.sourceAdapter.fetchData(entityName, {
        limit: batchSize,
        offset,
        query,
      });

      if (data.length === 0) break;

      // Handle join tables for arrays
      if (
        options.generateJoinTables !== false &&
        this.sourceType === 'mongodb' &&
        this.targetType !== 'mongodb'
      ) {
        for (const doc of data) {
          const arrayFields = extractArrayFields(doc as Record<string, unknown>, targetEntityName);
          if (arrayFields.length > 0) {
            const joinTables = generateJoinTables(targetEntityName, arrayFields);
            for (const joinTable of joinTables) {
              if (!joinTablesCreated.includes(joinTable.name)) {
                if ('createTable' in this.targetAdapter && typeof this.targetAdapter.createTable === 'function') {
                  await (this.targetAdapter as unknown as { createTable: (t: TableSchema) => Promise<void> }).createTable({
                    name: joinTable.name,
                    columns: joinTable.columns,
                  });
                  joinTablesCreated.push(joinTable.name);
                }
              }

              // Insert join table data
              const matchingField = arrayFields.find(
                (f) => `${targetEntityName}_${f.fieldName}` === joinTable.name
              );
              if (matchingField) {
                const parentId = doc.id || doc._id || doc[`${targetEntityName}_id`];
                const joinData = generateJoinTableData(parentId, matchingField);
                await this.targetAdapter.insertData(joinTable.name, joinData, targetSchema as SchemaDefinition, { ignoreDuplicates: options.ignoreDuplicates !== false });
              }
            }

            // Remove array fields from main document
            const arrayFieldNames = arrayFields.map((f) => f.fieldName);
            data = data.map((doc) => removeArrayFields(doc as Record<string, unknown>, arrayFieldNames));
          }
        }
      }

      // Transform data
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
        targetSchema,
        { ignoreDuplicates: options.ignoreDuplicates !== false }
      );

      totalMigrated += inserted;
      offset += batchSize;

      if (data.length < batchSize) break;
    }

    return { rowsMigrated: totalMigrated, joinTablesCreated, indexesCreated };
  }

  private async getMongoIndexes(collectionName: string): Promise<import('../index-migrator/index.js').MongoIndex[] | null> {
    if (this.sourceType !== 'mongodb' || !('getIndexes' in this.sourceAdapter)) {
      return null;
    }
    try {
      const indexes = await (this.sourceAdapter as { getIndexes: (name: string) => Promise<unknown[]> }).getIndexes(collectionName);
      return indexes as import('../index-migrator/index.js').MongoIndex[];
    } catch {
      return null;
    }
  }

  private buildIncrementalQuery(options: MigrationOptions): unknown {
    if (!options.incremental || !options.lastSyncTimestamp) {
      return undefined;
    }

    const changeField = options.changeField ?? (this.sourceType === 'mongodb' ? 'updatedAt' : 'updated_at');
    return {
      [changeField]: { $gt: options.lastSyncTimestamp },
    };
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
