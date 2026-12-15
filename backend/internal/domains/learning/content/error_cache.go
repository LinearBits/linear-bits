package content

import (
	"net/http"

	"github.com/LinearBits/linear-bits/shared/httproute"
)

// NoStoreOnError aliases httproute.NoStoreOnError so content callers keep a
// concise symbol while sharing the implementation across domains.
var NoStoreOnError = httproute.NoStoreOnError

// privateNoStore marks an operator-only answer uncacheable before the handler
// runs, so no browser, proxy or back/forward cache keeps admin JSON.
func privateNoStore(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		next(w, r)
	}
}
