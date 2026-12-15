## Summary

<!-- Link the issue, explain what changes and flag any risks or rollback steps. -->

## Test plan

- [ ] Focused unit/component tests for the changed surfaces
- [ ] `make check` before a production ship ([RELEASE_CHECKLIST.md](https://github.com/LinearBits/linear-bits-oss/blob/main/docs/RELEASE_CHECKLIST.md))

## Verification evidence

<!-- Optional. Record test results, screenshots, or verification notes here. -->

## Review checklist

- [ ] Drop-in extension directories were used where supported (no unnecessary edits to central index files or `problemVariants.json`; see [EXTENDING.md](https://github.com/LinearBits/linear-bits-oss/blob/main/docs/EXTENDING.md)).
- [ ] Contributor preflight checks pass locally (`npm run contributor:check`).
- [ ] Any migration change uses a timestamped filename (`npm run new-migration -- <name>`) under `backend/db/migrations/` (`make db-check`).
- [ ] No production secret, token, database URL, personal credential, or unattributed third-party material is included here.
- [ ] I followed the [contribution guide](https://github.com/LinearBits/linear-bits-oss/blob/main/CONTRIBUTING.md).
- [ ] I addressed the [contributor agreement](https://github.com/LinearBits/linear-bits-oss/blob/main/CLA.md) where it applies.
