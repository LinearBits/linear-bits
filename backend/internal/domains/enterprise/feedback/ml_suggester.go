package feedback

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"math"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/cache"
	"github.com/LinearBits/linear-bits/shared/padml"
)

const (
	// maxMLTriageIDs is feedback_triage's MAX_ITEMS and sentiment's MAX_TEXTS.
	maxMLTriageIDs = 200
	// mlTriageTextRunes matches the console's previous per-report payload.
	mlTriageTextRunes = 8000
	// mlDuplicateTextRunes keeps a 200-text neardup batch near 1.6 MB at worst;
	// a duplicate reads alike from its opening lines.
	mlDuplicateTextRunes = 2000
	// mlDuplicateCandidates plus the report itself is one neardup batch, well
	// inside its 500-text cap.
	mlDuplicateCandidates = 199
	mlMaxDuplicateMatches = 3
	mlMinTextRunes        = 3
	// mlBudget bounds one pad call. The routes sit under the 10 s API deadline,
	// and a suggestion that takes longer than this is not worth the wait.
	mlBudget       = 4 * time.Second
	mlTriageTTL    = 6 * time.Hour
	mlDuplicateTTL = 10 * time.Minute
	mlCacheEntries = 4000
	// mlTriageChunk reports fit one triage reply's output budget with room to
	// spare; mlTriageConcurrency of those calls run at once.
	mlTriageChunk       = 12
	mlTriageConcurrency = 4
	// mlQuietFor is how long one failed call keeps a module from being asked
	// again, so an untrained model or a stopped service costs one call per
	// window rather than one per page.
	mlQuietFor = 2 * time.Minute
)

// MLPredictor is the slice of *padml.Client the suggestions call.
type MLPredictor interface {
	Available() bool
	PredictRaw(ctx context.Context, module string, payload any) (json.RawMessage, error)
}

