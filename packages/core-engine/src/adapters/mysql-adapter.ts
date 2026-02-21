/**
 * Universal DB Switcher - MySQL Adapter
 */

import mysql from 'mysql2/promise';
import type { Connection } from 'mysql2/promise';
import { BaseAdapter } from '../core/base-adapter.js';
import type {
  ConnectionConfig,
  SchemaDefinition,
  TableSchema,
  ColumnSchema,
  QueryResult,
} from '../core/types.js';
import { ConnectionError, SchemaError } from '../core/types.js';

export class MySQLAdapter extends BaseAdapter {
  private connection!: Connection;

  constructor(config: ConnectionConfig) {
    super(config);
    if (config.type !== 'mysql') {
      throw new ConnectionError('MySQLAdapter requires type: mysql');
    }
  }

  async connect(): Promise<void> {
    try {
      this.connection = await mysql.createConnection({
        host: this.config.host ?? 'localhost',
        port: this.config.port ?? 3306,
        user: this.config.username,
        password: this.config.password,
        database: this.config.database,
      });
      this._connected = true;
    } catch (error) {
      this._connected = false;
      throw new ConnectionError(
        `Failed to connect to MySQL: ${(error as Error).message}`,
        error
      );
    }
  }

  async disconnect(): Promise<void> {
    try {
      if (this.connection) {
        await this.connection.end();
      }
      this._connected = false;
    } catch (error) {
      this._connected = false;
      throw new ConnectionError(
        `Failed to disconnect from MySQL: ${(error as Error).message}`,
        error
      );
    }
  }

  async getSchema(): Promise<SchemaDefinition> {
    this.ensureConnected();
    try {
      const [tables] = await this.connection.query<mysql.RowDataPacket[]>(
        "SHOW TABLES"
      );
      const schemas: TableSchema[] = [];

      for (const row of tables) {
        const tableName = Object.values(row)[0] as string;
        const [columns] = await this.connection.query<mysql.RowDataPacket[]>(
          `DESCRIBE \`${tableName}\``
        );

        const columnSchemas: ColumnSchema[] = columns.map((col) => {
          const type = (col.Type as string).toLowerCase();
          const isNull = (col.Null as string) === 'YES';
          const isPK = (col.Key as string) === 'PRI';

          return {
            name: col.Field as string,
            type: this.normalizeColumnType(type),
            nullable: isNull,
            primaryKey: isPK,
          };
        });

        const pkColumns = columnSchemas
          .filter((c) => c.primaryKey)
          .map((c) => c.name);

        schemas.push({
          name: tableName,
          columns: columnSchemas,
          primaryKey: pkColumns.length > 0 ? pkColumns : undefined,
        });
      }

      return schemas;
    } catch (error) {
      throw new SchemaError(
        `Failed to extract MySQL schema: ${(error as Error).message}`,
        error
      );
    }
  }

  private normalizeColumnType(mysqlType: string): string {
    if (mysqlType.includes('int')) return 'integer';
    if (mysqlType.includes('decimal') || mysqlType.includes('float') || mysqlType.includes('double')) return 'number';
    if (mysqlType.includes('varchar') || mysqlType.includes('char') || mysqlType.includes('text')) return 'string';
    if (mysqlType.includes('datetime') || mysqlType.includes('timestamp') || mysqlType.includes('date')) return 'datetime';
    if (mysqlType.includes('bool')) return 'boolean';
    if (mysqlType.includes('json')) return 'json';
    return 'string';
  }

  async fetchData(
    tableName: string,
    options?: { limit?: number; offset?: number; query?: unknown }
  ): Promise<Record<string, unknown>[]> {
    this.ensureConnected();
    try {
      let sql = `SELECT * FROM \`${tableName}\``;
      const params: unknown[] = [];

      if (options?.query && typeof options.query === 'object') {
        const where = this.buildWhereClause(options.query as Record<string, unknown>, params);
        if (where) sql += ` WHERE ${where}`;
      }

      if (options?.limit) {
        sql += ' LIMIT ?';
        params.push(options.limit);
      }
      if (options?.offset) {
        sql += ' OFFSET ?';
        params.push(options.offset);
      }

      const [rows] = await this.connection.query<mysql.RowDataPacket[]>(sql, params);
      return rows as Record<string, unknown>[];
    } catch (error) {
      throw new SchemaError(
        `Failed to fetch data from ${tableName}: ${(error as Error).message}`,
        error
      );
    }
  }

