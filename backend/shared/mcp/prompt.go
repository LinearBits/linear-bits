package mcp

import "context"

// PromptArgument describes a typed prompt parameter advertised in prompts/list.
type PromptArgument struct {
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
	Required    bool   `json:"required,omitempty"`
}

// Prompt is a reusable MCP prompt template, optionally gated by required tools.
type Prompt struct {
	Name        string                                                      `json:"name"`
	Title       string                                                      `json:"title,omitempty"`
	Description string                                                      `json:"description,omitempty"`
	Arguments   []PromptArgument                                            `json:"arguments,omitempty"`
	Requires    []string                                                    `json:"-"`
	Text        string                                                      `json:"-"`
	Render      func(context.Context, map[string]string) (string, error)    `json:"-"`
	Complete    func(context.Context, string, string) ([]string, error)     `json:"-"`
}
