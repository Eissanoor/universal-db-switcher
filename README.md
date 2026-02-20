# Universal DB Switcher - Monorepo

A monorepo containing the Universal Database Switcher project.

## Structure

```
.
├── packages/
│   └── core-engine/     # Core migration engine package
├── apps/
│   ├── dashboard/        # Next.js dashboard application
│   └── api-server/       # Express API server
└── package.json         # Root workspace configuration
```

## Workspaces

- **@universal-db-switcher/core-engine** - Core database migration engine
- **@universal-db-switcher/dashboard** - Next.js dashboard UI
- **@universal-db-switcher/api-server** - Express REST API server

## Getting Started

### Install Dependencies

```bash
npm install
```

This will install dependencies for all workspaces.

### Build

Build all packages:

```bash
npm run build
```

Build specific workspace:

```bash
npm run build:core
npm run build:dashboard
npm run build:api
```

### Development

Run dashboard in development mode:

```bash
npm run dev:dashboard
```

Run API server in development mode:

```bash
npm run dev:api
```

## Workspace Usage

### Dashboard

The dashboard can import from core-engine:

```typescript
import { switchDB } from '@universal-db-switcher/core-engine';
```

### API Server

The API server can import from core-engine:

```typescript
import { switchDB, extractSchema } from '@universal-db-switcher/core-engine';
```

## Core Engine

See [packages/core-engine/README.md](./packages/core-engine/README.md) for detailed documentation about the core engine.

## License

MIT
