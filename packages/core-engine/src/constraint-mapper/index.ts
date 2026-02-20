/**
 * Universal DB Switcher - Constraint Mapper
 * v2.0: Map MongoDB constraints to SQL constraints
 */

import type { TableSchema, ColumnSchema, CollectionSchema } from '../core/types.js';

export interface ConstraintMapping {
  required: boolean; // → NOT NULL
  unique: boolean; // → UNIQUE
  min?: number; // → CHECK constraint
  max?: number; // → CHECK constraint
  enum?: string[]; // → ENUM or CHECK
}

/**
 * Map MongoDB schema constraints to SQL constraints
 */
export function mapConstraints(
  sourceSchema: CollectionSchema[] | TableSchema[],
  targetType: 'mysql' | 'postgresql' | 'sqlite'
): TableSchema[] {
  if ('fields' in sourceSchema[0]) {
    return mapCollectionConstraints(
      sourceSchema as CollectionSchema[],
      targetType
    );
  }
  return mapTableConstraints(sourceSchema as TableSchema[], targetType);
}

function mapCollectionConstraints(
  collections: CollectionSchema[],
  targetType: 'mysql' | 'postgresql' | 'sqlite'
): TableSchema[] {
  return collections.map((collection) => ({
    name: collection.name,
    columns: Object.entries(collection.fields).map(([name, type]) => {
      const column: ColumnSchema = {
        name: sanitizeColumnName(name),
        type: mapMongoTypeToSQL(type, targetType),
        nullable: true, // Default, can be overridden
        unique: false,
      };

      // Apply heuristics for constraints
      if (name === '_id' || name === 'id') {
        column.primaryKey = true;
        column.nullable = false;
      }

      return column;
    }),
  }));
}

function mapTableConstraints(
  tables: TableSchema[],
  targetType: 'mysql' | 'postgresql' | 'sqlite'
): TableSchema[] {
  return tables.map((table) => ({
    ...table,
    columns: table.columns.map((col) => ({
      ...col,
      type: normalizeSQLType(col.type, targetType),
    })),
  }));
}

function mapMongoTypeToSQL(
  mongoType: string,
  targetType: 'mysql' | 'postgresql' | 'sqlite'
): string {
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

  const baseType = map[mongoType] ?? 'TEXT';

  if (targetType === 'postgresql' && baseType === 'JSON') {
    return 'JSONB';
  }

  return baseType;
}

function normalizeSQLType(
  type: string,
  targetType: 'mysql' | 'postgresql' | 'sqlite'
): string {
  const lower = type.toLowerCase();
  if (targetType === 'mysql') {
    if (lower.includes('serial')) return 'INT AUTO_INCREMENT';
    if (lower.includes('jsonb')) return 'JSON';
  }
  if (targetType === 'postgresql') {
    if (lower.includes('auto_increment')) return 'SERIAL';
    if (lower.includes('json')) return 'JSONB';
  }
  return type;
}

function sanitizeColumnName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, '_');
}

/**
 * Apply NOT NULL constraint to required fields
 */
export function applyRequiredConstraints(
  table: TableSchema,
  requiredFields: string[]
): TableSchema {
  return {
    ...table,
    columns: table.columns.map((col) => ({
      ...col,
      nullable: requiredFields.includes(col.name) ? false : col.nullable,
    })),
  };
}

/**
 * Generate CHECK constraint SQL
 */
export function generateCheckConstraint(
  columnName: string,
  constraint: ConstraintMapping,
  dbType: 'mysql' | 'postgresql' | 'sqlite'
): string {
  const checks: string[] = [];

  if (constraint.min !== undefined) {
    checks.push(`\`${columnName}\` >= ${constraint.min}`);
  }
  if (constraint.max !== undefined) {
    checks.push(`\`${columnName}\` <= ${constraint.max}`);
  }
  if (constraint.enum && constraint.enum.length > 0) {
    const values = constraint.enum.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');
    checks.push(`\`${columnName}\` IN (${values})`);
  }

  if (checks.length === 0) return '';

  const constraintName = `chk_${columnName}`;
  const checkClause = checks.join(' AND ');

  if (dbType === 'mysql' || dbType === 'postgresql') {
    return `ALTER TABLE ADD CONSTRAINT \`${constraintName}\` CHECK (${checkClause})`;
  }

  // SQLite has limited CHECK support
  return `-- SQLite CHECK: ${checkClause}`;
}
