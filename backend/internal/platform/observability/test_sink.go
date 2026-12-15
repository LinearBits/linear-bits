package observability

import sentry "github.com/getsentry/sentry-go"

// testCaptureSink, when non-nil, records Capture* calls for unit tests without
// requiring a real DSN or network. Production code leaves this nil.
var testCaptureSink func(testCapture)

type testCapture struct {
	Kind    string // exception | message | panic
	Message string
	Level   sentry.Level
	Err     error
	Tags    map[string]string
	Extra   map[string]string
	Value   any
}
