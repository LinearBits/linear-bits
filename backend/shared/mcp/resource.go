package mcp

import "context"

// ResourceAnnotations provides optional MCP metadata about a resource.
type ResourceAnnotations struct {
	Audience     []string `json:"audience,omitempty"`
	Priority     *float64 `json:"priority,omitempty"`
	LastModified string   `json:"lastModified,omitempty"`
}

// Resource is a concrete readable resource exposed by the MCP server.
type Resource struct {
	URI         string                                                   `json:"uri"`
	Name        string                                                   `json:"name"`
	Title       string                                                   `json:"title,omitempty"`
	Description string                                                   `json:"description,omitempty"`
	MIMEType    string                                                   `json:"mimeType,omitempty"`
	Annotations *ResourceAnnotations                                     `json:"annotations,omitempty"`
	Scope       string                                                   `json:"-"`
	Read        func(context.Context, string) (*ResourceContents, error) `json:"-"`
}

// ResourceTemplate is a parameterized URI template exposed via resources/templates/list.
type ResourceTemplate struct {
	URITemplate string                                                   `json:"uriTemplate"`
	Name        string                                                   `json:"name"`
	Title       string                                                   `json:"title,omitempty"`
	Description string                                                   `json:"description,omitempty"`
	MIMEType    string                                                   `json:"mimeType,omitempty"`
	Annotations *ResourceAnnotations                                     `json:"annotations,omitempty"`
	Scope       string                                                   `json:"-"`
	Match       func(string) bool                                        `json:"-"`
	Read        func(context.Context, string) (*ResourceContents, error) `json:"-"`
	Complete    func(context.Context, string, string) ([]string, error)  `json:"-"`
}

// ResourceContents holds either text or base64 blob data for a resource read.
type ResourceContents struct {
	URI      string `json:"uri"`
	MIMEType string `json:"mimeType,omitempty"`
	Text     string `json:"text,omitempty"`
	Blob     string `json:"blob,omitempty"`
}
