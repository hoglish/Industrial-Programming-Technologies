import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

test('readConfig читает полную корректную конфигурацию', () => {
  const config = readConfig({
    API_PORT: '5513',
    DATABASE_URL: 'postgresql://user:password@127.0.0.1:5432/test',
    ENABLE_DEBUG_RESET: 'true',
  });
  assert.deepEqual(config, {
    port: 5513,
    connectionString: 'postgresql://user:password@127.0.0.1:5432/test',
    enableDebugReset: true,
  });
});

test('readConfig использует безопасные значения по умолчанию', () => {
  const config = readConfig({ DATABASE_URL: 'postgresql://example' });
  assert.equal(config.port, 5505);
  assert.equal(config.enableDebugReset, false);
});

test('readConfig отклоняет отсутствие DATABASE_URL и строку из пробелов', () => {
  for (const env of [{}, { DATABASE_URL: '   ' }]) {
    assert.throws(() => readConfig(env), /DATABASE_URL/);
  }
  assert.throws(
    () =>
      readConfig({
        DATABASE_URL: 'postgresql://user:secret@localhost/db',
        API_PORT: 'invalid',
      }),
    (error) => !error.message.includes('secret'),
  );
});
test('readConfig отклоняет порт вне диапазона и нечисловой порт', () => {
  for (const API_PORT of ['abc', '1023', '65536', '5505.5', ' 5505']) {
    assert.throws(
      () => readConfig({ DATABASE_URL: 'postgresql://example', API_PORT }),
      /API_PORT/,
      API_PORT,
    );
  }
  assert.equal(readConfig({ DATABASE_URL: 'postgresql://example', API_PORT: '65535' }).port, 65535);
  assert.equal(readConfig({ DATABASE_URL: 'postgresql://example', API_PORT: '1024' }).port, 1024);
});
test('readConfig принимает только true или false для ENABLE_DEBUG_RESET', () => {
  assert.equal(
    readConfig({ DATABASE_URL: 'postgresql://example', ENABLE_DEBUG_RESET: 'true' })
      .enableDebugReset,
    true,
  );
  assert.equal(
    readConfig({ DATABASE_URL: 'postgresql://example', ENABLE_DEBUG_RESET: 'false' })
      .enableDebugReset,
    false,
  );
  for (const ENABLE_DEBUG_RESET of ['TRUE', '1', 'yes', '', ' false ']) {
    assert.throws(
      () => readConfig({ DATABASE_URL: 'postgresql://example', ENABLE_DEBUG_RESET }),
      /ENABLE_DEBUG_RESET/,
      ENABLE_DEBUG_RESET,
    );
  }
});
