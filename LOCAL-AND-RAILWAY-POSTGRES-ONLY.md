# Local and Railway Runbook (PostgreSQL Only)

This runbook documents how to operate the fitment pipeline locally and on Railway,
using PostgreSQL as the single data store.

## 1) Local setup

### Prerequisites

- Node.js 18+
- Docker Desktop
- Repo cloned to local machine

### Start local Postgres

```bash
docker-compose up -d
```

### Configure `.env`

Use local Postgres URL:

```env
DATABASE_URL=postgresql://fitment:fitment@localhost:5433/fitment
```

### Run the full local data pipeline

```bash
npm run local:setup
```

This sequence runs:

1. migrations
2. ACES import
3. VCdb resolve
4. sync into `product_fitments`

### Start the Node.js API locally

```bash
npm run api
```

Expected local API endpoint:

- `http://localhost:4100/api`

---

## 2) Railway setup (PostgreSQL only)

### Create Railway Postgres

1. Create a Railway project.
2. Add a PostgreSQL service.
3. Copy the **public** connection string.

### Add to local `.env`

```env
DATABASE_URL_RAILWAY=postgresql://postgres:YOUR_PASSWORD@HOST:PORT/railway
```

### Push local data to Railway PostgreSQL

```bash
npm run migrate:to-railway
```

This command:

1. runs migrations on Railway
2. clears destination tables
3. copies fitment data from local DB to Railway DB

---

## 3) Point Shopify fitment UI to the Railway API

Set the fitment API URL in theme settings or section settings:

```text
https://carpartglobal-fitment-production.up.railway.app/api
```

---

## 4) Verification checklist

- `GET /api/health` returns `{"ok": true, "db": "connected"}`.
- Year/Make/Model dropdowns populate in Shopify.
- Find Parts returns part rows for known vehicles.

---

## 5) Common issues and fixes

- Empty dropdowns: API URL is incorrect, API is down, or DB has no fitment rows.
- CORS errors: API must allow requests from the storefront domain.
- No products: import/sync did not complete, or part-to-product mapping is missing.
