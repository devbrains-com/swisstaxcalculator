#!/usr/bin/env bash
# Seed the secrets of this repo's GitHub environment `production` (master only) from 1Password: once when
# bootstrapping, and whenever a credential rotates. Exactly the set the workflows and deploy/secrets/mapping.yaml
# consume, no more; nothing at repository level, where a workflow on any branch could read it.
#
#   bash deploy/secrets/seed-github-secrets.sh           seed
#   bash deploy/secrets/seed-github-secrets.sh --check   read every reference, write nothing
#
# Values travel op → stdin of `gh secret set`; never argv, never stdout.
set -euo pipefail

REPO="devbrains-com/swisstaxcalculator"
ENVIRONMENT="production"
CHECK_ONLY=0
[ "${1:-}" = "--check" ] && CHECK_ONLY=1

seed() { # seed <required|optional> <NAME> <op://ref>
  local kind="$1" name="$2" path="$3" value
  value="$(op read "$path" 2>/dev/null || true)"
  value="${value%$'\n'}"
  if [ -z "$value" ]; then
    if [ "$kind" = "required" ]; then
      echo "  MISSING  $name ($path)" >&2
      [ "$CHECK_ONLY" = "1" ] || { echo "REFUSING TO CONTINUE: an empty secret would delete the live key." >&2; exit 1; }
    else
      echo "  skipped  $name (nothing at $path)"
    fi
    return 0
  fi
  if [ "$CHECK_ONLY" = "1" ]; then
    echo "  ok       $name"
  else
    echo "  $name"
    printf '%s' "$value" | gh secret set "$name" -R "$REPO" --env "$ENVIRONMENT"
  fi
}

echo "$([ "$CHECK_ONLY" = "1" ] && echo Checking || echo Seeding) GitHub Secrets for $REPO, environment $ENVIRONMENT"

# venus: the namespace-scoped deployer of namespace swisstax (deploy/k8s/bootstrap.sh writes it), never the
# cluster-admin "KubeConfig - Venus"; and the .dockerconfigjson every namespace pulls ghcr.io images with
# (infrastructure repo, .ai/instructions/accounts.md).
seed required KUBE_CONFIG_SWISSTAX     "op://Development/swisstaxcalculator - App/kubeconfig-deployer"
seed required GHCR_TOKEN               "op://Development/GHCR - devbrains-com/notesPlain"

# Postgres on jupiter: the infrastructure repo's item, section swisstax (provision/jupiter/README.md#swisstax).
# Runtime pool: swisstax_app (DML only). Boot migrations: swisstax_owner.
seed required DATABASE_URL             "op://Development/jupiter - Postgres/swisstax/app-db-url"
seed required MIGRATIONS_DATABASE_URL  "op://Development/jupiter - Postgres/swisstax/db-url"

# The app's own item
seed required ADMIN_TOKEN              "op://Development/swisstaxcalculator - App/admin-token"
