import { createApp } from './app.js';
import { readConfig } from './config.js';
import { createPool } from './db.js';
import { createPostgresStore } from './store.js';
import { createLogger } from './logger.js';
import { createShutdown } from './lifecycle.js';

let pool;
let server;
let shutdown;
let stopping = false;

try {
  const config = readConfig();
  const logger = createLogger({ level: config.logLevel });
  pool = createPool(config.connectionString);
  const store = createPostgresStore(pool);
  await store.ping();
  const app = createApp({
    store,
    enableDebugReset: config.enableDebugReset,
    logger,
    version: config.releaseVersion,
  });
  server = app.listen(config.port, config.host, () => {
    logger.info('API запущен', {
      host: config.host,
      port: config.port,
      version: config.releaseVersion,
      environment: config.nodeEnv,
    });
  });
  shutdown = createShutdown({ server, pool, logger });
  server.on('error', (error) => {
    logger.error('Ошибка HTTP-сервера', { code: error.code });
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      if (stopping) {
        return;
      }
      stopping = true;
      try {
        await shutdown(signal);
      } catch (error) {
        logger.error('Ошибка при завершении', { message: error.message });
        process.exitCode = 1;
      }
    });
  }
} catch (error) {
  console.error(`API не запущен: ${error.message}`);
  if (pool) {
    await pool.end().catch(() => {});
  }
  process.exitCode = 1;
}
