# Content provenance & third-party notices

Linear Pad is an independent study tool. It is **not affiliated with, endorsed by, or sponsored by** any coding-interview platform.

Copyright (C) 2026 Ahmed Abdelmaaboud. Linear Bits LLC operates Linear Pad.
The [Canvas license](LICENSE-CANVAS.md) covers the designated Canvas paths.
The [designated application](LICENSE-MAP.md#application-code) uses [BUSL-1.1](LICENSE). Separate packages and prior grants retain their own terms. Authored lesson content and artwork
use the non-commercial licenses in [LICENSE-MAP.md](LICENSE-MAP.md).
Third-party code, icons, fonts, and other works retain their own license terms
and notices. A source release does not grant permission to use the LinearBits
name or marks to imply an official affiliation; see [TRADEMARKS.md](TRADEMARKS.md).

The [SDK](packages/sdk/LICENSE) (`@linearbits/sdk`) and
[Animation Runtime](packages/anim-runtime/LICENSE) (`@linear-anim/runtime`) are
licensed under the MIT License so community and third-party authors can publish
extension and curriculum packs under permissive or custom terms without
copyleft friction. The [credential reference contract](https://github.com/LinearBits/linear-bits/tree/main/packages/credentials-contracts) (`@linearbits/credentials-contracts`)
also carries its own MIT license.

---

## Problem content

The core learning library uses algorithm and data-structure names to identify study concepts. Its explanations, solutions, quizzes, simulations, visualizations, and learning scenes are authored for Linear Pad.

The concise names of established algorithms and problem patterns are descriptive terms, not product branding. They remain useful for search and teaching while the surrounding lesson, examples, and implementation stay independent.

The optional practice-pattern extension targets LeetCode. Learn can use source-attributed company interview metadata and employer logos. Product names, logos, and marks belong to their respective owners.

- The [company interview source manifest](web/scripts/data/company-interviews/sources.json) records the sources for the historical associations. The checked-in [MIT notice](web/scripts/data/company-interviews/upstream.LICENSE) comes from the snapshot distributor. The source export omits the inherited dataset and its generated evidence pending confirmation of redistribution rights for the [earlier dataset](https://github.com/krishnadey30/LeetCode-Questions-CompanyWise). The authored company practice plans are included.
- The [company logo inventory](web/src/components/shared/company-logos/README.md) records source repositories and links to notices. The [logo source manifest](web/src/components/shared/company-logos/sources.json) records provenance per asset.
- The [voice service record](ml/services/voice/THIRD_PARTY_MODELS.md) identifies the retired OpenVoice implementation. The wheel keeps that record with its [historical notices](ml/services/voice/licenses/).
- The ERP demo product photos in [`web/public/product-images/noor/v1/`](web/public/product-images/noor/v1/) come from Wikimedia Commons under CC BY, CC BY-SA, CC0 and public-domain terms. [`credits.json`](web/public/product-images/noor/v1/credits.json) records the author, source and license of each photo; keep those credits with any copy.
- The employer logo tiles in [`web/public/logos/`](web/public/logos/) are trademarks of their owners, shown only to identify the employer.

## Open-source dependencies

Linear Pad is built on open-source software. Key runtime dependencies:

| Library | License | Use |
|---------|---------|-----|
| [React](https://react.dev/) | MIT | UI framework |
| [Vite](https://vitejs.dev/) | MIT | Build tool |
| [Tailwind CSS](https://tailwindcss.com/) | MIT | Utility styling |
| [Radix UI](https://www.radix-ui.com/) | MIT | Accessible primitives |
| [CodeMirror 6](https://codemirror.net/) | MIT | Code Studio editor |
| [@xyflow/react](https://reactflow.dev/) | MIT | Canvas graph layout |
| [@dagrejs/dagre](https://github.com/dagrejs/dagre) | MIT | Auto-layout |
| [Lucide](https://lucide.dev/) | ISC | Icons |
| [elkjs](https://github.com/kieler/elkjs/tree/4ef2a1def157aab8a5ba6ae0807f888c982f8f7d) | EPL-2.0 option | Graph layout |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Apache-2.0 option | HTML sanitization |
| [JSZip](https://github.com/Stuk/jszip) | MIT option | ZIP archives |
| [Apache ECharts](https://echarts.apache.org/) (with `zrender`) | Apache-2.0 / BSD-3-Clause (waived) | Interactive ERP & platform analytics charts |
| [uPlot](https://github.com/leeoniya/uPlot) | MIT | High-density time-series canvas charts |
| [ExcelJS](https://github.com/exceljs/exceljs) | MIT (transitive ISC/BSD-3-Clause/BlueOak-1.0.0 waived) | Guarded OOXML `.xlsx` import and workbook export |
| [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm) (`@duckdb/duckdb-wasm` 1.32.0) | MIT | Client-side SQL sandbox Web Worker engine |
| [IBM `accessibility-checker`](https://github.com/IBMa/equal-access) | Apache-2.0 (transitive waivers recorded for dev verification) | Playwright accessibility smoke auditing |
| [Typst](https://github.com/typst/typst) | Apache-2.0 | Server-side Unicode resume & ERP document PDF typography |

The [web distribution notices](web/public/THIRD-PARTY-NOTICES.txt) include those grants and the MIT terms for khroma and webgl-constants. Keep all applicable upstream notices.

The Software licenses link opens `/software-licenses.txt` in the app. Production builds also collect dependency notices at `/dependency-licenses.txt`. When a published package omits the license body, the build uses [version-specific supplements](web/scripts/licenses/) for the following packages.

| Package | Source for the MIT notice |
| --- | --- |
| Draft.js Plugins divider 4.1.3 and static toolbar 4.1.4 | [Draft.js Plugins](https://github.com/draft-js-plugins/draft-js-plugins/blob/bae2baec3282a7dc7038dd49cb56722c6214cbe5/LICENSE) |
| DuckDB-Wasm 1.32.0 | [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm/blob/main/LICENSE) |
| Hocuspocus common and provider 3.4.4 | [Hocuspocus](https://github.com/ueberdosis/hocuspocus/blob/cd788b6a315f608ef531524409abdce1e6790726/LICENSE.md) |
| React Three Fiber 9.8.2 | [Poimandres](https://github.com/pmndrs/react-three-fiber/blob/d74622ea8ed717f7212d7e19d65ff3e325508389/LICENSE) |
| UIW CodeMirror basic setup and React wrapper 4.25.14 | [React CodeMirror](https://github.com/uiwjs/react-codemirror/blob/571ab4c47d8d606116f149708caa2a01bd57992a/LICENSE) |
| Case conversion utilities | Matching notices in [to-camel-case 1.0.0](https://github.com/ianstormtaylor/to-camel-case/blob/5edce501434cb817fc49cb5c1085084e6e7088a8/Readme.md#license), [to-no-case 1.0.2](https://github.com/ianstormtaylor/to-no-case/blob/9d93bfe6c86b73bcd93d86c17d2ea28f164a967a/Readme.md#license) and [to-space-case 1.0.0](https://github.com/ianstormtaylor/to-space-case/blob/aa68213d1211745ce7c6c725ba072e6b13bef640/Readme.md#license) |
| to-style 1.3.3 | [Package author and MIT declaration](https://github.com/radubrehar/toStyle/blob/43e38cfbfb361091f916666954a501669997da15/package.json) with standard MIT terms. No separate copyright line was supplied. |
| @pdf-lib/fontkit 1.1.1 | The [fork](https://github.com/Hopding/fontkit#purpose-of-this-fork) declares MIT. Keep the [original project’s notice](https://github.com/foliojs/fontkit/blob/d65a577ea30bfce9ce84dc8045860b2abbc1968b/LICENSE) and [separate notices for embedded components](web/scripts/licenses/fontkit-components-1.1.1.txt), including Node, base64-arraybuffer, Lodash, HarfBuzz and the Apache-licensed Brotli decoder. |

See [`web/package.json`](web/package.json) for the complete dependency list and versions.

---

## Fonts

Web fonts are self-hosted from [`web/public/fonts/`](web/public/fonts/) (latin subset, downloaded from Google Fonts by `npm --prefix web run fetch-self-hosted-fonts`), so no page load contacts a font CDN. Each family's licence text is in [`web/public/fonts/licenses/`](web/public/fonts/licenses/), and [`manifest.json`](web/public/fonts/manifest.json) lists every file.

| Families | License |
|---------|---------|
| DM Sans, Fira Code, Fraunces, Geist Mono, IBM Plex Mono, Inter, JetBrains Mono, Montserrat, Open Sans, Outfit, Oxanium, Plus Jakarta Sans, Poppins, Quicksand, Roboto, Roboto Mono, Source Code Pro, Space Mono | [SIL Open Font License 1.1](https://openfontlicense.org/) |
| Ubuntu Mono | [Ubuntu Font Licence 1.0](https://ubuntu.com/legal/font-licence) |
| Archivo Black, Cairo, Inter, Oswald (ERP price-tag PDFs, [`web/public/erp-apps/price-tags/fonts/`](web/public/erp-apps/price-tags/fonts/)) | [SIL Open Font License 1.1](https://openfontlicense.org/) |
| Excalifont ([`web/public/assets/fonts/excalifont/`](web/public/assets/fonts/excalifont/)) | [SIL Open Font License 1.1](https://openfontlicense.org/) |

---

## Supabase Studio & UI patterns

Copyright Supabase. The upstream [supabase/supabase](https://github.com/supabase/supabase) monorepo (`apps/studio`, `apps/ui-library`, `packages/ui`, and `packages/ui-patterns`) is licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). The following adapted UI primitives in [`packages/design/src/ui/`](packages/design/src/ui/) (re-exported via `@linearbits/sdk/ui`) retain Apache License 2.0 attribution for upstream material, documented in each file header:

- `LiveButton`, `SkipToContent`, `NoPermission`, `NoSearchResults`, `AlertError`, `BannerStack`
- `AuditDiffViewer`, `ConfirmationModal`, `ExpandingTextArea`
- `ToggleGroup` / `useTabIndicator`, `ShortcutTooltip` / `ButtonTooltip`
- `SuccessCheck`, `CrossfadeIcon`, `CopyButton`
- `SidebarFrame`, `WorkspacePageHeader`, `SortDropdown`, `FilterPopover`, `ResourceList`
- `TextLink`, `ProfileImage`, `DisableInteraction`, `FloatingPlate`, `RawJsonView`, `ExportMenu`, `LoadMoreSentinel`, `Accordion`, `ButtonGroup`
- `SparkBar`, `Table` / `TableHeadSort` / `TableRowEmpty`

---

## Contact

For questions about attribution or licensing, open an issue in the repository or email licensing@linearbits.com.
