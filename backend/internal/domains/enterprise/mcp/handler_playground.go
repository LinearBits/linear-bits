package mcp

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type playgroundSourceCatalog struct {
	Source            string                 `json:"source"`
	Name              string                 `json:"name"`
	Kind              string                 `json:"kind"` // "internal" or "external"
	Status            string                 `json:"status,omitempty"`
	Tools             []mcp.RemoteTool       `json:"tools"`
	Resources         []mcp.Resource         `json:"resources"`
	ResourceTemplates []mcp.ResourceTemplate `json:"resourceTemplates"`
	Prompts           []mcp.Prompt           `json:"prompts"`
}

type playgroundCatalogResponse struct {
	Sources []playgroundSourceCatalog `json:"sources"`
}

type playgroundCallResponse struct {
	IsError           bool               `json:"isError"`
	Content           []mcp.ContentBlock `json:"content"`
	StructuredContent json.RawMessage    `json:"structuredContent,omitempty"`
	DurationMs        int                `json:"durationMs"`
}

type playgroundResourceResponse struct {
	Contents   []mcp.ResourceContents `json:"contents"`
	DurationMs int                    `json:"durationMs"`
}

type playgroundPromptResponse struct {
	Description string `json:"description,omitempty"`
	Text        string `json:"text"`
	DurationMs  int    `json:"durationMs"`
}

type auditListResponse struct {
	Entries []AuditEntry `json:"entries"`
}

func (h *Handler) handlePlaygroundCatalog(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	var cat Catalog
	if h.svc.catalog != nil {
		cat = h.svc.catalog(ctx, p)
	}
	internalTools := make([]mcp.RemoteTool, 0, len(cat.Tools))
	for _, t := range cat.Tools {
		rawIn, _ := json.Marshal(t.InputSchema)
		var rawOut json.RawMessage
		if t.OutputSchema != nil {
			rawOut, _ = json.Marshal(t.OutputSchema)
		}
		internalTools = append(internalTools, mcp.RemoteTool{
			Name:         t.Name,
			Title:        t.Title,
			Description:  t.Description,
			InputSchema:  rawIn,
			OutputSchema: rawOut,
			Annotations:  t.Annotations,
		})
	}
	resources := cat.Resources
	if resources == nil {
		resources = []mcp.Resource{}
	}
	resourceTemplates := cat.ResourceTemplates
	if resourceTemplates == nil {
		resourceTemplates = []mcp.ResourceTemplate{}
	}
	prompts := cat.Prompts
	if prompts == nil {
		prompts = []mcp.Prompt{}
	}
	sources := []playgroundSourceCatalog{
		{
			Source:            coachInternalSource,
			Name:              "LinearBits Platform",
			Kind:              "internal",
			Status:            "connected",
			Tools:             internalTools,
			Resources:         resources,
			ResourceTemplates: resourceTemplates,
			Prompts:           prompts,
		},
	}
	servers, err := h.svc.store.ListExternalServers(ctx, p.ID)
	if err != nil {
		slog.WarnContext(r.Context(), "mcp: playground catalog is missing the member's external servers", "profile_id", p.ID, "error", err)
	} else {
		for _, srv := range servers {
			if !srv.Enabled {
				continue
			}
			tools := srv.CachedTools
			if tools == nil {
				tools = []mcp.RemoteTool{}
			}
			resources := srv.CachedResources
			if resources == nil {
				resources = []mcp.Resource{}
			}
			prompts := srv.CachedPrompts
			if prompts == nil {
				prompts = []mcp.Prompt{}
			}
			sources = append(sources, playgroundSourceCatalog{
				Source:            srv.ID,
				Name:              srv.Name,
				Kind:              "external",
				Status:            srv.LastStatus,
				Tools:             tools,
				Resources:         resources,
				ResourceTemplates: []mcp.ResourceTemplate{},
				Prompts:           prompts,
			})
		}
	}
	httputil.WriteJSON(w, http.StatusOK, playgroundCatalogResponse{Sources: sources})
}

