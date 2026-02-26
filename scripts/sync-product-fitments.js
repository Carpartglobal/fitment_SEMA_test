#!/usr/bin/env node
/**
 * Copy fitments_staging -> product_fitments for all resolved base_vehicles.
 * Run this after resolve-vcdb to refresh product_fitments with newly resolved vehicles.
 * (resolve-vcdb already does this, but if product_fitments is stale, run this to re-sync.)
 */
import { config } from 'dotenv';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '..', '.env') });

async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  // Create vehicle stubs for SubModel IDs (required by product_fitments FK)
  const vehicleStubs = await client.query(`
    SELECT DISTINCT vehicle_id, base_vehicle_id FROM fitments_staging
    WHERE vehicle_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM base_vehicles bv WHERE bv.id = base_vehicle_id)
  `);
  for (const v of vehicleStubs.rows) {
    await client.query(
      `INSERT INTO vehicles (id, base_vehicle_id, name) VALUES ($1, $2, '') ON CONFLICT (id) DO NOTHING`,
      [v.vehicle_id, v.base_vehicle_id]
    );
  }
  console.log('Vehicle stubs:', vehicleStubs.rows.length);

  const stagingRows = await client.query(`
    SELECT DISTINCT ON (brand_id, part_number, base_vehicle_id, COALESCE(vehicle_id, 0), COALESCE(engine_base_id, 0))
      brand_id, part_number, base_vehicle_id, vehicle_id, engine_base_id, part_type_id, qty, note
    FROM fitments_staging fs
    WHERE EXISTS (SELECT 1 FROM base_vehicles bv WHERE bv.id = fs.base_vehicle_id)
    ORDER BY brand_id, part_number, base_vehicle_id, COALESCE(vehicle_id, 0), COALESCE(engine_base_id, 0)
  `);

  console.log('Copying', stagingRows.rows.length, 'fitments from staging to product_fitments...');

  let inserted = 0;
  let skipped = 0;
  const total = stagingRows.rows.length;
  for (let i = 0; i < total; i++) {
    const r = stagingRows.rows[i];
    try {
      await client.query(
        `INSERT INTO product_fitments (brand_id, part_number, base_vehicle_id, vehicle_id, engine_base_id, part_type_id, qty, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [r.brand_id, r.part_number, r.base_vehicle_id, r.vehicle_id || null, r.engine_base_id || null, r.part_type_id, r.qty, r.note]
      );
      inserted++;
    } catch (e) {
      if (e.code === '23505') skipped++;
      else throw e;
    }
    if ((i + 1) % 10000 === 0) console.log(`  Progress: ${i + 1}/${total}`);
  }

  console.log('Inserted:', inserted, 'Skipped (duplicates):', skipped);
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
