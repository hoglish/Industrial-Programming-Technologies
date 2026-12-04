import { randomUUID } from 'node:crypto';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const SECRET_KEYS = /password|authorization|cookie|connectionstring|databaseurl|token|secret/i;

function redact(value, key = '') {
  if (SECRET_KEYS.test(key)) {
    return '[REDACTED]';
  }
  if (Array.isArray(value)) {
    return value.map((item) => redact(item));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [name, redact(item, name)]),
    );
  }
  if (typeof value === 'string') {
    return value.replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/gi, '$1[REDACTED]@');
  }
  return value;
}

export function createLogger({
  level = 'info',
  stream = process.stdout,
  clock = () => new Date(),
} = {}) {
  if (!Object.hasOwn(LEVELS, level)) {
    throw new TypeError('Неизвестный уровень логирования.');
  }
  function log(eventLevel, message, fields = {}) {
    if (!Object.hasOwn(LEVELS, eventLevel)) {
      throw new TypeError('Неизвестный уровень логирования.');
    }
    if (LEVELS[eventLevel] < LEVELS[level]) {
      return;
    }
    const record = redact({
      timestamp: clock().toISOString(),
      level: eventLevel,
      message: String(message),
      ...fields,
    });
    stream.write(`${JSON.stringify(record)}\n`);
  }
  return Object.fromEntries(
    Object.keys(LEVELS).map((name) => [name, (message, fields) => log(name, message, fields)]),
  );
}

export function requestLogger({
  logger = createLogger(),
  idFactory = randomUUID,
  clock = () => performance.now(),
} = {}) {
  return (req, res, next) => {
    const supplied = req.headers['x-request-id'];
    const requestId =
      typeof supplied === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(supplied)
        ? supplied
        : idFactory();
    const started = clock();
    res.setHeader('X-Request-Id', requestId);
    res.once('finish', () => {
      logger.info('HTTP request', {
        requestId,
        method: req.method,
        path: (req.originalUrl ?? req.url).split('?')[0],
        status: res.statusCode,
        durationMs: Math.max(0, Math.round(clock() - started)),
      });
    });
    next();
  };
}
