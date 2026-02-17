/**
 * Universal DB Switcher - Schema Mapper
 * Converts schemas between different database formats
 * v1.1: Improved Mongo-to-SQL type mapping, array→JSON, flattened fields
 */

import type {
  DatabaseType,
  SchemaDefinition,
  TableSchema,
  ColumnSchema,
  CollectionSchema,
} from '../core/types.js';
import { SchemaError } from '../core/types.js';

export function convertSchema(
  sourceSchema: SchemaDefinition,
  sourceType: DatabaseType,
  targetType: DatabaseType
): SchemaDefinition {
  if (sourceType === targetType) {
    return sourceSchema;
  }

  if (sourceType === 'mongodb' && targetType !== 'mongodb') {
    return mongoToRelational(sourceSchema as CollectionSchema[]);
  }

  if (sourceType !== 'mongodb' && targetType === 'mongodb') {
    return relationalToMongo(sourceSchema as TableSchema[]);
  }

  if (['mysql', 'postgresql', 'sqlite'].includes(sourceType) &&
      ['mysql', 'postgresql', 'sqlite'].includes(targetType)) {
    return convertRelationalSchema(
      sourceSchema as TableSchema[],
      sourceType,
      targetType
    );
  }

  throw new SchemaError(
    `Schema conversion from ${sourceType} to ${targetType} not supported`
  );
}

/**
 * Improved Mongo type to SQL type mapping
 */
function mongoTypeToSql(mongoType: string): string {
  const map: Record<string, string> = {
    string: 'VARCHAR(500)',
    number: 'DOUBLE',
    integer: 'BIGINT',
    boolean: 'BOOLEAN',
    date: 'DATETIME',
    object: 'JSON',
    array: 'JSON',
    null: 'VARCHAR(500)',
  };
  return map[mongoType] ?? 'TEXT';
}

function mongoToRelational(collections: CollectionSchema[]): TableSchema[] {
  return collections.map((col) => ({
    name: sanitizeTableName(col.name),
    columns: Object.entries(col.fields).map(([name, type]) => ({
      name: sanitizeColumnName(name),
      type: mongoTypeToSql(type),
      nullable: true,
      primaryKey: name === '_id' || name === 'id',
    })),
  }));
}

function relationalToMongo(tables: TableSchema[]): CollectionSchema[] {
  return tables.map((table) => ({
    name: table.name,
    fields: Object.fromEntries(
      table.columns.map((col) => [col.name, sqlTypeToMongo(col.type)])
    ),
  }));
}

function convertRelationalSchema(
  tables: TableSchema[],
  _source: DatabaseType,
  target: DatabaseType
): TableSchema[] {
  return tables.map((table) => ({
    ...table,
    columns: table.columns.map((col) => ({
      ...col,
      type: normalizeSqlType(col.type, target),
    })),
  }));
}

function sanitizeTableName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, '_');
}

function sanitizeColumnName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, '_');
}

function sqlTypeToMongo(sqlType: string): string {
  const lower = sqlType.toLowerCase();
  if (lower.includes('int')) return 'integer';
  if (lower.includes('decimal') || lower.includes('float') || lower.includes('double')) return 'number';
  if (lower.includes('varchar') || lower.includes('char') || lower.includes('text')) return 'string';
  if (lower.includes('datetime') || lower.includes('timestamp') || lower.includes('date')) return 'date';
  if (lower.includes('bool')) return 'boolean';
  if (lower.includes('json')) return 'object';
  return 'string';
}

function normalizeSqlType(type: string, target: DatabaseType): string {
  const lower = type.toLowerCase();
  if (target === 'mysql') {
    if (lower.includes('serial')) return 'INT AUTO_INCREMENT';
    if (lower.includes('jsonb')) return 'JSON';
  }
  if (target === 'postgresql') {
    if (lower.includes('auto_increment')) return 'SERIAL';
    if (lower.includes('json')) return 'JSONB';
  }
  if (target === 'sqlite') {
    if (lower.includes('json')) return 'TEXT';
  }
  return type;
}
