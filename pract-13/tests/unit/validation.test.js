import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../src/errors.js';
import { validateTaskInput } from '../../src/task-validation.js';
import { parseFilters, parsePositiveId } from '../../src/validation.js';

const categories = new Set([1, 2, 3]);

test('parsePositiveId принимает диапазон integer PostgreSQL', () => {
  assert.equal(parsePositiveId('1'), 1);
  assert.equal(parsePositiveId('2147483647'), 2147483647);
});

test('parsePositiveId отклоняет неоднозначные и недопустимые значения', () => {
  for (const value of ['0', '-1', '+1', '01', '1.0', ' 1', '2147483648', 'abc']) {
    assert.equal(parsePositiveId(value), null, value);
  }
});

test('parseFilters разбирает полный набор фильтров', () => {
  const params = new URLSearchParams({
    completed: 'false',
    priority: 'high',
    categoryId: '2',
    q: '  ПРОВЕР  ',
  });
  assert.deepEqual(parseFilters(params), {
    completed: false,
    priority: 'high',
    categoryId: 2,
    q: 'ПРОВЕР',
  });
});

test('parseFilters возвращает нейтральные значения без query', () => {
  assert.deepEqual(parseFilters(new URLSearchParams()), {
    completed: null,
    priority: null,
    categoryId: null,
    q: '',
  });
});

test('parseFilters отклоняет неизвестный и повторённый параметр', () => {
  assert.throws(
    () => parseFilters(new URLSearchParams('page=1')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
  assert.throws(
    () => parseFilters(new URLSearchParams('q=a&q=b')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
});

test('validateTaskInput нормализует POST без изменения исходного объекта', () => {
  const source = { title: '  Новая задача  ', priority: 'medium', categoryId: 2 };
  const result = validateTaskInput(source, { categoryIds: categories });
  assert.deepEqual(result, { title: 'Новая задача', priority: 'medium', categoryId: 2 });
  assert.equal(source.title, '  Новая задача  ');
  assert.notEqual(result, source);
});

test('validateTaskInput сохраняет false при частичном обновлении', () => {
  assert.deepEqual(
    validateTaskInput({ completed: false }, { partial: true, categoryIds: categories }),
    { completed: false },
  );
});

test('validateTaskInput отклоняет не-объект, массив и null', () => {
  for (const value of [null, [], 'строка', 42]) {
    assert.throws(
      () => validateTaskInput(value, { categoryIds: categories }),
      (error) =>
        error instanceof ApiError && error.status === 400 && error.code === 'VALIDATION_ERROR',
      value,
    );
  }
});
test('validateTaskInput сообщает обязательные и неизвестные поля POST', () => {
  assert.throws(
    () => validateTaskInput({ title: 'Задача', extra: true }, { categoryIds: categories }),
    (error) => {
      assert.equal(error.status, 400);
      assert.equal(error.code, 'VALIDATION_ERROR');
      assert.ok(Object.hasOwn(error.details, 'priority'));
      assert.ok(Object.hasOwn(error.details, 'categoryId'));
      assert.ok(Object.hasOwn(error.details, 'extra'));
      return true;
    },
  );
});
test('validateTaskInput отклоняет пустой PATCH и несуществующую категорию', () => {
  assert.throws(
    () => validateTaskInput({}, { partial: true, categoryIds: categories }),
    (error) => error instanceof ApiError && error.details.body !== undefined,
  );
  assert.throws(
    () => validateTaskInput({ categoryId: 999 }, { partial: true, categoryIds: categories }),
    (error) => error instanceof ApiError && error.details.categoryId === 'Категория не найдена.',
  );
});
test('validateTaskInput проверяет границы title, priority и тип completed', () => {
  const valid = validateTaskInput(
    { title: ` ${'а'.repeat(100)} `, priority: 'high', categoryId: 1 },
    { categoryIds: categories },
  );
  assert.equal(valid.title.length, 100);
  for (const title of ['', '   ', 'а'.repeat(101), 12]) {
    assert.throws(
      () =>
        validateTaskInput({ title, priority: 'low', categoryId: 1 }, { categoryIds: categories }),
      (error) => error instanceof ApiError && Object.hasOwn(error.details, 'title'),
      title,
    );
  }
  for (const priority of ['urgent', '', 1]) {
    assert.throws(
      () => validateTaskInput({ title: 'X', priority, categoryId: 1 }, { categoryIds: categories }),
      (error) => error instanceof ApiError && Object.hasOwn(error.details, 'priority'),
      priority,
    );
  }
  for (const completed of ['false', 0, null]) {
    assert.throws(
      () => validateTaskInput({ completed }, { partial: true, categoryIds: categories }),
      (error) => error instanceof ApiError && Object.hasOwn(error.details, 'completed'),
      completed,
    );
  }
});

test('вариант 2: query отклоняет повторённый completed и неизвестное имя параметра', () => {
  for (const query of ['completed=true&completed=false', 'unknown=value']) {
    assert.throws(
      () => parseFilters(new URLSearchParams(query)),
      (error) =>
        error instanceof ApiError && error.status === 400 && error.code === 'INVALID_QUERY',
      query,
    );
  }
});