func (h *Handler) handlePlaygroundCall(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	var body struct {
		Source    string         `json:"source"`
		Tool      string         `json:"tool"`
		Arguments map[string]any `json:"arguments"`
	}
	if !decodeLimitedJSON(r, &body, 64*1024) || strings.TrimSpace(body.Tool) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "source and tool are required")
		return
	}
	ctx := r.Context()
	start := time.Now()
	if body.Source == "" || body.Source == coachInternalSource {
		var cat Catalog
		if h.svc.catalog != nil {
			cat = h.svc.catalog(ctx, p)
		}
		var target *mcp.Tool
		for i := range cat.Tools {
			if cat.Tools[i].Name == body.Tool {
				target = &cat.Tools[i]
				break
			}
		}
		if target == nil {
			httputil.WriteErr(w, http.StatusNotFound, "tool not found")
			return
		}
		argsRaw, _ := json.Marshal(body.Arguments)
		if len(argsRaw) == 0 || string(argsRaw) == "null" {
			argsRaw = []byte("{}")
		}
		srv := h.svc.memberServer(ctx, p, h.svc.memberScopes(ctx, p), "playground", "MCP Playground")
		reqBody, _ := json.Marshal(map[string]any{
			"jsonrpc": "2.0",
			"id":      1,
			"method":  "tools/call",
			"params":  map[string]any{"name": body.Tool, "arguments": json.RawMessage(argsRaw)},
		})
		resRec := newJSONResponseCapture()
		req, _ := http.NewRequestWithContext(ctx, http.MethodPost, "/api/mcp", strings.NewReader(string(reqBody)))
		req.Header.Set("Content-Type", "application/json")
		srv.ServeHTTP(resRec, req)
		var envelope struct {
			Result *mcp.CallResult `json:"result"`
			Error  *struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal(resRec.bytes(), &envelope) != nil || envelope.Error != nil || envelope.Result == nil {
			msg := "tool call failed"
			if envelope.Error != nil && envelope.Error.Message != "" {
				msg = envelope.Error.Message
			}
			httputil.WriteErr(w, http.StatusBadRequest, msg)
			return
		}
		httputil.WriteJSON(w, http.StatusOK, playgroundCallResponse{
			IsError:           envelope.Result.IsError,
			Content:           envelope.Result.Content,
			StructuredContent: envelope.Result.StructuredContent,
			DurationMs:        int(time.Since(start).Milliseconds()),
		})
		return
	}

	rec, err := h.svc.store.GetExternalServer(ctx, p.ID, body.Source)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "external server could not be loaded; try again")
		return
	}
	if rec == nil || !rec.Enabled {
		httputil.WriteErr(w, http.StatusNotFound, "external server not found or disabled")
		return
	}
	if !h.hubLimiter.allow("playground_ext|"+p.ID, 120, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many playground requests; try later")
		return
	}
	client, err := h.svc.newRemoteClient(ctx, p.ID, rec)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadRequest, "external server could not be configured")
		return
	}
	res, err := client.CallTool(ctx, body.Tool, body.Arguments)
	dur := int(time.Since(start).Milliseconds())
	if err != nil {
		h.svc.RecordAudit(ctx, p.ID, AuditEntry{
			Direction: "playground", ActorName: rec.Name, Method: "tools/call",
			Target: body.Tool, OK: false, ErrorCode: -1, ErrorSummary: clampRunes(err.Error(), 240), DurationMs: dur,
		})
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "external server call failed")
		return
	}
	h.svc.RecordAudit(ctx, p.ID, AuditEntry{
		Direction: "playground", ActorName: rec.Name, Method: "tools/call",
		Target: body.Tool, OK: !res.IsError, DurationMs: dur,
	})
	httputil.WriteJSON(w, http.StatusOK, playgroundCallResponse{
		IsError:           res.IsError,
		Content:           res.Content,
		StructuredContent: res.StructuredContent,
		DurationMs:        dur,
	})
}

