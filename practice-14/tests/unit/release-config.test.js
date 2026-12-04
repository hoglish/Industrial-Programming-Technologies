import assert from 'node:assert/strict';
import test from 'node:test';
import { readConfig } from '../../src/config.js';

const base = { DATABASE_URL: 'postgresql://tip_app:secret@localhost/tip_tasks' };

test('readConfig читает API_HOST и отклоняет пробельное значение', () => {
  assert.equal(readConfig({ ...base, API_HOST: '0.0.0.0' }).host, '0.0.0.0');
  assert.throws(() => readConfig({ ...base, API_HOST: '   ' }), /API_HOST/);
});

test('readConfig применяет безопасные значения NODE_ENV, LOG_LEVEL и RELEASE_VERSION', () => {
  const config = readConfig(base);
  assert.equal(config.nodeEnv, 'development');
  assert.equal(config.logLevel, 'info');
  assert.equal(config.releaseVersion, '1.0.0');
});

test('readConfig отклоняет неизвестные environment, log level и release version', () => {
  assert.throws(() => readConfig({ ...base, NODE_ENV: 'staging' }), /NODE_ENV/);
  assert.throws(() => readConfig({ ...base, LOG_LEVEL: 'verbose' }), /LOG_LEVEL/);
  assert.throws(() => readConfig({ ...base, RELEASE_VERSION: 'latest' }), /RELEASE_VERSION/);
});

test('readConfig запрещает ENABLE_DEBUG_RESET=true в production', () => {
  assert.throws(
    () => readConfig({ ...base, NODE_ENV: 'production', ENABLE_DEBUG_RESET: 'true' }),
    /production/,
  );
});
