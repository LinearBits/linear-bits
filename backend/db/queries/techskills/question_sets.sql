-- name: CreateQuestionSet :one
INSERT INTO learn.tech_question_sets
    (owner_profile_id, title, mode, token_hash, questions, interviewer_name, candidate_email)
VALUES ($1, $2, $3, $4, $5, $6, $7)
RETURNING id, expires_at;

-- name: ListQuestionSets :many
SELECT id, title, mode, questions, expires_at, revoked_at, candidate_email, submitted_at
FROM learn.tech_question_sets
WHERE owner_profile_id = $1
ORDER BY created_at DESC, id;

-- name: RevokeQuestionSet :execrows
UPDATE learn.tech_question_sets
SET revoked_at = coalesce(revoked_at, now())
WHERE id = $1 AND owner_profile_id = $2;

-- name: OpenQuestionSet :one
SELECT id, title, mode, questions, expires_at, revoked_at, interviewer_name,
       candidate_email, candidate_profile_id, submitted_at
FROM learn.tech_question_sets WHERE token_hash = $1;

-- name: SubmitQuestionSet :one
UPDATE learn.tech_question_sets
SET candidate_profile_id = $2, answers = $3, submitted_at = clock_timestamp()
WHERE id = $1 AND mode = 'take-home'
  AND revoked_at IS NULL AND expires_at > clock_timestamp() AND submitted_at IS NULL
RETURNING submitted_at;

-- name: InsertQuestionAudio :exec
INSERT INTO learn.tech_question_audio (set_id, question_id, media_type, recording)
VALUES ($1, $2, $3, $4);

-- name: ReadQuestionSubmission :one
SELECT submitted_at, answers FROM learn.tech_question_sets
WHERE id = $1 AND owner_profile_id = $2 AND submitted_at IS NOT NULL;

-- name: ReadQuestionAudio :one
SELECT a.media_type, a.recording FROM learn.tech_question_audio a
JOIN learn.tech_question_sets s ON s.id = a.set_id
WHERE a.set_id = $1 AND s.owner_profile_id = $2 AND a.question_id = $3;
