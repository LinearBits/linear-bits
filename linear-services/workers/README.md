# Cloudflare Workers

Four small Workers that deliver LinearBits art files and redirect the `www` address.

[Workers](#workers) · [Test](#test) · [Deploy](#deploy) · [Add a Worker](#add-a-worker)

You do not need any of them for local development. The Learn site serves art at `/catalog` and fetches it from
the address in `CATALOG_UPSTREAM`.

## Workers

| Folder | Worker | Purpose |
| --- | --- | --- |
| [`assets-cdn/`](assets-cdn/README.md) | `linear-pad-assets-cdn` | Serves art from the R2 bucket, with video ranges and image resizing |
| [`catalog-static/`](catalog-static) | `linearbits-catalog` | Serves the published art as static files, with no Worker code |
| [`catalog-edge/`](catalog-edge) | `linearbits-catalog-edge` | Serves `/catalog` from R2, and falls back to the Learn site |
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

Set `HUB_ORIGIN` when you deploy. Its value is empty in [`wrangler.toml`](catalog-edge/wrangler.toml).

## Test

From the repository root:

```bash
npm run test:edge-workers
```

This runs each Worker's tests, checks that every folder has a `wrangler.toml` and a `worker.test.mjs`, and
fails if two Workers claim the same hostname. It needs no Cloudflare account.

## Deploy

Deploy `catalog-static` with `npm run assets:static:deploy`. For another Worker, sign in to Cloudflare and
confirm the account before you deploy:

```bash
cd linear-services/workers/catalog-edge
npx wrangler@4 whoami
npx wrangler@4 deploy --var HUB_ORIGIN:https://hub.example.com
```

The bucket name, Worker names, and routes in the `wrangler.toml` files belong to LinearBits. Change them for
your own account.

## Add a Worker

1. Create `linear-services/workers/<name>/` with a `wrangler.toml` and a `worker.test.mjs`.
2. Use the helpers in [`../lib/`](../lib) for proxying and configuration.
3. Claim each hostname in one Worker only.
4. Run `npm run test:edge-workers`.

## License

AGPL-3.0-or-later. See the [license map](../../LICENSE-MAP.md).
