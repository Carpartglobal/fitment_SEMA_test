#!/usr/bin/env node
/**
 * Copy fitment data from local PostgreSQL to Railway PostgreSQL.
 * Requires: DATABASE_URL (local), DATABASE_URL_RAILWAY (Railway public URL)
 * Run after: npm run local:setup
 * Usage: node scripts/migrate-to-railway.js
 */

import { readdir, readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const MIGRATIONS_DIR = join(ROOT, 'backend', 'migrations');

async function loadEnv() {
  try {
    const { config } = await import('dotenv');
    config({ path: join(ROOT, '.env') });
  } catch {}
}

async function runMigrations(client) {
  const files = (await readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const f of files) {
    const sql = await readFile(join(MIGRATIONS_DIR, f), 'utf-8');
    await client.query(sql);
    console.log('  Migration:', f);
  }
}

async function main() {
  await loadEnv();
  const localUrl = process.env.DATABASE_URL;
  const railwayUrl = process.env.DATABASE_URL_RAILWAY;

  if (!localUrl || localUrl.includes('user:password@')) {
    console.error('Set DATABASE_URL in .env (local DB)');
    process.exit(1);
  }
  if (!railwayUrl || railwayUrl.includes('user:password@')) {
    console.error('Set DATABASE_URL_RAILWAY in .env (Railway public URL)');
    process.exit(1);
  }

  const local = new pg.Client({ connectionString: localUrl });
  const railway = new pg.Client({ connectionString: railwayUrl });

  try {
    await local.connect();
    await railway.connect();
    console.log('Connected to local and Railway');

    console.log('Running migrations on Railway...');
    await runMigrations(railway);
    console.log('Migrations complete');

    // Truncate Railway tables (reverse FK order)
    console.log('Truncating Railway tables...');
    await railway.query(`
      TRUNCATE product_fitments, vehicles, base_vehicles, models, years, makes, brands, engines CASCADE
    `);
    console.log('Truncate complete');

    // Copy in FK order
    const tables = [
      'years',
      'makes',
      'models',
      'base_vehicles',
      'vehicles',
      'brands',
      'engines',
      'product_fitments',
    ];

    const BATCH_SIZE = 300;
    for (const table of tables) {
      const res = await local.query(`SELECT * FROM ${table}`);
      const rows = res.rows;
      if (rows.length === 0) {
        console.log(`  ${table}: 0 rows (skip)`);
        continue;
      }

      const cols = Object.keys(rows[0]);
      const colList = cols.join(', ');
      let inserted = 0;

      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE);
        const placeholders = batch.map((_, rowIdx) => {
          const offset = rowIdx * cols.length;
          return '(' + cols.map((_, colIdx) => `$${offset + colIdx + 1}`).join(', ') + ')';
        }).join(', ');
        const sql = `INSERT INTO ${table} (${colList}) VALUES ${placeholders} ON CONFLICT DO NOTHING`;
        const vals = batch.flatMap((r) => cols.map((c) => r[c]));
        await railway.query(sql, vals);
        inserted += batch.length;
        if (table === 'product_fitments' && inserted % 10000 < BATCH_SIZE && inserted >= 10000) {
          console.log(`    ${table}: ${inserted}/${rows.length}`);
        }
      }

      console.log(`  ${table}: ${rows.length} rows`);

      // Reset sequence for SERIAL tables
      const seqMap = {
        years: 'years_id_seq',
        makes: 'makes_id_seq',
        models: 'models_id_seq',
        brands: 'brands_id_seq',
        product_fitments: 'product_fitments_id_seq',
      };
      if (seqMap[table]) {
        await railway.query(
          `SELECT setval($1, COALESCE((SELECT MAX(id) FROM ${table}), 0))`,
          [seqMap[table]]
        );
      }
    }

    console.log('\nData migration to Railway complete.');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    await local.end();
    await railway.end();
  }
}

main();
