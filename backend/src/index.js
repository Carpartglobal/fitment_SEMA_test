import Fastify from 'fastify';
import cors from '@fastify/cors';
import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import config from './config.js';
import pool from './db/pool.js';
import fitmentRoutes from './routes/fitment.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fastify = Fastify({ logger: true });

async function start() {
  if (!pool) {
    fastify.log.error('DATABASE_URL not set. Ensure PostgreSQL is running and .env has DATABASE_URL.');
    process.exit(1);
  }

  await fastify.register(cors, {
    origin: true,
    methods: ['GET', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  });

  fastify.register(fitmentRoutes, {
    prefix: '/api',
    pool,
  });

  fastify.get('/', async (req, reply) => {
    try {
      const html = await readFile(join(__dirname, '../../frontend/public/index.html'), 'utf-8');
      return reply.type('text/html').send(html);
    } catch {
      return reply.redirect(302, '/api');
    }
  });

  const port = config.port;
  try {
    await fastify.listen({ port, host: '0.0.0.0' });
    console.log(`Fitment API at http://localhost:${config.port}/api (real data)`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

start();
