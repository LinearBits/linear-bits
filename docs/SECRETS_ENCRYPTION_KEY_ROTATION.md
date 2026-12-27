# Secrets encryption key rotation

Two keys protect stored credentials, and each is replaced on its own:

| Key | Protects | Steps |
| --- | --- | --- |
| `SECRETS_ENCRYPTION_KEY` | LinearBits: AI, storage and calendar connections, AI Apply passwords | [LinearBits key](#linearbits-key) |
| `APP_ENCRYPTION_KEY` | The ERP: webhook and workflow secrets, workspace sign-in secrets, two-step codes, till PINs | [ERP key](#erp-key) |

## LinearBits key

This runbook rotates the LinearBits key used by `identity.users.openai_api_key_enc`,
`identity.profile_ai_integrations.api_key_enc`,
`identity.profile_storage_integrations.credentials_enc`, Scheduling's calendar grants in
`collab.calendly_calendar_connections.credentials_enc`, external MCP server secrets in
`platform.mcp_external_servers.secret_enc`, and the AI Apply passwords in
`jobs.jobtrace_site_accounts.password_enc` (plus the retired shared default
in `jobs.jobtrace_ai_apply_settings.site_password_enc`, which nothing writes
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

## ERP key

`APP_ENCRYPTION_KEY` seals the values below. `erp-rekey-secrets` seals each of them again under the
new key and prints counts only, never a value or a record.

| Where | What |
| --- | --- |
| `tenants.oidc_client_secret_enc` | A workspace's own sign-in provider |
| `user_preferences.security_settings` | Two-step codes: `totp_secret` and `totp_secret_pending` |
| `company_mail_accounts.password_sealed` | The password of a company's own mail server |
| `company_text_accounts.auth_token_sealed` | A company's Twilio auth token for customer texts |
| `online_payment_accounts.secret_key_sealed`, `online_payment_accounts.webhook_secret_sealed` | A company's online payment provider and webhook secrets |
| `online_orders.link_token_sealed` | Sealed follow-link token for guest online order messages |
| `webhooks.secret`, `webhook_delivery_queue.secret` | Webhook signing secrets |
| `workflow_secrets.encrypted_value` | Workflow credentials |
| `workflow_executions.input_params` | What started a workflow run, kept so it can run again |
| `workflow_run_waits.sealed_outputs` | What the finished steps of a paused workflow run produced |
| `employees.pos_pin_fingerprint` | Finds the person for a till PIN typed on its own |

A PIN fingerprint is not a sealed value: the command tries the possible PINs with the old key and
stores the fingerprint of the one that fits. That takes about a second for a workspace whose PINs
have up to 6 digits, and a minute or two when one has 8. Nobody has to choose a new PIN, and PINs keep
working at the till during every step.

1. Take a backup and [verify that it restores](RUNBOOK-DB-RESTORE.md). Make the new key with
   `openssl rand -hex 32`, directly in the secret manager.
2. **Bridge.** Keep the old key in `APP_ENCRYPTION_KEY`, put the new one in
   `APP_ENCRYPTION_KEY_PREVIOUS`, and redeploy every instance. Each one can now open what either key
   sealed. With one instance, such as a shop computer, skip this step.
3. **Switch.** Put the new key in `APP_ENCRYPTION_KEY` and the old one in
   `APP_ENCRYPTION_KEY_PREVIOUS`, and redeploy every instance. New values are sealed with the new
   key; old ones still open.
4. **Look first.** Without `--apply` the command changes nothing and says what it would do:

   ```bash
   railway ssh --service linearbits-app --environment production -- /app/bin/erp-rekey-secrets
   ```

   ```text
   webhooks.secret checked=12 to-reseal=12 current=0 unreadable=0
   ```

   `unreadable` counts values that neither key opens. They were lost before this rotation, unless a
   key is missing from `APP_ENCRYPTION_KEY_PREVIOUS`. The command leaves them as they are and ends
   with an error so you notice.
5. **Seal again.** Run it with `--apply`. It commits in small batches, so the shops keep working. If
   it stops part of the way, run it again: it goes on with what is left.
6. Run it with `--apply` once more. Every line must say `resealed=0`. A higher number means an
   instance still ran with the old key; find it before you go on.
7. **Take the old key away.** Empty `APP_ENCRYPTION_KEY_PREVIOUS`, redeploy, then sign in at a till
   with a PIN and send a test webhook. Keep the old key with the backups made before this day: they
   cannot be read without it.

To go back before step 7, swap the two keys and redeploy. After step 7, put the old key back in
`APP_ENCRYPTION_KEY_PREVIOUS` first.

On a [shop computer](SHOP-INSTALL.md) the two settings are in `~/linearbits/.env`. Copy the line
`APP_ENCRYPTION_KEY=...` to `APP_ENCRYPTION_KEY_PREVIOUS=...`, write the new key in the first, and
run these in the shop folder:

```bash
scripts/self-host/self-host.sh backup
scripts/self-host/self-host.sh up
scripts/self-host/self-host.sh rekey            # counts only
scripts/self-host/self-host.sh rekey --apply    # twice, until every line says resealed=0
```

Then empty `APP_ENCRYPTION_KEY_PREVIOUS`, run `up` again, and make a new backup and a new copy of
`.env`.

The command needs a database role that sees every workspace. It uses `RLS_BYPASS_DATABASE_URL`, then
`OWNER_DATABASE_URL`, then `DATABASE_URL`, and stops when that role is held to one workspace. A
database lock keeps two runs apart.
