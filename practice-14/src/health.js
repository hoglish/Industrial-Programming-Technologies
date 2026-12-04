import { Router } from 'express';

export function createHealthRouter({ store, version = '1.0.0' } = {}) {
  if (!store || typeof store.ping !== 'function') {
    throw new TypeError('Для health router требуется store.ping().');
  }
  const router = Router();
  router.get('/live', (_req, res) => res.status(200).json({ status: 'ok' }));
  router.get('/ready', async (_req, res) => {
    try {
      if (!(await store.ping())) {
        throw new Error('Database ping failed');
      }
      res.status(200).json({ status: 'ready', version });
    } catch {
      res.status(503).json({ status: 'unavailable', error: 'DATABASE_UNAVAILABLE' });
    }
  });
  return router;
}
