# swisstax-web: the Nuxt app and its Nitro API (calculator, tax map) in one Node server. The pages are
# prerendered; the API calculates from the parsed tax data baked into the image (data/parsed). The pod holds
# no state, so a rollout costs nothing but a few seconds of a second pod.
# Rendered by deploy/k8s/apply.sh: ${IMAGE} is the image by digest that CD built (never a tag), and
# ${PREVIOUS_IMAGE} the one it replaced, kept for a rollback (docs/deploy.md). The Ingress is ingress.yaml.tpl.
apiVersion: apps/v1
kind: Deployment
metadata:
  name: swisstax-web
  namespace: swisstax
  labels:
    app: swisstax-web
  annotations:
    swisstax.devbrains.com/previous-image: "${PREVIOUS_IMAGE}"
spec:
  replicas: 1
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: swisstax-web
  template:
    metadata:
      labels:
        app: swisstax-web
    spec:
      imagePullSecrets:
        - name: ghcr-io-dockerconfigjson
      terminationGracePeriodSeconds: 30
      containers:
        - name: web
          # A digest never changes under a restart: the secret sync's rollout restart runs this exact build.
          image: ${IMAGE}
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 3000
          # DATABASE_URL (runtime login), MIGRATIONS_DATABASE_URL (owner, boot migrations only) and ADMIN_TOKEN
          # (deploy/secrets/mapping.yaml). Optional: the calculator runs without them.
          envFrom:
            - secretRef:
                name: swisstax-env
                optional: true
          env:
            # Heap ceiling below the memory limit, so Node aborts cleanly on its own limit instead of
            # being OOM-killed mid-request.
            - name: NODE_OPTIONS
              value: "--max-old-space-size=512"
          resources:
            # Measured 2026-12-04: ~95 MiB at start, ~230 MiB with three tax years' data loaded.
            requests:
              cpu: 50m
              memory: 256Mi
            limits:
              memory: 768Mi
          # /api/health: no SSR, no database; 503 when the parsed tax data is missing.
          startupProbe:
            httpGet:
              path: /api/health
              port: 3000
            periodSeconds: 3
            timeoutSeconds: 3
            failureThreshold: 20
          readinessProbe:
            httpGet:
              path: /api/health
              port: 3000
            periodSeconds: 10
            timeoutSeconds: 3
            failureThreshold: 3
          livenessProbe:
            httpGet:
              path: /api/health
              port: 3000
            periodSeconds: 20
            timeoutSeconds: 3
            failureThreshold: 6
          lifecycle:
            preStop:
              exec:
                command: ["sleep", "5"]
---
apiVersion: v1
kind: Service
metadata:
  name: swisstax-web
  namespace: swisstax
spec:
  selector:
    app: swisstax-web
  ports:
    - port: 80
      targetPort: 3000
---
# gzip/brotli for the HTML, JS and the large JSON answers of /api/tax-map and /api/locations.
apiVersion: traefik.io/v1alpha1
kind: Middleware
metadata:
  name: compression
  namespace: swisstax
spec:
  compress:
    minResponseBodyBytes: 1200
