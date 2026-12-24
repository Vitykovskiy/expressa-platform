# Expressa

## Абсолютное правило до приёмки

До явной приёмки результата пользователем запрещено создавать, менять и запускать автотесты. После приёмки это разрешено только по прямому запросу. Не включай тестовые команды в pre-commit, pre-push, CI и deployment-gate. Это правило имеет приоритет над остальными инструкциями репозитория.

Пользовательские сценарии проверяют вручную в работающем приложении. Отдельного E2E-контура нет. Новые проверочные скрипты, валидаторы и автоматизация требуют прямого поручения.

## Работа в проекте

Способ решения и инструменты выбирай сам. Применяй только [требования по задаче](docs/80-conventions/INDEX.md) и правила затронутых приложений — [backend](backend/AGENTS.md), [front-office](front-office/AGENTS.md), [back-office](back-office/AGENTS.md).

- Между приложениями запрещены прямые импорты исходников. При изменении HTTP API обнови [контракт backend и оба клиентских снимка](docs/20-architecture/Cross-repository-contracts.md).
- Для кода обязательны DoD приложения, [критерии чистого кода](docs/80-conventions/Clean-code.md), [корневой Prettier](.prettierrc.json) и локальный ESLint. Для Vue действуют [правила проекта](docs/40-quality/Vue-code-style.md). Форматируй только затронутые файлы.
- При видимых изменениях в любом офисе осмотри работающий экран после последних правок. Для [визуальной приёмки](docs/40-quality/Validation-strategy.md#браузерная-ui-приёмка) нужна независимая проверка.
- Изменения поведения и [документации](docs/INDEX.md) синхронизируй по [протоколу обновления](docs/00-meta/Update-protocol.md).
- Обычные задачи не запускают [кампанию качества](docs/40-quality/Expressa-quality-campaign-goal.md) с её последовательной работой и приёмкой.

## SSH и поставка

Для ручного входа сначала выбери среду по [карте SSH](docs/70-deployment/Access-and-deployment-state.md#подключение-по-ssh).
Development и staging используют `ssh timeweb`, production на FirstVDS — `ssh expressa-production`.
Пользовательское подключение и ключи GitHub Actions разделены по назначению.
Не создавай отдельный ключ на задачу и не используй root для штатной поставки.

## Границы автономности

Запрос «задеплой», «разверни изменения» или равнозначный разрешает `git commit`, `git push` в штатную ветку development, обязательные проверки workflow и development-deploy. Для выбранной среды учитывай [доступы и состояние поставки](docs/70-deployment/Access-and-deployment-state.md) и [правила выпуска](docs/70-deployment/Release-and-version-compatibility.md). Поставка в production требует [отдельного одобрения в GitHub Environment](docs/70-deployment/CI-CD.md#production).

Отдельное явное подтверждение нужно для force-push, tag, PR, major-upgrade, поставки в неподдерживаемую среду, крупных архитектурных изменений и удаления публичного API, используемой функции, `core`-сервиса или endpoint из `ApiEndpoint`.
