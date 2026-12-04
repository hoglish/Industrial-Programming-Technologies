# История изменений

## 1.0.0

### Добавлено

- Поддержка `API_HOST`, `NODE_ENV`, `LOG_LEVEL` и `RELEASE_VERSION`.
- Проверка SemVer и запрет debug reset в production.
- JSON-логирование с уровнями и маскированием чувствительных полей.
- Middleware request ID с заголовком `X-Request-Id`.
- Endpoints `/health/live` и `/health/ready`.
- Управляемое завершение по SIGINT/SIGTERM с таймаутом.
- Dockerfile, Docker Compose, GitHub Actions и smoke-проверка.
- Эксплуатационная документация и сценарий демонстрации.

### Изменено

- Приложение принимает конфигурацию релиза, logger и версию.
- CORS разрешает `X-Request-Id` и открывает его в ответе.
- Сервер запускается на заданном `API_HOST` и использует общий shutdown handler.

### Исправлено

- Устранены заглушки релизной конфигурации, health, logger и lifecycle.
- В production нельзя включить endpoint debug reset.
- Чувствительные поля не выводятся в открытом виде в структурированные логи.
