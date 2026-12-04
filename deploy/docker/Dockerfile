# swisstaxcalculator: the Nuxt app and its Nitro API in one Node server (docs/deploy.md).
#
# The build stage runs on the builder's own platform: the server bundle is plain JavaScript (no native
# module is traced into .output), so only the runtime stage is linux/amd64 for venus.
FROM --platform=${BUILDPLATFORM} node:24-bookworm AS build
WORKDIR /src

# Dependencies first (cached layer). --ignore-scripts: the postinstall (`nuxt prepare`) needs the
# sources, and `nuxt build` prepares on its own.
COPY package.json yarn.lock ./
RUN --mount=type=cache,target=/usr/local/share/.cache/yarn,sharing=locked \
    yarn install --frozen-lockfile --ignore-scripts

COPY . .
# NITRO_PRESET only here: Vercel keeps detecting its own preset until it is retired.
# modules/copyDataModule.ts copies data/parsed to .output/data/parsed for this preset.
# migrate.cjs (scripts/migrate.ts, pg bundled) and the SQL beside it: the initContainer's entrypoint.
RUN NITRO_PRESET=node-server NODE_OPTIONS=--max-old-space-size=4096 yarn build \
    && yarn build:migrate && cp -r migrations .output/migrations \
    && test -d .output/data/parsed && test -f .output/server/index.mjs && test -f .output/migrate.cjs

# ---- Runtime ----
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init \
    && rm -rf /var/lib/apt/lists/*

# WORKDIR is the .output root: lib/taxes/constants.ts reads the parsed data from the relative path
# ./data/parsed, so the process must start here.
WORKDIR /app
COPY --from=build --chown=node:node /src/.output ./
# Numeric, so the restricted Pod Security profile's runAsNonRoot can verify it (node = 1000:1000).
USER 1000:1000
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 TZ=Europe/Zurich
EXPOSE 3000
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server/index.mjs"]
