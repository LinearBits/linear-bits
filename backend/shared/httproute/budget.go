package httproute

import (
	"net/http"
	"strings"
	"time"
)

// Budget is a deadline a family of routes declares ahead of routing. Timeout
// and MaxBody options are keyed by one exact method and path, so a module whose
// routes carry wildcards (/api/jobs/{id}/tailor) declares its budget by path
// here instead, and the transport reads it without knowing the module's URLs.
type Budget struct {
	// Method limits the budget to one method; empty matches any. A HEAD
	// request reads a GET budget, as with route options.
	Method string
	// Path is an exact path, or every path under it when it ends in "/".
	Path string
	// Timeout is the deadline, counted from before the body is read.
	Timeout time.Duration
	// Stream marks a long-lived event stream that holds its request until
	// Timeout; the transport admits streams from a pool of their own.
	Stream bool
}

// Matches reports whether the budget covers method and path.
func (b Budget) Matches(method, path string) bool {
	if b.Method != "" && b.Method != method && (method != http.MethodHead || b.Method != http.MethodGet) {
		return false
	}
	if strings.HasSuffix(b.Path, "/") {
		return strings.HasPrefix(path, b.Path)
	}
	return path == b.Path
}

// Budgets is an ordered declaration; the first match wins, so a narrower
// budget (a stream) goes before the subtree that contains it.
type Budgets []Budget

// Lookup returns the first budget covering method and path.
func (bs Budgets) Lookup(method, path string) (Budget, bool) {
	for _, b := range bs {
		if b.Timeout > 0 && b.Matches(method, path) {
			return b, true
		}
	}
	return Budget{}, false
}
