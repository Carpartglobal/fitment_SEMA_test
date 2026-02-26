#!/usr/bin/env node
/**
 * SEMA Data API v2 - Programmatic query script
 * Requires: SEMA_USERNAME, SEMA_PASSWORD in .env
 * Requires: SEMA Data Subscription (Turbo or higher for filtered exports)
 *
 * Usage:
 *   node scripts/sema-api-query.js years
 *   node scripts/sema-api-query.js makes [--year=2020]
 *   node scripts/sema-api-query.js models --year=2020 --make=Ford
 *   node scripts/sema-api-query.js submodels --year=2020 --make=Ford --model=F-150
 *   node scripts/sema-api-query.js engines --year=2020 --makeid=54 --modelid=679
 *
 * Optional: --brands=BGRW,BLDV to filter by AAIA brand IDs
 */

import { config } from 'dotenv';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
config({ path: join(ROOT, '.env') });

const SEMA_BASE = 'https://apps.semadata.org/sdapi/v2';
const RATE_DELAY_MS = 350;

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

function parseArgs() {
  const args = process.argv.slice(2);
  const cmd = (args[0] || '').toLowerCase();
  const opts = {};
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      opts[k] = v ?? true;
    }
  }
  return { cmd, opts };
}

function buildUrl(path, token, params = {}) {
  const q = new URLSearchParams({ token });
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== '') q.set(k, String(v));
  }
  return `${SEMA_BASE}${path}?${q.toString()}`;
}

async function apiGet(url) {
  const res = await fetch(url);
  const remaining = res.headers.get('x-rate-limit-remaining');
  if (remaining !== null) {
    const n = parseInt(remaining, 10);
    if (n <= 5) console.warn(`[SEMA] Rate limit remaining: ${n}`);
  }
  const data = await res.json();
  if (data.IsDataUpdating) {
    throw new Error('SEMA data is temporarily updating. Try again later.');
  }
  return data;
}

async function main() {
  const { cmd, opts } = parseArgs();
  if (!cmd || !['years', 'makes', 'models', 'submodels', 'engines', 'ymms'].includes(cmd)) {
    console.log(`Usage:
  sema-api-query.js years [--brands=BGRW,BLDV]
  sema-api-query.js makes [--year=2020] [--brands=BGRW]
  sema-api-query.js models [--year=2020] [--make=Ford] [--brands=BGRW]
  sema-api-query.js submodels [--year=2020] [--make=Ford] [--model=F-150] [--brands=BGRW]
  sema-api-query.js engines [--year=2020] [--makeid=54] [--modelid=679] [--brands=BGRW]
  sema-api-query.js ymms
`);
    process.exit(1);
  }

  const token = await getToken();
  console.error('SEMA token obtained');

  const brands = opts.brands ? opts.brands.split(',').map((b) => b.trim()).filter(Boolean) : [];
  const appendBrands = (u) => {
    if (brands.length === 0) return u;
    const extra = brands.map((b) => `aaia_brandids=${encodeURIComponent(b)}`).join('&');
    return u + (u.includes('?') ? '&' : '?') + extra;
  };

  let url;
  let result;

  switch (cmd) {
    case 'years': {
      url = appendBrands(buildUrl('/lookup/years', token, {}));
      result = await apiGet(url);
      const years = result.Years || result.years || [];
      console.log(JSON.stringify(years, null, 2));
      console.error(`${years.length} years`);
      break;
    }
    case 'makes': {
      const params = { year: opts.year };
      url = appendBrands(buildUrl('/lookup/makenames', token, params));
      result = await apiGet(url);
      await new Promise((r) => setTimeout(r, RATE_DELAY_MS));
      const makes = result.Makes || result.makes || [];
      console.log(JSON.stringify(makes, null, 2));
      console.error(`${makes.length} makes`);
      break;
    }
    case 'models': {
      const params = { year: opts.year, makename: opts.make };
      url = appendBrands(buildUrl('/lookup/modelnames', token, params));
      result = await apiGet(url);
      const models = result.Models || result.models || [];
      console.log(JSON.stringify(models, null, 2));
      console.error(`${models.length} models`);
      break;
    }
    case 'submodels': {
      const params = { year: opts.year, makename: opts.make, modelname: opts.model };
      url = appendBrands(buildUrl('/lookup/submodelnames', token, params));
      result = await apiGet(url);
      const submodels = result.Submodels || result.submodels || [];
      console.log(JSON.stringify(submodels, null, 2));
      console.error(`${submodels.length} submodels (variants)`);
      break;
    }
    case 'engines': {
      const params = { year: opts.year, makeid: opts.makeid, modelid: opts.modelid };
      if (!params.year || !params.makeid || !params.modelid) {
        console.error('engines requires --year, --makeid, --modelid (VCdb IDs)');
        process.exit(1);
      }
      url = appendBrands(buildUrl('/lookup/engines', token, params));
      result = await apiGet(url);
      const engines = result.Engines || result.engines || [];
      console.log(JSON.stringify(engines, null, 2));
      console.error(`${engines.length} engines`);
      break;
    }
    case 'ymms': {
      url = appendBrands(buildUrl('/vcdb/ymms', token, {}));
      result = await apiGet(url);
      const vehicles = result.Vehicles || result.vehicles || [];
      console.log(JSON.stringify(vehicles, null, 2));
      console.error(`${vehicles.length} vehicle combinations`);
      break;
    }
    default:
      process.exit(1);
  }

  const ok = result.success ?? result.Success;
  if (!ok && result.message) {
    console.error('API error:', result.message || result.Message);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
