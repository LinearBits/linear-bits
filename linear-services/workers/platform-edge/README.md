# Platform Edge Gateway (`linearbits-platform-edge`)

Cloudflare Worker gateway for `linearbits.com/*` that presents a unified single-cookie origin across the isolated Core, Learn, Jobs, and ERP services and supports standalone ERP custom domains.

## Routing Overview

- **Blocked (`404`):** `/api/internal/*` is rejected at the edge.
- **Custom ERP hosts:** Requests whose hostname matches `ERP_CUSTOM_HOSTS` or `*.<ERP_WILDCARD_BASE>` route directly to `ERP_ORIGIN`.
- **Jobs (`JOBS_ORIGIN`):** `/jobs/*` (including scoped PWA SW/manifest/assets), `/api/jobs/*`, `/api/employer/*`, `/api/extension/*`, `/api/extension-storage/*`, `/api/resumes/*`, `/api/public/resumes/*`, `/api/public/offer-shares/*`, and `/api/mail/inbound/*`.
- **ERP (`ERP_ORIGIN`):** `/erp/*`, `/erp-apps/*`, `/accept-invite/*`, `/api/v1/*`, and `/api/platform/*`.
- **Learn (`LEARN_ORIGIN`):** `/learn/*`, `/courses/*`, `/workspace/*`, `/dojo/*`, `/experiments/*`, `/articles/*`, `/games/*`, `/r/*`, `/__runner/*`, `/api/health`, and Learn API prefixes (`/api/content/*`, `/api/learning/*`, `/api/progress/*`, `/api/ext/*`, etc.).
- **Core (`CORE_ORIGIN`):** Everything else (`/`, `/api/auth/*`, `/api/billing/*`, `/api/erp/*`, `/api/profiles/*`, `/api/notifications/*`, `/api/mcp/*`, `/api/oauth/*`, `/api/admin/*`, `/collab/*`, `/assets/*`, `/catalog/*`).

## Trust Headers

Incoming `X-LinearBits-*` and `X-Forwarded-Host` headers are stripped. The Worker injects `X-Request-ID`, `X-Forwarded-Host`, `X-Forwarded-Proto: https`, `CF-Connecting-IP`, `X-LinearBits-Client-IP`, `X-LinearBits-Country`, and `X-LinearBits-Edge-Secret` (`EDGE_PROXY_SECRET`).

## Test

```bash
npm run test:edge-workers
```
