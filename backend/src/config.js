import { config } from 'dotenv';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
[join(__dirname, '../../.env'), join(__dirname, '../.env')].forEach((p) => config({ path: p }));

const portIdx = process.argv.indexOf('--port');
const nextArg = portIdx >= 0 ? process.argv[portIdx + 1] : undefined;
const portFromArg = (portIdx >= 0 && nextArg && !String(nextArg).startsWith('-'))
  ? parseInt(nextArg, 10) : null;
const portEq = process.argv.find((a) => typeof a === 'string' && a.startsWith('--port='));
const portFromEq = portEq ? parseInt(portEq.split('=')[1], 10) : null;
let port = (portFromArg && !isNaN(portFromArg)) || (portFromEq && !isNaN(portFromEq))
  ? (portFromArg || portFromEq) : parseInt(process.env.PORT || '4100', 10);
if (port === 3000) port = 4100;

export default {
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
};
