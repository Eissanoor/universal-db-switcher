/**
 * Universal DB Switcher - Relationship Detector
 * v2.0: Detect foreign key relationships using field name heuristics
 */

import type { SchemaDefinition, TableSchema, CollectionSchema } from '../core/types.js';

export interface Relationship {
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface RelationshipDetectionOptions {
  /** Custom heuristics: field pattern → target table */
  customHeuristics?: Record<string, string>;
}

/**
 * Common field name patterns that indicate foreign keys
 */
const COMMON_PATTERNS: Array<{
  pattern: RegExp;
  targetTable: (fieldName: string) => string;
}> = [
  // userId → users
  { pattern: /^(\w+)Id$/, targetTable: (name) => `${name.slice(0, -2)}s` },
  // user_id → users
  { pattern: /^(\w+)_id$/, targetTable: (name) => `${name.slice(0, -4)}s` },
  // authorId → authors
  { pattern: /^(\w+)Id$/, targetTable: (name) => `${name.slice(0, -2)}s` },
  // category_id → categories
  { pattern: /^(\w+)_id$/, targetTable: (name) => `${name.slice(0, -4)}s` },
  // ownerId → owners
  { pattern: /^(\w+)Id$/, targetTable: (name) => `${name.slice(0, -2)}s` },
];

/**
 * Detect foreign key relationships in a schema
 */
export function detectRelationships(
  schema: SchemaDefinition,
  options: RelationshipDetectionOptions = {}
): Relationship[] {
  const relationships: Relationship[] = [];

  if (isTableSchema(schema)) {
    return detectTableRelationships(schema, options);
  }

  return detectCollectionRelationships(schema as CollectionSchema[], options);
}

function isTableSchema(schema: SchemaDefinition): schema is TableSchema[] {
  return schema.length > 0 && 'columns' in schema[0];
}

function detectTableRelationships(
  tables: TableSchema[],
  options: RelationshipDetectionOptions
): Relationship[] {
  const relationships: Relationship[] = [];
  const tableNames = new Set(tables.map((t) => t.name.toLowerCase()));

  for (const table of tables) {
    for (const column of table.columns) {
      const relationship = detectColumnRelationship(
        table.name,
        column.name,
        tableNames,
        options
      );
      if (relationship) {
        relationships.push(relationship);
      }
    }
  }

  return relationships;
}

function detectCollectionRelationships(
  collections: CollectionSchema[],
  options: RelationshipDetectionOptions
): Relationship[] {
  const relationships: Relationship[] = [];
  const collectionNames = new Set(
    collections.map((c) => c.name.toLowerCase())
  );

  for (const collection of collections) {
    for (const [fieldName] of Object.entries(collection.fields)) {
      const relationship = detectFieldRelationship(
        collection.name,
        fieldName,
        collectionNames,
        options
      );
      if (relationship) {
        relationships.push(relationship);
      }
    }
  }

  return relationships;
}

function detectColumnRelationship(
  tableName: string,
  columnName: string,
  tableNames: Set<string>,
  options: RelationshipDetectionOptions
): Relationship | null {
  const lowerColumn = columnName.toLowerCase();
  const lowerTable = tableName.toLowerCase();

  // Check custom heuristics first
  if (options.customHeuristics) {
    for (const [pattern, targetTable] of Object.entries(
      options.customHeuristics
    )) {
      if (lowerColumn.includes(pattern.toLowerCase())) {
        const target = findTableMatch(targetTable, tableNames);
        if (target) {
          return {
            fromTable: tableName,
            fromColumn: columnName,
            toTable: target,
            toColumn: 'id',
            confidence: 'high',
          };
        }
      }
    }
  }

  // Check common patterns
  for (const { pattern, targetTable } of COMMON_PATTERNS) {
    const match = lowerColumn.match(pattern);
    if (match) {
      const suggestedTable = targetTable(match[1] || match[0]);
      const target = findTableMatch(suggestedTable, tableNames);
      if (target && target !== lowerTable) {
        return {
          fromTable: tableName,
          fromColumn: columnName,
          toTable: target,
          toColumn: 'id',
          confidence: 'medium',
        };
      }
    }
  }

  // Check if column name matches a table name exactly
  if (tableNames.has(lowerColumn) && lowerColumn !== lowerTable) {
    return {
      fromTable: tableName,
      fromColumn: columnName,
      toTable: lowerColumn,
      toColumn: 'id',
      confidence: 'low',
    };
  }

  return null;
}

function detectFieldRelationship(
  collectionName: string,
  fieldName: string,
  collectionNames: Set<string>,
  options: RelationshipDetectionOptions
): Relationship | null {
  return detectColumnRelationship(
    collectionName,
    fieldName,
    collectionNames,
    options
  );
}

function findTableMatch(
  suggested: string,
  tableNames: Set<string>
): string | null {
  const lower = suggested.toLowerCase();

  // Exact match
  if (tableNames.has(lower)) {
    return lower;
  }

  // Plural/singular variations
  const variations = [
    lower + 's',
    lower.slice(0, -1),
    lower.slice(0, -1) + 's',
    lower + 'es',
  ];

  for (const variant of variations) {
    if (tableNames.has(variant)) {
      return variant;
    }
  }

  // Partial match (contains)
  for (const tableName of tableNames) {
    if (tableName.includes(lower) || lower.includes(tableName)) {
      return tableName;
    }
  }

  return null;
}

/**
 * Generate FOREIGN KEY constraint SQL
 */
export function generateForeignKeySQL(
  relationship: Relationship,
  dbType: 'mysql' | 'postgresql' | 'sqlite'
): string {
  const constraintName = `fk_${relationship.fromTable}_${relationship.fromColumn}`;
  const sql = `ALTER TABLE \`${relationship.fromTable}\` ADD CONSTRAINT \`${constraintName}\` FOREIGN KEY (\`${relationship.fromColumn}\`) REFERENCES \`${relationship.toTable}\`(\`${relationship.toColumn}\`)`;

  if (dbType === 'mysql') {
    return sql;
  }
  if (dbType === 'postgresql') {
    return sql.replace(/`/g, '"');
  }
  // SQLite has limited FK support
  return `-- SQLite: ${sql}`;
}
