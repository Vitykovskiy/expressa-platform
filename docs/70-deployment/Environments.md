---
title: "Среды поставки"
type: operations
owner: root
last_verified: 2026-12-03
sources:
  - ../../.github/workflows/development-delivery.yml
  - ../../front-office/package.json
  - ../../front-office/vite.config.ts
  - ../../back-office/package.json
  - ../../back-office/vite.config.ts
  - ../../deploy/deploy.sh
  - ../../deploy/run-remote.sh
  - ../../deploy/compose.yml
  - ../../backend/src/platform/config/environment.ts
knowledge_role: operations
scope: system
---

# Среды поставки

Адреса development: customer — <https://dev.expressa.vitykovskiy.ru/>,
admin — <https://admin.dev.expressa.vitykovskiy.ru/>, API —
<https://api.dev.expressa.vitykovskiy.ru>. Health проверяется по `/health/live`
и `/health/ready`; OpenAPI доступен в development.

Локальный front-office можно запустить командой `npm --prefix front-office run dev:dev-backend` из корня репозитория. Vite передаёт запросы `/api/v2` и `/api/v3` в API development. [Подготовка и адрес](../../front-office/README.md#запуск-с-dev-бэкендом).

Локальный back-office можно запустить командой `npm --prefix back-office run dev:dev-backend` из корня репозитория. Vite передаёт запросы `/api` в API development. [Подготовка и адрес](../../back-office/README.md#запуск-с-dev-бэкендом).

Поставка development добавляет в `CORS_ORIGINS` адреса локальных офисов
`http://127.0.0.1:5175` и `http://[::1]:5176`. С этих адресов можно восстановить
сессию и выйти из аккаунта через API development. Запросы восстановления сеанса
и выхода с адресов вне списка получают `403`. [Настройка поставки](../../deploy/deploy.sh).

Staging использует <https://staging.expressa.vitykovskiy.ru>, <https://admin.staging.expressa.vitykovskiy.ru> и <https://api.staging.expressa.vitykovskiy.ru>. У обоих стендов отдельные постоянные базы. Порядок обновления и подготовки пустой базы задаёт [операционный регламент](Operations-runbook.md).

The separate VPS designated for production uses its own database, credentials,
and [delivery workflow](CI-CD.md#production). See the
[production environment requirements](Production-environment-requirements.md)
for VPS preparation and release prerequisites.

## Доступ к development

Локальный файл `deploy/development-access.env` хранит резервный номер
администратора, фиксированный OTP и номер клиента development. Пример содержимого:

```dotenv
BOOTSTRAP_ADMIN_PHONE=+7XXXXXXXXXX
AUTH_DEVELOPMENT_OTP=XXXXXX
DEVELOPMENT_CUSTOMER_PHONE=+7XXXXXXXXXX
```

Создайте файл копированием `deploy/development-access.env.example` и ограничьте
доступ текущим пользователем:

```bash
chmod 600 deploy/development-access.env
```

Файл игнорируется Git и никогда не коммитится. Не удаляйте его при очистке
рабочего каталога.

Для поставки синхронизируйте фиксированный OTP с GitHub Environment `development`. Резервный `BOOTSTRAP_ADMIN_PHONE` поддерживается при локальном одноразовом seed.

```bash
sed -n 's/^AUTH_DEVELOPMENT_OTP=//p' deploy/development-access.env | gh secret set AUTH_DEVELOPMENT_OTP --env development
```

`DEVELOPMENT_CUSTOMER_PHONE` остаётся в локальном файле. В режиме
фиксированного кода используйте этот номер и `AUTH_DEVELOPMENT_OTP` для
клиентского входа. Настройки GitHub действуют после следующей поставки.
Первый успешный вход создаёт локальную учётную запись клиента. Последующие поставки сохраняют её и связанные заказы.

### Предустановленные администраторы

В `backend/.env` укажите `ADMIN_1_NAME` и `ADMIN_1_PHONE`,
`ADMIN_2_NAME` и `ADMIN_2_PHONE`. Для development-поставки обязательны
обе пары. Номера должны быть разными, в формате `+7XXXXXXXXXX`.
Передайте обе пары в одноимённые секреты GitHub Environment
`development` через stdin команды `gh secret set <ИМЯ> --env development`.
Файл `backend/.env.example` содержит только примеры.

Для staging настройте те же две утверждённые пары в одноимённых секретах GitHub Environment `staging`. В режиме `staging_test` внесите оба номера в его разрешённый список, сохранив текущие разрешения. Ревизия 0002 создаёт отсутствующие рабочие аккаунты один раз. У существующего аккаунта сохраняются роль, имя и блокировки. Наличие клиента с тем же номером не меняет его полномочия.

## Провайдер СМС

Для SMSPILOT задайте провайдера и рабочий ключ в конфигурации целевой среды.

| Параметр            | Значение                                                      |
| ------------------- | ------------------------------------------------------------- |
| `AUTH_SMS_PROVIDER` | `smspilot`                                                    |
| `SMS_PILOT_API_KEY` | Рабочий ключ SMSPILOT. Для доставки нужен пополненный баланс. |

- **Development.** Передайте каждое значение через stdin в
  `gh secret set <ИМЯ> --env development`. Храните исходный `backend/.env`
  с правами `0600`, вне коммитов. Workflow передаёт значения на VPS через
  SSH stdin. Пустые значения провайдера и ключа включают режим с
  `AUTH_DEVELOPMENT_OTP`.
- **Staging.** По умолчанию поставка читает защищённый файл
  `/srv/expressa/staging/runtime.env` на VPS. Запишите в него параметры из
  таблицы. Для SMSPILOT фиксированный код и список номеров не требуются.
  Для фиксированного кода оставьте
  `AUTH_SMS_PROVIDER` пустым и задайте `AUTH_OTP_MODE=staging_test`,
  `STAGING_TEST_OTP_CODE` и `STAGING_TEST_PHONE_ALLOWLIST`.

Примените изменённые параметры штатной поставкой целевой среды.
Оба стенда передают SMSPILOT случайный шестизначный код для валидного
российского номера с учётом лимитов OTP. Новый клиент может подтвердить телефон
и зарегистрироваться самостоятельно. Для рабочей сессии требуется действующий
доступ сотрудника.
Условия ответа на запрос кода описаны в [API аутентификации](../50-interfaces/Authentication-API.md#otp-токены-и-cookie).
`SMS_PILOT_TEST_PHONE` и публичный ключ эмулятора относятся к
[локальной проверке](../../backend/docs/60-operations/Run-and-environment.md#локальная-проверка-смс).

В runtime `production` для SMSPILOT задаются провайдер и рабочий ключ.
Без выбора провайдера runtime использует SMS.RU. Поддерживаемый путь
поставки описан в [правилах выпуска](Release-and-version-compatibility.md).
