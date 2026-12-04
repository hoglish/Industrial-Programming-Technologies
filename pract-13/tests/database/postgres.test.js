import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createPool } from '../../src/db.js';
import { createPostgresStore } from '../../src/store.js';
import { request, startServer } from '../support/http.js';

async function withDatabase(run) {
  const connectionString = process.env.DATABASE_URL?.trim();
  assert.ok(connectionString, 'Для test:db требуется DATABASE_URL.');

  const pool = createPool(connectionString);
  const store = createPostgresStore(pool);

  try {
    assert.equal(await store.ping(), true);
    await store.reset();
    await run({ pool, store });
  } finally {
    try {
      await store.reset();
    } finally {
      await pool.end();
    }
  }
}

async function snapshot(pool) {
  const categories = await pool.query('SELECT id, name FROM public.categories ORDER BY id');
  const tasks = await pool.query(
    `SELECT id, title, completed, priority, category_id
     FROM public.tasks ORDER BY id`,
  );

  return {
    categories: categories.rows,
    tasks: tasks.rows,
  };
}

function json(value, method = 'POST') {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  };
}

test('PostgreSQL: ROLLBACK восстанавливает данные после ошибки внутри reset', async () => {
  await withDatabase(async ({ pool, store }) => {
    const before = await snapshot(pool);

    // Создаём триггер, который намеренно ломает вторую часть reset.
    await pool.query(`
      CREATE OR REPLACE FUNCTION public.fail_category_insert_for_test()
      RETURNS trigger
      LANGUAGE plpgsql
      AS $$
      BEGIN
        RAISE EXCEPTION 'forced rollback test';
      END;
      $$
    `);

    await pool.query(`
      CREATE TRIGGER fail_category_insert_for_test
      BEFORE INSERT ON public.categories
      FOR EACH STATEMENT
      EXECUTE FUNCTION public.fail_category_insert_for_test()
    `);

    try {
      // reset успеет удалить задачи и категории,
      // но INSERT категорий вызовет ошибку.
      await assert.rejects(store.reset(), /forced rollback test/);
    } finally {
      await pool.query(`
        DROP TRIGGER IF EXISTS fail_category_insert_for_test
        ON public.categories
      `);

      await pool.query(`
        DROP FUNCTION IF EXISTS
        public.fail_category_insert_for_test()
      `);
    }

    // После ROLLBACK обе таблицы должны остаться в исходном состоянии.
    const after = await snapshot(pool);

    assert.deepEqual(after, before);

    console.log('ROLLBACK подтверждён: исходные данные восстановлены.');
  });
});

test('PostgreSQL: HTTP API сохраняет изменения в реальной базе', async () => {
  await withDatabase(async ({ store }) => {
    const server = await startServer(createApp({ store }));

    try {
      // 1. Создание задачи через HTTP.
      const created = await request(
        server.origin,
        '/api/tasks',
        json({
          title: 'Интеграционная проверка PostgreSQL',
          priority: 'high',
          categoryId: 2,
        }),
      );

      assert.equal(created.response.status, 201);

      const id = created.body.data.id;

      // Проверяем, что запись действительно появилась в PostgreSQL.
      const saved = await store.getTask(id);

      assert.equal(saved.title, 'Интеграционная проверка PostgreSQL');
      assert.equal(saved.priority, 'high');

      // 2. Обновление задачи через HTTP.
      const updated = await request(
        server.origin,
        `/api/tasks/${id}`,
        json({ completed: true }, 'PATCH'),
      );

      assert.equal(updated.response.status, 200);

      const updatedInDb = await store.getTask(id);
      assert.equal(updatedInDb.completed, true);

      // 3. Удаление задачи через HTTP.
      const deleted = await request(server.origin, `/api/tasks/${id}`, { method: 'DELETE' });

      assert.equal(deleted.response.status, 204);

      // Проверяем фактическое отсутствие записи в PostgreSQL.
      assert.equal(await store.getTask(id), null);

      console.log('HTTP → PostgreSQL подтверждён: POST, PATCH и DELETE выполнены.');
    } finally {
      await server.close();
    }
  });
});
