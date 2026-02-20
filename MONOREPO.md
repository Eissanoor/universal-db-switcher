# Monorepo Structure

This document describes the monorepo structure for Universal DB Switcher.

## Directory Structure

```
universalDbSwicher/
├── packages/
│   └── core-engine/          # Core migration engine (moved from root)
│       ├── src/               # Source TypeScript files
│       ├── dist/              # Compiled output
│       ├── package.json        # Package configuration
│       ├── tsconfig.json      # TypeScript config
│       └── README.md          # Core engine documentation
│
├── apps/
│   ├── dashboard/             # Next.js dashboard application
│   │   ├── src/
│   │   │   └── app/           # Next.js app directory
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── next.config.js
│   │
│   └── api-server/            # Express API server
│       ├── src/
│       │   └── index.ts       # Express server entry point
│       ├── package.json
│       └── tsconfig.json
│
├── package.json               # Root workspace configuration
├── README.md                  # Monorepo documentation
└── .gitignore                # Git ignore rules
```

## Workspace Configuration

The root `package.json` defines workspaces:

```json
{
  "workspaces": [
    "packages/*",
    "apps/*"
  ]
}
```

This allows:
- Shared dependencies at the root level
- Local package imports between workspaces
- Unified build and development commands

## Package Details

### @universal-db-switcher/core-engine

**Location:** `packages/core-engine/`

The core database migration engine. Contains all the original functionality:
- Database adapters (MongoDB, MySQL)
- Migration engine
- Schema mapping
- Transformers
- Relationship detection
- Join table generation
- Index migration
- Constraint mapping
- Sync engine

**Usage in other packages:**

```typescript
import { switchDB, extractSchema } from '@universal-db-switcher/core-engine';
```

### @universal-db-switcher/dashboard

**Location:** `apps/dashboard/`

Next.js application for the dashboard UI. Can import and use core-engine.

**Development:**
```bash
npm run dev:dashboard
```

### @universal-db-switcher/api-server

**Location:** `apps/api-server/`

Express REST API server that exposes core-engine functionality via HTTP endpoints.

**Endpoints:**
- `GET /health` - Health check
- `POST /api/migrate` - Run migration
- `POST /api/schema` - Extract schema

**Development:**
```bash
npm run dev:api
```

## Commands

### Root Level Commands

- `npm install` - Install all workspace dependencies
- `npm run build` - Build all workspaces
- `npm run build:core` - Build core-engine only
- `npm run build:dashboard` - Build dashboard only
- `npm run build:api` - Build API server only
- `npm run dev:dashboard` - Start dashboard dev server
- `npm run dev:api` - Start API server dev server

### Workspace-Specific Commands

Run commands in a specific workspace:

```bash
npm run <command> --workspace=packages/core-engine
npm run <command> --workspace=apps/dashboard
npm run <command> --workspace=apps/api-server
```

## Development Workflow

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Build core-engine:**
   ```bash
   npm run build:core
   ```

3. **Start dashboard:**
   ```bash
   npm run dev:dashboard
   ```

4. **Start API server:**
   ```bash
   npm run dev:api
   ```

## Notes

- Core engine code remains unchanged - only moved to `packages/core-engine/`
- Workspaces use `*` dependency reference to link to core-engine
- All TypeScript configurations are preserved
- Build outputs go to respective `dist/` directories
