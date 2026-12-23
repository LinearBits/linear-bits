package feedback

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/aikit"
	"github.com/LinearBits/linear-bits/internal/platform/cache"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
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
	h.aiMu.Lock()
	defer h.aiMu.Unlock()
	h.aiProfiles = profiles
	h.aiFallback = fallback
	if h.aiTriageCache == nil {
		h.aiTriageCache = cache.NewTTLCache[string, TriageSuggestion](mlCacheEntries)
	}
}

func (h *Handler) triageCache() *cache.TTLCache[string, TriageSuggestion] {
	h.aiMu.RLock()
	c := h.aiTriageCache
	h.aiMu.RUnlock()
	if c != nil {
		return c
	}
	h.aiMu.Lock()
	defer h.aiMu.Unlock()
	if h.aiTriageCache == nil {
		h.aiTriageCache = cache.NewTTLCache[string, TriageSuggestion](mlCacheEntries)
	}
	return h.aiTriageCache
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
	h.aiMu.RLock()
	profiles := h.aiProfiles
	fallback := h.aiFallback
	h.aiMu.RUnlock()
	return aikit.ResolveAIFeatureClient(ctx, profiles, fallback, operatorID, aikit.FeatureWriting, aikit.ModeUser)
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

func (h *Handler) suggestTriageWithLLM(ctx context.Context, client *resumeopenai.Client, docs []MLText) (map[string]TriageSuggestion, string) {
	triageCache := h.triageCache()
	rows := make(map[string]TriageSuggestion, len(docs))
	var needTriage []mlDoc
	for _, d := range docs {
		text := mlModelText(d.Subject, d.Message, mlTriageTextRunes)
		if utf8.RuneCountInString(text) < mlMinTextRunes {
			continue
		}
		doc := mlDoc{id: d.ID, key: d.ID + ":" + mlDigest(text), text: text}
		if hit, ok := triageCache.Get(doc.key); ok {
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
					triageCache.Set(doc.key, s, mlTriageTTL)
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
	inputJSON, err := json.Marshal(map[string]any{"items": items})
	if err != nil {
		slog.WarnContext(ctx, "feedback ai: failed to encode triage request", "error", err)
		return nil, err
	}
	raw, err := client.CompleteJSON(ctx, system, string(inputJSON), "feedback_triage", nil, 1500)
	if err != nil {
		slog.WarnContext(ctx, "feedback ai: triage suggestion failed", "error", err)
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
