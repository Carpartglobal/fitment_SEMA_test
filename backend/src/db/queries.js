export const getYears = (pool) =>
  pool.query(`
    SELECT DISTINCT y.year
    FROM years y
    JOIN base_vehicles bv ON bv.year_id = y.id
    JOIN product_fitments pf ON pf.base_vehicle_id = bv.id
    ORDER BY y.year DESC
  `);

export const getMakes = (pool, year) =>
  pool.query(
    `
    SELECT DISTINCT m.id, m.name
    FROM makes m
    JOIN base_vehicles bv ON bv.make_id = m.id
    JOIN years y ON y.id = bv.year_id
    JOIN product_fitments pf ON pf.base_vehicle_id = bv.id
    WHERE y.year = $1
    ORDER BY m.name
  `,
    [year]
  );

export const getModels = (pool, year, makeName) =>
  pool.query(
    `
    SELECT DISTINCT bv.id as "baseVehicleId", md.name
    FROM models md
    JOIN makes m ON m.id = md.make_id
    JOIN base_vehicles bv ON bv.model_id = md.id
    JOIN years y ON y.id = bv.year_id
    JOIN product_fitments pf ON pf.base_vehicle_id = bv.id
    WHERE y.year = $1 AND m.name = $2
    ORDER BY md.name
  `,
    [year, makeName]
  );

export const getVariants = (pool, baseVehicleId) =>
  pool.query(
    `
    SELECT v.id, v.name
    FROM vehicles v
    WHERE v.base_vehicle_id = $1
    ORDER BY v.name
  `,
    [baseVehicleId]
  );

export const getEngines = (pool, baseVehicleId) =>
  pool.query(
    `
    SELECT DISTINCT e.id, COALESCE(e.name, 'Engine ' || e.id) as name
    FROM product_fitments pf
    JOIN engines e ON e.id = pf.engine_base_id
    WHERE pf.base_vehicle_id = $1 AND pf.engine_base_id IS NOT NULL
    ORDER BY e.id
  `,
    [baseVehicleId]
  );

export const getProductsByBaseVehicle = (pool, baseVehicleId, engineId = null) =>
  pool.query(
    engineId
      ? `
    SELECT DISTINCT pf.part_number, b.name as brand
    FROM product_fitments pf
    JOIN brands b ON b.id = pf.brand_id
    WHERE pf.base_vehicle_id = $1 AND pf.engine_base_id = $2
    ORDER BY part_number
  `
      : `
    SELECT DISTINCT pf.part_number, b.name as brand
    FROM product_fitments pf
    JOIN brands b ON b.id = pf.brand_id
    WHERE pf.base_vehicle_id = $1
    ORDER BY part_number
  `,
    engineId ? [baseVehicleId, engineId] : [baseVehicleId]
  );

export const getProductsByVehicle = (pool, vehicleId, engineId = null) =>
  pool.query(
    engineId
      ? `
    SELECT DISTINCT pf.part_number, b.name as brand
    FROM product_fitments pf
    JOIN brands b ON b.id = pf.brand_id
    WHERE pf.vehicle_id = $1 AND pf.engine_base_id = $2
    ORDER BY pf.part_number
  `
      : `
    SELECT pf.part_number, b.name as brand
    FROM product_fitments pf
    JOIN brands b ON b.id = pf.brand_id
    WHERE pf.vehicle_id = $1
    ORDER BY pf.part_number
  `,
    engineId ? [vehicleId, engineId] : [vehicleId]
  );
