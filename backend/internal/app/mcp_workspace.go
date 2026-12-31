package app

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/collab/canvas"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/shared/jobcontract"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

func (h platformMCP) workspaceTools(ctx context.Context, p *jobcontract.Profile) []mcp.Tool {
	on := func(key featureflags.Key) bool { return featureflags.Enabled(ctx, h.flags, key) }
	var tools []mcp.Tool
	add := func(scope, name, title, description string, hints mcp.Hints, input mcp.Schema, run func(context.Context, map[string]any) (any, error)) {
		tools = append(tools, mcp.Tool{
			Scope: scope, Name: name, Title: title, Description: description,
			InputSchema: input, Annotations: hints, Run: run,
		})
	}

	if h.canvas != nil && on(featureflags.StudyCanvas) {
		add(workspaceRead, "list_canvases", "List study canvases",
			"List your saved study canvases.",
			mcp.ReadOnly(), mcp.Input(nil),
			func(ctx context.Context, _ map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.canvas.ListCanvases(ctx, p.ID, nil)
				if err != nil {
					return nil, err
				}
				return map[string]any{"canvases": rows}, nil
			})
		add(workspaceRead, "get_canvas", "Inspect a study canvas",
			"Read one owned study canvas's title and structured content.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"canvasId": mcp.Text("Canvas UUID from list_canvases.", 36)}, "canvasId"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				cid := mcpStringArg(args, "canvasId")
				if cid == "" {
					return nil, mcp.UserError("Provide a canvas ID.")
				}
				c, err := h.canvas.GetCanvas(ctx, cid)
				if err != nil {
					return nil, err
				}
				if c == nil || c.OwnerProfileID == nil || *c.OwnerProfileID != p.ID {
					return nil, mcp.UserError("Canvas not found.")
				}
				return map[string]any{"id": c.ID, "title": c.Title, "doc": c.Doc, "updatedAt": c.UpdatedAt}, nil
			})
		add(workspaceWrite, "create_canvas", "Create a study canvas",
			"Create a new study canvas with a title and optional note text after confirmation.",
			mcp.Hints{},
			mcp.Input(mcp.Fields{
				"title": mcp.Text("Canvas title.", 120),
				"note":  mcp.OptionalText("Optional initial note.", 4000),
			}, "title"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				title := mcpStringArg(args, "title")
				if title == "" {
					return nil, mcp.UserError("Provide a canvas title.")
				}
				note := mcpStringArg(args, "note")
				notes := []map[string]any{}
				if note != "" {
					notes = append(notes, map[string]any{"text": note, "createdAt": time.Now().UTC().Format(time.RFC3339)})
				}
				doc, _ := json.Marshal(map[string]any{"notes": notes})
				id, updatedAt, err := h.canvas.CreateCanvas(ctx, p.ID, title, doc, nil)
				if err != nil {
					return nil, err
				}
				return map[string]any{"id": id, "title": title, "updatedAt": updatedAt}, nil
			})
		add(workspaceWrite, "append_canvas_note", "Append a note to a study canvas",
			"Append a text note to an existing owned study canvas after confirmation.",
			mcp.Hints{},
			mcp.Input(mcp.Fields{
				"canvasId": mcp.Text("Canvas UUID from list_canvases.", 36),
				"note":     mcp.Text("Note text to append.", 4000),
			}, "canvasId", "note"),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				cid := mcpStringArg(args, "canvasId")
				note := mcpStringArg(args, "note")
				if cid == "" || note == "" {
					return nil, mcp.UserError("Provide both a canvas ID and a note.")
				}
				c, err := h.canvas.GetCanvas(ctx, cid)
				if err != nil {
					return nil, err
				}
				if c == nil || c.OwnerProfileID == nil || *c.OwnerProfileID != p.ID {
					return nil, mcp.UserError("Canvas not found.")
				}
				var docMap map[string]any
				if trimmed := strings.TrimSpace(string(c.Doc)); trimmed != "" && trimmed != "null" {
					if err := json.Unmarshal(c.Doc, &docMap); err != nil {
						return nil, mcp.UserError("Canvas document format does not support appending notes.")
					}
				}
				if docMap == nil {
					docMap = map[string]any{}
				}
				var notes []any
				if rawNotes, exists := docMap["notes"]; exists && rawNotes != nil {
					typed, ok := rawNotes.([]any)
					if !ok {
						return nil, mcp.UserError("Canvas document format does not support appending notes.")
					}
					notes = typed
				}
				const maxCanvasNotes = 500
				const maxCanvasDocBytes = 256 << 10
				if len(notes) >= maxCanvasNotes {
					return nil, mcp.UserError("This canvas has reached the maximum number of notes.")
				}
				notes = append(notes, map[string]any{
					"text":      note,
					"createdAt": time.Now().UTC().Format(time.RFC3339),
				})
				docMap["notes"] = notes
				nextDoc, err := json.Marshal(docMap)
				if err != nil {
					return nil, err
				}
				if len(nextDoc) > maxCanvasDocBytes {
					return nil, mcp.UserError("This canvas document has reached the maximum allowed size.")
				}
				updatedAt, ok, err := h.canvas.UpdateCanvas(ctx, cid, p.ID, nextDoc, nil, nil, &c.UpdatedAt)
				if err != nil {
					var stale *canvas.StaleCanvasError
					if errors.As(err, &stale) {
						return nil, mcp.UserError("This canvas was updated elsewhere; reload and try again.")
					}
					return nil, err
				}
				if !ok {
					return nil, mcp.UserError("Canvas could not be updated.")
				}
				return map[string]any{"id": cid, "updatedAt": updatedAt, "noteCount": len(notes)}, nil
			})
	}

	tools = append(tools, h.schedulingTools(ctx, p)...)

	if h.feedback != nil && on(featureflags.Feedback) {
		add(workspaceRead, "list_tickets", "List feedback and support tickets",
			"List feedback or support tickets you submitted.",
			mcp.ReadOnly(),
			mcp.Input(mcp.Fields{"limit": mcp.Integer(1, 25)}),
			func(ctx context.Context, args map[string]any) (any, error) {
				if !mcpSignedInJob(p) {
					return nil, mcp.UserError("Sign in required.")
				}
				rows, err := h.feedback.ListForProfile(ctx, p.ID, mcpLimit(args))
				if err != nil {
					return nil, err
				}
				items := make([]map[string]any, 0, len(rows))
				for _, it := range rows {
					items = append(items, map[string]any{
						"id": it.ID, "reference": it.Reference, "subject": it.Subject,
						"kind": it.Kind, "status": it.Status, "createdAt": it.CreatedAt,
					})
				}
				return map[string]any{"tickets": items}, nil
			})
	}

	return tools
}
