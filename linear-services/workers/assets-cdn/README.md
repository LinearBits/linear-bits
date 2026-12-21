# Catalog assets (R2 + static origin)

The Learn hub serves public catalog objects at same-origin `/catalog/…`.
The hub proxies them to the catalog Worker origin set in `CATALOG_UPSTREAM`
(a `workers.dev` or custom domain other than the hub's own). The
`linearbits-catalog` static-assets Worker publishes only objects in the
committed manifest. Static asset requests do not invoke Worker
code, so they do not consume the free Worker request quota. The original
`linear-pad-assets-cdn` Worker remains bound to R2 bucket `linearbits-assets`
for catalog publishing and as an alternate origin. Do not attach
`assets.linearbits.com` as a Worker custom domain.

Apps resolve art via `@linearbits/shared/assets`
(`requireCatalogAssetUrl`, `problemHeroUrl`, `mindMapMemoryUrl`, …). Git keeps
the hashed map in `packages/shared/src/assets/catalog-manifest.json` plus
typed paths in `catalog-paths.generated.ts`.

The static origin serves original portrait WebPs for `?w=512` and `?w=768`.
The original R2 Worker can still resize those requests through its Images
binding. The Learn hub restores single byte-range responses for catalog videos
when the static origin returns a whole `200` response, preserving video seeking.

Whole objects have hashed names and immutable cache headers. The static origin
does not answer `Range` itself; the Learn hub handles video ranges. The R2 Worker
continues to answer video ranges directly when used as an alternate origin.

## Developer checklist

```text
1. Drop .webp under a scan root (see below)
2. Wire code with a helper (or requireCatalogAssetUrl('logical/path.webp'))
3. npm run assets:publish       # upload + merge manifest + regenerate types
4. Commit catalog-manifest.json + catalog-paths.generated.ts
5. npm run assets:static:deploy # verify R2 objects and publish manifest keys
6. Smoke the static origin and Learn /catalog, then npm run assets:evict
7. Later restores: npm run assets:pull -- logical/path.webp or --prefix path/
```

| Intent | Command |
|---|---|
| Author locally | `npm run assets:serve` (`:4390`) + `VITE_ASSETS_URL=http://localhost:4390` |
| Publish to R2 | `npm run assets:publish` |
| Publish static origin | `npm run assets:static:deploy` |
| Manifest / types only | `npm run assets:manifest` |
| Pull working copies | `npm run assets:pull -- memory-scenes/…` or `-- --prefix memory-scenes/…` |
| Evict locals | `npm run assets:evict` |

### Scan roots → logical prefixes

Paths that start with `../linear-memory-language` are in the sibling
[linear-memory-language](https://github.com/LinearBits/linear-memory-language) checkout. The list in code is
[`scripts/lib/catalog-local-files.mjs`](../../../scripts/lib/catalog-local-files.mjs).

| Disk tree | Logical prefix |
|---|---|
| `../linear-memory-language/catalog/generated/memory-scenes/` | `memory-scenes/` |
| `../linear-memory-language/assets/memory-scene-previews/` (`.png`) | `memory-room-previews/` |
| `../linear-memory-language/catalog/generated/image-variants/` | `image-variants/` |
| `../linear-memory-language/catalog/generated/pattern-verse/` | `pattern-verse/` |
| `../linear-memory-language/catalog/generated/learn-scenes/characters/` | `learn-scenes/characters/` |
| `web/public/assets/two-pointer-memory-class/` | `memory-room-classes/two-pointers/` |
| `web/public/assets/scene-book/` | `scene-book/` |
| `web/public/assets/mind-map-memory/` | `mind-map-memory/` |
| `web/src/assets/scenes/` | `learn-scenes/` |
| `web/src/assets/characters/` | `learn-scenes/characters/` |

Only the files selected for release are published from `memory-scene-previews/`, `two-pointer-memory-class/`, and
`scene-book/`.

Publish merges scanned files into the committed manifest. An empty disk scan
(post-eviction) **keeps** the map. Use `--replace-manifest` only for an
intentional full rewrite from disk.

## One-time setup

1. In the Cloudflare dashboard for your account, enable **R2** (Storage → R2).
   Use `npx wrangler@4 whoami` after login and export the intended
   `CLOUDFLARE_ACCOUNT_ID` before running the publisher or deployment scripts.
   Keep `ASSETS_R2_BUCKET` aligned with the Worker's R2 binding.
2. Then (Node ≥ 22 for wrangler@4):

```bash
cd linear-services/workers/assets-cdn
npx wrangler@4 login
npx wrangler@4 r2 bucket create linearbits-assets
npx wrangler@4 deploy
```

## Day-to-day apps

Learn defaults to same-origin `/catalog`. No local assets server is required
after publishing R2 and the static origin. Set
`VITE_ASSETS_URL=http://localhost:4390` only while authoring unpublished webps.

The hub proxies `/catalog` to the static origin. `assets.linearbits.com` is a
DNS-only Railway hostname on the same hub.

## Retrieve helpers (TypeScript)

```ts
import {
  listCatalogByPrefix,
  mindMapMemoryUrl,
  problemHeroUrl,
  requireCatalogAssetUrl,
} from '@linearbits/shared/assets';

problemHeroUrl('arrays', 'two-sum');
mindMapMemoryUrl('arrays', 'accumulate');
requireCatalogAssetUrl('learn-scenes/characters/professor-quest-guide.webp');
listCatalogByPrefix('memory-scenes/problems/arrays/');
```

These `Url` helpers throw when the manifest has no such file. `catalogAssetUrl` returns `null` instead.

## Verify

```bash
curl -sI "$CATALOG_UPSTREAM/catalog/memory-scenes/problems/arrays/two-sum.<sha12>.webp"

curl -sI "https://linearbits.com/catalog/memory-scenes/problems/arrays/two-sum.<sha12>.webp" \
  | head -n 15
```

```bash
curl -sS -D - -o /dev/null -H 'Range: bytes=0-1' \
  "https://linearbits.com/catalog/<path>.<sha12>.mp4" \
  | grep -Ei '^(HTTP/|content-range:|accept-ranges:)'
# HTTP/2 206 · content-range: bytes 0-1/<size> · accept-ranges: bytes
```
