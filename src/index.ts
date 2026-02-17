/**
 * Universal DB Switcher
 * A universal database switching and migration tool
 */

export { switchDB, extractSchema, runQuery } from './switch-db.js';
export type { SwitchDBOptions, SwitchDBResult } from './switch-db.js';

export { createAdapter } from './core/adapter-factory.js';
export type { IDatabaseAdapter } from './core/base-adapter.js';
export { BaseAdapter } from './core/base-adapter.js';

export { MongoAdapter } from './adapters/mongodb-adapter.js';
export { MySQLAdapter } from './adapters/mysql-adapter.js';

export { MigrationEngine } from './migration/migration-engine.js';
export type { MigrationOptions, MigrationResult } from './migration/migration-engine.js';

export { convertSchema } from './schema-mapper/schema-mapper.js';

export {
  flatten,
  flattenDocuments,
  transformDocuments,
  transformDocument,
  handleArraysInDocuments,
} from './transformers/index.js';
export type { FlattenOptions, ArrayHandlerOptions, TransformPipelineOptions } from './transformers/index.js';

export { detectSchema, detectedSchemaToCollectionSchema } from './type-detector/index.js';
export type { TypeDetectorOptions } from './type-detector/index.js';

export {
  generateReport,
  formatReport,
  formatReportJson,
} from './report-generator/index.js';
export type { MigrationReport, ReportSummary, ReportDetails, TableReport } from './report-generator/index.js';

export type {
  ConnectionConfig,
  DatabaseType,
  SchemaDefinition,
  TableSchema,
  ColumnSchema,
  CollectionSchema,
  QueryResult,
} from './core/types.js';

export {
  DatabaseError,
  ConnectionError,
  SchemaError,
  MigrationError,
} from './core/types.js';
