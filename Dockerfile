# The calculator and its API in one Node server: docker run -p 3000:3000 ghcr.io/devbrains-com/swisstaxcalculator
FROM node:24-bookworm AS build
WORKDIR /src
COPY package.json yarn.lock ./
# --ignore-scripts: the postinstall (`nuxt prepare`) needs the sources, `nuxt build` prepares on its own
RUN yarn install --frozen-lockfile --ignore-scripts
COPY . .
# modules/copyDataModule.ts copies the tax data to .output/data/parsed
RUN NITRO_PRESET=node-server NODE_OPTIONS=--max-old-space-size=4096 yarn build \
    && test -d .output/data/parsed && test -f .output/server/index.mjs

FROM node:24-bookworm-slim
# The data is read from ./data/parsed relative to the working directory
WORKDIR /app
COPY --from=build --chown=node:node /src/.output ./
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "server/index.mjs"]
