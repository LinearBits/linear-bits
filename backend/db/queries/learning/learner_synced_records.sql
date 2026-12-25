-- name: ListLearnerSyncedRecords :many
SELECT record_key, body, client_updated_at
FROM learn.learner_synced_records
WHERE profile_id = $1 AND collection = $2
ORDER BY record_key
LIMIT $3;

-- name: LockLearnerSyncedRecords :exec
SELECT pg_advisory_xact_lock(hashtextextended('learner_synced_records:' || sqlc.arg(profile_id)::uuid::text, 0));

-- name: LearnerSyncedRecordUsage :one
SELECT count(*)::int AS records,
       coalesce(sum(octet_length(body::text)), 0)::bigint AS bytes
FROM learn.learner_synced_records
WHERE profile_id = $1 AND collection = $2;
