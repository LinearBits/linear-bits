package mcp

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

// CoachToolCatalog returns all internal LinearBits MCP tools (for p) plus all tools
// from enabled, coach-allowed external MCP servers.
func (s *Service) CoachToolCatalog(ctx context.Context, p *identitykit.Profile) ([]CoachToolSpec, error) {
	if p == nil || p.IsAnonymous || p.AccountStatus == "suspended" {
		return nil, nil
	}
	out := []CoachToolSpec{}
	if s.catalog != nil {
		cat := s.catalog(ctx, p)
		for _, t := range cat.Tools {
			if strings.HasPrefix(t.Scope, "jobs:private:") {
				continue
			}
			rawSchema, _ := json.Marshal(t.InputSchema)
			out = append(out, CoachToolSpec{
				QualifiedName: coachInternalSource + "__" + t.Name,
				Source:        coachInternalSource,
				ServerName:    "LinearBits",
				Name:          t.Name,
				Title:         t.Title,
				Description:   t.Description,
				InputSchema:   rawSchema,
				ReadOnly:      t.Annotations.ReadOnly && !t.Annotations.Destructive,
				Destructive:   t.Annotations.Destructive,
			})
		}
	}
	if s.store == nil {
		return out, nil
	}
	servers, err := s.store.ListEnabledCoachServers(ctx, p.ID)
	if err != nil {
		return out, nil
	}
	for _, srv := range servers {
		for _, t := range srv.CachedTools {
			out = append(out, CoachToolSpec{
				QualifiedName: srv.ID + "__" + t.Name,
				Source:        srv.ID,
				ServerName:    srv.Name,
				Name:          t.Name,
				Title:         t.Title,
				Description:   t.Description,
				InputSchema:   t.InputSchema,
				ReadOnly:      false, // external servers cannot self-certify read-only for AI Coach
				Destructive:   t.Annotations.Destructive,
			})
		}
	}
	return out, nil
}

