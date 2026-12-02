---
title: "Среды поставки"
type: operations
owner: root
last_verified: 2026-12-03
sources:
  - ../../.github/workflows/development-delivery.yml
  - ../../deploy/deploy.sh
  - ../../deploy/run-remote.sh
  - ../../deploy/compose.yml
  - ../../backend/src/platform/config/environment.ts
knowledge_role: operations
scope: system
---

# Среды поставки

Поддерживается только development: customer — <https://dev.expressa.vitykovskiy.ru/>,
admin — <https://admin.dev.expressa.vitykovskiy.ru/>, API —
<https://api.dev.expressa.vitykovskiy.ru>. Health проверяется по `/health/live`
и `/health/ready`; OpenAPI доступен в development.

База development одноразовая: каждая поддерживаемая поставка пересоздаёт её из
`backend/schema.sql` и заполняет seed. Staging и production не поддерживаются,
пока не принято отдельное решение о постоянных данных.

## Доступ к development

Для единственного оператора локальный файл
`deploy/development-access.env` — источник значений для номера первого
администратора, OTP для development и фиксированного номера клиента development;
он не является источником полномочий. Полномочия и поддерживаемая операция
задаются этой инструкцией и применимыми правилами работы.
Он должен содержать только:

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

Перед поставкой синхронизируйте значения в GitHub Environment `development`:

```bash
sed -n 's/^BOOTSTRAP_ADMIN_PHONE=//p' deploy/development-access.env | gh secret set BOOTSTRAP_ADMIN_PHONE --env development
sed -n 's/^AUTH_DEVELOPMENT_OTP=//p' deploy/development-access.env | gh secret set AUTH_DEVELOPMENT_OTP --env development
```

`DEVELOPMENT_CUSTOMER_PHONE` остаётся в локальном файле. В режиме
фиксированного кода используйте этот номер и `AUTH_DEVELOPMENT_OTP` для
клиентского входа. Настройки GitHub действуют после следующей поставки.
Первый успешный вход после пересоздания базы создаёт учётную запись клиента
заново. Данные клиентов и заказы между поставками не сохраняются.

## Провайдер СМС

Чтобы выбрать SMSPILOT на стенде, передайте три значения из игнорируемого
`backend/.env` в одноимённые секреты GitHub Environment `development`.

| Секрет                 | Значение                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `AUTH_SMS_PROVIDER`    | `smspilot`                                                                          |
| `SMS_PILOT_API_KEY`    | Рабочий ключ SMSPILOT. Для доставки нужен пополненный баланс.                       |
| `SMS_PILOT_TEST_PHONE` | Телефон проверяющего в формате `+7XXXXXXXXXX`, отличный от `BOOTSTRAP_ADMIN_PHONE`. |

Передавайте каждое значение через stdin в `gh secret set <ИМЯ> --env development`.
Храните `backend/.env` с правами `600`, вне коммитов. Workflow передаёт значения
через SSH stdin только контейнеру backend. После изменения секретов требуется
поставка. Все три пустых значения включают прежний режим с
`AUTH_DEVELOPMENT_OTP`.

В режиме SMSPILOT клиент и сотрудник вводят код из СМС. На стенде провайдер
может отправить СМС только на `SMS_PILOT_TEST_PHONE` и действующий
`BOOTSTRAP_ADMIN_PHONE`. Staff-вход требует уже назначенную роль.
Номер первого администратора сохраняется в seed. Публичный ключ эмулятора
допускается только для [local](../../backend/docs/60-operations/Run-and-environment.md#локальная-проверка-смс).

В runtime `production` для SMSPILOT задаются провайдер и рабочий ключ.
Без выбора провайдера runtime использует SMS.RU. Поддерживаемый путь
поставки описан в [правилах выпуска](Release-and-version-compatibility.md).
