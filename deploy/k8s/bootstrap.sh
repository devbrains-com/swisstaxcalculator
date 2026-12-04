#!/usr/bin/env bash
# One-time (and token rotation) setup of the namespace and its deployer identity, run BY HAND with venus's
# admin kubeconfig, never by CI (docs/deploy.md, "Bootstrap"):
#
#   bash deploy/k8s/bootstrap.sh            # kubeconfig ~/.kube/k3s, context venus
#   ROTATE=1 bash deploy/k8s/bootstrap.sh   # new token: the old one stops working
#
# Applies namespace.yaml and rbac.yaml, builds a kubeconfig for the ServiceAccount `deployer` from its token
# and the cluster CA, and writes it base64-encoded into 1Password "swisstaxcalculator - App" →
# `kubeconfig-deployer`. Nothing secret is printed. Then: bash deploy/secrets/seed-github-secrets.sh
set -euo pipefail
cd "$(dirname "$0")"
umask 077

ADMIN_KUBECONFIG="${ADMIN_KUBECONFIG:-$HOME/.kube/k3s}"
ADMIN_CONTEXT="${ADMIN_CONTEXT:-venus}"
SERVER="${SERVER:-https://venus.miguvino.com:6443}"
OP_ITEM="op://Development/swisstaxcalculator - App"
k() { kubectl --kubeconfig "$ADMIN_KUBECONFIG" --context "$ADMIN_CONTEXT" "$@"; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

k apply -f namespace.yaml
if [ "${ROTATE:-0}" = 1 ]; then
  k -n swisstax delete secret deployer-token --ignore-not-found
fi
k apply -f rbac.yaml

for _ in $(seq 1 30); do
  k -n swisstax get secret deployer-token -o jsonpath='{.data.token}' 2>/dev/null | base64 -d > "$tmp/token" || true
  [ -s "$tmp/token" ] && break
  sleep 1
done
[ -s "$tmp/token" ] || { echo "the token controller did not fill deployer-token" >&2; exit 1; }
k -n swisstax get secret deployer-token -o jsonpath='{.data.ca\.crt}' | base64 -d > "$tmp/ca.crt"

kc="$tmp/kubeconfig"
kubectl --kubeconfig "$kc" config set-cluster venus --server="$SERVER" \
  --certificate-authority="$tmp/ca.crt" --embed-certs=true >/dev/null
kubectl --kubeconfig "$kc" config set-credentials swisstax-deployer --token="$(cat "$tmp/token")" >/dev/null
kubectl --kubeconfig "$kc" config set-context venus --cluster=venus --user=swisstax-deployer \
  --namespace=swisstax >/dev/null
kubectl --kubeconfig "$kc" config use-context venus >/dev/null

# The identity reaches its namespace and nothing else.
can() { kubectl --kubeconfig "$kc" auth can-i "$@" 2>/dev/null || true; }
[ "$(can patch deployments -n swisstax)" = yes ] || { echo "deployer cannot patch deployments" >&2; exit 1; }
[ "$(can create secrets -n swisstax)" = yes ] || { echo "deployer cannot create secrets" >&2; exit 1; }
for check in "get secrets -n kube-system" "list secrets -n pubquiz" "create namespaces" \
             "create rolebindings -n swisstax" "delete deployments -n swisstax"; do
  # shellcheck disable=SC2086
  [ "$(can $check)" = no ] || { echo "deployer may: $check" >&2; exit 1; }
done
echo "deployer kubeconfig: scoped to namespace swisstax (checked)"

# 1Password takes field values as arguments: a moment in this machine's process list, never on screen.
op item edit "swisstaxcalculator - App" --vault Development \
  "kubeconfig-deployer[concealed]=$(base64 < "$kc" | tr -d '\n')" >/dev/null
op read "$OP_ITEM/kubeconfig-deployer" | base64 -d | cmp -s - "$kc"
echo "stored in 1Password: swisstaxcalculator - App → kubeconfig-deployer"
echo "next: bash deploy/secrets/seed-github-secrets.sh"
