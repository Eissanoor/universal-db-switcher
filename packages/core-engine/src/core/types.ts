/**
 * Universal DB Switcher - Core Type Definitions
 */

export type DatabaseType = 'mongodb' | 'mysql' | 'postgresql' | 'sqlite';

export interface ConnectionConfig {
  type: DatabaseType;
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  connectionString?: string;
  /** SQLite: path to database file */
  filename?: string;
}

export interface ColumnSchema {
  name: string;
  type: string;
  nullable?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  defaultValue?: unknown;
}

export interface TableSchema {
  name: string;
  columns: ColumnSchema[];
  primaryKey?: string[];
}

export interface CollectionSchema {
  name: string;
  fields: Record<string, string>;
}

export type SchemaDefinition = TableSchema[] | CollectionSchema[];

export interface QueryResult {
  rows: Record<string, unknown>[];
  rowCount: number;
}

export abstract class DatabaseError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'DatabaseError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ConnectionError extends DatabaseError {
  constructor(message: string, cause?: unknown) {
    super(message, 'CONNECTION_ERROR', cause);
    this.name = 'ConnectionError';
  }
}

export class SchemaError extends DatabaseError {
  constructor(message: string, cause?: unknown) {
    super(message, 'SCHEMA_ERROR', cause);
    this.name = 'SchemaError';
  }
}

export class MigrationError extends DatabaseError {
  constructor(message: string, cause?: unknown) {
    super(message, 'MIGRATION_ERROR', cause);
    this.name = 'MigrationError';
  }
}
