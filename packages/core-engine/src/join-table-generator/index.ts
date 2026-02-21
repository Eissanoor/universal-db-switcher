/**
 * Universal DB Switcher - Join Table Generator
 * v2.0: Convert arrays of objects into SQL join tables
 */

import type { TableSchema, ColumnSchema } from '../core/types.js';

export interface ArrayField {
  parentTable: string;
  fieldName: string;
  arrayItems: Record<string, unknown>[];
}

export interface JoinTable {
  name: string;
  columns: ColumnSchema[];
  parentTable: string;
  parentKey: string;
  foreignKey: string;
}

/**
 * Analyze array fields and generate join table schemas
 */
export function generateJoinTables(
  parentTable: string,
  arrayFields: ArrayField[]
): JoinTable[] {
  const joinTables: JoinTable[] = [];

  for (const arrayField of arrayFields) {
    if (arrayField.arrayItems.length === 0) continue;

    const sample = arrayField.arrayItems[0];
    const joinTableName = `${parentTable}_${arrayField.fieldName}`;

    const columns: ColumnSchema[] = [
      {
        name: 'id',
        type: 'BIGINT',
        primaryKey: true,
        nullable: false,
      },
      {
        name: `${parentTable}_id`,
        type: 'VARCHAR(24)',
        nullable: false,
      },
    ];

    // Add columns from array item structure
    for (const [key, value] of Object.entries(sample)) {
      const columnType = inferColumnType(value);
      columns.push({
        name: sanitizeColumnName(key),
        type: columnType,
        nullable: true,
      });
    }

    joinTables.push({
      name: joinTableName,
      columns,
      parentTable,
      parentKey: 'id',
      foreignKey: `${parentTable}_id`,
    });
  }

  return joinTables;
}

function inferColumnType(value: unknown): string {
  if (value === null || value === undefined) return 'TEXT';
  if (typeof value === 'string') return 'VARCHAR(500)';
  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'BIGINT' : 'DOUBLE';
  }
  if (typeof value === 'boolean') return 'BOOLEAN';
  if (value instanceof Date) return 'DATETIME';
  if (Array.isArray(value)) return 'JSON';
  if (typeof value === 'object') return 'JSON';
  return 'TEXT';
}

function sanitizeColumnName(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, '_');
}

/**
 * Extract array fields from a document
 */
export function extractArrayFields(
  doc: Record<string, unknown>,
  parentTable: string
): ArrayField[] {
  const arrayFields: ArrayField[] = [];

  for (const [key, value] of Object.entries(doc)) {
    if (Array.isArray(value) && value.length > 0) {
      const firstItem = value[0];
      if (typeof firstItem === 'object' && firstItem !== null) {
        arrayFields.push({
          parentTable,
          fieldName: key,
          arrayItems: value as Record<string, unknown>[],
        });
      }
    }
  }

  return arrayFields;
}

/**
 * Transform document: remove array fields (they'll go to join tables)
 */
export function removeArrayFields(
  doc: Record<string, unknown>,
  arrayFieldNames: string[]
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...doc };
  for (const fieldName of arrayFieldNames) {
    delete result[fieldName];
  }
  return result;
}

/**
 * Generate INSERT statements for join table data
 */
export function generateJoinTableData(
  parentId: unknown,
  arrayField: ArrayField
): Record<string, unknown>[] {
  return arrayField.arrayItems.map((item, index) => ({
    [`${arrayField.parentTable}_id`]: parentId,
    ...item,
  }));
}
