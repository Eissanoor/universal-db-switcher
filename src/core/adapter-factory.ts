/**
 * Universal DB Switcher - Adapter Factory
 */

import type { ConnectionConfig, DatabaseType } from './types.js';
import type { IDatabaseAdapter } from './base-adapter.js';
import { MongoAdapter } from '../adapters/mongodb-adapter.js';
import { MySQLAdapter } from '../adapters/mysql-adapter.js';
import { ConnectionError } from './types.js';

export function createAdapter(config: ConnectionConfig): IDatabaseAdapter {
  const { type } = config;

  switch (type) {
    case 'mongodb':
      return new MongoAdapter(config);
    case 'mysql':
      return new MySQLAdapter(config);
    case 'postgresql':
      throw new ConnectionError(
        'PostgreSQL adapter not yet implemented. Use MongoDB or MySQL.'
      );
    case 'sqlite':
      throw new ConnectionError(
        'SQLite adapter not yet implemented. Use MongoDB or MySQL.'
      );
    default:
      throw new ConnectionError(`Unsupported database type: ${type}`);
  }
}
