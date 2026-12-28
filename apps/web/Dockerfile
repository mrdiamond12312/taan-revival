# On the machine that builds, whatever the image is for: what comes out runs on every platform.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/game/package.json packages/game/
COPY tools/asset-converter/package.json tools/asset-converter/
COPY tools/jmd-unpack/package.json tools/jmd-unpack/
RUN npm ci --ignore-scripts -w @taan/web --include-workspace-root
COPY tsconfig.base.json ./
COPY packages/game packages/game
COPY apps/web apps/web
RUN npm run build -w @taan/web

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
