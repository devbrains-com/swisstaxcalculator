# Deployment

The app runs on **venus** (Hetzner, k3s single node, every product's web tier) in the namespace
`swisstax`, with its database `swisstax` on **jupiter** (Postgres 17). Both machines belong to the
[infrastructure repo](https://github.com/devbrains-com/infrastructure): venus in
[`.ai/instructions/servers.md`](https://github.com/devbrains-com/infrastructure/blob/master/.ai/instructions/servers.md),
the database in
[`provision/jupiter/README.md#swisstax`](https://github.com/devbrains-com/infrastructure/blob/master/provision/jupiter/README.md#swisstax),
the deployer pattern in
[`k3s-kubeconfig.md`](https://github.com/devbrains-com/infrastructure/blob/master/.ai/instructions/k3s-kubeconfig.md#a-namespace-scoped-deployer-for-a-product).
Vercel still builds the same code with its own preset until it is retired (below).

| What | Where |
| --- | --- |
| Public URL (temporary) | `https://swisstax.178.104.3.94.sslip.io`: the single variable `SWISSTAX_HOST` in [`deploy/k8s/host.env`](../deploy/k8s/host.env) |
| Image | `ghcr.io/devbrains-com/swisstaxcalculator`, deployed **by digest** ([`deploy/docker/Dockerfile`](../deploy/docker/Dockerfile)) |
| Manifests | [`deploy/k8s/`](../deploy/k8s/): `*.tpl` rendered by [`apply.sh`](../deploy/k8s/apply.sh); `namespace.yaml` and `rbac.yaml` by [`bootstrap.sh`](../deploy/k8s/bootstrap.sh) only |
| CI/CD identity | ServiceAccount `deployer`, namespace `swisstax` only; GitHub environment `production`, `master` only |
| Secrets | [`deploy/secrets/mapping.yaml`](../deploy/secrets/mapping.yaml) → K8s Secret `swisstax-env` |
| Database | `10.0.0.2:5432/swisstax`, runtime login `swisstax_app` (DML only), migrations `swisstax_owner`; TLS (`sslmode=no-verify` for node-postgres) |

## Architecture

```
browser ──HTTPS──▶ Traefik (venus, cert-manager letsencrypt-prod, compression middleware)
                     │  Ingress swisstax-web, host $SWISSTAX_HOST
                     ▼
                   Service swisstax-web :80 ──▶ Deployment swisstax-web (1 pod, :3000, image@sha256:…)
                                                  node server/index.mjs (Nitro node-server)
                                                  ├─ public/        prerendered pages (/ and /poc/tax-map)
                                                  ├─ data/parsed/   tax data, read from ./data/parsed
                                                  ├─ DATABASE_URL            ─▶ jupiter, swisstax_app (runtime)
                                                  └─ MIGRATIONS_DATABASE_URL ─▶ jupiter, swisstax_owner (boot migrations)
```

- **One Node process** serves the prerendered pages and the API (`/api/taxes`, `/api/tax-map`,
  `/api/locations`, `/api/inputdata`, `/api/health`).
- **The tax data is in the image.** `modules/copyDataModule.ts` copies `data/parsed` to
  `.output/data/parsed`, and `lib/taxes/constants.ts` reads it from the relative path `./data/parsed`.
  So the image's `WORKDIR` is the `.output` root (`/app`) and the server starts there.
- **The Nitro preset is set only in the container build** (`NITRO_PRESET=node-server` in the
  Dockerfile). `nuxt.config.ts` sets no preset, so Vercel still detects its own.
- **`/api/health`** is the probe: no SSR and no database call, 503 when the parsed data is missing. Its
  `db` field only says whether `DATABASE_URL` is set; a database outage must not take the calculator
  out of the Service.
- **Env vars**, all optional (`envFrom … optional: true`; the app starts without them):
  `DATABASE_URL` (runtime pool, `swisstax_app`: select/insert/update/delete only),
  `MIGRATIONS_DATABASE_URL` (`swisstax_owner`, for the migrations at boot only) and `ADMIN_TOKEN`.
- **Resources:** request 50m CPU / 256 MiB, limit 768 MiB, heap ceiling 512 MB. Measured 2026-12-04:
  ~95 MiB at start, ~230 MiB with three years of data loaded.

## Access model

- **CD and the secret sync never hold venus's cluster-admin kubeconfig.** They use the ServiceAccount
  `deployer` ([`rbac.yaml`](../deploy/k8s/rbac.yaml)): deployments, services, ingresses, Traefik
  middlewares and secrets in `swisstax`; read-only replicasets, pods, pod logs, events and certificates.
  No namespaces, no RBAC, nothing outside `swisstax`.
- **Every secret is a secret of the GitHub environment `production`**, whose deployment branch policy
  allows `master` only, and both jobs also check `github.ref == 'refs/heads/master'`. A workflow on any
  other branch, or dispatched from one, gets no kubeconfig and no credential. There are no
  repository-level secrets. (`production` is the same environment Vercel's integration created as
  `Production`; GitHub treats the names case-insensitively.)
- **The namespace and the RBAC are created once, by hand, with the admin kubeconfig** (Bootstrap below).

## Bootstrap (once; done 2026-12-04)

1. jupiter: database `swisstax`, logins `swisstax_owner` and `swisstax_app` (infrastructure repo,
   `provision/jupiter/`); 1Password `jupiter - Postgres`, section `swisstax`.
2. 1Password `swisstaxcalculator - App` → `admin-token`.
3. `bash deploy/k8s/bootstrap.sh` with the admin kubeconfig (`~/.kube/k3s`, context `venus`): namespace,
   ServiceAccount `deployer`, Role, RoleBinding, token Secret; checks the identity's scope; writes its
   kubeconfig (base64) to `swisstaxcalculator - App` → `kubeconfig-deployer`. Prints nothing secret.
4. GitHub: environment `production` with deployment branch policy `master`
   (Settings → Environments), then `bash deploy/secrets/seed-github-secrets.sh` (`--check` first).
5. Repository variable `DEPLOY_ENABLED=true`, then run `sync-secrets` and CD on `master`.

**Rotate the deployer token:** `ROTATE=1 bash deploy/k8s/bootstrap.sh`, then the seed script. The token
does not expire and survives k3s's yearly client-certificate rotation.

## How to deploy

**Normally: merge to `master`.** [`.github/workflows/cd.yml`](../.github/workflows/cd.yml) builds the
image (linux/amd64), pushes it, and deploys **that build's digest** with `deploy/k8s/apply.sh`, waits for
the rollout and smoke-tests `/api/health` and `/api/tax-map` on the public host. It runs only while the
repository variable `DEPLOY_ENABLED` is `true` (set 2026-12-04).

`apply.sh` refuses an image that is not a digest. Without `IMAGE` it keeps the live one, so applying a
manifest change by hand never changes what runs:

```bash
export KUBECONFIG=<the deployer kubeconfig, or ~/.kube/k3s with --context venus>
bash deploy/k8s/apply.sh                                                   # manifests only
IMAGE=ghcr.io/devbrains-com/swisstaxcalculator@sha256:<digest> bash deploy/k8s/apply.sh
kubectl -n swisstax rollout status deployment/swisstax-web
```

**Roll back** to the build before the current one: `apply.sh` keeps it in the annotation
`swisstax.devbrains.com/previous-image`.

```bash
prev=$(kubectl -n swisstax get deployment swisstax-web \
  -o jsonpath='{.metadata.annotations.swisstax\.devbrains\.com/previous-image}')
IMAGE="$prev" bash deploy/k8s/apply.sh
kubectl -n swisstax rollout status deployment/swisstax-web
```

Older builds: `kubectl -n swisstax rollout history deployment/swisstax-web` (5 revisions kept) and
`kubectl -n swisstax rollout undo deployment/swisstax-web --to-revision=<n>`, or any digest from the
package's page on GitHub. Then revert the commit on `master`, or the next CD run redeploys it.

**Check it:**

```bash
curl -s https://swisstax.178.104.3.94.sslip.io/api/health
curl -s -X POST -H 'content-type: application/json' -d '{"bfs":261}' \
  https://swisstax.178.104.3.94.sslip.io/api/tax-map | head -c 300
kubectl --kubeconfig ~/.kube/k3s --context=venus -n swisstax logs deploy/swisstax-web --tail=50
```

**Database from the laptop** (WireGuard peer `10.8.0.3`; only the owner login is allowed from there):

```bash
psql "$(op read 'op://Development/jupiter - Postgres/swisstax/db-url' | sed 's/sslmode=no-verify/sslmode=require/')"
```

## CI as a required check

[`ci.yml`](../.github/workflows/ci.yml) runs `yarn vitest run` and `yarn checktypes` on every pull
request. To make it gate merges (repository admin): Settings → Branches (or Rules → Rulesets) → `master`
→ require status checks to pass → add **`test`** (the job of workflow CI), and require branches to be up
to date. Vercel's check can stay optional.

## Secrets and rotation

| Environment secret (`production`) | 1Password | Used by |
| --- | --- | --- |
| `KUBE_CONFIG_SWISSTAX` | `swisstaxcalculator - App` → `kubeconfig-deployer` | CD, sync-secrets |
| `GHCR_TOKEN` | `GHCR - devbrains-com` → `notesPlain` | sync-secrets → pull secret `ghcr-io-dockerconfigjson` |
| `DATABASE_URL` | `jupiter - Postgres` → `swisstax` → `app-db-url` | `swisstax-env` |
| `MIGRATIONS_DATABASE_URL` | `jupiter - Postgres` → `swisstax` → `db-url` | `swisstax-env` |
| `ADMIN_TOKEN` | `swisstaxcalculator - App` → `admin-token` | `swisstax-env` |

Values never go through stdout: the seed script pipes `op read` into `gh secret set`, and the sync writes
them to mode-600 files and never shows kubectl's output for a secret write (a failure prints the secret's
name and the API's reason class only). The sync writes each Secret whole and refuses when that would drop
a live key, unless `SYNC_ALLOW_DELETE=1`.

**Rotate a credential:**

1. Change it in 1Password. For a database login also change the role on jupiter, as a SCRAM verifier
   over stdin (infrastructure repo, `provision/jupiter/README.md#swisstax`), and keep the password and
   the URL fields of the same section in step.
2. `bash deploy/secrets/seed-github-secrets.sh` (`--check` first reads every reference, writes nothing).
3. Run the `sync-secrets` workflow on `master` (Actions → sync-secrets → Run workflow). It replaces
   `swisstax-env` and restarts the pod, which reads env only at start. The restart reuses the pinned
   digest, so it never pulls a different image.

**A new key:** add it to `deploy/secrets/mapping.yaml`, the `env` block of
`.github/workflows/sync-secrets.yml` and the seed script; a push to `master` that changes the mapping
runs the sync.

**Never inspect a Secret with a template or `-o yaml`:** a failing go-template makes kubectl print the
whole object, values included. That happened on 2026-12-04 and all three credentials were rotated the same
hour. List keys only, for example
`kubectl -n swisstax get secret swisstax-env -o json | python3 -c "import json,sys; print(sorted(json.load(sys.stdin)['data']))"`.

## Change the domain (staged cutover)

The hostname is one variable, `SWISSTAX_HOST` in [`deploy/k8s/host.env`](../deploy/k8s/host.env).
cert-manager issues certificates by HTTP-01, so a certificate for the new name can only be issued once
its DNS record points at venus. The switch is staged so that the new name serves with a valid
certificate before anyone is sent to it, and the old path stays available for a rollback.

1. **A week before (if the domain already has records):** lower the TTL of the record you will change
   to 300 s at Namecheap, so the switch and a rollback take minutes.
2. **DNS (the owner, by hand at Namecheap; DNS is never in Terraform).** For a new name that serves
   nothing yet, point it at venus straight away:

   | Type | Host | Value | TTL |
   | --- | --- | --- | --- |
   | `A` | `@` (apex, e.g. `example.ch`) or the subdomain label (e.g. `steuern`) | `178.104.3.94` (venus) | 300 s during the cutover, then Automatic |

   For `www.` as well: `CNAME www → <apex>.`. No AAAA record: venus is served on IPv4.
   If the name **currently serves on Vercel**, stage first on a fresh subdomain (e.g. `next.<domain>`),
   run steps 3–5 on it, and only then move the live record (step 6).
   Check: `dig +short <name> @1.1.1.1` → `178.104.3.94`.
3. **Stage the host next to the current one.** Add the new name as a second host to
   `ingress.yaml.tpl` (a second `tls.hosts` entry and a second `rules` entry, same backend), keep
   `SWISSTAX_HOST` as it is, merge (CD applies it) or run `apply.sh`. The old URL keeps working.
4. **Wait for the certificate:** `kubectl -n swisstax get certificate` → `READY True` for the new
   secret, and `curl -sI https://<name>/` → 200 with a Let's Encrypt certificate. Not ready after
   10 minutes: `kubectl -n swisstax describe certificate`, then `kubectl -n swisstax get challenges`
   (usually DNS not yet resolving to venus).
5. **Smoke-test the new name:** `/api/health`, `/api/tax-map`, the page in a browser.
6. **Switch traffic.** Only now move the live record (if the name served on Vercel) to `178.104.3.94`,
   and announce or link the new name. Then set `SWISSTAX_HOST=<name>` in `host.env` and drop the extra
   host from `ingress.yaml.tpl` in the same change. Update the Uptime Kuma monitor `swisstax`
   (infrastructure repo, `k8s/monitoring/kuma-setup.py`, `HTTP_CHECKS`) and the note in its `servers.md`.
7. **Rollback** within the window: point the record back at Vercel (TTL 300 s); the Vercel project and
   its domain mapping are still in place (below).
8. After a quiet week, raise the TTL back to Automatic.

**If venus gets a new IPv4** while the sslip.io name is still in use, the name changes with it: set the
new address in `host.env` (and in the A record of a real domain).

## Retire Vercel

Do **not** delete the Vercel project. Keep it, with its domain mapping, as the rollback target until the
rollback window has closed.

1. The final domain resolves to venus and has served for **at least two weeks** without errors
   (`kubectl -n swisstax logs`, the `swisstax` monitor in Uptime Kuma). During this window the domain
   stays attached to the Vercel project (Vercel → Project → Settings → Domains): a mapping without DNS
   pointing at it does no harm, and it makes a rollback a single DNS change.
2. Vercel → Project → Settings → Git: turn off automatic deployments for branches other than
   `master`, so the rollback target stays current without preview noise.
3. After the window: remove the domain from the Vercel project, then disconnect the Git repository
   (Settings → Git), so pushes stop building there. Note the date here.
4. Keep the project and its last deployment for at least another month.
5. Afterwards, optionally, in a normal pull request: remove `.vercel` from `.gitignore` and the Vercel
   branch in `modules/copyDataModule.ts` (`isVercel`).
