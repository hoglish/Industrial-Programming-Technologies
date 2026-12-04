import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { createLogger, requestLogger } from '../../src/logger.js';

function capture() {
  const chunks = [];
  return { chunks, stream: { write: (value) => chunks.push(value) } };
}

test('logger пишет одну JSON-запись с обязательными полями', () => {
  const output = capture();
  const logger = createLogger({
    stream: output.stream,
    clock: () => new Date('2026-01-02T03:04:05.000Z'),
  });
  logger.info('started', { port: 5505 });
  const row = JSON.parse(output.chunks[0]);
  assert.equal(output.chunks.length, 1);
  assert.deepEqual(row, {
    timestamp: '2026-01-02T03:04:05.000Z',
    level: 'info',
    message: 'started',
    port: 5505,
  });
});

test('logger отбрасывает события ниже настроенного уровня', () => {
  const output = capture();
  createLogger({ level: 'warn', stream: output.stream }).info('skip');
  assert.equal(output.chunks.length, 0);
});

test('logger скрывает password, authorization, cookie и connectionString', () => {
  const output = capture();
  const logger = createLogger({ stream: output.stream });
  logger.info('credentials', {
    password: 'p',
    authorization: 'Bearer x',
    cookie: 'sid',
    connectionString: 'postgres://u:p@host/db',
  });
  const text = output.chunks[0];
  for (const secret of ['Bearer x', 'sid', 'postgres://u:p@host']) {
    assert.equal(text.includes(secret), false);
  }
  assert.equal(JSON.parse(text).password, '[REDACTED]');
});

test('requestLogger возвращает X-Request-Id и фиксирует метод, путь, статус и durationMs', () => {
  const output = capture();
  const logger = createLogger({ stream: output.stream });
  let now = 10;
  const req = {
    headers: { 'x-request-id': 'req-123' },
    method: 'GET',
    originalUrl: '/health/live?x=1',
    url: '/health/live',
  };
  const res = new EventEmitter();
  res.setHeader = (key, value) => {
    res[key] = value;
  };
  res.statusCode = 200;
  requestLogger({ logger, clock: () => now })(req, res, () => {});
  now = 15;
  assert.equal(res['X-Request-Id'], 'req-123');
  res.emit('finish');
  const row = JSON.parse(output.chunks[0]);
  assert.equal(row.method, 'GET');
  assert.equal(row.path, '/health/live');
  assert.equal(row.status, 200);
  assert.equal(row.durationMs, 5);
});
