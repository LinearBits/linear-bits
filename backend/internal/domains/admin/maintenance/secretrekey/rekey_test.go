package secretrekey

import (
	"bytes"
	"context"
	"strings"
	"testing"

	jobs "github.com/LinearBits/linear-bits/shared/jobcontract"
)

type memoryStore struct {
	records     map[Target][]Record
	batchLimits []int
}

func (s *memoryStore) RewriteBatch(
	_ context.Context,
	target Target,
	cursor Cursor,
	limit int,
	rewrite RewriteFunc,
) (BatchResult, error) {
	s.batchLimits = append(s.batchLimits, limit)
	records := s.records[target]
	start := 0
	if cursor.Valid {
		for index, record := range records {
			if record.ProfileID == cursor.ProfileID && record.Provider == cursor.Provider {
				start = index + 1
				break
			}
		}
	}
	end := start + limit
	if end > len(records) {
		end = len(records)
	}
	staged := make([]Record, end-start)
	copy(staged, records[start:end])
	result := BatchResult{Scanned: int64(len(staged)), Done: end == len(records)}
	if len(staged) > 0 {
		last := staged[len(staged)-1]
		result.Next = Cursor{ProfileID: last.ProfileID, Provider: last.Provider, Valid: true}
	}
	for index, record := range staged {
		reencrypted, changed, err := rewrite(record)
		if err != nil {
			return BatchResult{}, err
		}
		if changed {
			staged[index].Encrypted = reencrypted
			result.Reencrypted++
		} else {
			result.Unchanged++
		}
	}
	copy(records[start:end], staged)
	return result, nil
}

func TestRunnerUsesBoundedBatchesAndIsIdempotent(t *testing.T) {
	store := &memoryStore{records: map[Target][]Record{
		TargetProfiles: {
			{ProfileID: "00000000-0000-0000-0000-000000000001", Encrypted: []byte{1}},
			{ProfileID: "00000000-0000-0000-0000-000000000002", Encrypted: []byte{2}},
		},
		TargetAI: {
			{ProfileID: "00000000-0000-0000-0000-000000000001", Provider: "openai", Encrypted: []byte{1}},
			{ProfileID: "00000000-0000-0000-0000-000000000002", Provider: "gemini", Encrypted: []byte{2}},
		},
		TargetStorage: {
			{ProfileID: "00000000-0000-0000-0000-000000000001", Provider: "google_drive", Encrypted: []byte{1}},
			{ProfileID: "00000000-0000-0000-0000-000000000002", Provider: "s3", Encrypted: []byte{2}},
		},
		TargetAIApplyDefaultPassword: {
			{ProfileID: "00000000-0000-0000-0000-000000000001", Encrypted: []byte{1}},
			{ProfileID: "00000000-0000-0000-0000-000000000002", Encrypted: []byte{2}},
		},
		TargetAIApplySiteAccounts: {
			{ProfileID: "00000000-0000-0000-0000-000000000001", Provider: "workday:acme", Encrypted: []byte{1}},
			{ProfileID: "00000000-0000-0000-0000-000000000002", Provider: "greenhouse:globex", Encrypted: []byte{2}},
		},
		TargetCalendarConnections: {
			{ProfileID: "00000000-0000-0000-0000-000000000001", Provider: "google", Encrypted: []byte{1}},
			{ProfileID: "00000000-0000-0000-0000-000000000002", Provider: "outlook", Encrypted: []byte{2}},
		},
		TargetMCPExternalServers: {
			{ProfileID: "00000000-0000-0000-0000-000000000001", Provider: "10000000-0000-0000-0000-000000000001", Encrypted: []byte{1}},
			{ProfileID: "00000000-0000-0000-0000-000000000002", Provider: "10000000-0000-0000-0000-000000000002", Encrypted: []byte{2}},
		},
	}}
	runner, err := NewRunner(store, 1)
	if err != nil {
		t.Fatal(err)
	}
	var scopes []string
	runner.reencryptScoped = func(encrypted []byte, scope string) ([]byte, bool, error) {
		scopes = append(scopes, scope)
		return rewriteMarker(encrypted)
	}

	first, err := runner.Run(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range first {
		if summary.Batches != 2 || summary.Scanned != 2 || summary.Reencrypted != 1 || summary.Unchanged != 1 {
			t.Fatalf("first summary for %s = %+v", summary.Target, summary)
		}
	}
	if len(first) != len(targets) {
		t.Fatalf("summaries = %d, want %d", len(first), len(targets))
	}
	wantScopes := []string{
		"profile/00000000-0000-0000-0000-000000000001/ai/openai",
		"profile/00000000-0000-0000-0000-000000000002/ai/openai",
		"profile/00000000-0000-0000-0000-000000000001/ai/openai",
		"profile/00000000-0000-0000-0000-000000000002/ai/gemini",
		"profile/00000000-0000-0000-0000-000000000001/storage/google_drive",
		"profile/00000000-0000-0000-0000-000000000002/storage/s3",
		"jobs/ai-apply/00000000-0000-0000-0000-000000000001/default-password",
		"jobs/ai-apply/00000000-0000-0000-0000-000000000002/default-password",
		"jobs/ai-apply/00000000-0000-0000-0000-000000000001/site/workday:acme",
		"jobs/ai-apply/00000000-0000-0000-0000-000000000002/site/greenhouse:globex",
		"calendly/00000000-0000-0000-0000-000000000001/google-calendar",
		"calendly/00000000-0000-0000-0000-000000000002/outlook-calendar",
		"00000000-0000-0000-0000-000000000001/mcp_external_server",
		"00000000-0000-0000-0000-000000000002/mcp_external_server",
	}
	if strings.Join(scopes, "\n") != strings.Join(wantScopes, "\n") {
		t.Fatalf("scopes = %v", scopes)
	}
	for _, limit := range store.batchLimits {
		if limit != 1 {
			t.Fatalf("batch limit = %d, want 1", limit)
		}
	}

	second, err := runner.Run(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range second {
		if summary.Scanned != 2 || summary.Reencrypted != 0 || summary.Unchanged != 2 {
			t.Fatalf("second summary for %s = %+v", summary.Target, summary)
		}
	}
}

func rewriteMarker(encrypted []byte) ([]byte, bool, error) {
	if bytes.Equal(encrypted, []byte{1}) {
		return []byte{2}, true, nil
	}
	return append([]byte(nil), encrypted...), false, nil
}

func TestNewRunnerRejectsUnsafeBatchSizes(t *testing.T) {
	store := &memoryStore{}
	for _, size := range []int{0, 1001} {
		if _, err := NewRunner(store, size); err == nil {
			t.Fatalf("batch size %d accepted", size)
		}
	}
}

// The rekey must re-encrypt under exactly the scope each writer used, or the
// rotated ciphertext no longer decrypts.
func TestAIApplyScopesMatchWriters(t *testing.T) {
	const profileID = "00000000-0000-0000-0000-000000000009"
	const siteKey = "workday:acme.wd5.myworkdayjobs.com"
	if got, want := aiApplyDefaultPasswordScope(profileID), jobs.AIApplySitePasswordScope(profileID); got != want {
		t.Fatalf("default password scope = %q, writer uses %q", got, want)
	}
	if got, want := aiApplySiteAccountScope(profileID, siteKey), jobs.AIApplySiteAccountScope(profileID, siteKey); got != want {
		t.Fatalf("site account scope = %q, writer uses %q", got, want)
	}
}
