import {
  getYears,
  getMakes,
  getModels,
  getVariants,
  getEngines,
  getProductsByBaseVehicle,
  getProductsByVehicle,
} from '../db/queries.js';

export default async function fitmentRoutes(fastify, { pool }) {
  fastify.get('/', async () => ({
    service: 'Fitment API',
    version: '0.1.0',
    endpoints: {
      years: 'GET /api/years',
      makes: 'GET /api/makes?year=',
      models: 'GET /api/models?year=&make=',
      variants: 'GET /api/variants?base_vehicle_id=',
      engines: 'GET /api/engines?base_vehicle_id=',
      products: 'GET /api/products?base_vehicle_id= or ?vehicle_id= or ?engine_id=',
      health: 'GET /api/health',
    },
  }));

  fastify.get('/years', async () => {
    const r = await getYears(pool);
    return { years: r.rows.map((x) => x.year) };
  });

  fastify.get('/makes', async (req) => {
    const year = req.query.year;
    if (!year) return { makes: [] };
    const r = await getMakes(pool, parseInt(year, 10));
    return { makes: r.rows };
  });

  fastify.get('/models', async (req) => {
    const { year, make } = req.query;
    if (!year || !make) return { models: [] };
    const r = await getModels(pool, parseInt(year, 10), make);
    return {
      models: r.rows.map((x) => ({ id: x.baseVehicleId, name: x.name })),
    };
  });

  fastify.get('/variants', async (req) => {
    const baseVehicleId = req.query.base_vehicle_id;
    if (!baseVehicleId) return { variants: [] };
    const r = await getVariants(pool, parseInt(baseVehicleId, 10));
    return { variants: r.rows };
  });

  fastify.get('/engines', async (req) => {
    const baseVehicleId = req.query.base_vehicle_id;
    if (!baseVehicleId) return { engines: [] };
    try {
      const r = await getEngines(pool, parseInt(baseVehicleId, 10));
      return { engines: r.rows };
    } catch (e) {
      return { engines: [] };
    }
  });

  fastify.get('/products', async (req) => {
    const vehicleId = req.query.vehicle_id;
    const baseVehicleId = req.query.base_vehicle_id;
    const engineId = req.query.engine_id ? parseInt(req.query.engine_id, 10) : null;

    if (vehicleId) {
      const r = await getProductsByVehicle(pool, parseInt(vehicleId, 10), engineId);
      return { products: r.rows };
    }
    if (baseVehicleId) {
      const r = await getProductsByBaseVehicle(
        pool,
        parseInt(baseVehicleId, 10),
        engineId
      );
      return { products: r.rows };
    }
    return { products: [] };
  });

  fastify.get('/health', async () => {
    try {
      await pool.query('SELECT 1');
      return { ok: true, db: 'connected' };
    } catch {
      return { ok: false, db: 'error' };
    }
  });
}
