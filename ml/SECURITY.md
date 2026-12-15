# Security policy

## Reporting a vulnerability

Use GitHub's private vulnerability-reporting flow under **Security → Report a
vulnerability**. Include the affected service and version, impact, reproduction
steps, and any suggested mitigation.

Do not disclose exploit details, credentials, personal data, or tenant data in a
public issue. If private reporting is unavailable, open a public issue containing
no sensitive details and ask the maintainers to establish a private channel.

## Scope

High-priority reports include authentication or tenant-isolation bypasses,
exposure of ERP or resume data, unsafe model-artifact loading, remote code
execution, dependency compromise, and unauthorized training or configuration
changes.

The latest revision on `main` receives security fixes. Older commits and
privately modified deployments are not supported release lines.

## Deployment baseline

- Replace every placeholder in `.env.example`; never commit `.env` or credentials.
- Keep databases, notebooks, model stores, and orchestration consoles on private
  networks. The Compose ports are loopback-only for local development.
- Put remotely accessible APIs behind authenticated TLS ingress and grant the
  minimum database and object-store permissions they need.
- Set `LINEAR_ML_ENVIRONMENT=production` remotely. Pad and ERP then refuse to
  start without their prediction/training API keys, and resume refuses to start
  without its LLM-configuration administration key.
- Send ERP tenant scope through the trusted `X-Tenant-Id` header in production;
  request-body tenant fallback is intentionally development-only.
- Treat model artifacts as executable inputs: accept them only from trusted,
  reproducible training pipelines and verify their provenance before deployment.
- Do not log resume contents, ERP records, API keys, tokens, or model-provider
  credentials.
- Resume LLM provider credentials are stored as plaintext JSON under
  `RESUME_PARSER_LLM_CONFIG_PATH` with mode `0600`. This is intentional for
  local admin UX but is **not** encryption at rest — treat the host filesystem
  as the trust boundary. Persisting `apiKey` values requires an explicit
  `RESUME_PARSER_ALLOW_PLAINTEXT_LLM_KEYS=1` (or unset key clears are still
  allowed). Prefer an external secret store for shared/production hosts.

If a secret or sensitive artifact is exposed, revoke or rotate it immediately;
removing it from Git history alone is not sufficient.
