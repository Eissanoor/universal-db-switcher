# universal-db-switcher

A universal database switching and migration tool that supports MongoDB, MySQL, PostgreSQL, and SQLite.

## Features

- **Switch** between MongoDB, MySQL, PostgreSQL, and SQLite
- **Extract** schema from source database
- **Convert** schema to target database format
- **Migrate** data with configurable batch size
- **CLI** tool for command-line migrations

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

Migrates data from source to target database.

### extractSchema(config)

Extracts schema from a database.

### runQuery(config, query, params?)

Runs a raw query against a database.

### createAdapter(config)

Creates a database adapter instance.

## License

MIT
