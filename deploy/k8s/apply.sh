#!/usr/bin/env bash
# Apply the manifests to the cluster of the current kubeconfig, used by CD and by hand (docs/deploy.md):
#   bash deploy/k8s/apply.sh
# The Ingress host is the single variable SWISSTAX_HOST in deploy/k8s/host.env.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./host.env; set +a
: "${SWISSTAX_HOST:?SWISSTAX_HOST is not set in host.env}"

kubectl apply -f namespace.yaml
kubectl apply -f swisstax.yaml
envsubst '${SWISSTAX_HOST}' < ingress.yaml.tpl | kubectl apply -f -
echo "applied; host https://${SWISSTAX_HOST}"
