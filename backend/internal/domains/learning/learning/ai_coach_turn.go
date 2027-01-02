package learning

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httputil"
	resumeopenai "github.com/LinearBits/linear-bits/shared/llm"
)

func (h *Handler) handleSendAICoachMessage(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.AICoach) {
		return
	}
	owner, store, ok := h.requireSignedInCoachOwner(w, r)
	if !ok {
		return
	}
	if !owner.IsAdminTier() && !h.requireReleaseFeature(w, r, featureflags.AICoachCustomers) {
		return
	}
	var body sendAICoachMessageRequest
	if !decode(w, r, &body) {
		return
	}
	threadID := strings.TrimSpace(r.PathValue("id"))
	if threadID == "" {
		threadID = strings.TrimSpace(body.ThreadID)
	}
	if threadID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "threadId is required")
		return
	}
	content := strings.TrimSpace(body.Content)
	if content == "" || utf8.RuneCountInString(content) > coachChatMaxPrompt || strings.ContainsRune(content, 0) {
		httputil.WriteErr(w, http.StatusBadRequest, "message content must be 1 to 8000 characters")
		return
	}
	if len(body.ContextMeta) > coachChatMaxContextMeta {
		httputil.WriteErr(w, http.StatusBadRequest, "contextMeta must be 8 KiB or smaller")
		return
	}
	useTools := true
	if body.UseTools != nil {
		useTools = *body.UseTools
	}
	ctx := r.Context()
	thread, history, err := store.GetAICoachThread(ctx, owner.ID, threadID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not load conversation")
		return
	}
	if thread == nil {
		httputil.WriteErr(w, http.StatusNotFound, "conversation not found")
		return
	}
	if body.ContextKind != "" || body.ContextItemID != "" || len(body.ContextMeta) > 0 {
		var kindPtr, itemPtr *string
		if body.ContextKind != "" {
			k := normalizeCoachContextKind(body.ContextKind)
			kindPtr = &k
		}
		if body.ContextItemID != "" {
			it := strings.TrimSpace(body.ContextItemID)
			itemPtr = &it
		}
		if updated, uErr := store.UpdateAICoachThread(ctx, owner.ID, thread.ID, nil, kindPtr, itemPtr, false, body.ContextMeta); uErr == nil && updated != nil {
			thread = updated
		}
	}

	client, status, err := h.resolveCoachClient(ctx, owner)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "AI provider settings could not be loaded. Try again shortly.")
		return
	}
	if client == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "No AI provider is configured. Add a key in Settings → AI Providers.")
		return
	}
	meterRef := fmt.Sprintf("coach:%s:%d", thread.ID, time.Now().UnixNano())
	quotaRem, refund, qErr, limitReached := h.spendPlatformQuotaIfNeeded(ctx, owner, status, meterRef)
	if qErr != nil {
		h.writeErr(w, r, qErr, http.StatusServiceUnavailable, "AI quota check unavailable, try again shortly")
		return
	}
	if limitReached {
		httputil.WriteJSON(w, http.StatusPaymentRequired, entitlementkit.LimitReachedBody(ctx, h.engine,
			entitlementkit.Allowance{Key: entitlementkit.MeterAIRequests, Period: h.engine.MeterAllowancePeriod(ctx, entitlementkit.MeterAIRequests)}, ""))
		return
	}

	// If the user sends a fresh message while a tool confirmation is still pending,
	// close the unanswered tool call IDs cleanly so LLM transcripts stay valid.
	var toAppendUser []AICoachMessageInput
	for _, tc := range unansweredToolCalls(history) {
		toAppendUser = append(toAppendUser, AICoachMessageInput{
			Role:       "tool",
			ToolCallID: tc.ID,
			ToolName:   tc.Name,
			Content:    `{"cancelled":true,"reason":"User sent a new message before approving this action."}`,
			IsError:    true,
		})
	}
	toAppendUser = append(toAppendUser, AICoachMessageInput{Role: "user", Content: content})
	userAppended, updatedThread, err := store.AppendAICoachMessages(ctx, owner.ID, thread.ID, toAppendUser, nil, true, autoThreadTitle(content))
	if err != nil {
		refund()
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not save message")
		return
	}
	if updatedThread == nil {
		refund()
		httputil.WriteErr(w, http.StatusNotFound, "conversation not found")
		return
	}
	thread = updatedThread
	fullHistory := append(history, userAppended...)
	h.executeCoachChatTurn(w, r, owner, store, client, status, thread, fullHistory, useTools, content, userAppended, quotaRem, refund)
}

