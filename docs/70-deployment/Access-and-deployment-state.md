---
title: "Доступы и состояние поставки"
type: operations
owner: root
last_verified: 2026-12-17
sources:
  - ../../.gitignore
  - ../../deploy/vps-access.env.example
  - ../../deploy/production.env.example
  - ../../deploy/development-access.env.example
  - ../../deploy/database.env.example
  - ../../deploy/deploy.sh
  - ../../deploy/run-remote.sh
  - ../../deploy/production-edge/README.md
  - ../../.github/workflows/production-delivery.yml
  - ../../.github/workflows/production-monitoring.yml
  - ../../.github/workflows/development-delivery.yml
knowledge_role: operations
scope: system
---

# Доступы и состояние поставки

Начните с таблицы, затем проверьте [текущий статус production](#статус-production).
В каждый файл вносит изменения его владелец после проверки нужной среды.

| Что хранится                            | Владелец и рабочий путь                                                                                                                    | Схема и порядок работы                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Кабинет хостинга и SSH-доступ оператора | Production — `deploy/production-access.env`. Development — `deploy/development-vps-access.env`. Staging — `deploy/staging-vps-access.env`. | [Общий шаблон](../../deploy/vps-access.env.example)                                                                    |
| Runtime приложения                      | На сервере `/srv/expressa/<среда>/runtime.env`.                                                                                            | [Шаблон production](../../deploy/production.env.example) и [настройки стендов](Environments.md)                        |
| Привязка базы и журнал поставки         | На сервере `/srv/expressa/<среда>/state/database.env`. Скрипты ведут журнал в соседних файлах каталога `state/`.                           | [Шаблон привязки](../../deploy/database.env.example) и [операционный регламент](Operations-runbook.md)                 |
| SSH для GitHub Actions                  | Секреты GitHub Environment целевого стенда.                                                                                                | [Настройки сервера поставки](CI-CD.md#настройки-сервера-поставки)                                                      |
| Резервный вход в приложение development | `deploy/development-access.env` содержит номера и фиксированный OTP.                                                                       | [Шаблон development](../../deploy/development-access.env.example) и [инструкция](Environments.md#доступ-к-development) |

## Поля доступа оператора

| Имена                                         | Назначение                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `VPS_PROVIDER_EMAIL`, `VPS_PROVIDER_PASSWORD` | Учётные данные кабинета хостинга.                                                              |
| `VPS_HOST`, `VPS_SSH_PORT`                    | Узел и порт SSH.                                                                               |
| `VPS_SSH_USER`                                | Имя отдельной учётной записи поставки.                                                         |
| `VPS_SSH_KEY_PATH`                            | Путь к приватному ключу вне checkout. На сервер передаётся публичная часть.                    |
| `VPS_SSH_HOST_KEY_FINGERPRINT`                | SHA256-отпечаток публичного ключа сервера, сверенный через доверенную консоль до входа по SSH. |
| `VPS_ROOT_PASSWORD`                           | Начальный пароль ОС для входа через консоль. Actions использует ключ отдельного пользователя.  |
| `APP_DOMAIN`                                  | Необязательный адрес для справки оператора. Серверные origin задаются в runtime.               |

Рабочие env-файлы оператора в checkout игнорируются Git. Используйте общий
шаблон для просмотра полей, а рабочий файл открывайте только для разрешённой
операции. Храните рабочие и серверные env-файлы с правами `0600`.
Значения вводите только в разрешённой системе назначения.

## Статус production

Срез от 2026-12-17. На production работает выпуск
[`5e838cbdf42275d2b5cc1326cec1f94557fe03d1`](https://github.com/Vitykovskiy/expressa-platform/commit/5e838cbdf42275d2b5cc1326cec1f94557fe03d1).
[Защищённый запуск `private-first-fleet`](https://github.com/Vitykovskiy/expressa-platform/actions/runs/49908287934)
завершился успешно. После отдельного переключения маршрутов
[`ekspressa.ru`](https://ekspressa.ru/) и [`admin.ekspressa.ru`](https://admin.ekspressa.ru/)
отвечают по HTTPS. На VPS работают rootless Docker, PostgreSQL без
опубликованного порта и registry на loopback. Приём заказов выключен.

Зашифрованную копию PostgreSQL сохранили вне VPS и сверили с исходным
шифротекстом после скачивания из приватного хранилища. Восстановление проверили
в изолированном PostgreSQL. Подтверждена одна копия, регулярная выгрузка ещё
не включена. Порядок восстановления описан
в [регламенте резервного копирования](Backup-and-restore.md).

Caddy работает с `Restart=no`. В Git подготовлены
[конфигурация и порядок восстановления публичного маршрута](../../deploy/production-edge/README.md),
включая настройку `Restart=on-failure`, и
[внешний мониторинг HTTPS](../../.github/workflows/production-monitoring.yml).
Установку настройки на VPS и работу регулярного мониторинга ещё предстоит
подтвердить.

Флаг `EXPRESSA_PRODUCTION_ENABLED` не задан. Первый штатный
`deploy` с действующими публичными маршрутами ещё не выполнялся. Перед
ним проверьте текущий выпуск и доступ backend к SMSPilot через исходящую
сеть, затем согласуйте публикацию изменений и запуск точного коммита через
защищённое окружение `production`. Проверьте обе страницы и API после
поставки, сохранив приём заказов выключенным.
[Условия поставки](CI-CD.md#production) и
[восстановление при прерывании](Operations-runbook.md#прерывание).

## Обновление статуса

Оператор обновляет этот раздел после нового наблюдения или подтверждения. Для
каждого изменившегося пункта укажите дату, среду, факт, источник проверки и
оставшийся блокер. Для push или поставки добавьте SHA и ссылку на запуск либо
проверяемый артефакт. Сохраняйте только безопасное резюме без значений
переменных, ключей и паролей. Для статуса в других документах давайте ссылку
на этот раздел. Скрипты поставки используют собственные записи на VPS.
