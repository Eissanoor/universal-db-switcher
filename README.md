# universal-db-switcher

A universal database switching and migration tool that supports MongoDB, MySQL, PostgreSQL, and SQLite.

## Features

- **Switch** between MongoDB, MySQL, PostgreSQL, and SQLite
- **Extract** schema from source database
- **Convert** schema to target database format
- **Migrate** data with configurable batch size
- **CLI** tool for command-line migrations

### v1.1 Enhancements

- **Nested Object Flattening** – MongoDB nested objects → flat SQL columns (`profile.age` → `profile_age`)
- **Array Handling** – Arrays stored as JSON in SQL (JSON type when supported, else TEXT)
- **Schema Detection** – Scans first 100 documents to detect all possible fields
- **Improved Type Mapping** – Mongo types mapped to appropriate SQL (BIGINT, DOUBLE, JSON, etc.)
- **Data Transformation Pipeline** – Flatten + array serialization before insertion
- **Report Generator** – Migration reports with statistics

## Installation

```bash
npm install universal-db-switcher
```

## Quick Start

### Programmatic API

```javascript
import { switchDB } from 'universal-db-switcher';

const result = await switchDB(
  {
    type: 'mongodb',
    host: 'localhost',
    port: 27017,
    database: 'mydb',
  },
  {
    type: 'mysql',
    host: 'localhost',
    port: 3306,
    database: 'mydb',
    username: 'root',
    password: 'secret',
  },
  { batchSize: 1000 }
);

console.log(result.success ? 'Migration complete!' : result.error);
```

### CLI

```bash
# Migrate from MySQL to MongoDB
npx udb-switch migrate -s mysql -t mongodb \
  --source-uri "mysql://user:pass@localhost/sourcedb" \
  --target-uri "mongodb://localhost:27017/targetdb"

# Extract schema only (no data)
npx udb-switch migrate -s mysql -t mongodb --schema-only \
  --source-uri "mysql://user:pass@localhost/db" \
  --target-uri "mongodb://localhost/db"

# Extract schema to file
npx udb-switch schema -t mysql --uri "mysql://user:pass@localhost/db" -o schema.json

# Migrate from MongoDB to MySQL (with flatten + array→JSON transform)
npx udb-switch migrate -s mongodb -t mysql --report \
  --source-uri "mongodb://localhost:27017/source" \
  --target-uri "mysql://root:pass@localhost/target"
```

## Supported Databases

| Database   | Status    |
|-----------|-----------|
| MongoDB   | ✅ Supported |
| MySQL     | ✅ Supported |
| PostgreSQL| 🔜 Planned   |
| SQLite    | 🔜 Planned   |

## API Reference

### switchDB(sourceConfig, targetConfig, options?)

Migrates data from source to target database. Options: `batchSize`, `schemaOnly`, `skipSchemaCreation`, `skipTransformation`, `tables`.

### extractSchema(config)

Extracts schema from a database. For MongoDB, scans first 100 documents.

### transformDocuments(docs, options?)

Transformation pipeline: flatten nested objects, convert arrays to JSON.

### detectSchema(documents, options?)

Detect schema from document sample. Options: `sampleSize` (default 100), `separator`.

### generateReport(result, options?)

Generate migration report from MigrationResult.

### createAdapter(config)

Creates a database adapter instance.

## License

MIT
