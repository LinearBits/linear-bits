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
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
	"github.com/LinearBits/linear-bits/shared/padml"
	"github.com/LinearBits/linear-bits/shared/safe"
)

// Model suggestions for the triage inbox, from linearml-pad's feedback_triage,
// sentiment and neardup modules. Each module's predict.py under
// ml/services/pad/src/linearml_pad/ is the request/response contract.
//
//	POST /api/admin/feedback/ml/triage                  category, priority and mood for a page of reports
//	GET  /api/admin/feedback/{id}/possible-duplicates   earlier reports this one reads like
//
// Advisory only. Nothing here writes to a report: the operator's kind,
// priority and tags stay the record, a suggestion is drawn beside them, and
// acting on one goes through the ordinary PATCH or merge. Both routes answer
// HTTP 200 with {available:false, reason} whenever the models cannot (not
// configured, no promoted artifact, busy, timed out), and the console asks only
// after the inbox page has rendered, so the list itself never waits on a model.
// One page costs one triage call per mlTriageChunk uncached reports; answers
// are cached per report and text, so paging back and forth costs none.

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

// SetMLPredictor enables the inbox's duplicate suggestions (neardup).
// A nil or unconfigured client leaves possible-duplicates answering {available:false}.
func (h *Handler) SetMLPredictor(p MLPredictor) {
	if p == nil || !p.Available() {
		h.ml = nil
		return
	}
	h.ml = newMLSuggester(p, time.Now)
}

