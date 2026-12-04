#!/usr/bin/env bash
# Apply the manifests to namespace swisstax with the current kubeconfig: CD (the deployer identity) and by hand.
#
#   IMAGE=ghcr.io/devbrains-com/swisstaxcalculator@sha256:… bash deploy/k8s/apply.sh   deploy that build
#   bash deploy/k8s/apply.sh                                                           keep the live image
#
# IMAGE must be a digest reference. The image it replaces is kept in the Deployment's annotation
# swisstax.devbrains.com/previous-image (rollback: docs/deploy.md). The Ingress host is SWISSTAX_HOST in
# host.env. The namespace and the deployer's RBAC are bootstrap.sh's, not this script's.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./host.env; set +a
: "${SWISSTAX_HOST:?SWISSTAX_HOST is not set in host.env}"
ns=swisstax

live="$(kubectl -n "$ns" get deployment swisstax-web -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null || true)"
kept="$(kubectl -n "$ns" get deployment swisstax-web \
  -o jsonpath='{.metadata.annotations.swisstax\.devbrains\.com/previous-image}' 2>/dev/null || true)"
IMAGE="${IMAGE:-$live}"
case "$IMAGE" in
  *@sha256:*) ;;
  *) echo "IMAGE must be an image by digest (…@sha256:…), got '${IMAGE:-nothing}'" >&2; exit 1 ;;
esac
if [ "$IMAGE" != "$live" ]; then PREVIOUS_IMAGE="${live:-none}"; else PREVIOUS_IMAGE="${kept:-none}"; fi
export IMAGE PREVIOUS_IMAGE

envsubst '${IMAGE} ${PREVIOUS_IMAGE}' < swisstax.yaml.tpl | kubectl apply -f -
envsubst '${SWISSTAX_HOST}' < ingress.yaml.tpl | kubectl apply -f -
echo "applied: image $IMAGE (previous $PREVIOUS_IMAGE), host https://$SWISSTAX_HOST"
