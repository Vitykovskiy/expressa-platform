# Production edge recovery

Use these files to restore the Expressa public edge. The [operations runbook](../../docs/70-deployment/Operations-runbook.md) covers the application and database. Recovery requires the approved production release and a healthy backend, front-office and back-office. Keep production order intake closed.

| Tracked file                 | Installation target                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| [Caddyfile](Caddyfile)       | `/etc/caddy/Caddyfile`                                                                               |
| [default.conf](default.conf) | `/srv/expressa/production/edge/default.conf` on a recovered host, mounted read-only into the adapter |
| [restart.conf](restart.conf) | `/etc/systemd/system/caddy.service.d/restart.conf`                                                   |

The Caddy and Nginx files match the active production configuration byte for byte. The Caddy file retains the maintenance response for the previous spelling. Keep the Caddy service account's existing storage, including its TLS state, outside Git.

## Recreate the adapter

Coordinate with production deployment before touching the edge. Use rootless Docker as `expressa-deploy`. Reuse the `expressa-production-edge` bridge if present. Create it with `docker network create --driver bridge expressa-production-edge` if absent.

Identify the healthy containers by Compose project `expressa-production` and service labels `backend`, `front` and `back`. Attach each only if it lacks its expected binding. Use `docker network connect --gw-priority -1` with these network aliases so the edge does not become the application containers' default route.

| Service   | Aliases                         |
| --------- | ------------------------------- |
| `backend` | `production-backend`, `backend` |
| `front`   | `production-front`              |
| `back`    | `production-back`               |

Install the Nginx config at the target above before starting the adapter. On a fresh host, fetch the exact image reference below before running the container. Keep the adapter bound to IPv4 loopback.

```sh
docker run -d --name expressa-production-edge-adapter \
  --restart unless-stopped --network expressa-production-edge \
  --memory 128m --cpus 0.25 --pids-limit 128 --pull never \
  --publish 127.0.0.1:18080:8080 \
  --mount type=bind,source=/srv/expressa/production/edge/default.conf,target=/etc/nginx/conf.d/default.conf,readonly \
  nginxinc/nginx-unprivileged:stable-alpine-slim@sha256:e88d990b349df8cf4aa82f16642d7a23375016638c9ace4e5c6ca25028e62e65
```

## Restore public HTTPS

1. Verify that the adapter returns both office pages over loopback using their exact `Host` headers. Preserve the old working configuration until the recovered route is verified.
2. Before starting or reloading Caddy, validate the Caddyfile as the service account with its service storage settings. Place the restart drop-in at its installation target and run `systemctl daemon-reload`. Confirm `Restart=on-failure` and `RestartUSec=3s` with `systemctl show caddy -p Restart -p RestartUSec`.
3. Verify trusted HTTPS with status 200 for `https://ekspressa.ru/` and `https://admin.ekspressa.ru/`. Confirm the adapter is listening only on `127.0.0.1:18080`. The orders setting belongs to the application. Leave it closed throughout recovery.

The drop-in schedules a restart three seconds after a service failure. A deliberate service stop remains effective. If verification fails on a running host, restore the preceding working files and service state under the same deployment coordination.
