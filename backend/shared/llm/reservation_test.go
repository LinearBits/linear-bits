package llm

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/aispend"
)

func TestReservedCallSettlesUsageWithoutDoubleMetering(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}],"usage":{"prompt_tokens":1000,"completion_tokens":100}}`))
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_MODEL", "gpt-4o")
	ledger := &aispend.MemoryLedger{}
	meter := &recordingMeter{}
	client := NewClientWithKey("test").SetMeter(meter).SetSpendSource("resume-ai").SetSpendGuard(aispend.NewGuard(aispend.GuardOptions{Ledger: ledger, CeilingCents: 100}))
	if _, err := client.completeText(context.Background(), "sys", "user"); err != nil {
		t.Fatal(err)
	}
	rows := ledger.Rows()
	if len(rows) != 1 || rows[0].Source != "resume-ai" || rows[0].CompletionTokens != 100 {
		t.Fatalf("usage: %+v", rows)
	}
	if len(meter.usages) != 0 {
		t.Fatal("reserved usage was metered twice")
	}
}

func TestUncertainAttemptKeepsHoldAndRetryCannotExceedBudget(t *testing.T) {
	calls := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(500)
	}))
	defer srv.Close()
	t.Setenv("OPENAI_BASE_URL", srv.URL)
	t.Setenv("OPENAI_MODEL", "gpt-4o")
	ledger := &aispend.MemoryLedger{}
	client := NewClientWithKey("test").SetSpendGuard(aispend.NewGuard(aispend.GuardOptions{Ledger: ledger, CeilingCents: 5}))
	_, err := client.completeText(context.Background(), "sys", "user")
	if !errors.Is(err, aispend.ErrSpendCeiling) {
		t.Fatalf("retry err: %v", err)
	}
	if calls != 1 {
		t.Fatalf("provider called %d times, want 1", calls)
	}
	if spent, _ := ledger.MonthToDateCents(context.Background(), time.Now().Add(-time.Hour)); spent <= 4 {
		t.Fatalf("lost uncertain charge: %v", spent)
	}
}

func TestRejectedAttemptReleasesHoldAndMissingUsageRetainsIt(t *testing.T) {
	for _, tc := range []struct {
		status int
		body   string
		held   bool
	}{
		{400, `{}`, false},
		{200, `{"choices":[{"message":{"content":"ok"}}]}`, true},
		{200, `not-json`, true},
	} {
		t.Run(http.StatusText(tc.status)+tc.body, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(tc.status)
				_, _ = w.Write([]byte(tc.body))
			}))
			defer srv.Close()
			t.Setenv("OPENAI_BASE_URL", srv.URL)
			ledger := &aispend.MemoryLedger{}
			client := NewClientWithKey("test").SetSpendGuard(aispend.NewGuard(aispend.GuardOptions{Ledger: ledger, CeilingCents: 100}))
			_, _ = client.completeText(context.Background(), "sys", "user")
			spent, _ := ledger.MonthToDateCents(context.Background(), time.Now().Add(-time.Hour))
			if (spent > 0) != tc.held {
				t.Fatalf("spent %v, held %v", spent, tc.held)
			}
		})
	}
}

func TestProviderEmbeddingIndicesAndDimensions(t *testing.T) {
	for _, tc := range []struct {
		name, data string
		valid      bool
	}{
		{"reordered", `[{"index":1,"embedding":[2]},{"index":0,"embedding":[1]}]`, true},
		{"legacy positional", `[{"embedding":[1]},{"embedding":[2]}]`, true},
		{"repeated index", `[{"index":1,"embedding":[2]},{"index":1,"embedding":[1]}]`, false},
		{"missing vector", `[{"index":0},{"index":1,"embedding":[2]}]`, false},
		{"inconsistent dimensions", `[{"index":0,"embedding":[1,1]},{"index":1,"embedding":[2]}]`, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { _, _ = w.Write([]byte(`{"data":` + tc.data + `}`)) }))
			defer srv.Close()
			t.Setenv("OPENAI_BASE_URL", srv.URL)
			vecs, err := NewClientWithKey("test").Embed(t.Context(), []string{"first", "second"})
			if !tc.valid {
				if err == nil {
					t.Fatal("accepted malformed batch", vecs)
				}
				return
			}
			if err != nil || len(vecs) != 2 || vecs[0][0] != 1 || vecs[1][0] != 2 {
				t.Fatalf("mapped vectors=%v err=%v", vecs, err)
			}
		})
	}
}

func TestRejectedIncompleteProviderReplyReleasesOnce(t *testing.T) {
	for _, status := range []int{http.StatusBadRequest, http.StatusPaymentRequired} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			var calls atomic.Int32
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls.Add(1)
				w.Header().Set("Content-Length", "200")
				w.WriteHeader(status)
				_, _ = w.Write([]byte("short"))
			}))
			defer srv.Close()
			t.Setenv("OPENAI_BASE_URL", srv.URL)
			ledger := &aispend.MemoryLedger{}
			client := NewClientWithKey("test").SetSpendGuard(aispend.NewGuard(aispend.GuardOptions{Ledger: ledger, CeilingCents: 100}))
			_, err := client.completeText(t.Context(), "s", "u")
			spent, _ := ledger.MonthToDateCents(t.Context(), time.Now().Add(-time.Hour))
			if err == nil || calls.Load() != 1 || spent != 0 {
				t.Fatalf("calls=%d held=%v err=%v", calls.Load(), spent, err)
			}
		})
	}
}

func TestPartialChatUsageDoesNotPriceOutputAsInput(t *testing.T) {
	for _, tc := range []struct {
		name, usage string
		output      int
	}{
		{"known split", `{"prompt_tokens":100,"total_tokens":160}`, 60},
		{"unknown split", `{"total_tokens":160}`, -1},
		{"unreported output", `{"input_tokens":100}`, -1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}],"usage":` + tc.usage + `}`))
			}))
			defer srv.Close()
			t.Setenv("OPENAI_BASE_URL", srv.URL)
			ledger := &aispend.MemoryLedger{}
			client := NewClientWithKey("test").SetSpendGuard(aispend.NewGuard(aispend.GuardOptions{Ledger: ledger, CeilingCents: 100}))
			if _, err := client.completeText(t.Context(), "s", "u"); err != nil {
				t.Fatal(err)
			}
			row := ledger.Rows()[0]
			if tc.output >= 0 {
				if row.CompletionTokens != tc.output || row.PromptTokens != 100 {
					t.Fatal(row)
				}
			} else if row.PromptTokens <= 160 || row.CompletionTokens == 0 {
				t.Fatalf("uncertain usage replaced hold: %+v", row)
			}
		})
	}
}
