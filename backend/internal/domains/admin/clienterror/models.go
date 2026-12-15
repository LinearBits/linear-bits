package clienterror

import "time"

// ReportInput is the wire shape the browser beacon posts. It mirrors
// web/src/lib/telemetry/crashReporter.ts field for field; `v` is the
// envelope version that file stamps.
type ReportInput struct {
	V       int               `json:"v"`
	Name    string            `json:"name"`
	Message string            `json:"message"`
	Stack   string            `json:"stack"`
	Where   string            `json:"where"`
	Tags    map[string]string `json:"tags"`
	Extra   map[string]string `json:"extra"`
	URL     string            `json:"url"`
	Release string            `json:"release"`
	App     string            `json:"app"`
	// Epoch milliseconds from the client clock. Advisory only — retention and
	// ordering use the server's received_at.
	At int64 `json:"at"`
}

// Report is a validated, storage-ready crash report.
type Report struct {
	Fingerprint string
	Name        string
	Message     string
	Stack       string
	Where       string
	URL         string
	Release     string
	App         string
	Tags        map[string]string
	Extra       map[string]string
	OccurredAt  *time.Time
}
