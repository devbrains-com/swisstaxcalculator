# Rendered by deploy/k8s/apply.sh: ${SWISSTAX_HOST} comes from deploy/k8s/host.env.
#
# Three routers for one host and one Service, the longest path wins (Traefik's default priority):
#   /            pages and assets            compression
#   /api         the API                     compression, buffering
#   /api/taxes   single inputs and batches   compression, at most two at once per address, buffering
# An Ingress carries its middlewares as one annotation, so each set is its own Ingress. Only the
# first asks cert-manager for the certificate; the others use its secret.
#
# The middlewares first: a router that names a middleware Traefik does not know yet answers 404.
#
# Traefik reads the whole request body before it opens the request to the app, and the whole
# response before it answers. A slow upload or a slow reader then waits at Traefik and holds no
# place in the app (it takes two large bodies at once, server/middleware/0.tax-map-body.ts).
# 2'000'000 bytes is the limit of the app; a larger body gets 413 here. Up to 1 MiB (Traefik's
# default) is kept in memory, the rest of a body or a response in a file under Traefik's /tmp.
apiVersion: traefik.io/v1alpha1
kind: Middleware
metadata:
  name: api-buffering
  namespace: swisstax
spec:
  buffering:
    maxRequestBodyBytes: 2000000
    memRequestBodyBytes: 1048576
    memResponseBodyBytes: 1048576
---
# Two requests at once per client, the third gets 429: one client cannot fill the places of the
# app with its own uploads. Counted by the address of the connection (`ipStrategy` without a
# depth), not by X-Forwarded-For, which a client can send; without a criterion Traefik would count
# by the Host header, so all clients together.
apiVersion: traefik.io/v1alpha1
kind: Middleware
metadata:
  name: taxes-inflight
  namespace: swisstax
spec:
  inFlightReq:
    amount: 2
    sourceCriterion:
      ipStrategy:
        depth: 0
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: swisstax-web
  namespace: swisstax
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    traefik.ingress.kubernetes.io/router.entrypoints: websecure
    traefik.ingress.kubernetes.io/router.tls: "true"
    traefik.ingress.kubernetes.io/router.middlewares: swisstax-compression@kubernetescrd
spec:
  tls:
    - hosts:
        - ${SWISSTAX_HOST}
      secretName: swisstax-web-tls
  rules:
    - host: ${SWISSTAX_HOST}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: swisstax-web
                port:
                  number: 80
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: swisstax-api
  namespace: swisstax
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: websecure
    traefik.ingress.kubernetes.io/router.tls: "true"
    traefik.ingress.kubernetes.io/router.middlewares: swisstax-compression@kubernetescrd,swisstax-api-buffering@kubernetescrd
spec:
  tls:
    - hosts:
        - ${SWISSTAX_HOST}
      secretName: swisstax-web-tls
  rules:
    - host: ${SWISSTAX_HOST}
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: swisstax-web
                port:
                  number: 80
---
# The limit per address stands before the buffering: an upload that is still arriving counts.
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: swisstax-taxes
  namespace: swisstax
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: websecure
    traefik.ingress.kubernetes.io/router.tls: "true"
    traefik.ingress.kubernetes.io/router.middlewares: swisstax-compression@kubernetescrd,swisstax-taxes-inflight@kubernetescrd,swisstax-api-buffering@kubernetescrd
spec:
  tls:
    - hosts:
        - ${SWISSTAX_HOST}
      secretName: swisstax-web-tls
  rules:
    - host: ${SWISSTAX_HOST}
      http:
        paths:
          - path: /api/taxes
            pathType: Prefix
            backend:
              service:
                name: swisstax-web
                port:
                  number: 80
