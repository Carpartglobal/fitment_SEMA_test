import pg from 'pg';
import config from '../config.js';

const pool = config.databaseUrl
  ? new pg.Pool({ connectionString: config.databaseUrl, max: 20 })
  : null;

export default pool;
