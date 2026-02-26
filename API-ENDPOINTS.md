# Fitment API Endpoints

Base path: `/api`  
Implemented in: `backend/src/routes/fitment.js`

## Endpoints

- `GET /api/`
  - Service metadata and endpoint list.

- `GET /api/years`
  - Returns available years from fitment-backed vehicles.
  - Response: `{ "years": [2025, 2024, ...] }`

- `GET /api/makes?year=<year>`
  - Returns makes for a selected year.
  - Response: `{ "makes": [{ "id": 1, "name": "Ford" }, ...] }`

- `GET /api/models?year=<year>&make=<makeName>`
  - Returns models (as base vehicle IDs) for a year and make.
  - Response: `{ "models": [{ "id": 12345, "name": "F-150" }, ...] }`

- `GET /api/variants?base_vehicle_id=<id>`
  - Returns variants linked to a base vehicle.
  - Response: `{ "variants": [{ "id": 987, "name": "Crew Cab" }, ...] }`

- `GET /api/engines?base_vehicle_id=<id>`
  - Returns engines linked to a base vehicle.
  - Response: `{ "engines": [{ "id": 321, "name": "Engine 321" }, ...] }`

- `GET /api/products?base_vehicle_id=<id>[&engine_id=<id>]`
  - Returns compatible parts by base vehicle, optionally filtered by engine.
  - Response: `{ "products": [{ "part_number": "ABC-123", "brand": "BrandName" }, ...] }`

- `GET /api/products?vehicle_id=<id>[&engine_id=<id>]`
  - Returns compatible parts by specific variant vehicle ID.
  - Response: `{ "products": [...] }`

- `GET /api/health`
  - Connectivity check to PostgreSQL.
  - Response: `{ "ok": true, "db": "connected" }` or `{ "ok": false, "db": "error" }`

## Runtime notes

- Default app port resolves to `4100` in `backend/src/config.js`.
- CORS is enabled in `backend/src/index.js` for GET/OPTIONS requests.