func (h *Handler) handlePlaygroundReadResource(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	var body struct {
		Source string `json:"source"`
		URI    string `json:"uri"`
	}
	if !decodeLimitedJSON(r, &body, 8*1024) || strings.TrimSpace(body.URI) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "uri is required")
		return
	}
	ctx := r.Context()
	start := time.Now()
	if body.Source == "" || body.Source == coachInternalSource {
		srv := h.svc.memberServer(ctx, p, h.svc.memberScopes(ctx, p), "playground", "MCP Playground")
		reqBody, _ := json.Marshal(map[string]any{
			"jsonrpc": "2.0", "id": 1, "method": "resources/read", "params": map[string]any{"uri": body.URI},
		})
		resRec := newJSONResponseCapture()
		req, _ := http.NewRequestWithContext(ctx, http.MethodPost, "/api/mcp", strings.NewReader(string(reqBody)))
		req.Header.Set("Content-Type", "application/json")
		srv.ServeHTTP(resRec, req)
		var envelope struct {
			Result *struct {
				Contents []mcp.ResourceContents `json:"contents"`
			} `json:"result"`
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal(resRec.bytes(), &envelope) != nil || envelope.Error != nil || envelope.Result == nil {
			msg := "resource read failed"
			if envelope.Error != nil && envelope.Error.Message != "" {
				msg = envelope.Error.Message
			}
			httputil.WriteErr(w, http.StatusBadRequest, msg)
			return
		}
		resContents := envelope.Result.Contents
		if resContents == nil {
			resContents = []mcp.ResourceContents{}
		}
		httputil.WriteJSON(w, http.StatusOK, playgroundResourceResponse{
			Contents:   resContents,
			DurationMs: int(time.Since(start).Milliseconds()),
		})
		return
	}
	rec, err := h.svc.store.GetExternalServer(ctx, p.ID, body.Source)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "external server could not be loaded; try again")
		return
	}
	if rec == nil || !rec.Enabled {
		httputil.WriteErr(w, http.StatusNotFound, "external server not found or disabled")
		return
	}
	if !h.hubLimiter.allow("playground_ext|"+p.ID, 120, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many playground requests; try later")
		return
	}
	client, err := h.svc.newRemoteClient(ctx, p.ID, rec)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadRequest, "external server could not be configured")
		return
	}
	contents, err := client.ReadResource(ctx, body.URI)
	dur := int(time.Since(start).Milliseconds())
	if err != nil {
		h.svc.RecordAudit(ctx, p.ID, AuditEntry{
			Direction: "playground", ActorName: rec.Name, Method: "resources/read",
			Target: body.URI, OK: false, ErrorCode: -1, ErrorSummary: clampRunes(err.Error(), 240), DurationMs: dur,
		})
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "external server resource read failed")
		return
	}
	h.svc.RecordAudit(ctx, p.ID, AuditEntry{
		Direction: "playground", ActorName: rec.Name, Method: "resources/read",
		Target: body.URI, OK: true, DurationMs: dur,
	})
	if contents == nil {
		contents = []mcp.ResourceContents{}
	}
	httputil.WriteJSON(w, http.StatusOK, playgroundResourceResponse{
		Contents:   contents,
		DurationMs: dur,
	})
}