// SetAIProvider wires LLM resolution (operator BYOK key or staff platform key)
// for admin feedback triage and sentiment analysis.
func (h *Handler) SetAIProvider(profiles any, fallback *resumeopenai.Client) {
	h.aiProfiles = profiles
	h.aiFallback = fallback
	if h.aiTriageCache == nil {
		h.aiTriageCache = newTTLCache[TriageSuggestion](mlTriageTTL, mlCacheEntries)
	}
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

func (h *Handler) registerMLRoutes(mux httproute.Router) {
	admin := httproute.With(mux, httproute.Access(httproute.Staff))
	admin.HandleFunc("POST /api/admin/feedback/ml/triage", h.handleAdminMLTriage)
	admin.HandleFunc("GET /api/admin/feedback/{id}/possible-duplicates", h.handleAdminPossibleDuplicates)
}

func writeMLUnavailable(w http.ResponseWriter, reason string) {
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": false, "reason": reason})
}

// mlReady resolves the suggester and its store, answering {available:false}
// itself when either is missing.
func (h *Handler) mlReady(w http.ResponseWriter) (*mlSuggester, mlTextStore, bool) {
	store, ok := h.repo.(mlTextStore)
	if h.ml == nil || !ok {
		writeMLUnavailable(w, "model suggestions not configured")
		return nil, nil, false
	}
	return h.ml, store, true
}

// handleAdminMLTriage reads {"ids": [...]}, the reports on the console's
// current page, and answers {available, rows: {id: suggestion}}. Uses the
// operator's configured BYOK LLM or staff platform LLM rather than Python
// text classifiers; without an AI key it answers {available:false}.
func (h *Handler) handleAdminMLTriage(w http.ResponseWriter, r *http.Request) {
	operator, ok := h.adminProfile(w, r)
	if !ok {
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	var in struct {
		IDs []string `json:"ids"`
	}
	if err := decodeLimitedJSON(r, &in); err != nil {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid json")
		return
	}
	ids := make([]string, 0, len(in.IDs))
	for _, id := range dedupeIDs(in.IDs) {
		if _, err := database.ParseUUID(id); err == nil {
			ids = append(ids, id)
		}
	}
	if len(ids) > maxMLTriageIDs {
		httputil.WriteErr(w, http.StatusBadRequest, "at most "+strconv.Itoa(maxMLTriageIDs)+" reports per request")
		return
	}
	store, ok := h.repo.(mlTextStore)
	if !ok {
		writeMLUnavailable(w, "model suggestions not configured")
		return
	}
	client, err := h.resolveTriageAIClient(r.Context(), operator.ID)
	if err != nil || client == nil || !client.Enabled() {
		writeMLUnavailable(w, "Configure an AI provider key for triage suggestions")
		return
	}
	if len(ids) == 0 {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": true, "rows": map[string]TriageSuggestion{}})
		return
	}
	docs, err := store.MLTexts(r.Context(), ids)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	rows, reason := h.suggestTriageWithLLM(r.Context(), client, docs)
	if rows == nil {
		writeMLUnavailable(w, reason)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": true, "rows": rows})
}

func (h *Handler) resolveTriageAIClient(ctx context.Context, operatorID string) (*resumeopenai.Client, error) {
	if operatorID == "" {
		return nil, nil
	}
	return aikit.ResolveAIFeatureClient(ctx, h.aiProfiles, h.aiFallback, operatorID, aikit.FeatureWriting, aikit.ModeUser)
}

// handleAdminPossibleDuplicates answers {available, matches}: up to three
// earlier, unmerged reports the neardup model reads as this one, most similar
// first. A report that is already merged or closed gets no suggestion.
func (h *Handler) handleAdminPossibleDuplicates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfile(w, r); !ok {
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	id := strings.ToLower(strings.TrimSpace(r.PathValue("id")))
	if _, err := database.ParseUUID(id); err != nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	ml, store, ok := h.mlReady(w)
	if !ok {
		return
	}
	self, candidates, err := store.MLDuplicateCandidates(r.Context(), id, mlDuplicateCandidates)
	if err != nil {
		httputil.LogAndWriteErr(w, err, http.StatusInternalServerError, "query failed")
		return
	}
	if self == nil {
		httputil.WriteErr(w, http.StatusNotFound, "not found")
		return
	}
	if self.DuplicateOf != "" || !openStatuses[self.Status] {
		httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": true, "matches": []DuplicateSuggestion{}})
		return
	}
	matches, reason := ml.suggestDuplicates(r.Context(), *self, candidates)
	if matches == nil {
		writeMLUnavailable(w, reason)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, map[string]any{"available": true, "matches": matches})
}

// --- suggester ---------------------------------------------------------------

type mlSuggester struct {
	pad        MLPredictor
	now        func() time.Time
	duplicates *ttlCache[[]DuplicateSuggestion]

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
		duplicates: newTTLCache[[]DuplicateSuggestion](mlDuplicateTTL, mlCacheEntries),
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

func (h *Handler) suggestTriageWithLLM(ctx context.Context, client *resumeopenai.Client, docs []MLText) (map[string]TriageSuggestion, string) {
	now := time.Now()
	if h.aiTriageCache == nil {
		h.aiTriageCache = newTTLCache[TriageSuggestion](mlTriageTTL, mlCacheEntries)
	}
	rows := make(map[string]TriageSuggestion, len(docs))
	var needTriage []mlDoc
	for _, d := range docs {
		text := mlModelText(d.Subject, d.Message, mlTriageTextRunes)
		if utf8.RuneCountInString(text) < mlMinTextRunes {
			continue
		}
		doc := mlDoc{id: d.ID, key: d.ID + ":" + mlDigest(text), text: text}
		if hit, ok := h.aiTriageCache.get(doc.key, now); ok {
			rows[d.ID] = hit
			continue
		}
		needTriage = append(needTriage, doc)
	}
	if len(needTriage) == 0 {
		return rows, ""
	}
	system := `Triage each user feedback report independently. Return strictly valid JSON: {"results":[{"id":"...","category":"bug|billing|feature|account|performance|security|other","confidence":0.0-1.0,"priority":"p1|p2|p3","keywords":["..."],"sentiment":{"label":"positive|neutral|negative","score":-1.0..1.0}}]}.`
	callCtx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	// One reply for a whole page ran past the 1500-token output budget at
	// about twenty reports, and the cut-off JSON failed every report on the
	// page; each call now triages a chunk that fits.
	var (
		mu       sync.Mutex
		wg       sync.WaitGroup
		failed   int
		answered = len(rows) > 0
	)
	sem := make(chan struct{}, mlTriageConcurrency)
	chunks := 0
	for start := 0; start < len(needTriage); start += mlTriageChunk {
		chunk := needTriage[start:min(start+mlTriageChunk, len(needTriage))]
		chunks++
		safe.GoWG(callCtx, &wg, "feedback.llm_triage_chunk", func(ctx context.Context) {
			sem <- struct{}{}
			defer func() { <-sem }()
			results, err := triageChunk(ctx, client, system, chunk)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				failed++
				return
			}
			for _, doc := range chunk {
				if s, ok := results[doc.id]; ok {
					h.aiTriageCache.put(doc.key, s, now)
					rows[doc.id] = s
					answered = true
				}
			}
		})
	}
	wg.Wait()
	if !answered {
		if failed == chunks {
			return nil, "AI triage unavailable"
		}
		return nil, "AI triage returned no valid classifications"
	}
	return rows, ""
}

// triageChunk asks the model about one chunk of reports and returns the
// suggestions that passed cleanTriage, keyed by report id.
func triageChunk(ctx context.Context, client *resumeopenai.Client, system string, chunk []mlDoc) (map[string]TriageSuggestion, error) {
	items := make([]map[string]string, len(chunk))
	asked := make(map[string]bool, len(chunk))
	for i, d := range chunk {
		items[i] = map[string]string{"id": d.id, "text": d.text}
		asked[d.id] = true
	}
	inputJSON, _ := json.Marshal(map[string]any{"items": items})
	raw, err := client.CompleteJSON(ctx, system, string(inputJSON), "feedback_triage", nil, 1500)
	if err != nil {
		slog.Warn("feedback ai: triage suggestion failed", "error", err)
		return nil, err
	}
	var body struct {
		Results []struct {
			ID         string               `json:"id"`
			Category   string               `json:"category"`
			Confidence float64              `json:"confidence"`
			Priority   string               `json:"priority"`
			Top        []TriageAlternative  `json:"top"`
			Keywords   []string             `json:"keywords"`
			Sentiment  *SentimentSuggestion `json:"sentiment"`
		} `json:"results"`
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		slog.Warn("feedback ai: malformed triage response", "error", err)
		return nil, err
	}
	out := make(map[string]TriageSuggestion, len(body.Results))
	for _, res := range body.Results {
		if !asked[res.ID] {
			continue
		}
		s, ok := cleanTriage(res.Category, res.Confidence, res.Priority, res.Top, res.Keywords)
		if !ok {
			continue
		}
		if res.Sentiment != nil {
			if cleanMood, moodOK := cleanSentiment(*res.Sentiment); moodOK {
				s.Sentiment = &cleanMood
			}
		}
		out[res.ID] = s
	}
	return out, nil
}

func (m *mlSuggester) suggestDuplicates(ctx context.Context, self MLText, candidates []MLText) ([]DuplicateSuggestion, string) {
	const module = "neardup"
	now := m.now()
	key := self.ID + "@" + self.UpdatedAt.UTC().Format(time.RFC3339Nano)
	if hit, ok := m.duplicates.get(key, now); ok {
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
		return nil, m.fail(module, err)
	}
	var body struct {
		Pairs []struct {
			A          int     `json:"a"`
			B          int     `json:"b"`
			Similarity float64 `json:"similarity"`
		} `json:"pairs"`
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		return nil, m.fail(module, errMLShape)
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
	m.duplicates.put(key, matches, now)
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
func (m *mlSuggester) fail(module string, err error) string {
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
	slog.Log(context.Background(), level, "feedback ml: suggestion unavailable", "module", module, "error", err)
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

// --- cache -------------------------------------------------------------------

// ttlCache is a small in-process cache. Each replica keeps its own; a miss
// costs one model call, never a wrong answer.
type ttlCache[V any] struct {
	mu      sync.Mutex
	ttl     time.Duration
	max     int
	entries map[string]ttlEntry[V]
}

type ttlEntry[V any] struct {
	value V
	at    time.Time
}

func newTTLCache[V any](ttl time.Duration, max int) *ttlCache[V] {
	return &ttlCache[V]{ttl: ttl, max: max, entries: map[string]ttlEntry[V]{}}
}

func (c *ttlCache[V]) get(key string, now time.Time) (V, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	e, ok := c.entries[key]
	if !ok || now.Sub(e.at) >= c.ttl {
		var zero V
		return zero, false
	}
	return e.value, true
}

func (c *ttlCache[V]) put(key string, value V, now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, exists := c.entries[key]; !exists && len(c.entries) >= c.max {
		for k, e := range c.entries {
			if now.Sub(e.at) >= c.ttl {
				delete(c.entries, k)
			}
		}
		// Still full of live entries: drop a quarter (map order is random).
		for k := range c.entries {
			if len(c.entries) < c.max*3/4 {
				break
			}
			delete(c.entries, k)
		}
	}
	c.entries[key] = ttlEntry[V]{value: value, at: now}
}