  private buildWhereClause(
    query: Record<string, unknown>,
    params: unknown[]
  ): string {
    const conditions: string[] = [];
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined) continue;
      conditions.push(`\`${key}\` = ?`);
      params.push(value);
    }
    return conditions.join(' AND ');
  }

  async insertData(
    tableName: string,
    data: Record<string, unknown>[],
    schema?: SchemaDefinition,
    options?: { ignoreDuplicates?: boolean }
  ): Promise<number> {
    this.ensureConnected();
    if (data.length === 0) return 0;

    let tableColumns: string[] = [];
    try {
      tableColumns = await this.getTableColumnNamesFromDb(tableName);
    } catch {
      tableColumns = this.getTableColumnNames(tableName, schema);
    }
    const useIgnore = options?.ignoreDuplicates === true;

    const columns = tableColumns.length > 0
      ? tableColumns
      : Object.keys(data[0]);
    if (columns.length === 0) return 0;

    try {
      const placeholders = columns.map(() => '?').join(', ');
      const columnList = columns.map((c) => `\`${c}\``).join(', ');
      const insertKeyword = useIgnore ? 'INSERT IGNORE' : 'INSERT';
      const sql = `${insertKeyword} INTO \`${tableName}\` (${columnList}) VALUES (${placeholders})`;

      let inserted = 0;
      for (const row of data) {
        const values = columns.map((c) => (row[c] !== undefined ? row[c] : null));
        const [result] = await this.connection.execute<mysql.ResultSetHeader>(sql, values);
        const affected = (result as mysql.ResultSetHeader)?.affectedRows ?? 1;
        inserted += useIgnore ? (affected > 0 ? 1 : 0) : 1;
      }
      return inserted;
    } catch (error) {
      throw new SchemaError(
        `Failed to insert data into ${tableName}: ${(error as Error).message}`,
        error
      );
    }
  }

  private getTableColumnNames(tableName: string, schema?: SchemaDefinition): string[] {
    if (!schema || !Array.isArray(schema) || schema.length === 0) return [];
    const first = schema[0];
    if (!('columns' in first)) return [];
    const tables = schema as TableSchema[];
    const table = tables.find((t) => t.name === tableName);
    return table ? table.columns.map((c) => c.name) : [];
  }

  private async getTableColumnNamesFromDb(tableName: string): Promise<string[]> {
    const [rows] = await this.connection.query<mysql.RowDataPacket[]>(
      `DESCRIBE \`${tableName}\``
    );
    return rows.map((r) => r.Field as string);
  }

  async runQuery(query: string, params?: unknown[]): Promise<QueryResult> {
    this.ensureConnected();
    try {
      const [rows] = await this.connection.query<mysql.RowDataPacket[]>(
        query,
        params ?? []
      );
      const rowArray = Array.isArray(rows) ? rows : [rows];
      return {
        rows: rowArray as Record<string, unknown>[],
        rowCount: rowArray.length,
      };
    } catch (error) {
      throw new SchemaError(
        `Failed to run MySQL query: ${(error as Error).message}`,
        error
      );
    }
  }

  async createTable(table: import('../core/types.js').TableSchema): Promise<void> {
    this.ensureConnected();
    const cols = table.columns.map((col) => {
      const type = this.toMySQLType(col.type);
      const nn = col.nullable === false ? ' NOT NULL' : '';
      const pk = col.primaryKey ? ' PRIMARY KEY' : '';
      return `\`${col.name}\` ${type}${nn}${pk}`;
    });
    const sql = `CREATE TABLE IF NOT EXISTS \`${table.name}\` (${cols.join(', ')})`;
    await this.connection.execute(sql);
  }

  private toMySQLType(type: string): string {
    const lower = type.toLowerCase();
    if (lower.includes('bigint')) return 'BIGINT';
    if (lower.includes('int') || lower === 'integer') return 'INT';
    if (lower.includes('varchar')) return type;
    if (lower.includes('decimal') || lower.includes('float') || lower.includes('double')) return type;
    if (lower.includes('text')) return 'TEXT';
    if (lower.includes('datetime') || lower.includes('date')) return 'DATETIME';
    if (lower.includes('bool')) return 'BOOLEAN';
    if (lower.includes('json')) return 'JSON';
    return 'TEXT';
  }

  private ensureConnected(): void {
    if (!this._connected || !this.connection) {
      throw new ConnectionError('Not connected to MySQL');
    }
  }
}
