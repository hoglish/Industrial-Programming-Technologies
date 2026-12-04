function withTimeout(promise, timeoutMs, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Таймаут завершения: ${label}.`)), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

export function createShutdown({ server, pool, logger = console, timeoutMs = 5000 } = {}) {
  let shutdownPromise;
  return function shutdown(signal = 'SIGTERM') {
    if (shutdownPromise) {
      return shutdownPromise;
    }
    shutdownPromise = (async () => {
      logger.info?.('Начато завершение приложения', { signal });
      if (server?.listening) {
        await withTimeout(
          new Promise((resolve, reject) => {
            server.close((error) => (error ? reject(error) : resolve()));
            server.closeIdleConnections?.();
          }),
          timeoutMs,
          'HTTP server',
        );
      }
      if (pool?.end) {
        await withTimeout(pool.end(), timeoutMs, 'PostgreSQL pool');
      }
      logger.info?.('Приложение остановлено', { signal });
    })();
    return shutdownPromise;
  };
}