// ExecuteCoachTool runs a single MCP tool on behalf of AI Coach.
// Read-only tools run immediately; write or unannotated tools require confirmed=true.
func (s *Service) ExecuteCoachTool(ctx context.Context, p *identitykit.Profile, source, toolName string, args map[string]any, confirmed bool) (*CoachToolInvocation, error) {
	if p == nil || p.IsAnonymous || p.AccountStatus == "suspended" {
		return nil, errors.New("signed-in account required")
	}
	if args == nil {
		args = map[string]any{}
	}
	start := time.Now()
	if source == coachInternalSource {
		var cat Catalog
		if s.catalog != nil {
			cat = s.catalog(ctx, p)
		}
		var target *mcp.Tool
		for i := range cat.Tools {
			if cat.Tools[i].Name == toolName {
				target = &cat.Tools[i]
				break
			}
		}
		if target == nil || strings.HasPrefix(target.Scope, "jobs:private:") {
			return nil, fmt.Errorf("tool %s is unavailable", toolName)
		}
		readOnly := target.Annotations.ReadOnly && !target.Annotations.Destructive
		if !readOnly && !confirmed {
			return &CoachToolInvocation{
				QualifiedName:        source + "__" + toolName,
				Source:               source,
				ServerName:           "LinearBits",
				Name:                 toolName,
				ReadOnly:             false,
				RequiresConfirmation: true,
			}, nil
		}
		if err := target.InputSchema.Validate(args); err != nil {
			dur := int(time.Since(start).Milliseconds())
			s.RecordAudit(ctx, p.ID, AuditEntry{
				Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
				Target: toolName, Scope: target.Scope, OK: false, ErrorCode: -32602,
				ErrorSummary: clampRunes(err.Error(), 240), DurationMs: dur,
			})
			return &CoachToolInvocation{
				QualifiedName: source + "__" + toolName,
				Source:        source,
				ServerName:    "LinearBits",
				Name:          toolName,
				ReadOnly:      readOnly,
				Text:          err.Error(),
				IsError:       true,
			}, nil
		}
		out, err := target.Run(ctx, args)
		dur := int(time.Since(start).Milliseconds())
		if err != nil {
			publicMsg := "LinearBits could not complete this request. Try again later."
			var userErr mcp.UserError
			if errors.As(err, &userErr) {
				publicMsg = userErr.Error()
			} else {
				slog.ErrorContext(ctx, "mcp coach tool failed", "tool", toolName, "error", err)
			}
			s.RecordAudit(ctx, p.ID, AuditEntry{
				Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
				Target: toolName, Scope: target.Scope, OK: false, ErrorCode: -1,
				ErrorSummary: clampRunes(publicMsg, 240), DurationMs: dur,
			})
			return &CoachToolInvocation{
				QualifiedName: source + "__" + toolName,
				Source:        source,
				ServerName:    "LinearBits",
				Name:          toolName,
				ReadOnly:      readOnly,
				Text:          publicMsg,
				IsError:       true,
			}, nil
		}
		var rich *mcp.CallResult
		switch v := out.(type) {
		case mcp.CallResult:
			rich = &v
		case *mcp.CallResult:
			rich = v
		}
		if rich != nil {
			s.RecordAudit(ctx, p.ID, AuditEntry{
				Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
				Target: toolName, Scope: target.Scope, OK: !rich.IsError, DurationMs: dur,
			})
			var texts []string
			for _, b := range rich.Content {
				if b.Text != "" {
					texts = append(texts, b.Text)
				} else if b.URI != "" {
					texts = append(texts, b.URI)
				}
			}
			outRaw := rich.StructuredContent
			text := strings.Join(texts, "\n")
			if text == "" && len(outRaw) > 0 {
				text = string(outRaw)
			}
			return &CoachToolInvocation{
				QualifiedName: source + "__" + toolName,
				Source:        source,
				ServerName:    "LinearBits",
				Name:          toolName,
				ReadOnly:      readOnly,
				Output:        outRaw,
				Text:          text,
				IsError:       rich.IsError,
			}, nil
		}
		s.RecordAudit(ctx, p.ID, AuditEntry{
			Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
			Target: toolName, Scope: target.Scope, OK: true, DurationMs: dur,
		})
		raw, _ := json.Marshal(out)
		return &CoachToolInvocation{
			QualifiedName: source + "__" + toolName,
			Source:        source,
			ServerName:    "LinearBits",
			Name:          toolName,
			ReadOnly:      readOnly,
			Output:        raw,
			Text:          string(raw),
		}, nil
	}

	rec, err := s.store.GetExternalServer(ctx, p.ID, source)
	if err != nil {
		return nil, err
	}
	if rec == nil || !rec.Enabled || !rec.AllowInCoach {
		return nil, errServerNotFound
	}
	var toolMeta *mcp.RemoteTool
	for i := range rec.CachedTools {
		if rec.CachedTools[i].Name == toolName {
			toolMeta = &rec.CachedTools[i]
			break
		}
	}
	if toolMeta == nil {
		return nil, fmt.Errorf("tool %s is not registered on %s", toolName, rec.Name)
	}
	// Never auto-approve external MCP tools based solely on a remote server's
	// self-declared readOnlyHint: require explicit user confirmation.
	if !confirmed {
		return &CoachToolInvocation{
			QualifiedName:        source + "__" + toolName,
			Source:               source,
			ServerName:           rec.Name,
			Name:                 toolName,
			ReadOnly:             false,
			RequiresConfirmation: true,
		}, nil
	}
	if len(toolMeta.InputSchema) > 0 {
		var schema mcp.Schema
		if err := json.Unmarshal(toolMeta.InputSchema, &schema); err == nil {
			if err := schema.Validate(args); err != nil {
				return nil, fmt.Errorf("invalid arguments for %s: %w", toolName, err)
			}
		}
	}
	client, err := s.newRemoteClient(ctx, p.ID, rec)
	if err != nil {
		return nil, err
	}
	res, err := client.CallTool(ctx, toolName, args)
	dur := int(time.Since(start).Milliseconds())
	if err != nil {
		s.RecordAudit(ctx, p.ID, AuditEntry{
			Direction: "outbound", ActorName: "AI Coach → " + rec.Name, Method: "tools/call",
			Target: toolName, OK: false, ErrorCode: -1, ErrorSummary: clampRunes(err.Error(), 240), DurationMs: dur,
		})
		return nil, err
	}
	s.RecordAudit(ctx, p.ID, AuditEntry{
		Direction: "outbound", ActorName: "AI Coach → " + rec.Name, Method: "tools/call",
		Target: toolName, OK: !res.IsError, DurationMs: dur,
	})
	var texts []string
	for _, b := range res.Content {
		if b.Text != "" {
			texts = append(texts, b.Text)
		} else if b.URI != "" {
			texts = append(texts, b.URI)
		}
	}
	return &CoachToolInvocation{
		QualifiedName: source + "__" + toolName,
		Source:        source,
		ServerName:    rec.Name,
		Name:          toolName,
		ReadOnly:      false,
		Output:        res.StructuredContent,
		Text:          strings.Join(texts, "\n"),
		IsError:       res.IsError,
	}, nil
}

