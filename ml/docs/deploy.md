# Python gateway deployment

From the root of `linear-bits-oss`, test and build the gateway image.

```bash
make -C ml test
docker build -f ml/Dockerfile -t linearbits-ml ml
```

The image installs the locked Python packages into a non-editable virtual
environment and serves Pad at `/pad` and the résumé API at `/resume/api` on port 8088.

## Production configuration

- Keep `LINEAR_ML_GATEWAY_SERVICES=pad,resume`.
- Set `LINEAR_ML_ENVIRONMENT=production` and `RESUME_PARSER_ENVIRONMENT=production`.
- Preserve `LINEAR_ML_API_KEY`, `RESUME_PARSER_API_KEY`,
  `RESUME_PARSER_ADMIN_API_KEY`, and `RESUME_PARSER_ALLOWED_ORIGINS`.
- Configure provider credentials through the résumé API's authenticated LLM
  configuration when external parsing is needed.

Configure the application to reach the gateway over its private network.
The gateway's `/readyz` aggregates the enabled services. Verify it and the
changed Pad and résumé endpoints after a release.
