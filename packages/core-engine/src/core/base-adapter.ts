/**
 * Universal DB Switcher - Base Database Adapter
 */

import type {
  ConnectionConfig,
  SchemaDefinition,
  QueryResult,
} from './types.js';

export interface IDatabaseAdapter {
  /** Connect to the database */
  connect(): Promise<void>;

  /** Disconnect from the database */
  disconnect(): Promise<void>;

  /** Get schema from the database */
  getSchema(): Promise<SchemaDefinition>;

  /** Fetch data from a table/collection with optional query */
  fetchData(
    tableOrCollection: string,
    options?: { limit?: number; offset?: number; query?: unknown }
  ): Promise<Record<string, unknown>[]>;

  /** Insert data into a table/collection */
  insertData(
    tableOrCollection: string,
    data: Record<string, unknown>[],
    schema?: SchemaDefinition,
    options?: { ignoreDuplicates?: boolean }
  ): Promise<number>;

  /** Run a raw query (database-specific) */
  runQuery(query: string, params?: unknown[]): Promise<QueryResult>;

  /** Check if connected */
  isConnected(): boolean;
}

export abstract class BaseAdapter implements IDatabaseAdapter {
  protected config: ConnectionConfig;
  protected _connected = false;

  constructor(config: ConnectionConfig) {
    this.config = config;
  }

  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;
  abstract getSchema(): Promise<SchemaDefinition>;
  abstract fetchData(
    tableOrCollection: string,
    options?: { limit?: number; offset?: number; query?: unknown }
  ): Promise<Record<string, unknown>[]>;
  abstract insertData(
    tableOrCollection: string,
    data: Record<string, unknown>[],
    schema?: SchemaDefinition,
    options?: { ignoreDuplicates?: boolean }
  ): Promise<number>;
  abstract runQuery(query: string, params?: unknown[]): Promise<QueryResult>;

  isConnected(): boolean {
    return this._connected;
  }
}
