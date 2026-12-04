# Deployment

The app runs on **venus** (Hetzner, k3s single node, every product's web tier) in the namespace
`swisstax`, with its database `swisstax` on **jupiter** (Postgres 17). Both machines belong to the
[infrastructure repo](https://github.com/devbrains-com/infrastructure): venus in
[`.ai/instructions/servers.md`](https://github.com/devbrains-com/infrastructure/blob/master/.ai/instructions/servers.md),
the database in
[`provision/jupiter/README.md#swisstax`](https://github.com/devbrains-com/infrastructure/blob/master/provision/jupiter/README.md#swisstax).
Vercel still builds the same code with its own preset until it is retired (below).

| What | Where |
| --- | --- |
| Public URL (temporary) | `https://swisstax.178.104.3.94.sslip.io` — the single variable `SWISSTAX_HOST` in [`deploy/k8s/host.env`](../deploy/k8s/host.env) |
| Image | `ghcr.io/devbrains-com/swisstaxcalculator:latest` and `:<branch>-<sha>`, [`deploy/docker/Dockerfile`](../deploy/docker/Dockerfile) |
| Manifests | [`deploy/k8s/`](../deploy/k8s/), applied by [`deploy/k8s/apply.sh`](../deploy/k8s/apply.sh) |
| Secrets | [`deploy/secrets/mapping.yaml`](../deploy/secrets/mapping.yaml) → K8s Secret `swisstax-env` |
| Database | `10.0.0.2:5432/swisstax`, login `swisstax_owner`, TLS (`sslmode=no-verify` for node-postgres) |

## Architecture

```
browser ──HTTPS──▶ Traefik (venus, cert-manager letsencrypt-prod, compression middleware)
                     │  Ingress swisstax-web, host $SWISSTAX_HOST
                     ▼
                   Service swisstax-web :80 ──▶ Deployment swisstax-web (1 pod, :3000)
                                                  node server/index.mjs (Nitro node-server)
                                                  ├─ public/        prerendered pages (/ and /poc/tax-map)
                                                  ├─ data/parsed/   tax data, read from ./data/parsed
                                                  └─ DATABASE_URL ─▶ jupiter 10.0.0.2:5432 (private network)
```

- **One Node process** serves the prerendered pages and the API (`/api/taxes`, `/api/tax-map`,
  `/api/locations`, `/api/inputdata`, `/api/health`).
- **The tax data is in the image.** `modules/copyDataModule.ts` copies `data/parsed` to
  `.output/data/parsed`, and `lib/taxes/constants.ts` reads it from the relative path `./data/parsed`.
  So the image's `WORKDIR` is the `.output` root (`/app`) and the server starts there.
- **The Nitro preset is set only in the container build** (`NITRO_PRESET=node-server` in the
  Dockerfile). `nuxt.config.ts` sets no preset, so Vercel still detects its own.
- **`/api/health`** is the probe: no SSR and no database call, 503 when the parsed data is missing. Its
  `db` field only says whether `DATABASE_URL` is set (`configured` / `not configured`); a database
  outage must not take the calculator out of the Service.
- **Env vars:** `DATABASE_URL` and `ADMIN_TOKEN`, both optional (`envFrom … optional: true`); the app
  starts without them.
- **Resources:** request 50m CPU / 256 MiB, limit 768 MiB, heap ceiling 512 MB. Measured 2026-12-04:
  ~95 MiB at start, ~230 MiB with three years of data loaded.

## How to deploy

**Normally: merge to `master`.** [`.github/workflows/cd.yml`](../.github/workflows/cd.yml) builds the
image (linux/amd64), pushes it to ghcr.io, runs `deploy/k8s/apply.sh`, restarts the Deployment, waits
for the rollout and smoke-tests `/api/health` and `/api/tax-map` on the public host. It runs only while
the repository variable `DEPLOY_ENABLED` is `true` (set 2026-12-04). Pull requests run
[`ci.yml`](../.github/workflows/ci.yml): `yarn vitest run` and `yarn checktypes`.

**By hand** (the manifests only; the image comes from CD):

```bash
export KUBECONFIG=~/.kube/k3s
kubectl config use-context venus           # or: --context=venus on every command
bash deploy/k8s/apply.sh
kubectl -n swisstax rollout restart deployment/swisstax-web
kubectl -n swisstax rollout status deployment/swisstax-web
```

**Check it:**

```bash
curl -s https://swisstax.178.104.3.94.sslip.io/api/health
curl -s -X POST -H 'content-type: application/json' -d '{"bfs":261}' \
  https://swisstax.178.104.3.94.sslip.io/api/tax-map | head -c 300
kubectl --kubeconfig ~/.kube/k3s --context=venus -n swisstax logs deploy/swisstax-web --tail=50
```

**Roll back:** `kubectl -n swisstax set image deployment/swisstax-web web=ghcr.io/devbrains-com/swisstaxcalculator:master-<sha>`
with an earlier tag, or revert the commit on `master`.

**Database from the laptop** (WireGuard peer `10.8.0.3`):

```bash
psql "$(op read 'op://Development/jupiter - Postgres/swisstax/db-url' | sed 's/sslmode=no-verify/sslmode=require/')"
```

## First deployment (done 2026-12-04)

1. jupiter: database `swisstax` and login `swisstax_owner` (infrastructure repo,
   `provision/jupiter/`); 1Password `jupiter - Postgres`, section `swisstax`.
2. 1Password `swisstaxcalculator - App` → `admin-token`.
3. `bash deploy/secrets/seed-github-secrets.sh` → GitHub Secrets `KUBE_CONFIG_VENUS`, `GHCR_TOKEN`,
   `DATABASE_URL`, `ADMIN_TOKEN`.
4. Repository variable `DEPLOY_ENABLED=true`.
5. The sync (namespace `swisstax`, Secret `swisstax-env`, pull secret `ghcr-io-dockerconfigjson`), then CD.

## Secrets and rotation

| GitHub Secret | 1Password | Used by |
| --- | --- | --- |
| `KUBE_CONFIG_VENUS` | `KubeConfig - Venus` → `notesPlain` | CD, sync-secrets |
| `GHCR_TOKEN` | `GHCR - devbrains-com` → `notesPlain` | sync-secrets → pull secret `ghcr-io-dockerconfigjson` |
| `DATABASE_URL` | `jupiter - Postgres` → section `swisstax` → `db-url` | `swisstax-env` |
| `ADMIN_TOKEN` | `swisstaxcalculator - App` → `admin-token` | `swisstax-env` |

Values never go through argv or stdout: the seed script pipes `op read` into `gh secret set`.

**Rotate a credential:**

1. Change it in 1Password. For the database password also change the role on jupiter, over stdin, and
   keep `owner-password` and `db-url` in the same item in step:
   the infrastructure repo's `provision/jupiter/README.md` (`SWISSTAX_OWNER_DB_PASSWORD`).
2. `bash deploy/secrets/seed-github-secrets.sh` (`--check` first reads every reference and writes nothing).
3. Run the `sync-secrets` workflow (Actions → sync-secrets → Run workflow). It replaces `swisstax-env`
   and restarts the pod, which reads env only at start.

**A new key:** add it to `deploy/secrets/mapping.yaml`, the `env` block of
`.github/workflows/sync-secrets.yml` and the seed script; a push to `master` that changes the mapping
runs the sync. The sync refuses to drop a live key unless `SYNC_ALLOW_DELETE=1`.

**The venus kubeconfig** rotates with k3s's client certificates (about yearly): re-seed
`KUBE_CONFIG_VENUS` here as in every product (infrastructure repo,
`.ai/instructions/k3s-kubeconfig.md`).

## Change the domain

The hostname is one variable: `SWISSTAX_HOST` in [`deploy/k8s/host.env`](../deploy/k8s/host.env).
cert-manager issues the certificate for whatever it names on the first request.

1. **DNS (the owner, by hand at Namecheap; DNS is never in Terraform):** for the chosen domain add

   | Type | Host | Value | TTL |
   | --- | --- | --- | --- |
   | `A` | `@` (apex, e.g. `example.ch`) or the subdomain label (e.g. `steuern`) | `178.104.3.94` (venus) | Automatic |

   For `www.` as well, add `CNAME www → <apex>.` (and a second host in the Ingress, or a redirect
   middleware as pub-quiz-generator's `www-to-apex`). No AAAA record: venus is served on IPv4.
   Check with `dig +short <domain>` → `178.104.3.94` before step 2.
2. Set `SWISSTAX_HOST=<domain>` in `deploy/k8s/host.env` and merge to `master` (CD applies it), or
   run `bash deploy/k8s/apply.sh` by hand.
3. `curl -sI https://<domain>/` → 200 with a Let's Encrypt certificate
   (`kubectl -n swisstax get certificate` shows `READY True`).
4. Update the Uptime Kuma monitor `swisstax` (infrastructure repo, `k8s/monitoring/kuma-setup.py`,
   `HTTP_CHECKS`) and the hostname in the infrastructure repo's `servers.md`.
5. The old sslip.io Ingress host simply disappears; nothing else points at it.

**If venus gets a new IPv4** while the sslip.io name is still in use, the name changes with it: set the
new address in `host.env` (and in the A record of a real domain).

## Retire Vercel

Do **not** delete the Vercel project; disconnect it once the domain points at venus.

1. The final domain resolves to venus (above) and has served for a few days without errors
   (`kubectl -n swisstax logs`, the `swisstax` monitor in Uptime Kuma).
2. If the domain was attached to the Vercel project, remove it there (Vercel → Project → Settings →
   Domains) only **after** the Namecheap record points at venus, so it never resolves to nothing.
3. Vercel → Project → Settings → Git: disconnect the repository (or turn off automatic deployments),
   so pushes stop building there.
4. Keep the project (and its last deployment) for rollback for at least a month; note the date here.
5. Afterwards, optionally: remove `.vercel` from `.gitignore` and the Vercel branch in
   `modules/copyDataModule.ts` (`isVercel`), in a normal pull request.
