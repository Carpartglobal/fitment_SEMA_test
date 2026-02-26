#!/usr/bin/env node
/**
 * Local setup: migrate -> import-aces -> resolve-vcdb -> sync-product-fitments
 * Uses DATABASE_URL (local PostgreSQL, e.g. docker-compose).
 * Run: docker-compose up -d  first, then: npm run local:setup
 * Usage: node scripts/run-local-setup.js [--limit=N]
 */

import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

function run(cmd, args = []) {
  return new Promise((resolve, reject) => {
    const proc = spawn('node', [cmd, ...args], {
      cwd: ROOT,
      stdio: 'inherit',
      env: { ...process.env },
    });
    proc.on('close', (code) => {
      if (code !== 0) reject(new Error(`${cmd} exited with ${code}`));
      else resolve();
    });
    proc.on('error', reject);
  });
}

async function main() {
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const resolveArgs = limitArg ? [limitArg] : [];

  console.log('0/4 Running migrate.js...');
  await run(join(ROOT, 'scripts', 'migrate.js'), []);

  console.log('\n1/4 Running import-aces.js...');
  await run(join(ROOT, 'scripts', 'import-aces.js'), []);

  console.log('\n2/4 Running resolve-vcdb.js...');
  await run(join(ROOT, 'scripts', 'resolve-vcdb.js'), resolveArgs);

  console.log('\n3/4 Running sync-product-fitments.js...');
  await run(join(ROOT, 'scripts', 'sync-product-fitments.js'), []);

  console.log('\nLocal setup complete. Run npm run migrate:to-railway to push data to Railway.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
