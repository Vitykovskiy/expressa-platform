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

### Предустановленные администраторы

В `backend/.env` укажите `ADMIN_1_NAME` и `ADMIN_1_PHONE`,
`ADMIN_2_NAME` и `ADMIN_2_PHONE`. Для development-поставки обязательны
обе пары. Номера должны быть разными, в формате `+7XXXXXXXXXX`.
Передайте обе пары в одноимённые секреты GitHub Environment
`development` через stdin команды `gh secret set <ИМЯ> --env development`.
Файл `backend/.env.example` содержит только примеры.

После пересоздания базы seed создаёт рабочую учётную запись с указанным именем
и ролью `administrator` для каждой пары. При неполной настройке поставка
останавливается до сброса базы. При запуске seed вручную
`BOOTSTRAP_ADMIN_PHONE` применяется, если обе пары пусты.

## Провайдер СМС

Чтобы выбрать SMSPILOT на стенде, передайте три значения из игнорируемого
`backend/.env` в одноимённые секреты GitHub Environment `development`.

| Секрет                 | Значение                                                                                              |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `AUTH_SMS_PROVIDER`    | `smspilot`                                                                                            |
| `SMS_PILOT_API_KEY`    | Рабочий ключ SMSPILOT. Для доставки нужен пополненный баланс.                                         |
| `SMS_PILOT_TEST_PHONE` | Телефон проверяющего в формате `+7XXXXXXXXXX`, отличный от номеров предустановленных администраторов. |

Передавайте каждое значение через stdin в `gh secret set <ИМЯ> --env development`.
Храните `backend/.env` с правами `600`, вне коммитов. Workflow передаёт значения
через SSH stdin только контейнеру backend. После изменения секретов требуется
поставка. Все три пустых значения включают прежний режим с
`AUTH_DEVELOPMENT_OTP`.

В режиме SMSPILOT стенд отправляет код на `SMS_PILOT_TEST_PHONE` и номера
сотрудников с действующим доступом. Стенд проверяет доступ по базе при запросе.
Добавленному через бэкофис сотруднику достаточно запросить код. Отдельной
настройки номера и новой поставки не требуется. Для номеров вне
`SMS_PILOT_TEST_PHONE` ответ на запрос кода одинаков при отправке, отказе
или срабатывании лимита. Это сохраняет конфиденциальность доступа сотрудника.
Публичный ключ эмулятора
допускается только для [local](../../backend/docs/60-operations/Run-and-environment.md#локальная-проверка-смс).

В runtime `production` для SMSPILOT задаются провайдер и рабочий ключ.
Без выбора провайдера runtime использует SMS.RU. Поддерживаемый путь
поставки описан в [правилах выпуска](Release-and-version-compatibility.md).
