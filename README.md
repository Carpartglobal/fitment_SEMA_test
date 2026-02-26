# Live Fitment Handoff Package

This directory is a focused handoff bundle for the live fitment implementation:

- Shopify theme files required for fitment UI behavior
- Node.js backend API files used by the fitment UI
- SEMA/ACES import and data-sync scripts
- Local and Railway PostgreSQL setup documentation

## Backend stack

Yes, the backend is implemented in **Node.js** (ES modules), using:

- `fastify` for HTTP APIs
- `pg` for PostgreSQL access
- `@fastify/cors` for storefront API access
- custom scripts for ACES parsing and VCdb resolution

## API locations

- API bootstrap: `backend/src/index.js`
- Route definitions: `backend/src/routes/fitment.js`
- Query layer: `backend/src/db/queries.js`
- DB pool/config: `backend/src/db/pool.js`, `backend/src/config.js`

See `API-ENDPOINTS.md` for a complete endpoint list.

## Included files

- `theme-dawn/templates/index.json`
  - Homepage section layout for fitment-only entry point.
- `theme-dawn/sections/hero-fitment.liquid`
  - Homepage fitment UI component.
- `theme-dawn/sections/fitment-selector.liquid`
  - Reusable standalone fitment section.
- `theme-dawn/config/fitment-api-url.json`
  - Current fitment API URL reference.
- `backend/src/*`
  - Runtime API server and data query code.
- `scripts/*.js`
  - Data-import and environment setup scripts.
- `sema-data/README.md`
  - SEMA ACES XML structure and source file references.
- `LOCAL-AND-RAILWAY-POSTGRES-ONLY.md`
  - Local development and Railway PostgreSQL setup.
- `API-ENDPOINTS.md`
  - Endpoint contract used by the storefront UI.

## Purpose

Use this package for:

- operational handoff
- fitment-only theme reapplication
- API troubleshooting and rebuilds
- data pipeline verification from SEMA ACES to storefront search

## Scope and limitations

This package intentionally excludes unrelated Shopify theme and app files.  
It contains the fitment-critical subset only.
