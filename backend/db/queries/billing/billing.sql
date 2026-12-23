-- name: StripeWebhookEventExists :one
select exists (
  select 1 from billing.stripe_webhook_events
  where event_id = sqlc.arg(event_id)
    and (status is null or status = 'processed')
)::bool;

-- name: TryInsertStripeWebhookEvent :execrows
insert into billing.stripe_webhook_events (event_id, source, event_type, status, error, processed_at, claim_token)
values (sqlc.arg(event_id), 'pad', sqlc.arg(event_type), 'processing', null, now(), sqlc.arg(claim_token))
on conflict (event_id) do update
set event_type = excluded.event_type,
    status = 'processing',
    error = null,
    processed_at = now(),
    claim_token = excluded.claim_token
where billing.stripe_webhook_events.status = 'failed'
   or (
     billing.stripe_webhook_events.status = 'processing'
     and billing.stripe_webhook_events.processed_at < now() - interval '15 minutes'
   );

-- name: MarkStripeWebhookEventProcessed :execrows
update billing.stripe_webhook_events
set status = 'processed', processed = true, error = null, processed_at = now(), claim_token = null
where event_id = sqlc.arg(event_id)
  and status = 'processing'
  and claim_token = sqlc.arg(claim_token);

-- name: ReleaseStripeWebhookEventClaim :execrows
delete from billing.stripe_webhook_events
where event_id = sqlc.arg(event_id)
  and status = 'processing'
  and claim_token = sqlc.arg(claim_token);
