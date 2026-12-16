# Production edge recovery

Use these files to restore the Expressa public edge. The [operations runbook](../../docs/70-deployment/Operations-runbook.md) covers the application and database. Recovery requires the approved production release and a healthy backend, front-office and back-office. Keep production order intake closed.

## Структура каталога

```text
production-edge/
├── Caddyfile
├── default.conf
├── README.md
└── restart.conf
```

## Configuration files

| Tracked file                 | Installation target                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| [Caddyfile](Caddyfile)       | `/etc/caddy/Caddyfile`                                                                               |
| [default.conf](default.conf) | `/srv/expressa/production/edge/default.conf` on a recovered host, mounted read-only into the adapter |
| [restart.conf](restart.conf) | `/etc/systemd/system/caddy.service.d/restart.conf`                                                   |

The Caddy and Nginx files match the active production configuration byte for byte. The Caddy file retains the maintenance response for the previous spelling. Keep the Caddy service account's existing storage, including its TLS state, outside Git.

## Recreate the adapter

Coordinate with production deployment before touching the edge. Use rootless Docker as `expressa-deploy`. Reuse the `expressa-production-edge` bridge if it matches the existing production network. Create it with `docker network create --driver bridge expressa-production-edge` if absent. Stop if the name belongs to a conflicting network.

Read `/srv/expressa/production/state/application-project` to identify the active Compose project. When present, its value must match `^expressa-production-app-[a-f0-9]{16}$`. When absent, use the first-fleet project `expressa-production`. Stop on an unreadable or invalid record. Require exactly one healthy running container for each Compose service label `backend`, `front` and `back` in that project.

Inspect the existing alias owners on the edge network. Reuse each correct attachment. When a selected container is unattached and all its required aliases are unclaimed, attach it using `docker network connect --gw-priority -1` and one `--alias` per name. Docker prefers another eligible network with a higher gateway priority when one is present. Stop if an alias has another owner or an existing attachment lacks a required alias.

| Service   | Aliases                         |
| --------- | ------------------------------- |
| `backend` | `production-backend`, `backend` |
| `front`   | `production-front`              |
| `back`    | `production-back`               |

If `expressa-production-edge-adapter` exists, compare its image digest, network, published port, restart policy, limits and read-only mount with the settings below. Compare the mounted Nginx config's contents with the tracked file. Reuse a matching adapter and start it if stopped. Stop on a conflicting adapter or occupied port. If the adapter is absent, install the tracked Nginx config at the target above and fetch the exact image reference before running the container.

```sh
docker run -d --name expressa-production-edge-adapter \
  --restart unless-stopped --network expressa-production-edge \
  --memory 128m --cpus 0.25 --pids-limit 128 --pull never \
  --publish 127.0.0.1:18080:8080 \
  --mount type=bind,source=/srv/expressa/production/edge/default.conf,target=/etc/nginx/conf.d/default.conf,readonly \
  nginxinc/nginx-unprivileged:stable-alpine-slim@sha256:e88d990b349df8cf4aa82f16642d7a23375016638c9ace4e5c6ca25028e62e65
```

## Restore public HTTPS

1. Verify that the adapter returns both office pages over loopback using their exact `Host` headers. Validate the tracked Caddyfile with `caddy validate --adapter caddyfile --config <path-to-candidate>` as the Caddy service account with its service storage settings. Preserve the previous working file and install the validated candidate at `/etc/caddy/Caddyfile` only if the target is missing or differs.
2. Install the restart drop-in at its target. On a running host, record `MainPID` before running `systemctl daemon-reload` and confirm it is unchanged afterward. Verify `Restart=on-failure` and `RestartUSec=3s` with `systemctl show caddy -p Restart -p RestartUSec -p MainPID`.
3. On a new host, start Caddy with `systemctl start caddy`. With Caddy running, use `systemctl reload caddy` only if the Caddyfile changed.
4. Verify trusted HTTPS with status 200 for `https://ekspressa.ru/` and `https://admin.ekspressa.ru/`. Confirm the adapter is listening only on `127.0.0.1:18080`. The orders setting belongs to the application. Leave it closed throughout recovery.

The drop-in schedules a restart three seconds after a service failure. A deliberate service stop remains effective. If verification fails on a running host, restore the preceding working files and service state under the same deployment coordination.
