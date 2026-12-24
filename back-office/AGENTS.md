# Back-office Expressa

[Общие ограничения](../AGENTS.md) · [Запуск](README.md) · [Документация](docs/INDEX.md) · [Покрытие](docs/COVERAGE.md) · [DoD](../docs/80-conventions/Code-Definition-of-Done-back-office.md)

- По [ADR-011](../docs/20-architecture/ADR/ADR-011-back-office-clean-slate.md) интерфейс 2.0 проектируется с нуля. Сохраняй стек, границы зависимостей, роли, бизнес-правила и API. Не восстанавливай продуктовые файлы из истории Git.
- Различай [фактическое состояние перехода на staff](docs/10-architecture/ui-ownership.md) и [требования полного продукта](../docs/50-interfaces/Back-office-UI.md). Вход сотрудника использует [общий OTP API](../docs/70-deployment/Environments.md#провайдер-смс) с контекстом `staff`.
- Для npm используй локальный `package-lock.json` и команды из `package.json`.