func (h *Handler) handleConfirmAICoachTool(w http.ResponseWriter, r *http.Request) {
	if !h.requireReleaseFeature(w, r, featureflags.AICoach) {
		return
	}
	owner, store, ok := h.requireSignedInCoachOwner(w, r)
	if !ok {
		return
	}
	if !owner.IsAdminTier() && !h.requireReleaseFeature(w, r, featureflags.AICoachCustomers) {
		return
	}
	var body confirmAICoachToolRequest
	if !decode(w, r, &body) {
		return
	}
	threadID := strings.TrimSpace(r.PathValue("id"))
	if threadID == "" {
		threadID = strings.TrimSpace(body.ThreadID)
	}
	if threadID == "" {
		httputil.WriteErr(w, http.StatusBadRequest, "threadId is required")
		return
	}
	ctx := r.Context()
	thread, history, err := store.GetAICoachThread(ctx, owner.ID, threadID)
	if err != nil {
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not load conversation")
		return
	}
	if thread == nil {
		httputil.WriteErr(w, http.StatusNotFound, "conversation not found")
		return
	}
	pending := thread.PendingConfirmation
	if pending == nil {
		httputil.WriteErr(w, http.StatusConflict, "no pending action to confirm")
		return
	}
	if pending.ToolCallID != "" && strings.TrimSpace(body.ToolCallID) != pending.ToolCallID {
		httputil.WriteErr(w, http.StatusConflict, "confirmation token does not match pending action")
		return
	}

	var args map[string]any
	if body.Approved {
		rawArgs := pending.Arguments
		if pending.Kind == "resource" && len(bytes.TrimSpace(body.Arguments)) > 0 {
			httputil.WriteErr(w, http.StatusBadRequest, "resource read arguments cannot be modified")
			return
		}
		if len(bytes.TrimSpace(body.Arguments)) > 0 {
			var obj map[string]any
			if err := json.Unmarshal(body.Arguments, &obj); err != nil || obj == nil {
				httputil.WriteErr(w, http.StatusBadRequest, "arguments must be a JSON object")
				return
			}
			rawArgs = body.Arguments
		}
		args = map[string]any{}
		if len(bytes.TrimSpace(rawArgs)) > 0 {
			if err := json.Unmarshal(rawArgs, &args); err != nil || args == nil {
				httputil.WriteErr(w, http.StatusBadRequest, "arguments must be a JSON object")
				return
			}
		}
	}

	client, status, err := h.resolveCoachClient(ctx, owner)
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "AI provider settings could not be loaded. Try again shortly.")
		return
	}
	if client == nil {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "No AI provider is configured. Add a key in Settings → AI Providers.")
		return
	}

	meterRef := fmt.Sprintf("coach-confirm:%s:%d", thread.ID, time.Now().UnixNano())
	quotaRem, refund, qErr, limitReached := h.spendPlatformQuotaIfNeeded(ctx, owner, status, meterRef)
	if qErr != nil {
		h.writeErr(w, r, qErr, http.StatusServiceUnavailable, "AI quota check unavailable, try again shortly")
		return
	}
	if limitReached {
		httputil.WriteJSON(w, http.StatusPaymentRequired, entitlementkit.LimitReachedBody(ctx, h.engine,
			entitlementkit.Allowance{Key: entitlementkit.MeterAIRequests, Period: h.engine.MeterAllowancePeriod(ctx, entitlementkit.MeterAIRequests)}, ""))
		return
	}

	// Atomically claim and clear pending_confirmation under FOR UPDATE before
	// invoking any tool or resource read so concurrent requests cannot run it twice.
	claimedThread, claimedPending, mismatch, err := store.ClaimAICoachPendingConfirmation(ctx, owner.ID, thread.ID, body.ToolCallID)
	if err != nil {
		refund()
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not claim pending action")
		return
	}
	if claimedThread == nil {
		refund()
		httputil.WriteErr(w, http.StatusNotFound, "conversation not found")
		return
	}
	if mismatch {
		refund()
		httputil.WriteErr(w, http.StatusConflict, "confirmation token does not match pending action")
		return
	}
	if claimedPending == nil {
		refund()
		httputil.WriteErr(w, http.StatusConflict, "no pending action to confirm")
		return
	}
	pending = claimedPending
	thread = claimedThread

	var toolMsg AICoachMessageInput
	toolMsg.Role = "tool"
	toolMsg.ToolCallID = pending.ToolCallID
	toolMsg.ToolName = pending.QualifiedName
	if toolMsg.ToolName == "" {
		toolMsg.ToolName = pending.Name
	}

	var stepTrace []LearningAIToolStep
	if !body.Approved {
		toolMsg.Content = `{"cancelled":true,"message":"User declined this action."}`
		toolMsg.IsError = true
		stepTrace = append(stepTrace, LearningAIToolStep{Name: pending.Name, Source: pending.ServerName, OK: false, DurationMs: 0})
	} else {
		if pending.Kind == "resource" && len(bytes.TrimSpace(body.Arguments)) > 0 {
			refund()
			httputil.WriteErr(w, http.StatusBadRequest, "resource read arguments cannot be modified")
			return
		}
		if len(bytes.TrimSpace(body.Arguments)) == 0 {
			args = map[string]any{}
			if len(bytes.TrimSpace(pending.Arguments)) > 0 {
				if err := json.Unmarshal(pending.Arguments, &args); err != nil || args == nil {
					refund()
					httputil.WriteErr(w, http.StatusBadRequest, "arguments must be a JSON object")
					return
				}
			}
		}
		start := time.Now()
		var (
			res     LearningAIMCPCallResult
			execErr error
		)
		if pending.Kind == "resource" {
			ext, ok := h.aiMCP.(LearningAIMCPExtendedBridge)
			if !ok {
				execErr = errors.New("MCP resources are unavailable")
			} else {
				res, execErr = ext.ReadCoachResource(ctx, owner, pending.Source, pending.Name, true)
			}
		} else if h.aiMCP == nil {
			execErr = errors.New("MCP tools are unavailable")
		} else {
			res, execErr = h.aiMCP.ExecuteCoachTool(ctx, owner, pending.Source, pending.Name, args, true)
		}
		dur := int(time.Since(start).Milliseconds())
		if execErr != nil {
			toolMsg.Content = "Error: " + execErr.Error()
			toolMsg.IsError = true
			stepTrace = append(stepTrace, LearningAIToolStep{Name: pending.Name, Source: pending.ServerName, OK: false, DurationMs: dur})
		} else {
			text := res.Text
			if text == "" && len(res.Output) > 0 {
				text = string(res.Output)
			}
			if text == "" {
				text = `{"ok":true}`
			}
			toolMsg.Content = text
			toolMsg.IsError = res.IsError
			srv := res.ServerName
			if srv == "" {
				srv = pending.ServerName
			}
			stepTrace = append(stepTrace, LearningAIToolStep{Name: pending.Name, Source: srv, OK: !res.IsError, DurationMs: dur})
		}
	}

	toolMsg.ToolTrace = stepTrace
	toAppend := []AICoachMessageInput{toolMsg}
	// Close any sibling tool_call_ids emitted in the same assistant round before
	// pausing for confirmation, so OpenAI/Anthropic accept the resumed transcript.
	for _, tc := range unansweredToolCalls(history) {
		if tc.ID == pending.ToolCallID {
			continue
		}
		toAppend = append(toAppend, AICoachMessageInput{
			Role:       "tool",
			ToolCallID: tc.ID,
			ToolName:   tc.Name,
			Content:    `{"deferred":true,"message":"Skipped while awaiting confirmation; retry if still needed."}`,
			IsError:    true,
		})
	}
	appended, updatedThread, err := store.AppendAICoachMessages(ctx, owner.ID, thread.ID, toAppend, nil, false, "")
	if err != nil {
		refund()
		h.writeErr(w, r, err, http.StatusInternalServerError, "could not record confirmation result")
		return
	}
	if updatedThread == nil {
		refund()
		httputil.WriteErr(w, http.StatusNotFound, "conversation not found")
		return
	}
	fullHistory := append(history, appended...)
	h.executeCoachChatTurn(w, r, owner, store, client, status, updatedThread, fullHistory, true, pending.Name, appended, quotaRem, refund)
}

