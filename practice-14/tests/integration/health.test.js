import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createFakeStore } from '../support/fake-store.js';
import { request, startServer } from '../support/http.js';

async function withApi(store, run) {
  const running = await startServer(createApp({ store, version: '1.0.0' }));
  try {
    await run(running.origin);
  } finally {
    await running.close();
  }
}

test('GET /health/live отвечает 200 без обращения к PostgreSQL', async () => {
  let pingCalls = 0;
  const store = {
    ...createFakeStore(),
    async ping() {
      pingCalls += 1;
      throw new Error('must not ping');
    },
  };
  await withApi(store, async (origin) => {
    const answer = await request(origin, '/health/live');
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body, { status: 'ok' });
    assert.equal(pingCalls, 0);
  });
});

test('GET /health/ready отвечает 200 и сообщает версию при доступной базе', async () => {
  await withApi(createFakeStore(), async (origin) => {
    const answer = await request(origin, '/health/ready');
    assert.equal(answer.response.status, 200);
    assert.deepEqual(answer.body, { status: 'ready', version: '1.0.0' });
  });
});

test('GET /health/ready отвечает 503 без внутренних деталей при отказе базы', async () => {
  const store = {
    ...createFakeStore(),
    async ping() {
      throw new Error('secret database detail');
    },
  };
  await withApi(store, async (origin) => {
    const answer = await request(origin, '/health/ready');
    assert.equal(answer.response.status, 503);
    assert.deepEqual(answer.body, { status: 'unavailable', error: 'DATABASE_UNAVAILABLE' });
    assert.doesNotMatch(JSON.stringify(answer.body), /secret database detail/);
  });
});
