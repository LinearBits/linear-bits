package observability

import (
	"fmt"
	"runtime"
	"strings"
	"sync"
)

type ErrorEvent struct {
	Name    string
	Message string
	Stack   string
	Tags    map[string]string
	Extra   map[string]string
}

var firstParty struct {
	sync.RWMutex
	sink func(ErrorEvent)
}

// SetErrorSink installs the process-local, nonblocking first-party collector.
func SetErrorSink(sink func(ErrorEvent)) {
	firstParty.Lock()
	firstParty.sink = sink
	firstParty.Unlock()
}

func hasErrorSink() bool {
	firstParty.RLock()
	defer firstParty.RUnlock()
	return firstParty.sink != nil
}

func emitError(name, message string, tags, extra map[string]string) {
	firstParty.RLock()
	sink := firstParty.sink
	firstParty.RUnlock()
	if sink == nil {
		return
	}
	pcs := make([]uintptr, 32)
	n := runtime.Callers(2, pcs)
	frames := runtime.CallersFrames(pcs[:n])
	var stack strings.Builder
	for {
		frame, more := frames.Next()
		if !strings.HasPrefix(frame.Function, "log/slog.") && !strings.HasSuffix(frame.File, "/observability/first_party.go") && !strings.HasSuffix(frame.File, "/observability/sentry.go") && !strings.HasSuffix(frame.File, "/observability/slog_sentry.go") {
			fmt.Fprintf(&stack, "at %s (%s:%d)\n", frame.Function, frame.File, frame.Line)
		}
		if !more {
			break
		}
	}
	sink(ErrorEvent{Name: name, Message: message, Stack: stack.String(), Tags: copyStringMap(tags), Extra: copyStringMap(extra)})
}
