package resumeread

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/shared/llm"
)

const (
	// readingVersion retires cached readings when the prompt or the resolving
	// of a reply changes.
	readingVersion = "2"
	maxReplyTokens = 8192
	cacheLifetime  = 30 * time.Minute
	cacheEntries   = 128
)

// ErrUnreadable means the provider answered, but not with a résumé's sections.
var ErrUnreadable = errors.New("resumeread: no usable résumé sections in the reply")

// Model is the LLM a reading runs on; *llm.Client is one.
type Model interface {
	Enabled() bool
	Provider() string
	Model() string
	StructuredJSON() bool
	CompleteLongJSON(ctx context.Context, system, user, name string, schema map[string]any, maxTokens int) (llm.JSONResult, error)
}

// Request is one résumé to read.
type Request struct {
	// Owner scopes the cache: one account's reading is never served to another.
	Owner string
	Text  string
	// ExplainKnown puts widely known software in the glossary as well. Set it
	// while no encyclopedia explains that software; it costs more output.
	ExplainKnown bool
	// Fresh asks the model again even when a reading of this text is cached.
	Fresh bool
}

// Reading is a read résumé and what it cost.
type Reading struct {
	Resume Resume
	// Unplaced holds lines of the file that ended up in no field.
	Unplaced []string
	// Truncated reports that the text was longer than one reading may send.
	Truncated        bool
	Cached           bool
	PromptTokens     int
	CompletionTokens int
}

// JSON is the résumé as the record the résumé store keeps.
func (r Reading) JSON() (json.RawMessage, error) { return json.Marshal(r.Resume) }

// Reader reads résumés and remembers recent readings, so a preview followed by
// a save, or the same file uploaded twice, is paid for once. The zero value is
// ready to use; share one per process.
type Reader struct {
	mu      sync.Mutex
	entries map[string]cached
	now     func() time.Time
}

type cached struct {
	reading Reading
	expires time.Time
}

// Read returns the structured résumé in text. The token counts are set even
// when the error is not nil, because the provider still billed the call.
func (r *Reader) Read(ctx context.Context, model Model, req Request) (Reading, error) {
	if model == nil || !model.Enabled() {
		return Reading{}, llm.NotConfigured()
	}
	src := newSource(req.Text)
	if len(src.lines) == 0 {
		return Reading{}, ErrUnreadable
	}
	key := cacheKey(req, model, src)
	if !req.Fresh {
		if hit, ok := r.lookup(key); ok {
			return hit, nil
		}
	}
	result, err := model.CompleteLongJSON(
		ctx, systemPrompt, userPrompt(src, model.StructuredJSON(), req.ExplainKnown), "resume", schema, maxReplyTokens,
	)
	reading := Reading{
		Truncated: src.truncated, PromptTokens: result.PromptTokens, CompletionTokens: result.CompletionTokens,
	}
	if err != nil {
		return reading, err
	}
	var answer reply
	if err := json.Unmarshal(result.Raw, &answer); err != nil {
		return reading, fmt.Errorf("decode résumé reply: %w", err)
	}
	reading.Resume, reading.Unplaced = resolve(answer, src)
	if !reading.Resume.Usable() {
		return reading, ErrUnreadable
	}
	r.store(key, reading)
	return reading, nil
}

func cacheKey(req Request, model Model, src source) string {
	parts, _ := json.Marshal([]string{
		readingVersion, strings.TrimSpace(req.Owner), model.Provider(), model.Model(),
		strconv.FormatBool(req.ExplainKnown), src.numbered(),
	})
	sum := sha256.Sum256(parts)
	return hex.EncodeToString(sum[:])
}

func (r *Reader) clock() time.Time {
	if r.now != nil {
		return r.now()
	}
	return time.Now()
}

func (r *Reader) lookup(key string) (Reading, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	entry, ok := r.entries[key]
	if !ok || r.clock().After(entry.expires) {
		return Reading{}, false
	}
	hit := entry.reading
	hit.Cached, hit.PromptTokens, hit.CompletionTokens = true, 0, 0
	return hit, true
}

func (r *Reader) store(key string, reading Reading) {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := r.clock()
	if r.entries == nil {
		r.entries = map[string]cached{}
	}
	oldest, oldestAt := "", time.Time{}
	for k, entry := range r.entries {
		if now.After(entry.expires) {
			delete(r.entries, k)
		} else if oldest == "" || entry.expires.Before(oldestAt) {
			oldest, oldestAt = k, entry.expires
		}
	}
	if len(r.entries) >= cacheEntries {
		delete(r.entries, oldest)
	}
	r.entries[key] = cached{reading: reading, expires: now.Add(cacheLifetime)}
}
