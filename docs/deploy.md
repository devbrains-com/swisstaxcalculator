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
| Public URL | `https://taxes.miguvida.com`: the single variable `SWISSTAX_HOST` in [`deploy/k8s/host.env`](../deploy/k8s/host.env) |
| Image | `ghcr.io/devbrains-com/swisstaxcalculator`, deployed **by digest** ([`deploy/docker/Dockerfile`](../deploy/docker/Dockerfile)) |
| Manifests | [`deploy/k8s/`](../deploy/k8s/): `*.tpl` rendered by [`apply.sh`](../deploy/k8s/apply.sh); `namespace.yaml` and `rbac.yaml` by [`bootstrap.sh`](../deploy/k8s/bootstrap.sh) only |
| CI/CD identity | ServiceAccount `deployer`, namespace `swisstax` only; GitHub environment `production`, `master` only |
| Secrets | [`deploy/secrets/mapping.yaml`](../deploy/secrets/mapping.yaml) → `swisstax-env` (web container) and `swisstax-migrations` (initContainer only) |
| Database | `10.0.0.2:5432/swisstax`, runtime login `swisstax_app` (DML only), migrations `swisstax_owner`; TLS (`sslmode=no-verify` for node-postgres) |

## Architecture

```
browser ──HTTPS──▶ Traefik (venus, cert-manager letsencrypt-prod)
                     │  host $SWISSTAX_HOST, two Ingresses (below): /  and  /api
                     │  compression; the API buffered
                     ▼
                   Service swisstax-web :80 ──▶ Deployment swisstax-web (1 pod, image@sha256:…, PSS restricted)
                                                  initContainer migrate: node migrate.cjs
                                                  │   MIGRATIONS_DATABASE_URL ─▶ jupiter, swisstax_owner (DDL)
                                                  ▼   (secret swisstax-migrations, this container only)
                                                  container web :3000: node server/index.mjs (Nitro node-server)
                                                  ├─ public/        prerendered pages (/ and /poc/tax-map)
                                                  ├─ data/parsed/   tax data, read from ./data/parsed
                                                  └─ DATABASE_URL ─▶ jupiter, swisstax_app (DML only; secret swisstax-env)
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
- **The owner login never reaches the web container.** The initContainer `migrate` (same image,
  `node migrate.cjs`, built from [`scripts/migrate.ts`](../scripts/migrate.ts) with the migration code of
  `server/lib/migrations.ts` and the SQL of `migrations/`) is the only one that reads
  `swisstax-migrations` (`MIGRATIONS_DATABASE_URL`, `swisstax_owner`). It exits 0 when everything is
  applied or the database stays unreachable for about a minute (the calculator must not go down with the
  database), and 1 when a migration fails, which stops the rollout while the old pod keeps serving.
- **The web container gets `DATABASE_URL` (`swisstax_app`, select/insert/update/delete only) and
  `ADMIN_TOKEN`**, both optional. Without `MIGRATIONS_DATABASE_URL` its boot step only reads
  `schema_migrations`: if anything is pending it logs `Database schema is behind: …`, answers the database
  features with 503 and checks again on demand, and never attempts DDL (`ensureSchema`,
  `tests/database/ensureSchema.test.ts`). Local development sets both variables (the owner URL twice is
  fine) to migrate on start.
- **Pod Security `restricted` is enforced on the namespace** (`namespace.yaml`): non-root uid 1000 (the
  image's `USER` is numeric for that), seccomp `RuntimeDefault`, no privilege escalation, all
  capabilities dropped, read-only root filesystem with an `emptyDir` on `/tmp`, no service-account token
  in the pod.
- **Resources:** request 50m CPU / 256 MiB, limit 768 MiB, heap ceiling 512 MB. Measured 2026-12-04:
  ~95 MiB at start, ~230 MiB with three years of data loaded.

## Ingress: two routers, the API buffered

[`ingress.yaml.tpl`](../deploy/k8s/ingress.yaml.tpl) holds one Traefik middleware and two Ingresses for
the one host and Service. An Ingress carries its middlewares as one annotation, so each set is its own
Ingress; Traefik takes the longer matching path. `compression` is in `swisstax.yaml.tpl`.

| Ingress | Path | Middlewares, in this order |
| --- | --- | --- |
| `swisstax-web` (asks cert-manager for the certificate) | `/` | `compression` |
| `swisstax-api` | `/api` | `compression`, `api-buffering` |

**`api-buffering`** (Traefik `buffering`): Traefik reads the whole request body before it opens the
request to the app, and the whole answer before it answers. A body above 2'000'000 bytes gets 413 from
Traefik (the app's own limit). Up to 1 MiB of a body or an answer is kept in memory (Traefik's default),
the rest in a file under Traefik's `/tmp`: an `emptyDir` on venus (root filesystem read-only, `/tmp` and
`/data` mounted; checked 2026-12-06). Without a writable `/tmp` a body or an answer above 1 MiB would
get 500 (`open /tmp/temp-multibuf-…` in Traefik's log), so CD's smoke test sends a batch whose answer
is above 1 MiB.

**Why:** the app takes two large bodies at once (`/api/taxes` batches; one process, 768 Mi). Without
the buffering a client that sends its body slowly holds a place for up to 10 s, and two such uploads
kept everyone else's batches out. Now a slow upload waits at Traefik and reaches the app complete, and
a slow reader of a result waits there too. The limits of the app stay as they are (they also hold for a
request that does not come through Traefik): [`steuerkarte.md`](steuerkarte.md), "Body size".

**If requests share one forwarded address, every limit is global; the design assumes that.** Traefik's
Service (`kube-system/traefik`) is a `LoadBalancer` with `externalTrafficPolicy: Cluster` (k3s
ServiceLB; checked 2026-12-06), which makes it likely: with that policy the source address of a
connection can be rewritten on its way to Traefik, and requests then reach Traefik, and through its
`X-Forwarded-For` the app, with an address of the cluster instead of the client's. It was not measured
from the app: which address the app sees on venus is not known. Nothing here relies on telling clients
apart:

- No limit per address at Traefik (an `inFlightReq` by source address would be one limit for all
  visitors), and none per client in the app for large bodies. What bounds the load holds for everyone
  together: two calculations at once and sixteen waiting, two large bodies at once, 2 MB per body, 10 s
  per upload.
- **The rate limits of the security module would then count all visitors as one.** They are kept
  per address (the first entry of `X-Forwarded-For`, which Traefik sets to the address it sees) and
  per rule of `routeRules` in `nuxt.config.ts`: a request counts in the most specific rule that
  matches it, and the routes of one rule share its count. If requests share one forwarded address,
  each row below is one count for all visitors together, and a refused visitor waits until the
  interval ends (up to 5 minutes); if the app sees the client's address, each row is a count per
  visitor:

  | Rule (one count each) | Tokens per 5 minutes (configured) | Routes |
  | --- | --- | --- |
  | `/api/taxes` | 150 | the calculator and batches |
  | `/api/tax-map` | 600 | income map |
  | `/api/tax-map/detail` | 120 | its curves |
  | `/api/tax-map/ledger` | 600 | its calculation table |
  | `/api/capital-map` | 600 | capital map |
  | `/api/marriage-map` | 900 | marriage map |
  | `/api/year-map` | 600 | year comparison |
  | `/api/year-map/detail` | 600 | its detail |
  | `/api/reform-map` | 600 | map of the imputed rental value |
  | `/api/reform-map/detail` | 600 | its detail |
  | `/api/**` | 150 together | every other API route: `/api/locations`, `/api/inputdata`, `/api/tax-map/locations`, the admin routes without a rule of their own |
  | `/api/admin/login`, `/api/admin/comments` | 150 each | (the login also takes 10 attempts per minute per process, whatever the address) |
  | `/**` | 150 | pages that are not prerendered (an unknown path: 404) |
  | `/api/health` | not limited | the probes of the pod and the uptime monitor |

  The numbers are the configured token counts (`tokensPerInterval`), not exact request counts. The
  security module (nuxt-security 2.4) only stores the count on the first request of an interval:
  that request takes no token, and its answer carries no `x-ratelimit-*` even where the headers are
  on. Every later request takes one token, and a request is refused when none is left. So on a
  fresh count (the first request from an address, or after the process restarted) one request
  more than the number passes: on `/api/taxes` 151 pass and the 152nd is refused (tried on the
  build). When an existing count runs out its interval, the next request already takes a token,
  and exactly the number passes (150, the 151st is refused).

  Prerendered pages and static files are served before the rate limiter and are not counted. The
  numbers were chosen per visitor (the maps recalculate while typing); as counts for everyone they
  would be low: about 150 calculations in 5 minutes on `/api/taxes` for all visitors of the
  calculator. This is a question of the cluster (the client's address at Traefik:
  `externalTrafficPolicy`, the infrastructure repo's), not of these numbers; they are left as they
  are. To see it: two visitors on different networks who exhaust one count together share an
  address.

Tried on a laptop with the Traefik binaries 3.3.6 and 2.11.24 and the same middleware options in front
of the build (2026-12-06): a stalled upload never reaches the app; a 2 MB batch with its 11 MB answer
comes back byte for byte, also gzipped; when the client leaves, the app's connection closes and its
waiting job leaves the queue. Not tried: the Ingress objects themselves on a cluster (rendered and
checked against the schemas of the Ingress and of Traefik's Middleware CRD only).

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
  Namespace RBAC alone would not isolate the product: the namespace's Pod Security `restricted` label is
  what keeps a pod from escaping onto the node, and the deployer cannot change labels on namespaces.

## Bootstrap (once; done 2026-12-04)

1. jupiter: database `swisstax`, logins `swisstax_owner` and `swisstax_app` (infrastructure repo,
   `provision/jupiter/`); 1Password `jupiter - Postgres`, section `swisstax`.
2. 1Password `swisstaxcalculator - App` → `admin-token`.
3. `bash deploy/k8s/bootstrap.sh` with the admin kubeconfig (`~/.kube/k3s`, context `venus`): namespace
   (Pod Security `restricted`), ServiceAccount `deployer`, Role, RoleBinding, token Secret; checks the
   identity's scope; writes its kubeconfig (base64) to `swisstaxcalculator - App` → `kubeconfig-deployer`
   through a mode-600 `op item edit --template` file. Prints nothing secret and passes nothing secret as an
   argument.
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
`swisstax.devbrains.com/previous-image`, always as a digest (a live tag is resolved to the digest its
pod runs; `none` when there is nothing to go back to, then use `rollout undo` below).

```bash
prev=$(kubectl -n swisstax get deployment swisstax-web \
  -o jsonpath='{.metadata.annotations.swisstax\.devbrains\.com/previous-image}')
IMAGE="$prev" bash deploy/k8s/apply.sh
kubectl -n swisstax rollout status deployment/swisstax-web
```

A rollback runs the old build's initContainer too: migrations only ever add, and an older build ignores
tables it does not know. A migration that is not backward compatible needs its own plan.

Older builds: `kubectl -n swisstax rollout history deployment/swisstax-web` (5 revisions kept) and
`kubectl -n swisstax rollout undo deployment/swisstax-web --to-revision=<n>`, or any digest from the
package's page on GitHub. Then revert the commit on `master`, or the next CD run redeploys it.

**Check it:**

```bash
curl -s https://taxes.miguvida.com/api/health
curl -s -X POST -H 'content-type: application/json' -d '{"bfs":261}' \
  https://taxes.miguvida.com/api/tax-map | head -c 300
# a batch whose answer is above 1 MiB (Traefik's buffering writes a file): 200 and about 1.4 MB
python3 -c "import json; print(json.dumps([dict(calculationType='incomeAndWealth', year=2026, cantonId=26, locationId=261, relationship='s', children=0, fortune=0, persons=[dict(age=40, confession='other', incomeType='gross', income=80000 + i)]) for i in range(1000)]))" \
  | curl -s -o /dev/null -w '%{http_code} %{size_download}\n' -X POST -H 'content-type: application/json' \
      --data-binary @- https://taxes.miguvida.com/api/taxes
kubectl --kubeconfig ~/.kube/k3s --context=venus -n swisstax get ingress,middlewares.traefik.io
kubectl --kubeconfig ~/.kube/k3s --context=venus -n swisstax logs deploy/swisstax-web --tail=50
```

**Stage a pull request's build** (before merging, by hand, as the deployer): CI pushes
`ghcr.io/devbrains-com/swisstaxcalculator:pr-<number>-<sha>` for pull requests from this repository,
after a smoke test under the restricted settings. Resolve its digest
(`docker buildx imagetools inspect <image>:pr-…`, or the package page) and run
`IMAGE=…@sha256:<digest> bash deploy/k8s/apply.sh`. The next merge's CD replaces it.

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
| `DATABASE_URL` | `jupiter - Postgres` → `swisstax` → `app-db-url` | `swisstax-env` (web container) |
| `MIGRATIONS_DATABASE_URL` | `jupiter - Postgres` → `swisstax` → `db-url` | `swisstax-migrations` (initContainer only) |
| `ADMIN_TOKEN` | `swisstaxcalculator - App` → `admin-token` | `swisstax-env` |

Values never go through stdout: the seed script pipes `op read` into `gh secret set`, and the sync writes
them to mode-600 files and never shows kubectl's output for a secret write (a failure prints the secret's
name and the API's reason class only). The sync writes each Secret whole and refuses when that would drop
a live key, unless `SYNC_ALLOW_DELETE=1`. The write is bound to the `resourceVersion` the key check read:
if the Secret changed in between, the API answers Conflict and the check runs again on the new state
(three attempts), so a concurrent change is never silently overwritten.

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

## Change the domain

The hostname is one variable, `SWISSTAX_HOST` in [`deploy/k8s/host.env`](../deploy/k8s/host.env).
cert-manager issues certificates with **HTTP-01**: Let's Encrypt fetches a token from the name over port 80,
so **a certificate for a name can only be issued once that name's DNS points at venus**. It cannot be
prepared in advance on venus. (DNS-01 would allow that, but needs DNS API access; DNS stays hand-edited at
Namecheap and out of automation, so it is not an option here.) What can be staged is everything around it:
the Ingress, a test on a throwaway subdomain, and a low TTL, so the switch and a rollback each take minutes.

**A name that serves nothing yet** (no visitors to lose): add the record, set `SWISSTAX_HOST`, merge. The
certificate follows within about a minute.

**A name that currently serves on Vercel**, with the least downtime:

1. **Days before:** lower the TTL of its record at Namecheap to 300 s (wait out the old TTL).
2. **Rehearse on a throwaway subdomain**, e.g. `next.<domain>`: `A next → 178.104.3.94`, add it as a
   second host to `ingress.yaml.tpl` (in both Ingresses a second `tls.hosts` and `rules` entry with
   the path of that Ingress, its own `secretName`, the same in both),
   apply, and check `kubectl -n swisstax get certificate` → `READY True`, `/api/health`, `/api/tax-map`
   and the page. This proves the path (DNS, port 80 challenge, certificate, Ingress) end to end.
3. **Prepare the real host:** add the final name as a further host in `ingress.yaml.tpl` (both
   Ingresses again) and apply. Its
   certificate stays pending (the name still points at Vercel); nothing else changes, Vercel keeps serving.
4. **Switch:** at Namecheap point the record at venus:

   | Type | Host | Value | TTL |
   | --- | --- | --- | --- |
   | `A` | `@` (apex, e.g. `example.ch`) or the subdomain label (e.g. `steuern`) | `178.104.3.94` (venus) | 300 s |

   For `www.` as well: `CNAME www → <apex>.`. No AAAA record: venus is served on IPv4. Remove any record
   Vercel had for the same host (an old `CNAME cname.vercel-dns.com`, an `A 76.76.21.21`).
5. **Within about a minute** cert-manager's next attempt succeeds: watch
   `kubectl -n swisstax get certificate,challenges`. Until then visitors who already resolve to venus get
   Traefik's default certificate (a browser warning): that minute is the window. A challenge still pending
   after 10 minutes: `kubectl -n swisstax describe challenge`, and `dig +short <name> @1.1.1.1`.
6. **Verify** `https://<name>/` (Let's Encrypt certificate, page, `/api/tax-map`), then set
   `SWISSTAX_HOST=<name>` in `host.env`, remove the extra hosts from `ingress.yaml.tpl`, merge; update the
   Uptime Kuma monitor `swisstax` (infrastructure repo, `k8s/monitoring/kuma-setup.py`, `HTTP_CHECKS`) and
   the note in its `servers.md`.
7. **Rollback** at any point: put the old Vercel record back (TTL 300 s, so a few minutes). Vercel still has
   the domain mapped and keeps serving it (below).
8. After a quiet week, raise the TTL back to Automatic and remove the rehearsal subdomain.

**If venus gets a new IPv4**, update the A record of `taxes.miguvida.com` to the new address.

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
