# Secrets encryption key rotation

This runbook rotates the LinearBits key used by `profiles.openai_api_key_enc`,
`profile_ai_integrations.api_key_enc`,
`profile_storage_integrations.credentials_enc`, Scheduling's Google Calendar grant in
`calendly_calendar_connections.credentials_enc`, and the AI Apply passwords in
`linear_job.jobtrace_site_accounts.password_enc` (plus the retired shared default
in `linear_job.jobtrace_ai_apply_settings.site_password_enc`, which nothing writes
any more but older rows may hold). The operator command emits only
aggregate counts and never emits record identifiers, plaintext, or ciphertext.

1. Take and verify a database backup. Generate the replacement key directly in
   the deployment provider's secret manager.
2. Bridge the rolling fleet before changing the writer key: keep the old key in
   `SECRETS_ENCRYPTION_KEY`, add the new key to the comma-separated
   `SECRETS_ENCRYPTION_KEY_PREVIOUS` decryption ring, redeploy every LinearBits
   instance, and verify every instance is ready. Despite its compatibility
   name, the previous-key variable is the secondary decryption ring; no
   re-encryption runs in this phase.
3. Flip only after the bridge deployment is complete: put the new key in
   `SECRETS_ENCRYPTION_KEY`, keep the old key and any still-needed older keys in
   `SECRETS_ENCRYPTION_KEY_PREVIOUS`, redeploy the whole fleet, and verify
   readiness again. During this rollout, old and new instances can decrypt
   writes from either active key.
4. From a Railway-linked checkout, run the binary inside the active
   `linearbits-app` deployment, beside the running server:

   ```bash
   railway ssh --service linearbits-app --environment development -- /app/rekey-secrets --apply --batch-size 100
   railway ssh --service linearbits-app --environment production -- /app/rekey-secrets --apply --batch-size 100
   ```

   Run only the line for the environment you are rotating. If the checkout is not linked, add `--project <project-id>` before `--service`.
5. For an isolated Docker one-off using the exact released image, explicitly
   replace the image entrypoint and inherit the three values from the operator
   environment without placing their contents in command arguments:

   ```bash
   docker run --rm --entrypoint /app/rekey-secrets \
     -e DATABASE_URL -e SECRETS_ENCRYPTION_KEY -e SECRETS_ENCRYPTION_KEY_PREVIOUS \
     linearbits-app:<immutable-release-tag> --apply --batch-size 100
   ```

   Do not run `docker run <image> /app/rekey-secrets ...`. That form depends on the
   image's own entrypoint; `--entrypoint` always runs the binary itself. With no
   command, the image starts `node productionServer.mjs`, the web and API supervisor.
6. Run the same one-off command again. Every target must report
   `reencrypted=0`; a nonzero count means a writer still used a previous key or
   the first pass did not cover a stable deployment.
7. Exercise stored AI and storage integrations, and reveal an AI Apply site
   account password on `/jobs/apply/ai`. Keep the previous key in place
   for at least ten minutes after the full redeploy so any in-flight storage
   OAuth handshake created by an older instance can expire.
8. Remove keys from `SECRETS_ENCRYPTION_KEY_PREVIOUS` only after the zero-change
   pass and compatibility window, redeploy all instances, and repeat the
   integration smoke tests.

The command holds a database advisory lock so only one operator can run it. It
uses transactions of at most 1,000 rows, rolls back the current batch on any
decryption or update failure, and is safe to rerun after a partial failure.
Keep the previous key available until the zero-change pass and integration
smokes are complete; restore it before rollback if any verification fails.
