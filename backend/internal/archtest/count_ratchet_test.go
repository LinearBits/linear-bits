package archtest

// Shared plumbing for the shrink-only count ratchets (package size, bare
// http.Client). A baseline file holds `<kind> <key> <count>` lines. A count may
// fall, never rise, and a key missing from the baseline may not appear.
// Rerunning with the ratchet's UPDATE_* variable set records drops; it never
// raises a count or adds a key.

import (
	"bufio"
	"fmt"
	"os"
	"sort"
	"strconv"
	"strings"
	"testing"
)

func readCountBaseline(path string) (map[string]int, error) {
	f, err := os.Open(path)
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	defer f.Close()
	baseline := map[string]int{}
	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) != 3 {
			return nil, fmt.Errorf("%s: malformed line %q", path, line)
		}
		count, err := strconv.Atoi(fields[2])
		if err != nil {
			return nil, fmt.Errorf("%s: malformed count in %q", path, line)
		}
		baseline[fields[0]+" "+fields[1]] = count
	}
	return baseline, scanner.Err()
}

func writeCountBaseline(t *testing.T, path, header string, entries map[string]int) {
	t.Helper()
	keys := make([]string, 0, len(entries))
	for key := range entries {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	var body strings.Builder
	body.WriteString(header + "\n")
	for _, key := range keys {
		fmt.Fprintf(&body, "%s %d\n", key, entries[key])
	}
	if err := os.WriteFile(path, []byte(body.String()), 0o644); err != nil {
		t.Fatal(err)
	}
}

// compareCounts lists what a ratchet found against its baseline. hint says
// how to fix a new or raised count.
func compareCounts(found, baseline map[string]int, hint, updateEnv string) []string {
	var problems []string
	for key, count := range found {
		allowed, listed := baseline[key]
		switch {
		case !listed:
			problems = append(problems, fmt.Sprintf("%s: %d, not in the baseline; %s", key, count, hint))
		case count > allowed:
			problems = append(problems, fmt.Sprintf("%s: %d, baseline %d; counts may only fall; %s", key, count, allowed, hint))
		}
	}
	for key, allowed := range baseline {
		if got := found[key]; got < allowed {
			problems = append(problems, fmt.Sprintf("%s: %d, baseline %d; record the drop with %s=1", key, got, allowed, updateEnv))
		}
	}
	sort.Strings(problems)
	return problems
}

// runCountRatchet is the body every count ratchet shares.
func runCountRatchet(t *testing.T, baselinePath, header, updateEnv, hint string, found map[string]int) {
	t.Helper()
	baseline, err := readCountBaseline(baselinePath)
	if err != nil {
		t.Fatal(err)
	}
	if baseline == nil {
		writeCountBaseline(t, baselinePath, header, found)
		t.Fatalf("wrote %s with %d entries; review and commit it", baselinePath, len(found))
	}
	if os.Getenv(updateEnv) == "1" {
		next := map[string]int{}
		for key, allowed := range baseline {
			if got := found[key]; got > 0 {
				next[key] = min(got, allowed)
			}
		}
		writeCountBaseline(t, baselinePath, header, next)
		baseline = next
	}
	for _, problem := range compareCounts(found, baseline, hint, updateEnv) {
		t.Error(problem)
	}
}