func (h *Handler) handlePlaygroundGetPrompt(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok || h.refuseWhileImpersonating(w, r) {
		return
	}
	var body struct {
		Source    string            `json:"source"`
		Prompt    string            `json:"prompt"`
		Arguments map[string]string `json:"arguments"`
	}
	if !decodeLimitedJSON(r, &body, 16*1024) || strings.TrimSpace(body.Prompt) == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "prompt is required")
		return
	}
	ctx := r.Context()
	start := time.Now()
	if body.Source == "" || body.Source == coachInternalSource {
		srv := h.svc.memberServer(ctx, p, h.svc.memberScopes(ctx, p), "playground", "MCP Playground")
		params := map[string]any{"name": body.Prompt}
		if len(body.Arguments) > 0 {
			params["arguments"] = body.Arguments
		}
		reqBody, _ := json.Marshal(map[string]any{"jsonrpc": "2.0", "id": 1, "method": "prompts/get", "params": params})
		resRec := newJSONResponseCapture()
		req, _ := http.NewRequestWithContext(ctx, http.MethodPost, "/api/mcp", strings.NewReader(string(reqBody)))
		req.Header.Set("Content-Type", "application/json")
		srv.ServeHTTP(resRec, req)
		var envelope struct {
			Result *mcp.PromptResult `json:"result"`
			Error  *struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		if json.Unmarshal(resRec.bytes(), &envelope) != nil || envelope.Error != nil || envelope.Result == nil {
			msg := "prompt failed"
			if envelope.Error != nil && envelope.Error.Message != "" {
				msg = envelope.Error.Message
			}
			httputil.WriteErr(w, http.StatusBadRequest, msg)
			return
		}
		var text string
		if len(envelope.Result.Messages) > 0 {
			text = envelope.Result.Messages[0].Content.Text
		}
		httputil.WriteJSON(w, http.StatusOK, playgroundPromptResponse{
			Description: envelope.Result.Description,
			Text:        text,
			DurationMs:  int(time.Since(start).Milliseconds()),
		})
		return
	}
	rec, err := h.svc.store.GetExternalServer(ctx, p.ID, body.Source)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "external server could not be loaded; try again")
		return
	}
	if rec == nil || !rec.Enabled {
		httputil.WriteErr(w, http.StatusNotFound, "external server not found or disabled")
		return
	}
	if !h.hubLimiter.allow("playground_ext|"+p.ID, 120, time.Hour, time.Now()) {
		httputil.WriteErr(w, http.StatusTooManyRequests, "too many playground requests; try later")
		return
	}
	client, err := h.svc.newRemoteClient(ctx, p.ID, rec)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadRequest, "external server could not be configured")
		return
	}
	res, err := client.GetPrompt(ctx, body.Prompt, body.Arguments)
	dur := int(time.Since(start).Milliseconds())
	if err != nil {
		h.svc.RecordAudit(ctx, p.ID, AuditEntry{
			Direction: "playground", ActorName: rec.Name, Method: "prompts/get",
			Target: body.Prompt, OK: false, ErrorCode: -1, ErrorSummary: clampRunes(err.Error(), 240), DurationMs: dur,
		})
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusBadGateway, "external server prompt failed")
		return
	}
	h.svc.RecordAudit(ctx, p.ID, AuditEntry{
		Direction: "playground", ActorName: rec.Name, Method: "prompts/get",
		Target: body.Prompt, OK: true, DurationMs: dur,
	})
	var text string
	if len(res.Messages) > 0 {
		text = res.Messages[0].Content.Text
	}
	httputil.WriteJSON(w, http.StatusOK, playgroundPromptResponse{
		Description: res.Description,
		Text:        text,
		DurationMs:  dur,
	})
}

func (h *Handler) handleListAuditLogs(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	p, ok := h.requireSignedIn(w, r)
	if !ok {
		return
	}
	limit := 50
	if raw := parseURLParam(r.URL.RawQuery, "limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 && n <= 100 {
			limit = n
		}
	}
	entries, err := h.svc.store.ListAuditLogs(r.Context(), p.ID, limit)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "query failed")
		return
	}
	httputil.WriteJSON(w, http.StatusOK, auditListResponse{Entries: entries})
}

type jsonResponseCapture struct {
	header http.Header
	status int
	buf    strings.Builder
}

func newJSONResponseCapture() *jsonResponseCapture {
	return &jsonResponseCapture{header: http.Header{}}
}

func (c *jsonResponseCapture) Header() http.Header         { return c.header }
func (c *jsonResponseCapture) WriteHeader(code int)        { c.status = code }
func (c *jsonResponseCapture) Write(b []byte) (int, error) { return c.buf.Write(b) }
func (c *jsonResponseCapture) bytes() []byte               { return []byte(c.buf.String()) }
