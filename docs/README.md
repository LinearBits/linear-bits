# Documentation

These guides explain how LinearBits is built, changed, deployed and operated. Each engineering
concern has one canonical document, so a fact lives in one place and other pages link to it. For a
first look at the project, start with the [README](../README.md).

## Reading paths

| Goal                                      | Read in this order                                                                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Make a first code change                  | [Development](DEVELOPMENT.md) → [Module map](MODULES.md) → [Testing](TESTING.md) → [Contributing](../CONTRIBUTING.md)                         |
| Understand the system                     | [Architecture](ARCHITECTURE.md) → [Module map](MODULES.md) → [Database](DATABASE.md) → [API guide](../backend/README.md)                      |
| Build an extension, panel, page or course | [Extending](EXTENDING.md) → [SDK reference](../packages/sdk/README.md) → [Feature flags](FEATURE-FLAGS.md)                                    |
| Host your own copy                        | [Deployment](DEPLOYMENT.md#self-hosted-production) → [Database](DATABASE.md) → [Code runner](code-run.md) → [Admin console](ADMIN-CONSOLE.md) |
| Run a till in one shop                    | [Install the till in one shop](SHOP-INSTALL.md)                                                                                               |
| Ship a release                            | [Release checklist](RELEASE_CHECKLIST.md) → [Deployment](DEPLOYMENT.md) → [Database restore](RUNBOOK-DB-RESTORE.md)                           |

## Canonical documents

| Concern                                     | Document                                     | What it covers                                                      |
| ------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------- |
| System ownership and boundaries             | [ARCHITECTURE.md](ARCHITECTURE.md)           | Repositories, layers, table ownership, MCP and Jobs                 |
| Application modules and source entry points | [MODULES.md](MODULES.md)                     | Where each product area lives in the code                           |
| Local setup and development                 | [DEVELOPMENT.md](DEVELOPMENT.md)             | Run modes, ports, prerequisites, environment files, troubleshooting |
| Contributor extension guide                 | [EXTENDING.md](EXTENDING.md)                 | Modules, pages, panels, API modules, migrations and packs           |
| Test selection and evidence                 | [TESTING.md](TESTING.md)                     | Which check proves which change, from one file to a release         |
| Production artifacts                        | [BUILD.md](BUILD.md)                         | Web and API builds, generated inputs, build profiles, extensions    |
| Migrations, seeds, and data safety          | [DATABASE.md](DATABASE.md)                   | Schemas, tenancy, roles, migrations, seeds and cutover              |
| Self-hosted production and Railway          | [DEPLOYMENT.md](DEPLOYMENT.md)               | Self-hosting, required settings, the reference deployment           |
| Customer-ready release proof                | [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) | Source releases and hosted releases                                 |

## Operational addenda

These documents cover a bounded subsystem and do not duplicate the canonical lifecycle:

| Document                                                              | Use it to                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [Admin console](ADMIN-CONSOLE.md)                                     | Grant access and find the module that controls a setting                 |
| [Feature flags](FEATURE-FLAGS.md)                                     | Add a release flag or turn a product area off                            |
| [Billing engine](BILLING-ENGINE.md)                                   | Change plans, prices, entitlements and promotions                        |
| [Code runner](code-run.md)                                            | Configure the sandbox and understand how runs and submissions are judged |
| [Content QA](RUNBOOK-CONTENT-QA.md)                                   | Read the prerequisite and misconception panels                           |
| [Database restore](RUNBOOK-DB-RESTORE.md)                             | Recover the production database and run the restore drill                |
| [ERP incidents](RUNBOOK-ERP-INCIDENTS.md)                             | Act on an ERP alert: failed events, journals, jobs and audit entries     |
| [Secrets encryption key rotation](SECRETS_ENCRYPTION_KEY_ROTATION.md) | Replace the key that protects stored credentials                         |
| [Install the till in one shop](SHOP-INSTALL.md)                       | Set up the ERP till on one computer                                      |
| [PostHog operations](POSTHOG-OPERATIONS.md)                           | Configure analytics, experiments and saved views                         |
| [Brand assets](brand/README.md)                                       | Use the logo files                                                       |
| [Credential contracts](../packages/credentials-contracts/README.md)   | Work on the optional on-chain credential contract                        |

Maintainer launch and growth playbooks (`MONETIZATION_PLAYBOOK.md`, `ONBOARDING.md`, `ACQUISITION.md`, and `LAUNCH_STATE.md`), Railway IaC, and deploy tooling live in the sibling private ops repository (`../linear-private`).

Product content, memory-scene specifications, educational material, and service-local READMEs remain next to the assets or code they govern. They are reference contracts, not build or release runbooks.
See the [solution method guide](../web/docs/problem-catalog/METHOD_GUIDES.md) for per-solution explanations and complexity.

## Feature READMEs

Feature behavior is documented beside the code it describes, and that README is authoritative for its folder.

- Learn: [Articles Studio](../web/src/surfaces/learning/article-studio/README.md),
  [3D Rooms Studio and Animation Hub](../web/src/surfaces/learning/rooms-studio/README.md),
  [Course Map](../web/src/surfaces/learning/learn/map/README.md), [Practice hub and plans](../web/src/surfaces/learning/learn/plans/README.md),
  [Scratch](../web/src/surfaces/learning/learn/scratch/README.md), [AI Coach](../web/src/surfaces/learning/learn/ai/README.md),
  [learning analytics](../web/src/surfaces/learning/learn/analytics/README.md),
  [Memory Alphabet](../web/src/surfaces/learning/learn/memory-alphabet/README.md),
  [problem plugins](../web/src/plugins/README.md),
  [company interview evidence](../web/scripts/data/company-interviews/README.md), and
  [the recording overlay](../packages/recording-tools/README.md#in-learn).
- Templates in every app: [the template language, variables and shared parts](../packages/shared/src/templates/README.md).
- Design and state: [design system](../packages/design/README.md) and
  [client stores](../web/src/store/README.md).
- Learn structure: [how the Learn folders are organized](../web/src/surfaces/learning/learn/README.md).
- Web shell: [chrome, scrolling and the extension host](../web/src/shell/README.md),
  [navigation and URL-backed overlays](../web/src/lib/navigation/README.md), and
  [product surfaces](../web/src/surfaces/README.md).
- Collaboration and career: [interview rooms, study boards and the Ideas
  board](../web/src/surfaces/career/interview/README.md),
  [workspace canvas](../web/src/surfaces/collaboration/canvas/README.md),
  [collaboration documents](../backend/internal/domains/collab/README.md), and
  [session lifecycle and scheduling](../backend/internal/domains/career/README.md).
- API domains: [learning and the learner clients](../backend/internal/domains/learning/README.md),
  [identity and account lifecycle](../backend/internal/domains/identity/README.md),
  [people](../backend/internal/domains/identity/people/README.md),
  [enterprise continuity](../backend/internal/domains/enterprise/README.md),
  [ERP bridge](../backend/internal/domains/enterprise/erpbridge/README.md),
  [transactional mail](../backend/shared/mail/README.md), and
  [route declarations](../backend/shared/httproute/README.md).
- Services and tools: [Python workspace](../ml/README.md),
  [Piston sandbox](../linear-services/piston/README.md),
  [assets Worker](../linear-services/workers/assets-cdn/README.md) and
  [repository scripts](../scripts/README.md).
- Subsystems: each admin console module's README is listed in
  [the admin console](ADMIN-CONSOLE.md#module-documentation), and each feature's flag policy in
  [feature flags](FEATURE-FLAGS.md#feature-policies).

## Documentation website

From the repository root, use [uv](https://docs.astral.sh/uv/) to preview the searchable site:

```bash
uv run --project docs-site --locked mkdocs serve -f docs-site/mkdocs.yml -a 127.0.0.1:8124
```

For a local copy you can open without a server, build the site and open `.local/docs-site/site/index.html`:

```bash
LINEAR_DOCS_OFFLINE=true uv run --project docs-site --locked mkdocs build -f docs-site/mkdocs.yml
```

The site reads the same Markdown files as this index. Add a page to the [navigation](../docs-site/mkdocs.yml) when extending the site. Keep operational documents in the maintainer preview and review additions to `public_pages` before publication.

Build the public artifact locally into a separate output directory:

```bash
LINEAR_DOCS_AUDIENCE=public uv run --project docs-site --locked mkdocs build \
  -f docs-site/mkdocs.yml --site-dir "$PWD/.local/docs-site/linear-bits"
```

The [manual GitHub Pages workflow](../.github/workflows/documentation-pages.yml) builds the contributor pages for public hosting. Once the public artifact is approved, choose **GitHub Actions** as the Pages source in repository settings and run **Documentation Pages** from the default branch. The workflow reports the published documentation URL.

## Documentation rules

- Update the owning canonical document instead of creating a second guide.
- Keep commands executable from the repository root unless a different directory is shown.
- Link to scripts and configuration rather than copying long variable lists that drift.
- Put work status, backlogs, refactor plans, and sign-off history in the issue tracker or version control.
- Run `make docs-check` after changing Markdown or moving files.
