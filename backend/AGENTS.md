# Backend Expressa

[Общие ограничения](../AGENTS.md) · [Запуск](README.md) · [Документация](docs/INDEX.md) · [DoD](../docs/80-conventions/Code-Definition-of-Done-backend.md)

- Transport вызывает application. Application зависит от domain и портов. Adapters реализуют порты. Domain независим от NestJS, HTTP и PostgreSQL.
- Типы и константы храни рядом с кодом в `*.types.ts` и `*.constants.ts`, тесты — рядом с реализацией.
- Изменения поведения, команд, HTTP/OpenAPI и схемы БД требуют явной задачи. Для постоянных БД добавляй новую SQL-ревизию в `migrations/` и обновляй `schema.sql`. В local/test используют пустую схему и seed.
- Backend выбирает [провайдера СМС](docs/60-operations/Run-and-environment.md#локальная-проверка-смс) для обоих офисов.
- Для статической проверки HTTP-контракта предусмотрен `npm run openapi:check`.
