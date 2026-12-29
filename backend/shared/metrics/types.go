package metrics

import (
	"fmt"
	"io"
	"sort"
	"sync"
)

// Counter is a monotonically increasing value per label set.
type Counter struct {
	name, help string
	labels     []string
	mu         sync.Mutex
	series     map[string]*counterSeries
}

type counterSeries struct {
	values []string
	n      float64
}

// Inc adds one to the series for values.
func (c *Counter) Inc(values ...string) { c.Add(1, values...) }

// Add adds delta (ignored when negative) to the series for values.
func (c *Counter) Add(delta float64, values ...string) {
	if c == nil || delta < 0 {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	key, values := seriesKey(c.labels, values, len(c.series), func(k string) bool { _, ok := c.series[k]; return ok })
	s := c.series[key]
	if s == nil {
		s = &counterSeries{values: append([]string(nil), values...)}
		c.series[key] = s
	}
	s.n += delta
}

func (c *Counter) write(w io.Writer) {
	writeHeader(w, c.name, c.help, "counter")
	c.mu.Lock()
	keys := sortedKeys(c.series)
	lines := make([]string, 0, len(keys))
	for _, k := range keys {
		s := c.series[k]
		lines = append(lines, fmt.Sprintf("%s%s %s\n", c.name, labelPairs(c.labels, s.values), formatFloat(s.n)))
	}
	c.mu.Unlock()
	for _, line := range lines {
		_, _ = io.WriteString(w, line)
	}
}

// Histogram counts observations into cumulative buckets per label set.
type Histogram struct {
	name, help string
	labels     []string
	buckets    []float64
	mu         sync.Mutex
	series     map[string]*histogramSeries
}

type histogramSeries struct {
	values []string
	counts []uint64 // per bucket, non-cumulative; the last slot is +Inf
	sum    float64
	total  uint64
}

// Observe records v for the series for values.
func (h *Histogram) Observe(v float64, values ...string) {
	if h == nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	key, values := seriesKey(h.labels, values, len(h.series), func(k string) bool { _, ok := h.series[k]; return ok })
	s := h.series[key]
	if s == nil {
		s = &histogramSeries{values: append([]string(nil), values...), counts: make([]uint64, len(h.buckets)+1)}
		h.series[key] = s
	}
	i := sort.SearchFloat64s(h.buckets, v)
	s.counts[i]++
	s.sum += v
	s.total++
}

func (h *Histogram) write(w io.Writer) {
	writeHeader(w, h.name, h.help, "histogram")
	h.mu.Lock()
	keys := sortedKeys(h.series)
	var lines []string
	for _, k := range keys {
		s := h.series[k]
		var cumulative uint64
		for i, bound := range h.buckets {
			cumulative += s.counts[i]
			lines = append(lines, fmt.Sprintf("%s_bucket%s %d\n", h.name, labelPairs(h.labels, s.values, "le", formatFloat(bound)), cumulative))
		}
		lines = append(lines,
			fmt.Sprintf("%s_bucket%s %d\n", h.name, labelPairs(h.labels, s.values, "le", "+Inf"), s.total),
			fmt.Sprintf("%s_sum%s %s\n", h.name, labelPairs(h.labels, s.values), formatFloat(s.sum)),
			fmt.Sprintf("%s_count%s %d\n", h.name, labelPairs(h.labels, s.values), s.total))
	}
	h.mu.Unlock()
	for _, line := range lines {
		_, _ = io.WriteString(w, line)
	}
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}
