//go:build integration

package learning

import (
	"context"
	"errors"
	"os"
	"sync"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// ledgerMeter mirrors entitlement.Engine's meter ledger: each spend and each
// refund is idempotent per (reason, ref), and a replayed spend reports success
// without charging again.
type ledgerMeter struct {
	mu      sync.Mutex
	charged int
	seen    map[string]bool
}

func newLedgerMeter() *ledgerMeter { return &ledgerMeter{seen: map[string]bool{}} }

func (m *ledgerMeter) spend(_ context.Context, _, ref string, _ int) (int, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.seen["spend:"+ref] {
		m.seen["spend:"+ref] = true
		m.charged++
	}
	return 10, true, nil
}

func (m *ledgerMeter) refund(_ context.Context, _, ref string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if !m.seen["refund:"+ref] {
		m.seen["refund:"+ref] = true
		m.charged--
	}
	return nil
}

func (m *ledgerMeter) net() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.charged
}

type flakyAIProvider struct{ fail bool }

func (p *flakyAIProvider) Generate(context.Context, LearningAIProviderRequest) (LearningAIProviderResult, error) {
	if p.fail {
		return LearningAIProviderResult{}, errors.New("provider down")
	}
	return LearningAIProviderResult{Text: "Trace the smallest example first.", Provider: "stub"}, nil
}

func meteredTestGateway(provider LearningAIProvider, meter *ledgerMeter) *SafeLearningAIGateway {
	gateway := NewSafeLearningAIGateway(provider, 20)
	gateway.SetLimitResolver(func(context.Context, LearningAIRequest) (int, error) { return 5, nil })
	gateway.SetMeterSpender(meter.spend)
	gateway.SetMeterRefunder(meter.refund)
	return gateway
}

// A provider failure refunds the unit and frees the request id. The retry of
// that id is a new attempt and must be charged: keyed by request id, its spend
// replayed the refunded one and the retry was served free.
func TestLearningAIRetryAfterRefundIsCharged(t *testing.T) {
	provider := &flakyAIProvider{fail: true}
	meter := newLedgerMeter()
	gateway := meteredTestGateway(provider, meter)
	request := quotaTestRequest("owner-retry", "request-retry")

	response, err := gateway.Generate(context.Background(), request)
	if err != nil || !response.Fallback {
		t.Fatalf("failed provider = %+v, %v", response, err)
	}
	if got := meter.net(); got != 0 {
		t.Fatalf("after refund net charge = %d, want 0", got)
	}
	provider.fail = false
	response, err = gateway.Generate(context.Background(), request)
	if err != nil || response.Fallback {
		t.Fatalf("retry = %+v, %v", response, err)
	}
	if got := meter.net(); got != 1 {
		t.Fatalf("served retry net charge = %d, want 1", got)
	}
}

// An attempt stalled past the reservation's 5-minute staleness window is taken
// over by a retry of the same request id. When the stalled attempt resumes, its
// finish loses the token and it refunds its own charge; that refund must not
// cancel the charge of the takeover, which goes on to be served.
func TestLearningAIStalledReservationTakeoverStaysCharged(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Learning AI takeover test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	}()

	meter := newLedgerMeter()
	gateway := meteredTestGateway(&flakyAIProvider{}, meter)
	gateway.SetSafetyStore(NewRepository(database.NewDB(pool)))
	request := quotaTestRequest(ownerID, "request-stalled")

	var takeover LearningAIResponse
	var takeoverErr error
	stalled := true
	gateway.SetMeterSpender(func(spendCtx context.Context, owner, ref string, limit int) (int, bool, error) {
		if stalled {
			stalled = false
			if _, err := pool.Exec(ctx, `
update public.learning_ai_audit set updated_at = now() - interval '10 minutes'
where profile_id = $1 and request_id = $2`, ownerID, request.RequestID); err != nil {
				t.Fatal(err)
			}
			takeover, takeoverErr = gateway.Generate(ctx, request)
		}
		return meter.spend(spendCtx, owner, ref, limit)
	})

	if _, err := gateway.Generate(ctx, request); !errors.Is(err, ErrLearningAIRequestDuplicate) {
		t.Fatalf("stalled attempt err = %v, want duplicate", err)
	}
	if takeoverErr != nil || takeover.Fallback {
		t.Fatalf("takeover = %+v, %v", takeover, takeoverErr)
	}
	if got := meter.net(); got != 1 {
		t.Fatalf("net charge = %d, want 1 for the one served request", got)
	}
}
