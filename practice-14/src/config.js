function parsePort(raw) {
  if (!/^\d+$/.test(raw)) {
    throw new Error('API_PORT должен быть целым числом от 1024 до 65535.');
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('API_PORT должен быть целым числом от 1024 до 65535.');
  }
  return port;
}

function parseBoolean(raw, name) {
  if (raw === undefined) {
    return false;
  }
  if (raw === 'true') {
    return true;
  }
  if (raw === 'false') {
    return false;
  }
  throw new Error(`${name} должен быть true или false.`);
}

export function readConfig(env = process.env) {
  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('Не задан DATABASE_URL. Создайте .env по образцу .env.example.');
  }

  const host = env.API_HOST === undefined ? '127.0.0.1' : env.API_HOST.trim();
  if (!host) {
    throw new Error('API_HOST не должен быть пустым.');
  }

  const nodeEnv = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV должен быть development, test или production.');
  }

  const logLevel = env.LOG_LEVEL ?? 'info';
  if (!['debug', 'info', 'warn', 'error'].includes(logLevel)) {
    throw new Error('LOG_LEVEL должен быть debug, info, warn или error.');
  }

  const releaseVersion = env.RELEASE_VERSION ?? '1.0.0';
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(releaseVersion)) {
    throw new Error('RELEASE_VERSION должен иметь формат semver X.Y.Z.');
  }

  const enableDebugReset = parseBoolean(env.ENABLE_DEBUG_RESET, 'ENABLE_DEBUG_RESET');
  if (nodeEnv === 'production' && enableDebugReset) {
    throw new Error('ENABLE_DEBUG_RESET запрещён в production.');
  }

  return {
    host,
    port: parsePort(env.API_PORT ?? '5505'),
    connectionString,
    enableDebugReset,
    nodeEnv,
    logLevel,
    releaseVersion,
  };
}
