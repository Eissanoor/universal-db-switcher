/**
 * Universal DB Switcher - MongoDB Adapter
 * v1.1: Schema detection scans first 100 documents for all possible fields
 */

import { MongoClient, Db } from 'mongodb';
import { BaseAdapter } from '../core/base-adapter.js';
import type {
  ConnectionConfig,
  SchemaDefinition,
  CollectionSchema,
  QueryResult,
} from '../core/types.js';
import { ConnectionError, SchemaError } from '../core/types.js';
import { detectSchema, detectedSchemaToCollectionSchema } from '../type-detector/index.js';

export class MongoAdapter extends BaseAdapter {
  private client!: MongoClient;
  private db!: Db;

  constructor(config: ConnectionConfig) {
    super(config);
    if (config.type !== 'mongodb') {
      throw new ConnectionError('MongoAdapter requires type: mongodb');
    }
  }

  async connect(): Promise<void> {
    try {
      const uri =
        this.config.connectionString ??
        this.buildConnectionString();
      this.client = new MongoClient(uri);
      await this.client.connect();
      const dbName = this.config.database ?? this.getDatabaseFromUri(uri);
      this.db = this.client.db(dbName);
      this._connected = true;
    } catch (error) {
      this._connected = false;
      throw new ConnectionError(
        `Failed to connect to MongoDB: ${(error as Error).message}`,
        error
      );
    }
  }

  private getDatabaseFromUri(uri: string): string {
    try {
      const url = new URL(uri.replace(/^mongodb(\+srv)?:\/\//, 'https://'));
      const path = url.pathname?.replace(/^\//, '') || '';
      return path || 'test';
    } catch {
      return 'test';
    }
  }

  private buildConnectionString(): string {
    const { host = 'localhost', port = 27017, username, password, database = 'test' } = this.config;
    const auth = username && password ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@` : '';
    return `mongodb://${auth}${host}:${port}/${database}`;
  }

  async disconnect(): Promise<void> {
    try {
      if (this.client) {
        await this.client.close();
      }
      this._connected = false;
    } catch (error) {
      this._connected = false;
      throw new ConnectionError(
        `Failed to disconnect from MongoDB: ${(error as Error).message}`,
        error
      );
    }
  }

  async getSchema(): Promise<SchemaDefinition> {
    this.ensureConnected();
    try {
      const collections = await this.db.listCollections().toArray();
      const schemas: CollectionSchema[] = [];

      for (const col of collections) {
        const collection = this.db.collection(col.name);
        const docs = await collection.find({}).limit(100).toArray();
        const documents = docs.map((d) => {
          const { _id, ...rest } = d as Record<string, unknown>;
          return { id: String(_id), ...rest };
        });

        const detected = detectSchema(documents, { sampleSize: 100 });
        const schema = detectedSchemaToCollectionSchema(col.name, detected);
        schemas.push(schema);
      }

      return schemas;
    } catch (error) {
      throw new SchemaError(
        `Failed to extract MongoDB schema: ${(error as Error).message}`,
        error
      );
    }
  }

  async fetchData(
    collectionName: string,
    options?: { limit?: number; offset?: number; query?: unknown }
  ): Promise<Record<string, unknown>[]> {
    this.ensureConnected();
    try {
      const collection = this.db.collection(collectionName);
      const query = (options?.query ?? {}) as Record<string, unknown>;
      let cursor = collection.find(query);

      const offset = options?.offset ?? 0;
      const limit = options?.limit ?? 0;

      if (offset > 0) cursor = cursor.skip(offset);
      if (limit > 0) cursor = cursor.limit(limit);

      const docs = await cursor.toArray();

      return docs.map((doc) => {
        const { _id, ...rest } = doc as Record<string, unknown>;
        return { id: String(_id), ...rest };
      });
    } catch (error) {
      throw new SchemaError(
        `Failed to fetch data from ${collectionName}: ${(error as Error).message}`,
        error
      );
    }
  }

  async insertData(
    collectionName: string,
    data: Record<string, unknown>[],
    _schema?: SchemaDefinition,
    _options?: { ignoreDuplicates?: boolean }
  ): Promise<number> {
    this.ensureConnected();
    try {
      const collection = this.db.collection(collectionName);

      const docs = data.map((row) => {
        const { id, ...rest } = row;
        const doc: Record<string, unknown> = { ...rest };
        if (id !== undefined && id !== null) {
          doc._id = id;
        }
        return doc;
      });

      const result = await collection.insertMany(docs);
      return result.insertedCount;
    } catch (error) {
      throw new SchemaError(
        `Failed to insert data into ${collectionName}: ${(error as Error).message}`,
        error
      );
    }
  }

  async runQuery(query: string, _params?: unknown[]): Promise<QueryResult> {
    this.ensureConnected();
    try {
      const result = await this.db.command(
        JSON.parse(query) as Record<string, unknown>
      );
      const rows = Array.isArray(result) ? result : [result];
      return {
        rows: rows as Record<string, unknown>[],
        rowCount: rows.length,
      };
    } catch (error) {
      throw new SchemaError(
        `Failed to run MongoDB command: ${(error as Error).message}`,
        error
      );
    }
  }

  /**
   * Get indexes for a collection (v2.0)
   */
  async getIndexes(collectionName: string): Promise<unknown[]> {
    this.ensureConnected();
    try {
      const collection = this.db.collection(collectionName);
      const indexes = await collection.indexes();
      return indexes.map((idx) => ({
        name: idx.name,
        key: idx.key,
        unique: idx.unique,
        sparse: idx.sparse,
        background: idx.background,
      }));
    } catch (error) {
      throw new SchemaError(
        `Failed to get indexes for ${collectionName}: ${(error as Error).message}`,
        error
      );
    }
  }

  private ensureConnected(): void {
    if (!this._connected || !this.client) {
      throw new ConnectionError('Not connected to MongoDB');
    }
  }
}
