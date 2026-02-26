#!/usr/bin/env node
/**
 * Run full Railway setup: import-aces -> resolve-vcdb -> sync-product-fitments
 * Requires: DATABASE_URL, SEMA_USERNAME, SEMA_PASSWORD in .env
 * Usage: node scripts/run-railway-setup.js [--limit=N]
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

  console.log('1/3 Running import-aces.js...');
  await run(join(ROOT, 'scripts', 'import-aces.js'), []);

  console.log('\n2/3 Running resolve-vcdb.js...');
  await run(join(ROOT, 'scripts', 'resolve-vcdb.js'), resolveArgs);

  console.log('\n3/3 Running sync-product-fitments.js...');
  await run(join(ROOT, 'scripts', 'sync-product-fitments.js'), []);

  console.log('\nRailway setup complete.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
