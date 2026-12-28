# On the machine that builds, whatever the image is for: what comes out runs on every platform.
FROM --platform=$BUILDPLATFORM node:24-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/game/package.json packages/game/
COPY tools/asset-converter/package.json tools/asset-converter/
COPY tools/jmd-unpack/package.json tools/jmd-unpack/

FROM manifests AS build
RUN npm ci --ignore-scripts -w @taan/server --include-workspace-root
COPY tsconfig.base.json ./
COPY packages/game packages/game
COPY apps/server apps/server
RUN npm run build -w @taan/server

FROM manifests AS dependencies
RUN npm ci --ignore-scripts --omit=dev -w @taan/server

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/apps/server
COPY --from=dependencies /app/node_modules /app/node_modules
COPY --from=build /app/apps/server/dist dist
COPY apps/server/package.json ./
USER node
CMD ["node", "dist/main"]
