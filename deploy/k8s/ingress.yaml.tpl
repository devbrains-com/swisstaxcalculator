# Rendered by deploy/k8s/apply.sh: ${SWISSTAX_HOST} comes from deploy/k8s/host.env.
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
