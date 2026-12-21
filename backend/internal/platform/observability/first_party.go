package observability

import (
	"fmt"
	"runtime"
	"strings"
	"sync"
	"time"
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
	sink        func(ErrorEvent)
	windowStart time.Time
	windowCount int
}

const firstPartyMaxPerMinute = 120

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

func allowFirstParty(name string) bool {
	if name == "go.panic" {
		return true
	}
	now := time.Now()
	firstParty.Lock()
	defer firstParty.Unlock()
	if firstParty.sink == nil {
		return false
	}
	if firstParty.windowStart.IsZero() || now.Sub(firstParty.windowStart) >= time.Minute {
		firstParty.windowStart = now
		firstParty.windowCount = 1
		return true
	}
	if firstParty.windowCount >= firstPartyMaxPerMinute {
		return false
	}
	firstParty.windowCount++
	return true
}

func emitError(name, message string, tags, extra map[string]string) {
	if !allowFirstParty(name) {
		return
	}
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
	sanitizedExtra := copyStringMap(extra)
	for k, v := range sanitizedExtra {
		if shouldScrubAttr(k) {
			delete(sanitizedExtra, k)
			continue
		}
		sanitizedExtra[k] = redactEmails(v)
	}
	sink(ErrorEvent{
		Name:    name,
		Message: redactEmails(message),
		Stack:   stack.String(),
		Tags:    copyStringMap(tags),
		Extra:   sanitizedExtra,
	})
}
