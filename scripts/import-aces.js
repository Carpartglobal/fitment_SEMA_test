#!/usr/bin/env node
/**
 * ACES Import - Parse sema-data/ XML and load into product_fitments
 * Requires: DATABASE_URL, migrations run
 * Usage: node scripts/import-aces.js [sema-data]
 */

import { readdir, readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { XMLParser } from 'fast-xml-parser';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DEFAULT_DIR = process.argv[2] || join(ROOT, 'sema-data');

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

async function loadEnv() {
  try {
    const { config } = await import('dotenv');
    config({ path: join(ROOT, '.env') });
  } catch {}
}

function* walkXml(dir) {
  // sync generator - we'll wrap in async
}

async function* walkXmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      yield* walkXmlFiles(full);
    } else if (e.name.toLowerCase().endsWith('.xml')) {
      yield full;
    }
  }
}

function parseAces(content) {
  const obj = parser.parse(content);
  const aces = (obj && obj.ACES) || (obj && obj.ac) || obj;
  if (!aces) return null;
  const header = aces.Header || aces.header || {};
  const body = aces.App || aces.app;
  const apps = Array.isArray(body) ? body : body ? [body] : [];
  const brandAAIAID = (header.BrandAAIAID || header.brandaaiaid || '').toString().trim();
  const companyName = (header.Company || header.company || brandAAIAID).toString().trim();
  return { brandAAIAID, companyName, apps };
}

function extractApp(app) {
  const bv = app.BaseVehicle || app.baseVehicle;
  const baseVehicleId = bv ? parseInt(bv['@_id'] ?? bv.id ?? bv, 10) : null;
  const subModel = app.SubModel || app.subModel;
  const vehicleId = subModel ? parseInt(subModel['@_id'] ?? subModel.id ?? subModel, 10) : null;
  const engineBase = app.EngineBase || app.engineBase;
  const engineBaseId = engineBase ? parseInt(engineBase['@_id'] ?? engineBase.id ?? engineBase, 10) : null;
  const part = app.Part || app.part;
  const partNumber = typeof part === 'object' ? (part['#text'] ?? part['@_partNumber'] ?? '').toString().trim() : (part || '').toString().trim();
  const pt = app.PartType || app.partType;
  const partTypeId = pt ? parseInt(pt['@_id'] ?? pt.id ?? pt, 10) : null;
  const qty = parseInt(app.Qty || app.qty || '1', 10) || 1;
  const note = (app.Note || app.note || '').toString().trim() || null;
  return { baseVehicleId, vehicleId, engineBaseId, partNumber, partTypeId, qty, note };
}

async function main() {
  await loadEnv();
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl || dbUrl.includes('user:password@')) {
    console.error('Set DATABASE_URL in .env');
    process.exit(1);
  }

  const client = new pg.Client({ connectionString: dbUrl });
  await client.connect();

  // Clear staging for clean re-run (avoids duplicates)
  await client.query('TRUNCATE fitments_staging');
  console.log('Cleared fitments_staging for fresh import');

  const dir = DEFAULT_DIR.startsWith('/') || /^[A-Za-z]:[\\/]/.test(DEFAULT_DIR) ? DEFAULT_DIR : join(ROOT, DEFAULT_DIR);

  let totalFitments = 0;
  const pendingBaseVehicleIds = new Set();

  for await (const fp of walkXmlFiles(dir)) {
    const content = await readFile(fp, 'utf-8');
    const parsed = parseAces(content);
    if (!parsed || !parsed.brandAAIAID) continue;

    const { brandAAIAID, companyName, apps } = parsed;

    // Upsert brand
    const brandRes = await client.query(
      `INSERT INTO brands (aaia_id, name) VALUES ($1, $2)
       ON CONFLICT (aaia_id) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [brandAAIAID, companyName]
    );
    const brandId = brandRes.rows[0].id;

    let inserted = 0;

    for (const app of apps) {
      const rec = extractApp(app);
      if (!rec.baseVehicleId || !rec.partNumber) continue;

      pendingBaseVehicleIds.add(rec.baseVehicleId);

      if (rec.engineBaseId) {
        await client.query(`INSERT INTO engines (id, name) VALUES ($1, NULL) ON CONFLICT (id) DO NOTHING`, [rec.engineBaseId]);
      }
      const res = await client.query(
        `INSERT INTO fitments_staging (brand_id, part_number, base_vehicle_id, vehicle_id, engine_base_id, part_type_id, qty, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [brandId, rec.partNumber, rec.baseVehicleId, rec.vehicleId || null, rec.engineBaseId || null, rec.partTypeId, rec.qty, rec.note]
      );
      if (res.rowCount > 0) inserted++;
      totalFitments++;
    }

    console.log(`${brandAAIAID} (${companyName}): ${inserted} fitments from ${fp.split(/[/\\]/).pop()}`);
  }

  // Store pending base vehicle IDs for VCdb resolution
  await client.query('DELETE FROM _vcdb_pending');
  for (const bvid of pendingBaseVehicleIds) {
    await client.query(
      'INSERT INTO _vcdb_pending (base_vehicle_id) VALUES ($1) ON CONFLICT DO NOTHING',
      [bvid]
    );
  }

  console.log('\nTotal fitment records:', totalFitments);
  console.log('Pending BaseVehicle IDs for VCdb resolution:', pendingBaseVehicleIds.size);
  await client.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
