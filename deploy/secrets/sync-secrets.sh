#!/usr/bin/env bash
# Sync GitHub Secrets (surfaced as env vars by .github/workflows/sync-secrets.yml) into the K8s Secrets named by
# deploy/secrets/mapping.yaml, plus the ghcr.io pull secret. Runs as the namespace-scoped deployer
# (the env var the mapping's `kubeconfig` names, deploy/k8s/bootstrap.sh): the namespace must exist, this script never creates one.
#
# - Never shows kubectl's output for a secret write: a failed apply can echo the object, base64 values
#   included. A failure prints the secret's name, the verb and the API's reason class only.
# - Writes each Secret whole (create or replace), with exactly the keys that have a value in this run. When that
#   key set would drop a key the live Secret holds (a key left out of the mapping, or an empty GitHub Secret),
#   it refuses unless SYNC_ALLOW_DELETE=1.
# - The replace is bound to the resourceVersion the key check read (optimistic concurrency): a concurrent change
#   makes it fail with Conflict, and the check runs again on the new state (3 attempts).
# - Values go to mode-600 files in a private temp dir, never argv or stdout.
set -euo pipefail
umask 077
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

MAPPING_FILE="${MAPPING_FILE:-deploy/secrets/mapping.yaml}"
[ -f "$MAPPING_FILE" ] || { echo "Error: $MAPPING_FILE not found" >&2; exit 1; }

# The API's reason class (Forbidden, Invalid, Conflict, …) from a kubectl error, nothing else of it.
reason() {
  local r
  r="$(grep -oE 'Error from server \([A-Za-z]+\)' "$1" | head -1 | sed 's/Error from server //' || true)"
  echo "${r:-client-side error}"
}

use_cluster() { # <env var holding the base64 kubeconfig> <cluster, for messages>
  local var="$1" value
  value="${!var:-}"
  [ -n "$value" ] || { echo "Error: env var $var is empty (required for cluster '$2')" >&2; exit 1; }
  printf '%s' "$value" | base64 -d > "$TMP/kubeconfig"
  export KUBECONFIG="$TMP/kubeconfig"
}

# sync_secret <namespace> <name> <manifest file without resourceVersion> <keys written, one per line>:
# read the live Secret, check its key set, then create it or replace it at exactly the version read.
sync_secret() {
  local ns="$1" name="$2" manifest="$3" newkeys="$4" attempt rv verb dropped added
  for attempt in 1 2 3; do
    if kubectl get secret "$name" -n "$ns" -o json >"$TMP/live.json" 2>"$TMP/err"; then
      rv="$(yq -r '.metadata.resourceVersion' "$TMP/live.json")"
      yq -r '.data // {} | keys | .[]' "$TMP/live.json" | sort >"$TMP/live-keys"
    elif grep -q '(NotFound)' "$TMP/err"; then
      rv=""
      : >"$TMP/live-keys"
    else
      echo "  FAILED to read secret ${name}: $(reason "$TMP/err")" >&2
      exit 1
    fi
    rm -f "$TMP/live.json"

    dropped="$(comm -23 "$TMP/live-keys" "$newkeys" | tr '\n' ' ')"
    added="$(comm -13 "$TMP/live-keys" "$newkeys" | tr '\n' ' ')"
    [ -n "$added" ] && echo "  new keys: ${added}"
    if [ -n "$dropped" ]; then
      if [ "${SYNC_ALLOW_DELETE:-0}" != "1" ]; then
        echo "REFUSING: ${name} would lose live key(s): ${dropped}" >&2
        echo "  Re-seed the empty GitHub Secret(s) or restore the mapping, or SYNC_ALLOW_DELETE=1 to retire them." >&2
        exit 1
      fi
      echo "  dropping (SYNC_ALLOW_DELETE=1): ${dropped}"
    fi

    cp "$manifest" "$TMP/write.yaml"
    if [ -n "$rv" ]; then
      verb=replace
      RV="$rv" yq -i '.metadata.resourceVersion = strenv(RV)' "$TMP/write.yaml"
    else
      verb=create
    fi
    if kubectl "$verb" -f "$TMP/write.yaml" >"$TMP/out" 2>&1; then
      rm -f "$TMP/write.yaml" "$TMP/out"
      echo "  ${verb}d ${name}"
      return 0
    fi
    rm -f "$TMP/write.yaml"
    case "$(reason "$TMP/out")" in
      "(Conflict)"|"(AlreadyExists)")
        echo "  ${name} changed while syncing (attempt ${attempt}/3); checking again" >&2
        ;;
      *)
        echo "  FAILED to ${verb} secret ${name}: $(reason "$TMP/out") (kubectl output withheld: it may hold secret data)" >&2
        exit 1
        ;;
    esac
  done
  echo "  FAILED: ${name} kept changing; nothing written" >&2
  exit 1
}

