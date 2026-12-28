# TAAN Web

A browser remake of TAAN Online. It needs your own copy of the original client: no game files are included.

## Play

You need Node 20 and Docker. First convert the original art. Leave the paths out when this folder sits inside the client's.

```sh
npm install
npm run assets:maps -- "path/to/TAAN"
npm run assets:sprites -- "path/to/TAAN"
npm run assets:ui -- "path/to/TAAN"
```

Copy `.env.example` to `.env`, change every value in it, and start everything:

```sh
docker compose up --build -d
```

Then open http://localhost:8088. A match needs a player on each team, so use a second browser or a private window to try it alone.

In a match: ← → walk and ↑ ↓ aim (a tap is one small step), hold Space to charge and let go to shoot, F1 to F3 use an item (right-click it or click its X to throw it away), X makes the next shot special, F9 passes, WASD or drag to look around.

## Deploy

Build both images for the server's processor (`linux/arm64` or `linux/amd64`) and push them. They hold no original art and no secrets.

```sh
docker buildx build --platform linux/arm64 --provenance=false --load -t NAME/taan:server -f apps/server/Dockerfile .
docker buildx build --platform linux/arm64 --provenance=false --load -t NAME/taan:web -f apps/web/Dockerfile .
docker push NAME/taan:server
docker push NAME/taan:web
```

The server needs `docker-compose.yml`, the converted art in `apps/web/public/assets`, and an `.env` with new secrets, its address in `ALLOWED_ORIGINS` and these two lines:

```sh
SERVER_IMAGE=NAME/taan:server
WEB_IMAGE=NAME/taan:web
```

There, to start it and for every update. Both images belong together, and running matches end:

```sh
docker compose pull && docker compose up -d --no-build
```

It listens on 127.0.0.1:8088 only. Signing in needs https, so put a proxy with a certificate in front.

## Develop

Copy `apps/server/.env.example` to `apps/server/.env`, with the password from `.env` in `DATABASE_URL`. Then run each of these in its own terminal and open http://localhost:3000:

```sh
docker compose up -d postgres
npm run dev:server
npm run dev:web
```

The client is in `apps/web`, the server in `apps/server`, the rules both share in `packages/game`, and what converts the art in `tools/asset-converter`. `npm run lint`, `npm test` and `npm run build` must all pass.

## Licence

Copyright (c) 2026 Hoàng Kim Cương. The source is public, but it is not for making money:

- Everything except `tools/asset-converter` is under the [PolyForm Noncommercial License 1.0.0](LICENSE). Use, change and share it for any noncommercial purpose. Commercial use needs the author's written permission.
- `tools/asset-converter` is under [GPL-3.0](tools/asset-converter/LICENSE), because its archive reader is ported from [JMDReader](https://github.com/xpoi5010/JMDReader).

The original art, music and name belong to their owners and are not covered by either licence.
