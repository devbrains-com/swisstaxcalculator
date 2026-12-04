#!/usr/bin/env bash
# Sync GitHub Secrets (surfaced as env vars by .github/workflows/sync-secrets.yml) into the K8s Secrets
# named by deploy/secrets/mapping.yaml, plus the ghcr.io pull secret. Copied from pub-quiz-generator (narrowed from migumento's).
#
# Refuses to delete a live key that has no value in this run (an EMPTY GitHub Secret is the usual cause:
# re-seed with seed-github-secrets.sh). Retiring a key on purpose: SYNC_ALLOW_DELETE=1.
set -euo pipefail
umask 077
SECRET_TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$SECRET_TMP_DIR"' EXIT

MAPPING_FILE="${MAPPING_FILE:-deploy/secrets/mapping.yaml}"
[ -f "$MAPPING_FILE" ] || { echo "Error: $MAPPING_FILE not found"; exit 1; }

load_kubeconfig() {
  local var
  var="KUBE_CONFIG_$(echo "$1" | tr '[:lower:]' '[:upper:]')"
  local value="${!var:-}"
  if [ -z "$value" ]; then
    echo "Error: env var $var is empty (required for cluster '$1')" >&2
    exit 1
  fi
  mkdir -p "$HOME/.kube"
  echo "$value" | base64 -d > "$HOME/.kube/config"
}

ENTRIES=$(yq -r '.namespaces | keys | .[]' "$MAPPING_FILE")
TOTAL=0
for ENTRY in $ENTRIES; do
  CLUSTER=$(yq -r ".namespaces.${ENTRY}.cluster" "$MAPPING_FILE")
  NAMESPACE=$(yq -r ".namespaces.${ENTRY}.namespace // \"${ENTRY}\"" "$MAPPING_FILE")
  echo "Namespace: ${NAMESPACE} (cluster: ${CLUSTER})"
  load_kubeconfig "$CLUSTER"
  kubectl create namespace "$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -

  COUNT=$(yq ".namespaces.${ENTRY}.secrets | length" "$MAPPING_FILE")
  for ((i = 0; i < COUNT; i++)); do
    SECRET_NAME=$(yq -r ".namespaces.${ENTRY}.secrets[$i].name" "$MAPPING_FILE")
    FILE_ARGS=()
    SKIPPED=()
    for KEY in $(yq -r ".namespaces.${ENTRY}.secrets[$i].keys[]" "$MAPPING_FILE"); do
      VALUE="${!KEY:-}"
      if [ -z "$VALUE" ]; then
        SKIPPED+=("$KEY")
        continue
      fi
      printf '%s' "$VALUE" > "$SECRET_TMP_DIR/$KEY"
      FILE_ARGS+=("--from-file=${KEY}=${SECRET_TMP_DIR}/${KEY}")
    done
    echo "→ ${SECRET_NAME}"
    [ ${#SKIPPED[@]} -gt 0 ] && echo "  skipped (empty): ${SKIPPED[*]}"
    if [ ${#FILE_ARGS[@]} -eq 0 ]; then
      echo "  no values present, secret left as is"
      continue
    fi

    LIVE_KEYS="$(kubectl get secret "$SECRET_NAME" --namespace "$NAMESPACE" \
      -o go-template='{{range $k,$v := .data}}{{$k}} {{end}}' 2>/dev/null || true)"
    WOULD_DELETE=()
    for LIVE_KEY in $LIVE_KEYS; do
      case " ${SKIPPED[*]:-} " in *" $LIVE_KEY "*) WOULD_DELETE+=("$LIVE_KEY") ;; esac
    done
    if [ ${#WOULD_DELETE[@]} -gt 0 ] && [ "${SYNC_ALLOW_DELETE:-0}" != "1" ]; then
      echo "REFUSING: ${SECRET_NAME} would lose live key(s): ${WOULD_DELETE[*]}" >&2
      echo "  Re-seed the empty GitHub Secret(s), or SYNC_ALLOW_DELETE=1 to retire them." >&2
      exit 1
    fi

    kubectl create secret generic "$SECRET_NAME" "${FILE_ARGS[@]}" \
      --namespace "$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -
    echo "  applied ${#FILE_ARGS[@]} keys"
    TOTAL=$((TOTAL + 1))
  done

  if [ -n "${GHCR_TOKEN:-}" ]; then
    printf '%s' "$GHCR_TOKEN" > "$SECRET_TMP_DIR/dockerconfigjson"
    kubectl create secret generic ghcr-io-dockerconfigjson \
      --from-file=.dockerconfigjson="$SECRET_TMP_DIR/dockerconfigjson" \
      --type=kubernetes.io/dockerconfigjson \
      --namespace="$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -
  fi
done
echo "Done. Applied ${TOTAL} secret(s)."
