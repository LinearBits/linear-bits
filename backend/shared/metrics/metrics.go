// Package metrics is a small dependency-free metrics registry that renders the
// Prometheus text exposition format. It exists so the API can record RED
// metrics (request rate, errors, duration) without a metrics SDK; the output
// is scrapeable by Prometheus, Grafana Agent and the OpenTelemetry collector.
//
// Labelled series are bounded: a vector holds at most MaxSeries distinct label
// sets and folds the rest into one overflow series, so a caller that labels by
// an attacker-influenced value cannot grow memory without bound.
package metrics

import (
	"fmt"
	"io"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"sync"
)

// MaxSeries bounds the distinct label sets one metric holds.
const MaxSeries = 2000

// overflowValue replaces every label value once a metric is full.
const overflowValue = "other"

// DefBuckets are latency buckets in seconds, 5 ms to 60 s.
var DefBuckets = []float64{.005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10, 30, 60}

// Registry holds named metrics.
type Registry struct {
	mu      sync.Mutex
	metrics map[string]metric
}

type metric interface {
	write(w io.Writer)
}

// NewRegistry returns an empty registry.
func NewRegistry() *Registry { return &Registry{metrics: map[string]metric{}} }

var defaultRegistry = NewRegistry()

// Default is the process-wide registry shared packages record into when the
// caller does not pass its own.
func Default() *Registry { return defaultRegistry }

// Counter returns the counter called name, creating it on first use.
func (r *Registry) Counter(name, help string, labels ...string) *Counter {
	r.mu.Lock()
	defer r.mu.Unlock()
	if existing, ok := r.metrics[name]; ok {
		if c, ok := existing.(*Counter); ok && sameLabels(c.labels, labels) {
			return c
		}
		panic("metrics: " + name + " is already registered with a different type or labels")
	}
	c := &Counter{name: name, help: help, labels: labels, series: map[string]*counterSeries{}}
	r.metrics[name] = c
	return c
}

// Histogram returns the histogram called name, creating it on first use. A nil
// buckets slice means DefBuckets.
func (r *Registry) Histogram(name, help string, buckets []float64, labels ...string) *Histogram {
	if buckets == nil {
		buckets = DefBuckets
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if existing, ok := r.metrics[name]; ok {
		if h, ok := existing.(*Histogram); ok && sameLabels(h.labels, labels) {
			return h
		}
		panic("metrics: " + name + " is already registered with a different type or labels")
	}
	h := &Histogram{name: name, help: help, labels: labels, buckets: buckets, series: map[string]*histogramSeries{}}
	r.metrics[name] = h
	return h
}

func sameLabels(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

// WriteText renders every metric in the Prometheus text format, sorted by name.
func (r *Registry) WriteText(w io.Writer) {
	r.mu.Lock()
	names := make([]string, 0, len(r.metrics))
	for name := range r.metrics {
		names = append(names, name)
	}
	sort.Strings(names)
	ordered := make([]metric, 0, len(names))
	for _, name := range names {
		ordered = append(ordered, r.metrics[name])
	}
	r.mu.Unlock()
	for _, m := range ordered {
		m.write(w)
	}
}

// Handler serves the registry as a Prometheus scrape target.
func (r *Registry) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.Method != http.MethodGet && req.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		if req.Method == http.MethodHead {
			return
		}
		r.WriteText(w)
	})
}

// seriesKey joins label values into a map key, folding to overflow when the
// metric already holds MaxSeries sets.
func seriesKey(labels, values []string, size int, exists func(string) bool) (string, []string) {
	if len(values) != len(labels) {
		panic(fmt.Sprintf("metrics: got %d label values for %d labels", len(values), len(labels)))
	}
	key := strings.Join(values, "\xff")
	if exists(key) || size < MaxSeries {
		return key, values
	}
	folded := make([]string, len(values))
	for i := range folded {
		folded[i] = overflowValue
	}
	return strings.Join(folded, "\xff"), folded
}

func writeHeader(w io.Writer, name, help, kind string) {
	fmt.Fprintf(w, "# HELP %s %s\n# TYPE %s %s\n", name, escapeHelp(help), name, kind)
}

func labelPairs(labels, values []string, extra ...string) string {
	if len(labels) == 0 && len(extra) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteByte('{')
	for i, label := range labels {
		if i > 0 {
			b.WriteByte(',')
		}
		fmt.Fprintf(&b, `%s="%s"`, label, escapeLabel(values[i]))
	}
	for i := 0; i+1 < len(extra); i += 2 {
		if len(labels) > 0 || i > 0 {
			b.WriteByte(',')
		}
		fmt.Fprintf(&b, `%s="%s"`, extra[i], escapeLabel(extra[i+1]))
	}
	b.WriteByte('}')
	return b.String()
}

func escapeLabel(v string) string {
	return strings.NewReplacer(`\`, `\\`, "\n", `\n`, `"`, `\"`).Replace(v)
}

func escapeHelp(v string) string {
	return strings.NewReplacer(`\`, `\\`, "\n", `\n`).Replace(v)
}

func formatFloat(v float64) string {
	if math.IsInf(v, 1) {
		return "+Inf"
	}
	return strconv.FormatFloat(v, 'g', -1, 64)
}
