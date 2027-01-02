package learning

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/pgtext"
)

// AICoachThread is a persisted conversational AI Coach thread.
type AICoachThread struct {
	ID                  string                             `json:"id"`
	Title               string                             `json:"title"`
	ContextKind         string                             `json:"contextKind"`
	ContextItemID       *string                            `json:"contextItemId,omitempty"`
	ContextMeta         json.RawMessage                    `json:"contextMeta,omitempty"`
	PendingConfirmation *LearningAIPendingToolConfirmation `json:"pendingConfirmation,omitempty"`
	CreatedAt           time.Time                          `json:"createdAt"`
	UpdatedAt           time.Time                          `json:"updatedAt"`
}

// AICoachMessage is one persisted message in an AI Coach thread.
type AICoachMessage struct {
	ID         string                  `json:"id"`
	ThreadID   string                  `json:"threadId"`
	Seq        int                     `json:"seq"`
	Role       string                  `json:"role"` // "user" | "assistant" | "tool"
	Content    string                  `json:"content"`
	ToolCallID string                  `json:"toolCallId,omitempty"`
	ToolName   string                  `json:"toolName,omitempty"`
	ToolCalls  []resumeopenai.ToolCall `json:"toolCalls,omitempty"`
	ToolTrace  []LearningAIToolStep    `json:"toolTrace,omitempty"`
	Citations  []LearningAICitation    `json:"citations,omitempty"`
	Provider   string                  `json:"provider,omitempty"`
	Model      string                  `json:"model,omitempty"`
	IsError    bool                    `json:"isError,omitempty"`
	CreatedAt  time.Time               `json:"createdAt"`
}

// AICoachMessageInput carries one new message to append to a thread.
type AICoachMessageInput struct {
	Role       string
	Content    string
	ToolCallID string
	ToolName   string
	ToolCalls  []resumeopenai.ToolCall
	ToolTrace  []LearningAIToolStep
	Citations  []LearningAICitation
	Provider   string
	Model      string
	IsError    bool
}

// AICoachThreadStore persists AI Coach threads and multi-turn tool transcripts.
type AICoachThreadStore interface {
	ListAICoachThreads(ctx context.Context, profileID string, limit int) ([]AICoachThread, error)
	CreateAICoachThread(ctx context.Context, profileID, title, contextKind string, contextItemID *string, contextMeta json.RawMessage) (AICoachThread, error)
	GetAICoachThread(ctx context.Context, profileID, threadID string) (*AICoachThread, []AICoachMessage, error)
	UpdateAICoachThread(ctx context.Context, profileID, threadID string, title, contextKind *string, contextItemID *string, clearContextItem bool, contextMeta json.RawMessage) (*AICoachThread, error)
	DeleteAICoachThread(ctx context.Context, profileID, threadID string) (bool, error)
	AppendAICoachMessages(ctx context.Context, profileID, threadID string, msgs []AICoachMessageInput, pending *LearningAIPendingToolConfirmation, setPending bool, autoTitle string) ([]AICoachMessage, *AICoachThread, error)
	ClaimAICoachPendingConfirmation(ctx context.Context, profileID, threadID, toolCallID string) (thread *AICoachThread, pending *LearningAIPendingToolConfirmation, mismatch bool, err error)
}

func normalizeCoachThreadJSONObject(raw json.RawMessage) []byte {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || !json.Valid([]byte(trimmed)) || !strings.HasPrefix(trimmed, "{") {
		return []byte("{}")
	}
	safe, err := database.JSONBSafe(json.RawMessage(trimmed))
	if err != nil || len(safe) == 0 {
		return []byte("{}")
	}
	return []byte(safe)
}

func safeCoachJSONB(raw []byte) []byte {
	if len(raw) == 0 {
		return raw
	}
	if safe, err := database.JSONBSafe(json.RawMessage(raw)); err == nil {
		return []byte(safe)
	}
	return raw
}

