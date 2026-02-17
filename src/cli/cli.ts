#!/usr/bin/env node

/**
 * Universal DB Switcher - CLI
 */

import { program } from 'commander';
import chalk from 'chalk';
import { switchDB, extractSchema, generateReport, formatReport } from '../index.js';
import type { ConnectionConfig, DatabaseType } from '../core/types.js';

const DB_TYPES: DatabaseType[] = ['mongodb', 'mysql', 'postgresql', 'sqlite'];

function parseConnectionString(connStr: string): Partial<ConnectionConfig> {
  try {
    const url = new URL(connStr);
    const type = url.protocol.replace(':', '') as DatabaseType;
    if (!DB_TYPES.includes(type)) {
      throw new Error(`Unsupported protocol: ${type}`);
    }
    return {
      type,
      host: url.hostname,
      port: url.port ? parseInt(url.port, 10) : undefined,
      database: url.pathname?.slice(1) || undefined,
      username: url.username || undefined,
      password: url.password || undefined,
      connectionString: connStr,
    };
  } catch {
    throw new Error('Invalid connection string format');
  }
}

function buildConfig(type: DatabaseType, options: Record<string, string | undefined>): ConnectionConfig {
  const config: ConnectionConfig = { type };

  if (options.connectionString) {
    const parsed = parseConnectionString(options.connectionString);
    return { ...config, ...parsed } as ConnectionConfig;
  }

  config.host = options.host ?? 'localhost';
  config.database = options.database;
  config.username = options.user;
  config.password = options.password;

  if (options.port) config.port = parseInt(options.port, 10);
  if (type === 'sqlite' && options.filename) config.filename = options.filename;

  return config;
}

program
  .name('udb-switch')
  .description('Universal Database Switcher - Migrate between MongoDB, MySQL, PostgreSQL, and SQLite')
  .version('1.1.0');

program
  .command('migrate')
  .description('Migrate data from source to target database')
  .requiredOption('-s, --source <type>', `Source DB type: ${DB_TYPES.join(', ')}`, 'mysql')
  .requiredOption('-t, --target <type>', `Target DB type: ${DB_TYPES.join(', ')}`, 'mongodb')
  .option('--source-uri <uri>', 'Source connection string (e.g. mysql://user:pass@localhost/db)')
  .option('--target-uri <uri>', 'Target connection string')
  .option('--source-host <host>', 'Source host')
  .option('--source-port <port>', 'Source port')
  .option('--source-db <name>', 'Source database name')
  .option('--source-user <user>', 'Source username')
  .option('--source-password <password>', 'Source password')
  .option('--target-host <host>', 'Target host')
  .option('--target-port <port>', 'Target port')
  .option('--target-db <name>', 'Target database name')
  .option('--target-user <user>', 'Target username')
  .option('--target-password <password>', 'Target password')
  .option('-b, --batch-size <n>', 'Batch size for migration', '1000')
  .option('--tables <names>', 'Comma-separated table/collection names to migrate')
  .option('--schema-only', 'Only extract and convert schema, no data migration')
  .option('--skip-transformation', 'Disable flatten/array transform for Mongo→SQL')
  .option('--report', 'Output migration report')
  .action(async (options) => {
    try {
      const sourceConfig = options.sourceUri
        ? { ...parseConnectionString(options.sourceUri), type: options.source } as ConnectionConfig
        : buildConfig(options.source, {
            connectionString: options.sourceUri,
            host: options.sourceHost,
            port: options.sourcePort,
            database: options.sourceDb,
            user: options.sourceUser,
            password: options.sourcePassword,
          });

      const targetConfig = options.targetUri
        ? { ...parseConnectionString(options.targetUri), type: options.target } as ConnectionConfig
        : buildConfig(options.target, {
            connectionString: options.targetUri,
            host: options.targetHost,
            port: options.targetPort,
            database: options.targetDb,
            user: options.targetUser,
            password: options.targetPassword,
          });

      console.log(chalk.blue('Starting migration...'));
      console.log(chalk.gray(`Source: ${sourceConfig.type} | Target: ${targetConfig.type}`));

      const start = Date.now();
      const result = await switchDB(sourceConfig, targetConfig, {
        batchSize: parseInt(options.batchSize, 10),
        schemaOnly: options.schemaOnly,
        skipTransformation: options.skipTransformation,
        tables: options.tables?.split(',').map((s: string) => s.trim()),
      });
      const durationMs = Date.now() - start;

      if (result.success) {
        console.log(chalk.green('Migration completed successfully!'));
        if (result.migration) {
          console.log(chalk.gray(`Tables processed: ${result.migration.tablesProcessed.join(', ')}`));
          console.log(chalk.gray(`Rows migrated: ${result.migration.rowsMigrated}`));
        }
        if (result.schemaExtracted && options.schemaOnly) {
          console.log(chalk.gray('Schema extracted and converted (--schema-only)'));
        }
        if (options.report && result.migration) {
          const report = generateReport(result.migration, { durationMs });
          console.log('\n' + formatReport(report));
        }
      } else {
        console.error(chalk.red('Migration failed!'));
        if (result.error) console.error(chalk.red(result.error));
        if (result.migration?.errors?.length) {
          result.migration.errors.forEach((e) => console.error(chalk.red(`  - ${e}`)));
        }
        process.exit(1);
      }
    } catch (err) {
      console.error(chalk.red((err as Error).message));
      process.exit(1);
    }
  });

program
  .command('schema')
  .description('Extract schema from a database')
  .requiredOption('-t, --type <type>', `DB type: ${DB_TYPES.join(', ')}`)
  .option('--uri <uri>', 'Connection string')
  .option('--host <host>', 'Host')
  .option('--port <port>', 'Port')
  .option('--database <name>', 'Database name')
  .option('--user <user>', 'Username')
  .option('--password <password>', 'Password')
  .option('-o, --output <file>', 'Output file (JSON)')
  .action(async (options) => {
    try {
      const config = options.uri
        ? { ...parseConnectionString(options.uri), type: options.type } as ConnectionConfig
        : buildConfig(options.type, {
            connectionString: options.uri,
            host: options.host,
            port: options.port,
            database: options.database,
            user: options.user,
            password: options.password,
          });

      const schema = await extractSchema(config);
      const output = JSON.stringify(schema, null, 2);

      if (options.output) {
        const fs = await import('node:fs/promises');
        await fs.writeFile(options.output, output);
        console.log(chalk.green(`Schema written to ${options.output}`));
      } else {
        console.log(output);
      }
    } catch (err) {
      console.error(chalk.red((err as Error).message));
      process.exit(1);
    }
  });

program.parse();
