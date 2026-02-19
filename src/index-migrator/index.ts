/**
 * Universal DB Switcher - Index Migrator
 * v2.0: Convert MongoDB indexes into SQL indexes
 */

import type { TableSchema, ColumnSchema } from '../core/types.js';

export interface IndexDefinition {
  name: string;
  columns: string[];
  unique: boolean;
  type?: 'btree' | 'hash' | 'text' | 'fulltext';
}

export interface MongoIndex {
  name: string;
  key: Record<string, 1 | -1 | 'text' | 'hashed'>;
  unique?: boolean;
  sparse?: boolean;
  background?: boolean;
}

/**
 * Convert MongoDB index definitions to SQL index definitions
 */
export function convertMongoIndexes(
  mongoIndexes: MongoIndex[],
  tableName: string
): IndexDefinition[] {
  return mongoIndexes.map((mongoIndex) => ({
    name: generateIndexName(tableName, mongoIndex.name, Object.keys(mongoIndex.key)),
    columns: Object.keys(mongoIndex.key),
    unique: mongoIndex.unique ?? false,
    type: inferIndexType(mongoIndex.key),
  }));
}

function generateIndexName(
  tableName: string,
  mongoName: string,
  columns: string[]
): string {
  if (mongoName && mongoName !== '_id_') {
    return `idx_${tableName}_${mongoName}`.replace(/[^a-zA-Z0-9_]/g, '_');
  }
  return `idx_${tableName}_${columns.join('_')}`.replace(/[^a-zA-Z0-9_]/g, '_');
}

function inferIndexType(
  key: Record<string, 1 | -1 | 'text' | 'hashed'>
): 'btree' | 'hash' | 'text' | 'fulltext' {
  const values = Object.values(key);
  if (values.includes('text')) return 'text';
  if (values.includes('hashed')) return 'hash';
  return 'btree';
}

/**
 * Generate CREATE INDEX SQL statement
 */
export function generateIndexSQL(
  index: IndexDefinition,
  tableName: string,
  dbType: 'mysql' | 'postgresql' | 'sqlite'
): string {
  const unique = index.unique ? 'UNIQUE ' : '';
  const columns = index.columns.map((c) => `\`${c}\``).join(', ');
  const indexName = index.name;

  if (dbType === 'mysql') {
    const type = index.type === 'fulltext' ? 'FULLTEXT' : '';
    return `CREATE ${unique}${type} INDEX \`${indexName}\` ON \`${tableName}\` (${columns})`;
  }

  if (dbType === 'postgresql') {
    const type = index.type === 'hash' ? 'USING HASH' : '';
    return `CREATE ${unique}INDEX \`${indexName}\` ON \`${tableName}\` ${type} (${columns})`.replace(/`/g, '"');
  }

  // SQLite
  return `CREATE ${unique}INDEX \`${indexName}\` ON \`${tableName}\` (${columns})`;
}

/**
 * Add indexes to table schema
 */
export function addIndexesToSchema(
  table: TableSchema,
  indexes: IndexDefinition[]
): TableSchema {
  const updatedColumns = table.columns.map((col) => {
    const index = indexes.find((idx) => idx.columns.includes(col.name));
    return {
      ...col,
      unique: col.unique || (index?.unique ?? false),
    };
  });

  return {
    ...table,
    columns: updatedColumns,
  };
}
