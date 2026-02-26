#!/usr/bin/env node
/**
 * VCdb Resolution - Call SEMA API to resolve BaseVehicle IDs -> Year, Make, Model
 * Then copy fitments_staging -> product_fitments
 * Requires: SEMA_USERNAME, SEMA_PASSWORD, DATABASE_URL
 * Usage: node scripts/resolve-vcdb.js [--limit=N]
 *   --limit=N  Process only N IDs per run (batch mode). Omit to process all.
 */

import { config } from 'dotenv';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
config({ path: join(ROOT, '.env') });

const SEMA_BASE = 'https://apps.semadata.org/sdapi/v2';

async function getToken() {
  const user = process.env.SEMA_USERNAME;
  const pass = process.env.SEMA_PASSWORD;
  if (!user || !pass) {
    throw new Error('Set SEMA_USERNAME and SEMA_PASSWORD in .env');
  }
  const url = `${SEMA_BASE}/token/get?userName=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}`;
  const res = await fetch(url);
  const data = await res.json();
  const token = data.token || data.Token;
  const ok = data.success ?? data.Success;
  if (!ok || !token) {
    throw new Error('SEMA auth failed: ' + (data.message || data.Message || 'No token'));
  }
  return token;
}

async function expandedVehicleInfo(token, baseVehicleId) {
  const url = `${SEMA_BASE}/lookup/expandedvehicleinfo?token=${encodeURIComponent(token)}&baseVehicleID=${baseVehicleId}`;
  const res = await fetch(url);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    if (text.includes('rate') || text.includes('limit')) {
      console.warn('  Rate limit hit, waiting 60s...');
      await new Promise((r) => setTimeout(r, 60000));
      return expandedVehicleInfo(token, baseVehicleId);
    }
    return null;
  }
  const ok = data.success ?? data.Success;
  if (!ok) return null;
  const vehicles = data.Vehicles || data.vehicles;
  return Array.isArray(vehicles) && vehicles.length > 0 ? vehicles[0] : null;
}

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl || dbUrl.includes('user:password@')) {
    console.error('Set DATABASE_URL in .env');
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: dbUrl });
  await client.connect();

  const token = await getToken();
  console.log('SEMA token obtained');

  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : null;

  const pending = await client.query('SELECT base_vehicle_id FROM _vcdb_pending ORDER BY base_vehicle_id DESC');
  let ids = pending.rows.map((r) => r.base_vehicle_id);
  if (limit) {
    ids = ids.slice(0, limit);
    console.log('Batch mode: processing', ids.length, 'of', pending.rows.length, 'pending');
  } else {
    console.log('Pending BaseVehicle IDs:', ids.length);
  }

  let yearsCreated = 0;
  let makesCreated = 0;
  let modelsCreated = 0;
  let baseVehiclesCreated = 0;
  const seenYears = new Set();
  const seenMakes = new Map();
  const seenModels = new Map();

  for (let i = 0; i < ids.length; i++) {
    const bvId = ids[i];
    if (i > 0 && i % 50 === 0) console.log(`  Resolved ${i}/${ids.length}`);

    let info;
    try {
      info = await expandedVehicleInfo(token, bvId);
    } catch (e) {
      console.warn(`  Skip ${bvId}:`, e.message);
      continue;
    }
    if (!info) continue;
    await new Promise((r) => setTimeout(r, 350)); // rate limit - 350ms between calls

    const year = parseInt(info.Year || info.year, 10);
    const makeName = (info.Make || info.MakeName || info.make || '').toString().trim();
    const modelName = (info.Model || info.ModelName || info.model || '').toString().trim();
    if (!year || !makeName || !modelName) continue;

    let yearId, makeId, modelId;

    if (!seenYears.has(year)) {
      const yr = await client.query(
        'INSERT INTO years (year) VALUES ($1) ON CONFLICT (year) DO UPDATE SET year = EXCLUDED.year RETURNING id',
        [year]
      );
      yearId = yr.rows[0].id;
      seenYears.add(year);
      yearsCreated++;
    } else {
      const yr = await client.query('SELECT id FROM years WHERE year = $1', [year]);
      yearId = yr.rows[0]?.id;
    }

    const makeKey = makeName.toLowerCase();
    if (!seenMakes.has(makeKey)) {
      const mk = await client.query(
        'INSERT INTO makes (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id',
        [makeName]
      );
      makeId = mk.rows[0].id;
      seenMakes.set(makeKey, makeId);
    } else {
      makeId = seenMakes.get(makeKey);
    }

    const modelKey = `${makeId}:${modelName.toLowerCase()}`;
    if (!seenModels.has(modelKey)) {
      const md = await client.query(
        `INSERT INTO models (make_id, name) VALUES ($1, $2)
         ON CONFLICT (make_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [makeId, modelName]
      );
      modelId = md.rows[0].id;
      seenModels.set(modelKey, modelId);
    } else {
      modelId = seenModels.get(modelKey);
    }

    await client.query(
      `INSERT INTO base_vehicles (id, year_id, make_id, model_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET year_id = EXCLUDED.year_id, make_id = EXCLUDED.make_id, model_id = EXCLUDED.model_id`,
      [bvId, yearId, makeId, modelId]
    );
    baseVehiclesCreated++;
  }

  console.log('Years:', yearsCreated, 'Makes:', makesCreated, 'Models:', modelsCreated, 'BaseVehicles:', baseVehiclesCreated);

  // Create vehicle stubs for SubModel IDs (only where base_vehicle exists)
  const vehicleStubs = await client.query(`
    SELECT DISTINCT fs.vehicle_id, fs.base_vehicle_id FROM fitments_staging fs
    WHERE fs.vehicle_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM base_vehicles bv WHERE bv.id = fs.base_vehicle_id)
  `);
  for (const v of vehicleStubs.rows) {
    await client.query(
      `INSERT INTO vehicles (id, base_vehicle_id, name) VALUES ($1, $2, '') ON CONFLICT (id) DO NOTHING`,
      [v.vehicle_id, v.base_vehicle_id]
    );
  }

  // Copy staging -> product_fitments
  const stagingRows = await client.query(`
    SELECT DISTINCT ON (brand_id, part_number, base_vehicle_id, COALESCE(vehicle_id, 0), COALESCE(engine_base_id, 0))
      brand_id, part_number, base_vehicle_id, vehicle_id, engine_base_id, part_type_id, qty, note
    FROM fitments_staging fs
    WHERE EXISTS (SELECT 1 FROM base_vehicles bv WHERE bv.id = fs.base_vehicle_id)
    ORDER BY brand_id, part_number, base_vehicle_id, COALESCE(vehicle_id, 0), COALESCE(engine_base_id, 0)
  `);

  for (const r of stagingRows.rows) {
    try {
      await client.query(
        `INSERT INTO product_fitments (brand_id, part_number, base_vehicle_id, vehicle_id, engine_base_id, part_type_id, qty, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [r.brand_id, r.part_number, r.base_vehicle_id, r.vehicle_id || null, r.engine_base_id || null, r.part_type_id, r.qty, r.note]
      );
    } catch (e) {
      if (e.code !== '23505') throw e;
    }
  }

  if (limit && ids.length > 0) {
    await client.query('DELETE FROM _vcdb_pending WHERE base_vehicle_id = ANY($1)', [ids]);
    console.log('Removed', ids.length, 'from _vcdb_pending. Run again for next batch.');
  } else {
    await client.query('DELETE FROM _vcdb_pending');
  }
  console.log('Fitments migrated from staging to product_fitments');
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
