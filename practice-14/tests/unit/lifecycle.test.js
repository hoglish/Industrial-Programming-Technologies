import assert from 'node:assert/strict';
import test from 'node:test';
import { createShutdown } from '../../src/lifecycle.js';

test('shutdown прекращает приём запросов, закрывает pool и пишет итоговый лог', async () => {
  const events = [];
  const server = {
    listening: true,
    close(callback) {
      events.push('server');
      this.listening = false;
      callback();
    },
    closeIdleConnections() {},
  };
  const pool = {
    async end() {
      events.push('pool');
    },
  };
  const logger = {
    info(message) {
      events.push(message);
    },
  };
  await createShutdown({ server, pool, logger })('SIGTERM');
  assert.deepEqual(events, [
    'Начато завершение приложения',
    'server',
    'pool',
    'Приложение остановлено',
  ]);
});

test('повторный shutdown возвращает тот же promise и не закрывает ресурсы дважды', async () => {
  let calls = 0;
  const pool = {
    async end() {
      calls += 1;
    },
  };
  const shutdown = createShutdown({ pool, logger: { info() {} } });
  const first = shutdown();
  const second = shutdown();
  assert.equal(first, second);
  await first;
  assert.equal(calls, 1);
});

test('shutdown завершается ошибкой после ограниченного таймаута', async () => {
  const server = { listening: true, close() {}, closeIdleConnections() {} };
  await assert.rejects(
    createShutdown({ server, timeoutMs: 15, logger: { info() {} } })(),
    /Таймаут/,
  );
});