func (h *Handler) executeCoachChatTurn(
	w http.ResponseWriter,
	r *http.Request,
	owner *identitykit.Profile,
	store AICoachThreadStore,
	client *resumeopenai.Client,
	status AIProviderStatus,
	thread *AICoachThread,
	history []AICoachMessage,
	useTools bool,
	queryText string,
	alreadyAppended []AICoachMessage,
	quotaRem *int,
	refund func(),
) {
	ctx := r.Context()
	stream := wantsSSE(r)
	var sse *sseWriter
	if stream {
		sse = startSSE(w)
		for _, m := range alreadyAppended {
			for _, st := range m.ToolTrace {
				sse.send("tool_result", map[string]any{
					"toolCallId": m.ToolCallID,
					"name":       st.Name,
					"source":     st.Source,
					"ok":         st.OK,
					"durationMs": st.DurationMs,
				})
			}
		}
	}

	llmMessages, pinnedTools := toLLMConversation(history)
	systemPrompt := h.coachSystemPrompt(ctx, owner, thread)

	var (
		router       *coachToolRouter
		dynamicTools func() []resumeopenai.ToolDefinition
		execFn       func(context.Context, resumeopenai.ToolCallRequest) (resumeopenai.ToolCallOutcome, error)
	)
	if useTools && h.aiMCP != nil {
		rt, rErr := newCoachToolRouter(ctx, h.aiMCP, owner, thread.ContextKind, queryText, pinnedTools)
		if rErr == nil && rt.hasToolsOrMeta() {
			router = rt
			dynamicTools = rt.definitions
			execFn = rt.exec
		}
	}

	toolLabel := func(qualified string) (name, source string) {
		if router != nil {
			if meta, ok := router.lookupTool(qualified); ok {
				return meta.Name, meta.ServerName
			}
			if router.isMetaTool(qualified) {
				return qualified, "LinearBits"
			}
		}
		return qualified, ""
	}

	var onEvent func(resumeopenai.ToolLoopEvent)
	if stream {
		onEvent = func(ev resumeopenai.ToolLoopEvent) {
			switch ev.Type {
			case "delta":
				sse.send("delta", map[string]any{"delta": ev.Delta})
			case "tool_start":
				n, src := toolLabel(ev.ToolName)
				sse.send("tool_start", map[string]any{
					"toolCallId": ev.ToolCallID,
					"name":       n,
					"source":     src,
					"arguments":  ev.Arguments,
				})
			case "tool_result":
				n, src := toolLabel(ev.ToolName)
				sse.send("tool_result", map[string]any{
					"toolCallId": ev.ToolCallID,
					"name":       n,
					"source":     src,
					"ok":         ev.OK,
					"durationMs": ev.DurationMs,
				})
			}
		}
	}

	callCtx, cancel := context.WithTimeout(ctx, coachChatLLMTimeout)
	defer cancel()

	turn, err := client.RunToolLoop(callCtx, resumeopenai.ToolLoopOptions{
		SystemPrompt: systemPrompt,
		Messages:     llmMessages,
		DynamicTools: dynamicTools,
		MaxRounds:    coachChatMaxRounds,
		MaxTokens:    coachChatMaxTokens,
		Exec:         execFn,
		OnEvent:      onEvent,
	})
	if err != nil {
		refund()
		logMLFailure(ctx, "learning coach: turn failed", err, "thread_id", thread.ID, "provider", client.Provider())
		msg := "AI Coach could not complete this turn. Check your AI provider settings and try again."
		if stream {
			sse.send("error", map[string]any{"error": msg})
			return
		}
		httputil.WriteErr(w, http.StatusBadGateway, msg)
		return
	}

	var trace []LearningAIToolStep
	for _, m := range alreadyAppended {
		trace = append(trace, m.ToolTrace...)
	}
	for _, step := range turn.ToolTrace {
		n, src := toolLabel(step.Name)
		trace = append(trace, LearningAIToolStep{Name: n, Source: src, OK: step.OK, DurationMs: step.DurationMs})
	}

	var pending *LearningAIPendingToolConfirmation
	if turn.PendingConfirmation != nil {
		if turn.PendingConfirmation.Name == metaReadResource {
			var resArgs struct {
				Source string `json:"source"`
				URI    string `json:"uri"`
			}
			_ = json.Unmarshal(turn.PendingConfirmation.Arguments, &resArgs)
			src := strings.TrimSpace(resArgs.Source)
			if src == "" {
				src = "linearbits"
			}
			serverName := "External MCP"
			if router != nil {
				serverName = router.resolveServerName(ctx, src)
			}
			pending = &LearningAIPendingToolConfirmation{
				Kind:          "resource",
				ToolCallID:    turn.PendingConfirmation.ToolCallID,
				Source:        src,
				ServerName:    serverName,
				Name:          resArgs.URI,
				QualifiedName: src + "__read_resource",
				Arguments:     turn.PendingConfirmation.Arguments,
			}
		} else if router != nil {
			if meta, ok := router.lookupTool(turn.PendingConfirmation.Name); ok {
				pending = &LearningAIPendingToolConfirmation{
					Kind:          "tool",
					ToolCallID:    turn.PendingConfirmation.ToolCallID,
					Source:        meta.Source,
					ServerName:    meta.ServerName,
					Name:          meta.Name,
					QualifiedName: meta.QualifiedName,
					Arguments:     turn.PendingConfirmation.Arguments,
				}
			}
		}
	}

	var persistMsgs []AICoachMessageInput
	needsEmptyFallback := pending == nil && strings.TrimSpace(turn.Text) == ""
	lastAssistantIdx := -1
	for i, nm := range turn.NewMessages {
		in := AICoachMessageInput{
			Role:       nm.Role,
			Content:    nm.Content,
			ToolCallID: nm.ToolCallID,
			ToolName:   nm.ToolName,
			ToolCalls:  nm.ToolCalls,
			IsError:    nm.IsError,
		}
		if nm.Role == "assistant" {
			in.Provider = status.Provider
			in.Model = status.Model
			lastAssistantIdx = i
		}
		persistMsgs = append(persistMsgs, in)
	}
	if !needsEmptyFallback && lastAssistantIdx >= 0 && len(trace) > 0 {
		persistMsgs[lastAssistantIdx].ToolTrace = trace
	}
	if needsEmptyFallback {
		fallbackText := "I completed the requested MCP lookups, but reached the turn limit before summarizing. Ask me to continue or summarize those results."
		if len(trace) == 0 {
			fallbackText = "I could not generate a reply for this turn. Try rephrasing your request."
		}
		persistMsgs = append(persistMsgs, AICoachMessageInput{
			Role:      "assistant",
			Content:   fallbackText,
			Provider:  status.Provider,
			Model:     status.Model,
			ToolTrace: trace,
		})
	} else if len(persistMsgs) == 0 && strings.TrimSpace(turn.Text) == "" && pending != nil {
		persistMsgs = append(persistMsgs, AICoachMessageInput{
			Role:      "assistant",
			Content:   fmt.Sprintf("Review and approve **%s** on %s to continue.", pending.Name, pending.ServerName),
			Provider:  status.Provider,
			Model:     status.Model,
			ToolTrace: trace,
		})
	}

	saved, finalThread, saveErr := store.AppendAICoachMessages(ctx, owner.ID, thread.ID, persistMsgs, pending, true, "")
	if saveErr != nil || finalThread == nil {
		refund()
		if stream {
			if saveErr == nil {
				sse.send("error", map[string]any{"error": "conversation not found"})
			} else {
				sse.send("error", map[string]any{"error": "could not save reply"})
			}
			return
		}
		if saveErr == nil {
			httputil.WriteErr(w, http.StatusNotFound, "conversation not found")
			return
		}
		h.writeErr(w, r, saveErr, http.StatusInternalServerError, "could not save reply")
		return
	}
	allAppended := append(alreadyAppended, saved...)
	if pending != nil && stream {
		sse.send("pending_confirmation", map[string]any{"pendingConfirmation": pending})
	}
	resp := aiCoachTurnResponse{
		Thread:              finalThread,
		AppendedMessages:    allAppended,
		ToolTrace:           trace,
		PendingConfirmation: pending,
		Provider:            status.Provider,
		Model:               status.Model,
		QuotaRemaining:      quotaRem,
	}
	if stream {
		sse.send("done", resp)
		return
	}
	httputil.WriteJSON(w, http.StatusOK, resp)
}