func scanAICoachThread(row pgx.Row) (AICoachThread, error) {
	var (
		t           AICoachThread
		metaRaw     []byte
		pendingRaw  []byte
		contextItem *string
	)
	err := row.Scan(
		&t.ID, &t.Title, &t.ContextKind, &contextItem, &metaRaw, &pendingRaw,
		&t.CreatedAt, &t.UpdatedAt,
	)
	if err != nil {
		return AICoachThread{}, err
	}
	t.ContextItemID = contextItem
	if len(metaRaw) > 0 {
		t.ContextMeta = json.RawMessage(metaRaw)
	}
	if len(pendingRaw) > 0 && string(pendingRaw) != "null" {
		var p LearningAIPendingToolConfirmation
		if json.Unmarshal(pendingRaw, &p) == nil && p.Name != "" {
			t.PendingConfirmation = &p
		}
	}
	return t, nil
}

func (r *Repository) ListAICoachThreads(ctx context.Context, profileID string, limit int) ([]AICoachThread, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	lim := boundedRepositoryLimit(limit, 50)
	rows, err := r.db.Pool().Query(ctx, `
		select id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
		from learn.ai_coach_threads
		where profile_id = $1
		order by updated_at desc
		limit $2
	`, uid, lim)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AICoachThread{}
	for rows.Next() {
		t, err := scanAICoachThread(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (r *Repository) CreateAICoachThread(
	ctx context.Context,
	profileID, title, contextKind string,
	contextItemID *string,
	contextMeta json.RawMessage,
) (AICoachThread, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return AICoachThread{}, err
	}
	title = strings.TrimSpace(pgtext.Text(title))
	if title == "" {
		title = "New conversation"
	}
	title = clipUTF8(title, 160)
	contextKind = normalizeCoachContextKind(contextKind)
	var itemVal any
	if contextItemID != nil && strings.TrimSpace(pgtext.Text(*contextItemID)) != "" {
		clipped := clipUTF8(strings.TrimSpace(pgtext.Text(*contextItemID)), 200)
		itemVal = clipped
	}
	meta := normalizeCoachThreadJSONObject(contextMeta)
	row := r.db.Pool().QueryRow(ctx, `
		insert into learn.ai_coach_threads (profile_id, title, context_kind, context_item_id, context_meta)
		values ($1, $2, $3, $4, $5::jsonb)
		returning id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
	`, uid, title, contextKind, itemVal, meta)
	return scanAICoachThread(row)
}

func (r *Repository) GetAICoachThread(ctx context.Context, profileID, threadID string) (*AICoachThread, []AICoachMessage, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, nil, err
	}
	tid, err := database.ParseUUID(threadID)
	if err != nil {
		return nil, nil, nil
	}
	t, err := scanAICoachThread(r.db.Pool().QueryRow(ctx, `
		select id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
		from learn.ai_coach_threads
		where id = $1 and profile_id = $2
	`, tid, uid))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		select id::text, thread_id::text, seq, role, content, tool_call_id, tool_name,
		       tool_calls, tool_trace, citations, provider, model, is_error, created_at
		from learn.ai_coach_messages
		where thread_id = $1 and profile_id = $2
		order by seq asc
	`, tid, uid)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	msgs := []AICoachMessage{}
	for rows.Next() {
		var (
			m        AICoachMessage
			callID   *string
			toolName *string
			callsRaw []byte
			traceRaw []byte
			citesRaw []byte
			provider *string
			model    *string
		)
		if err := rows.Scan(
			&m.ID, &m.ThreadID, &m.Seq, &m.Role, &m.Content,
			&callID, &toolName, &callsRaw, &traceRaw, &citesRaw,
			&provider, &model, &m.IsError, &m.CreatedAt,
		); err != nil {
			return nil, nil, err
		}
		if callID != nil {
			m.ToolCallID = *callID
		}
		if toolName != nil {
			m.ToolName = *toolName
		}
		if provider != nil {
			m.Provider = *provider
		}
		if model != nil {
			m.Model = *model
		}
		if len(callsRaw) > 0 && string(callsRaw) != "null" {
			_ = json.Unmarshal(callsRaw, &m.ToolCalls)
		}
		if len(traceRaw) > 0 && string(traceRaw) != "null" {
			_ = json.Unmarshal(traceRaw, &m.ToolTrace)
		}
		if len(citesRaw) > 0 && string(citesRaw) != "null" {
			_ = json.Unmarshal(citesRaw, &m.Citations)
		}
		msgs = append(msgs, m)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, err
	}
	return &t, msgs, nil
}

func (r *Repository) UpdateAICoachThread(
	ctx context.Context,
	profileID, threadID string,
	title, contextKind *string,
	contextItemID *string,
	clearContextItem bool,
	contextMeta json.RawMessage,
) (*AICoachThread, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	tid, err := database.ParseUUID(threadID)
	if err != nil {
		return nil, nil
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	cur, err := scanAICoachThread(tx.QueryRow(ctx, `
		select id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
		from learn.ai_coach_threads
		where id = $1 and profile_id = $2
		for update
	`, tid, uid))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	nextTitle := cur.Title
	if title != nil && strings.TrimSpace(pgtext.Text(*title)) != "" {
		nextTitle = clipUTF8(strings.TrimSpace(pgtext.Text(*title)), 160)
	}
	nextKind := cur.ContextKind
	if contextKind != nil {
		nextKind = normalizeCoachContextKind(*contextKind)
	}
	nextItem := cur.ContextItemID
	if clearContextItem {
		nextItem = nil
	} else if contextItemID != nil {
		trimmed := strings.TrimSpace(pgtext.Text(*contextItemID))
		if trimmed == "" {
			nextItem = nil
		} else {
			clipped := clipUTF8(trimmed, 200)
			nextItem = &clipped
		}
	}
	nextMeta := normalizeCoachThreadJSONObject(cur.ContextMeta)
	if len(contextMeta) > 0 {
		nextMeta = normalizeCoachThreadJSONObject(contextMeta)
	}
	updated, err := scanAICoachThread(tx.QueryRow(ctx, `
		update learn.ai_coach_threads
		set title = $3, context_kind = $4, context_item_id = $5, context_meta = $6::jsonb, updated_at = now()
		where id = $1 and profile_id = $2
		returning id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
	`, tid, uid, nextTitle, nextKind, nextItem, nextMeta))
	if err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &updated, nil
}

func (r *Repository) DeleteAICoachThread(ctx context.Context, profileID, threadID string) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	tid, err := database.ParseUUID(threadID)
	if err != nil {
		return false, nil //nolint:nilerr // malformed thread UUID maps to not found
	}
	tag, err := r.db.Pool().Exec(ctx, `
		delete from learn.ai_coach_threads where id = $1 and profile_id = $2
	`, tid, uid)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

func (r *Repository) ClaimAICoachPendingConfirmation(
	ctx context.Context,
	profileID, threadID, toolCallID string,
) (*AICoachThread, *LearningAIPendingToolConfirmation, bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, nil, false, err
	}
	tid, err := database.ParseUUID(threadID)
	if err != nil {
		return nil, nil, false, nil
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	cur, err := scanAICoachThread(tx.QueryRow(ctx, `
		select id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
		from learn.ai_coach_threads
		where id = $1 and profile_id = $2
		for update
	`, tid, uid))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, false, nil
	}
	if err != nil {
		return nil, nil, false, err
	}
	pending := cur.PendingConfirmation
	if pending == nil {
		return &cur, nil, false, nil
	}
	if pending.ToolCallID != "" && strings.TrimSpace(toolCallID) != pending.ToolCallID {
		return &cur, nil, true, nil
	}
	updated, err := scanAICoachThread(tx.QueryRow(ctx, `
		update learn.ai_coach_threads
		set pending_confirmation = null, updated_at = now()
		where id = $1 and profile_id = $2
		returning id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
	`, tid, uid))
	if err != nil {
		return nil, nil, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, false, err
	}
	return &updated, pending, false, nil
}

func (r *Repository) AppendAICoachMessages(
	ctx context.Context,
	profileID, threadID string,
	msgs []AICoachMessageInput,
	pending *LearningAIPendingToolConfirmation,
	setPending bool,
	autoTitle string,
) ([]AICoachMessage, *AICoachThread, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, nil, err
	}
	tid, err := database.ParseUUID(threadID)
	if err != nil {
		return nil, nil, nil
	}
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return nil, nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	cur, err := scanAICoachThread(tx.QueryRow(ctx, `
		select id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
		from learn.ai_coach_threads
		where id = $1 and profile_id = $2
		for update
	`, tid, uid))
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}

	var maxSeq int
	if err := tx.QueryRow(ctx, `
		select coalesce(max(seq), 0) from learn.ai_coach_messages where thread_id = $1
	`, tid).Scan(&maxSeq); err != nil {
		return nil, nil, err
	}

	appended := make([]AICoachMessage, 0, len(msgs))
	for _, m := range msgs {
		maxSeq++
		content := clipUTF8(pgtext.Text(m.Content), 32000)
		var (
			callsJSON any
			traceJSON any
			citesJSON any
		)
		if len(m.ToolCalls) > 0 {
			raw, _ := json.Marshal(m.ToolCalls)
			callsJSON = safeCoachJSONB(raw)
		}
		if len(m.ToolTrace) > 0 {
			raw, _ := json.Marshal(m.ToolTrace)
			traceJSON = safeCoachJSONB(raw)
		}
		if len(m.Citations) > 0 {
			raw, _ := json.Marshal(m.Citations)
			citesJSON = safeCoachJSONB(raw)
		}
		var out AICoachMessage
		var callID, toolName, provider, model *string
		err := tx.QueryRow(ctx, `
			insert into learn.ai_coach_messages (
				thread_id, profile_id, seq, role, content,
				tool_call_id, tool_name, tool_calls, tool_trace, citations,
				provider, model, is_error
			) values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12, $13)
			returning id::text, thread_id::text, seq, role, content, tool_call_id, tool_name, provider, model, is_error, created_at
		`,
			tid, uid, maxSeq, m.Role, content,
			learningAINullableText(pgtext.Text(m.ToolCallID)), learningAINullableText(pgtext.Text(m.ToolName)),
			callsJSON, traceJSON, citesJSON,
			learningAINullableText(pgtext.Text(m.Provider)), learningAINullableText(pgtext.Text(m.Model)), m.IsError,
		).Scan(
			&out.ID, &out.ThreadID, &out.Seq, &out.Role, &out.Content,
			&callID, &toolName, &provider, &model, &out.IsError, &out.CreatedAt,
		)
		if err != nil {
			return nil, nil, err
		}
		if callID != nil {
			out.ToolCallID = *callID
		}
		if toolName != nil {
			out.ToolName = *toolName
		}
		if provider != nil {
			out.Provider = *provider
		}
		if model != nil {
			out.Model = *model
		}
		out.ToolCalls = m.ToolCalls
		out.ToolTrace = m.ToolTrace
		out.Citations = m.Citations
		appended = append(appended, out)
	}

	nextTitle := cur.Title
	if cur.Title == "New conversation" && strings.TrimSpace(pgtext.Text(autoTitle)) != "" {
		nextTitle = clipUTF8(strings.TrimSpace(pgtext.Text(autoTitle)), 160)
	}
	var pendingArg any
	if setPending {
		if pending != nil {
			raw, _ := json.Marshal(pending)
			pendingArg = safeCoachJSONB(raw)
		} else {
			pendingArg = nil
		}
	} else if cur.PendingConfirmation != nil {
		raw, _ := json.Marshal(cur.PendingConfirmation)
		pendingArg = safeCoachJSONB(raw)
	}
	updated, err := scanAICoachThread(tx.QueryRow(ctx, `
		update learn.ai_coach_threads
		set title = $3, pending_confirmation = $4::jsonb, updated_at = now()
		where id = $1 and profile_id = $2
		returning id::text, title, context_kind, context_item_id, context_meta, pending_confirmation, created_at, updated_at
	`, tid, uid, nextTitle, pendingArg))
	if err != nil {
		return nil, nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, nil, err
	}
	return appended, &updated, nil
}
