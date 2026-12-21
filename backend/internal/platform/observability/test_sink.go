package observability

import sentry "github.com/getsentry/sentry-go"

type testCapture struct {
	Kind    string // exception | message | panic
	Message string
	Level   sentry.Level
	Err     error
	Tags    map[string]string
	Extra   map[string]string
	Value   any
}

func loadTestCaptureSink() func(testCapture) {
	if fn := sentryRT.testSink.Load(); fn != nil {
		return *fn
	}
	return nil
}

func setTestCaptureSink(fn func(testCapture)) {
	if fn == nil {
		sentryRT.testSink.Store(nil)
		return
	}
	sentryRT.testSink.Store(&fn)
}
