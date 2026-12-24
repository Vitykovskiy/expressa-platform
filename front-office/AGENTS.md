# Front-office Expressa

[Общие ограничения](../AGENTS.md) · [Запуск](README.md) · [Документация](docs/INDEX.md) · [DoD](../docs/80-conventions/Code-Definition-of-Done-front-office.md)

- Код приложения живёт в `src`. Зависимости направлены от `app` к `pages → widgets → features → entities → shared`. Unit-спецификации хранятся рядом с кодом.
- Для клиентских экранов действуют [UI-контракты](docs/30-conventions/UI-contracts.md). Вход использует [общий OTP API](../docs/70-deployment/Environments.md#провайдер-смс) с контекстом `customer`.