ENTRIES=$(yq -r '.namespaces | keys | .[]' "$MAPPING_FILE")
TOTAL=0
for ENTRY in $ENTRIES; do
  CLUSTER=$(yq -r ".namespaces.${ENTRY}.cluster" "$MAPPING_FILE")
  NAMESPACE=$(yq -r ".namespaces.${ENTRY}.namespace // \"${ENTRY}\"" "$MAPPING_FILE")
  echo "Namespace: ${NAMESPACE} (cluster: ${CLUSTER})"
  KUBECONFIG_VAR=$(yq -r ".namespaces.${ENTRY}.kubeconfig // \"KUBE_CONFIG_$(echo "$CLUSTER" | tr '[:lower:]' '[:upper:]')\"" "$MAPPING_FILE")
  use_cluster "$KUBECONFIG_VAR" "$CLUSTER"

  COUNT=$(yq ".namespaces.${ENTRY}.secrets | length" "$MAPPING_FILE")
  for ((i = 0; i < COUNT; i++)); do
    SECRET_NAME=$(yq -r ".namespaces.${ENTRY}.secrets[$i].name" "$MAPPING_FILE")
    FILE_ARGS=()
    PRESENT=()
    SKIPPED=()
    rm -rf "$TMP/values" && mkdir "$TMP/values"
    for KEY in $(yq -r ".namespaces.${ENTRY}.secrets[$i].keys[]" "$MAPPING_FILE"); do
      VALUE="${!KEY:-}"
      if [ -z "$VALUE" ]; then
        SKIPPED+=("$KEY")
        continue
      fi
      printf '%s' "$VALUE" > "$TMP/values/$KEY"
      FILE_ARGS+=("--from-file=${KEY}=${TMP}/values/${KEY}")
      PRESENT+=("$KEY")
    done
    echo "→ ${SECRET_NAME}"
    [ ${#SKIPPED[@]} -gt 0 ] && echo "  no value (left out): ${SKIPPED[*]}"
    if [ ${#FILE_ARGS[@]} -eq 0 ]; then
      echo "  no values present, secret left as is"
      continue
    fi

    printf '%s\n' "${PRESENT[@]}" | sort >"$TMP/new-keys"
    if ! kubectl create secret generic "$SECRET_NAME" "${FILE_ARGS[@]}" --namespace "$NAMESPACE" \
        --dry-run=client -o yaml >"$TMP/manifest.yaml" 2>"$TMP/err"; then
      echo "  FAILED to render ${SECRET_NAME}" >&2
      exit 1
    fi
    sync_secret "$NAMESPACE" "$SECRET_NAME" "$TMP/manifest.yaml" "$TMP/new-keys"
    echo "  ${#PRESENT[@]} keys"
    TOTAL=$((TOTAL + 1))
  done

  if [ -n "${GHCR_TOKEN:-}" ]; then
    printf '%s' "$GHCR_TOKEN" > "$TMP/dockerconfigjson"
    kubectl create secret generic ghcr-io-dockerconfigjson \
      --from-file=.dockerconfigjson="$TMP/dockerconfigjson" \
      --type=kubernetes.io/dockerconfigjson \
      --namespace="$NAMESPACE" --dry-run=client -o yaml >"$TMP/pull.yaml" 2>/dev/null \
      || { echo "  FAILED to render ghcr-io-dockerconfigjson" >&2; exit 1; }
    echo "→ ghcr-io-dockerconfigjson"
    echo ".dockerconfigjson" >"$TMP/pull-keys"
    sync_secret "$NAMESPACE" ghcr-io-dockerconfigjson "$TMP/pull.yaml" "$TMP/pull-keys"
  fi
done
echo "Done. Wrote ${TOTAL} secret(s)."
