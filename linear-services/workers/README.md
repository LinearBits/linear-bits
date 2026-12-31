# Cloudflare Workers

Four small Workers that deliver LinearBits art files and redirect the `www` address.

[Workers](#workers) · [Test](#test) · [Deploy](#deploy) · [Add a Worker](#add-a-worker)

You do not need any of them for local development. The Learn site serves art at `/catalog` and fetches it from
the address in `CATALOG_UPSTREAM`.

## Workers

| Folder | Worker | Purpose |
| --- | --- | --- |
| [`assets-cdn/`](assets-cdn/README.md) | `linear-pad-assets-cdn` | Serves catalog assets to the Learn hub from R2 at `catalog-origin.linearbits.com`, with video ranges and image resizing |
| [`catalog-static/`](catalog-static) | `linearbits-catalog` | Mirrors published art at `catalog-static.linearbits.com` as static files |
| [`catalog-edge/`](catalog-edge) | `linearbits-catalog-edge` and `linearbits-catalog-edge-production` | Serve R2 with a Learn fallback at `catalog-edge.linearbits.com` and `catalog-edge-production.linearbits.com` respectively |
| [`platform-edge/`](platform-edge/README.md) | `linearbits-platform-edge` | Unified edge gateway routing `linearbits.com/*` and custom ERP domains across isolated Core, Learn, Jobs, and ERP services |
| [`www-linearbits-redirect/`](www-linearbits-redirect) | `www-linearbits-redirect` | Redirects `www.linearbits.com` to `linearbits.com` with status 308 |

The [catalog assets guide](assets-cdn/README.md) explains how to add, publish, and check art.

### `catalog-static`

`npm run assets:static:deploy` collects the published files in a temporary folder, checks each one, and
deploys them. The files are not in Git. [`public/_headers`](catalog-static/public/_headers) gives each file a one-year immutable cache,
which is safe because file names contain a content hash.

### `catalog-edge`

- It accepts `GET`, `HEAD`, and `OPTIONS` under `/catalog/`. Any other path returns 404.
- `?w=512` and `?w=768` return a smaller image for the portrait files that
  [`worker.js`](assets-cdn/worker.js) lists. It ignores other widths and other files.
- When R2 has no such file, it asks `HUB_ORIGIN`. Without `HUB_ORIGIN`, it returns 503.
- It forwards only cache and range headers, so no cookie or token reaches the fallback.

Set `HUB_ORIGIN` to the direct Railway HTTPS origin when you deploy. Its value is empty in [`wrangler.toml`](catalog-edge/wrangler.toml).

## Test

From the repository root:

```bash
npm run test:edge-workers
```

This runs each Worker's tests, checks that every folder has a `wrangler.toml` and a `worker.test.mjs`, and
fails if two Workers claim the same hostname. It needs no Cloudflare account.

## Deploy

Each catalog Worker handles only `/catalog/*` on its own proxied DNS record in the LinearBits zone.
Keep the apex DNS-only. Catalog deployments disable `workers.dev` and preview URLs.

Deploy `catalog-static` with `npm run assets:static:deploy`. For another Worker, sign in to Cloudflare and
confirm the account before you deploy:

```bash
cd linear-services/workers/catalog-edge
npx wrangler@4 whoami
npx wrangler@4 deploy --var HUB_ORIGIN:https://hub.example.com
```

Add `--env production` to deploy the production edge route.
The bucket name, Worker names, and routes in the `wrangler.toml` files belong to LinearBits. Change them for
your own account.

## Add a Worker

1. Create `linear-services/workers/<name>/` with a `wrangler.toml` and a `worker.test.mjs`.
2. Use the helpers in [`../lib/`](../lib) for proxying and configuration.
3. Claim each hostname in one Worker only.
4. Run `npm run test:edge-workers`.

## License

AGPL-3.0-or-later. See the [license map](../../LICENSE-MAP.md).