// MLText is the slice of a report the models read.
type MLText struct {
	ID          string
	Reference   string
	Subject     string
	Message     string
	Status      string
	DuplicateOf string
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

// mlTextStore is the optional read behind the suggestions. *Repository
// implements it; a Store double that does not answers {available:false}.
type mlTextStore interface {
	// MLTexts returns the listed reports that exist, in no particular order.
	MLTexts(ctx context.Context, ids []string) ([]MLText, error)
	// MLDuplicateCandidates returns the report (nil when it does not exist)
	// and up to limit unmerged reports filed before it, newest first.
	MLDuplicateCandidates(ctx context.Context, id string, limit int) (*MLText, []MLText, error)
}

// TriageAlternative is one of feedback_triage's top categories.
type TriageAlternative struct {
	Category string  `json:"category"`
	P        float64 `json:"p"`
}

// SentimentSuggestion is the sentiment model's read of one report.
type SentimentSuggestion struct {
	Label string  `json:"label"`
	Score float64 `json:"score"`
}

// TriageSuggestion is the models' read of one report. Category is empty when
// only the sentiment model answered.
type TriageSuggestion struct {
	Category   string               `json:"category,omitempty"`
	Confidence float64              `json:"confidence,omitempty"`
	Priority   string               `json:"priority,omitempty"`
	Top        []TriageAlternative  `json:"top,omitempty"`
	Keywords   []string             `json:"keywords,omitempty"`
	Sentiment  *SentimentSuggestion `json:"sentiment,omitempty"`
}

// DuplicateSuggestion is an earlier report the neardup model reads as the
// same request.
type DuplicateSuggestion struct {
	ID         string    `json:"id"`
	Reference  string    `json:"reference"`
	Subject    string    `json:"subject"`
	Status     string    `json:"status"`
	CreatedAt  time.Time `json:"createdAt"`
	Similarity float64   `json:"similarity"`
}

// --- suggester ---------------------------------------------------------------

type mlSuggester struct {
	pad        MLPredictor
	now        func() time.Time
	duplicates *cache.TTLCache[string, []DuplicateSuggestion]

	mu    sync.Mutex
	quiet map[string]mlQuiet
}

type mlQuiet struct {
	until  time.Time
	reason string
}

func newMLSuggester(pad MLPredictor, now func() time.Time) *mlSuggester {
	return &mlSuggester{
		pad:        pad,
		now:        now,
		duplicates: cache.NewTTLCacheWithOptions[string, []DuplicateSuggestion](cache.Option{MaxEntries: mlCacheEntries, Now: now}),
		quiet:      map[string]mlQuiet{},
	}
}

// mlDoc is one report's model text and its cache key: the id plus a digest of
// the text, so an edit to the report's triage fields (which moves updated_at)
// keeps its cached read, and a different text never reuses one.
type mlDoc struct {
	id   string
	key  string
	text string
}

func (m *mlSuggester) suggestDuplicates(ctx context.Context, self MLText, candidates []MLText) ([]DuplicateSuggestion, string) {
	const module = "neardup"
	now := m.now()
	key := self.ID + "@" + self.UpdatedAt.UTC().Format(time.RFC3339Nano)
	if hit, ok := m.duplicates.Get(key); ok {
		return hit, ""
	}
	text := mlModelText(self.Subject, self.Message, mlDuplicateTextRunes)
	if utf8.RuneCountInString(text) < mlMinTextRunes {
		return []DuplicateSuggestion{}, ""
	}
	texts := []string{text}
	kept := make([]MLText, 0, len(candidates))
	for _, c := range candidates {
		if strings.EqualFold(c.ID, self.ID) {
			continue
		}
		t := mlModelText(c.Subject, c.Message, mlDuplicateTextRunes)
		if utf8.RuneCountInString(t) < mlMinTextRunes {
			continue
		}
		texts = append(texts, t)
		kept = append(kept, c)
	}
	if len(kept) == 0 {
		return []DuplicateSuggestion{}, ""
	}
	if reason, quiet := m.quieted(module, now); quiet {
		return nil, reason
	}
	raw, err := m.predict(ctx, module, map[string]any{"texts": texts})
	if err != nil {
		return nil, m.fail(ctx, module, err)
	}
	var body struct {
		Pairs []struct {
			A          int     `json:"a"`
			B          int     `json:"b"`
			Similarity float64 `json:"similarity"`
		} `json:"pairs"`
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		return nil, m.fail(ctx, module, errMLShape)
	}
	matches := []DuplicateSuggestion{}
	for _, p := range body.Pairs {
		// a < b, so a pair with this report has it as `a`.
		if p.A != 0 || p.B < 1 || p.B > len(kept) {
			continue
		}
		if math.IsNaN(p.Similarity) || p.Similarity <= 0 || p.Similarity > 1 {
			continue
		}
		c := kept[p.B-1]
		matches = append(matches, DuplicateSuggestion{
			ID:         c.ID,
			Reference:  c.Reference,
			Subject:    clip(firstNonEmpty(c.Subject, c.Message), 140),
			Status:     c.Status,
			CreatedAt:  c.CreatedAt,
			Similarity: p.Similarity,
		})
	}
	sort.SliceStable(matches, func(i, j int) bool {
		if matches[i].Similarity != matches[j].Similarity {
			return matches[i].Similarity > matches[j].Similarity
		}
		return matches[i].CreatedAt.After(matches[j].CreatedAt)
	})
	if len(matches) > mlMaxDuplicateMatches {
		matches = matches[:mlMaxDuplicateMatches]
	}
	m.duplicates.Set(key, matches, mlDuplicateTTL)
	return matches, ""
}

func (m *mlSuggester) predict(ctx context.Context, module string, payload any) (json.RawMessage, error) {
	ctx, cancel := context.WithTimeout(ctx, mlBudget)
	defer cancel()
	return m.pad.PredictRaw(padml.WithLoadShedding(ctx), module, payload)
}

func (m *mlSuggester) quieted(module string, now time.Time) (string, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	q, ok := m.quiet[module]
	if !ok || !now.Before(q.until) {
		return "", false
	}
	return q.reason, true
}

// fail logs a model failure, quiets the module for mlQuietFor, and returns the
// public reason. padml errors name a status only, never a response body, so
// the log line cannot carry report text.
func (m *mlSuggester) fail(ctx context.Context, module string, err error) string {
	reason := mlReason(err)
	// An operator who navigated away cancelled their own request; that says
	// nothing about the model, and quieting it would blank everyone's inbox.
	if errors.Is(err, context.Canceled) {
		return reason
	}
	level := slog.LevelWarn
	var status *padml.StatusError
	if errors.As(err, &status) && status.Status == http.StatusConflict {
		level = slog.LevelDebug
	}
	slog.Log(ctx, level, "feedback ml: suggestion unavailable", "module", module, "error", err)
	m.mu.Lock()
	m.quiet[module] = mlQuiet{until: m.now().Add(mlQuietFor), reason: reason}
	m.mu.Unlock()
	return reason
}

var errMLShape = errors.New("feedback ml: unexpected response shape")

func mlReason(err error) string {
	var status *padml.StatusError
	switch {
	case errors.Is(err, padml.ErrNotConfigured):
		return "pad ML service not configured"
	case errors.Is(err, padml.ErrOverloaded):
		return "model service busy"
	case errors.Is(err, context.DeadlineExceeded):
		return "model timed out"
	case errors.As(err, &status) && status.Status == http.StatusNotFound:
		return "model not deployed"
	case errors.As(err, &status) && status.Status == http.StatusConflict:
		return "model not trained yet"
	case errors.As(err, &status) && (status.Status == http.StatusUnprocessableEntity || status.Status == http.StatusBadRequest):
		return "model rejected the input"
	default:
		return "model unavailable"
	}
}

// --- shaping -----------------------------------------------------------------

var mlPriorities = map[string]bool{"p1": true, "p2": true, "p3": true}
var mlSentimentLabels = map[string]bool{"negative": true, "neutral": true, "positive": true}

const (
	mlMaxKeywords   = 8
	mlMaxTop        = 3
	mlMaxLabelRunes = 64
)

func cleanTriage(category string, confidence float64, priority string, top []TriageAlternative, keywords []string) (TriageSuggestion, bool) {
	category = clip(category, mlMaxLabelRunes)
	if category == "" || math.IsNaN(confidence) {
		return TriageSuggestion{}, false
	}
	s := TriageSuggestion{Category: category, Confidence: clamp01(confidence)}
	if p := strings.ToLower(strings.TrimSpace(priority)); mlPriorities[p] {
		s.Priority = p
	}
	for _, alt := range top {
		alt.Category = clip(alt.Category, mlMaxLabelRunes)
		if alt.Category == "" || math.IsNaN(alt.P) || len(s.Top) == mlMaxTop {
			continue
		}
		s.Top = append(s.Top, TriageAlternative{Category: alt.Category, P: clamp01(alt.P)})
	}
	for _, k := range keywords {
		if k = clip(k, mlMaxLabelRunes); k != "" && len(s.Keywords) < mlMaxKeywords {
			s.Keywords = append(s.Keywords, k)
		}
	}
	return s, true
}

func cleanSentiment(s SentimentSuggestion) (SentimentSuggestion, bool) {
	label := strings.ToLower(strings.TrimSpace(s.Label))
	if !mlSentimentLabels[label] || math.IsNaN(s.Score) || math.IsInf(s.Score, 0) {
		return SentimentSuggestion{}, false
	}
	return SentimentSuggestion{Label: label, Score: math.Max(-1, math.Min(1, s.Score))}, true
}

func clamp01(v float64) float64 {
	if math.IsInf(v, 0) {
		return 0
	}
	return math.Max(0, math.Min(1, v))
}

// mlModelText is the text a model reads for a report: subject and message,
// well-formed, at most maxRunes runes (the pad's UTF-8 encode rejects broken
// sequences with a 422, which would quiet the module for everyone).
func mlModelText(subject, message string, maxRunes int) string {
	text := strings.TrimSpace(strings.TrimSpace(subject) + "\n" + strings.TrimSpace(message))
	return strings.TrimSpace(clip(strings.ToValidUTF8(text, "�"), maxRunes))
}

func mlDigest(text string) string {
	sum := sha256.Sum256([]byte(text))
	return hex.EncodeToString(sum[:8])
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return v
		}
	}
	return ""
}
