import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL?.trim();

if (!connectionString) {
  throw new Error('Для подготовки базы требуется DATABASE_URL.');
}

const pool = new Pool({
  connectionString,
  max: 1,
  connectionTimeoutMillis: 5000,
});

const client = await pool.connect();

try {
  const schema = await readFile(new URL('../sql/01_schema.sql', import.meta.url), 'utf8');

  const seed = await readFile(new URL('../sql/02_seed.sql', import.meta.url), 'utf8');

  await client.query('BEGIN');

  // Не допускаем одновременную подготовку одной базы.
  await client.query('SELECT pg_advisory_xact_lock(140014)');

  const result = await client.query(`
    SELECT
      to_regclass('public.categories') IS NOT NULL AS categories_exists,
      to_regclass('public.tasks') IS NOT NULL AS tasks_exists
  `);

  const { categories_exists, tasks_exists } = result.rows[0];

  if (categories_exists && tasks_exists) {
    console.log('Схема PostgreSQL уже существует. Повторное создание пропущено.');
  } else if (!categories_exists && !tasks_exists) {
    await client.query(schema);
    await client.query(seed);
    console.log('Схема и исходные данные PostgreSQL подготовлены.');
  } else {
    throw new Error('Обнаружена неполная схема PostgreSQL: проверьте таблицы categories и tasks.');
  }

  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
