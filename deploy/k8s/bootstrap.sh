#!/usr/bin/env bash
# One-time (and token rotation) setup of the namespace and its deployer identity, run BY HAND with venus's
# admin kubeconfig, never by CI (docs/deploy.md, "Bootstrap"):
#
#   bash deploy/k8s/bootstrap.sh            # kubeconfig ~/.kube/k3s, context venus
#   ROTATE=1 bash deploy/k8s/bootstrap.sh   # new token: the old one stops working
#
# Applies namespace.yaml (with Pod Security "restricted" enforced) and rbac.yaml, builds a kubeconfig for the ServiceAccount `deployer` from its token
# and the cluster CA, and writes it base64-encoded into 1Password "swisstaxcalculator - App" →
# `kubeconfig-deployer`. Nothing secret is printed or passed as an argument. Then: bash deploy/secrets/seed-github-secrets.sh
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
# Built from the files, never from argv: a kubeconfig in JSON, which kubectl reads as well as YAML.
python3 - "$tmp/token" "$tmp/ca.crt" "$SERVER" "$kc" <<'PY_KC'
import base64, json, os, sys
token_file, ca_file, server, out = sys.argv[1:5]
token = open(token_file).read().strip()
ca = base64.b64encode(open(ca_file, "rb").read()).decode()
config = {
    "apiVersion": "v1", "kind": "Config", "current-context": "venus",
    "clusters": [{"name": "venus", "cluster": {"server": server, "certificate-authority-data": ca}}],
    "users": [{"name": "swisstax-deployer", "user": {"token": token}}],
    "contexts": [{"name": "venus", "context": {"cluster": "venus", "user": "swisstax-deployer", "namespace": "swisstax"}}],
}
fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
with os.fdopen(fd, "w") as f:
    json.dump(config, f)
PY_KC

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

# Into 1Password through a mode-600 JSON template (op item edit --template), never argv: the item is read,
# the field set or added, and written back. The item holds no passkey (a template would drop one).
op item get "swisstaxcalculator - App" --vault Development --format json >"$tmp/item.json"
python3 - "$tmp/item.json" "$kc" <<'PY_OP'
import base64, json, sys
item_file, kc_file = sys.argv[1:3]
item = json.load(open(item_file))
value = base64.b64encode(open(kc_file, "rb").read()).decode()
fields = item.setdefault("fields", [])
field = next((f for f in fields if f.get("label") == "kubeconfig-deployer" and not f.get("section")), None)
if field is None:
    fields.append({"id": "kubeconfig-deployer", "label": "kubeconfig-deployer", "type": "CONCEALED", "value": value})
else:
    field["type"] = "CONCEALED"
    field["value"] = value
json.dump(item, open(item_file, "w"))
PY_OP
op item edit "swisstaxcalculator - App" --vault Development --template "$tmp/item.json" >/dev/null
op read "$OP_ITEM/kubeconfig-deployer" | base64 -d | cmp -s - "$kc"
echo "stored in 1Password: swisstaxcalculator - App → kubeconfig-deployer"
echo "next: bash deploy/secrets/seed-github-secrets.sh"
