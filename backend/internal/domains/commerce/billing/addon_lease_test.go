package billing

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubAddonEngine struct {
	*entitlement.Engine
	item *entitlementkit.SubscriptionItem
}

func (s stubAddonEngine) GetSubscriptionItem(context.Context, string, string) (*entitlementkit.SubscriptionItem, error) {
	return s.item, nil
}

func (stubAddonEngine) CancelSubscriptionItem(context.Context, string, string) error {
	return nil
}

type leasingAddonStore struct {
	serializingAddonStore
	acquired, released int
	leaseErr           error
	writesUnderLease   int
	poolWrites         int
}

// WithSubscriptionEvent is the store's own (second-connection) serializer.
func (s *leasingAddonStore) WithSubscriptionEvent(ctx context.Context, profileID, subscriptionID string, eventAt time.Time, apply func(Store) error) (bool, error) {
	s.poolWrites++
	return s.serializingAddonStore.WithSubscriptionEvent(ctx, profileID, subscriptionID, eventAt, apply)
}

func (s *leasingAddonStore) AcquireAddonProfileLease(context.Context, string) (addonProfileLease, error) {
	if s.leaseErr != nil {
		return nil, s.leaseErr
	}
	s.acquired++
	return &fakeAddonLease{store: s}, nil
}

// fakeAddonLease stands for the lease connection: writes through it reuse it.
type fakeAddonLease struct{ store *leasingAddonStore }

func (l *fakeAddonLease) WithSubscriptionEvent(ctx context.Context, profileID, subscriptionID string, eventAt time.Time, apply func(Store) error) (bool, error) {
	if l.store.acquired > l.store.released {
		l.store.writesUnderLease++
	}
	return l.store.serializingAddonStore.WithSubscriptionEvent(ctx, profileID, subscriptionID, eventAt, apply)
}

func (l *fakeAddonLease) Release() { l.store.released++ }

func newLeasingAddonHandler(store *leasingAddonStore) *Handler {
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	WithEngine(stubAddonEngine{Engine: entitlement.NewMemoryEngine(nil, nil, nil)})(h)
	return h
}

func TestAddAddonHoldsCrossReplicaLease(t *testing.T) {
	store := &leasingAddonStore{serializingAddonStore: serializingAddonStore{addonSubStore: addonSubStore{subID: "sub_active"}}}
	h := newLeasingAddonHandler(store)
	req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(""))
	_, _ = h.addAddonToExistingSubscription(req, &identitykit.Profile{ID: "profile-1"}, "unknown-offer", 1)
	if store.acquired != 1 || store.released != 1 {
		t.Fatalf("lease acquired=%d released=%d want 1/1", store.acquired, store.released)
	}
	if h.addonLocks.size() != 0 {
		t.Fatalf("idle addonLocks size=%d want=0", h.addonLocks.size())
	}
}

func TestAddAddonLeaseFailureSkipsStripeAndReleasesLocalLock(t *testing.T) {
	store := &leasingAddonStore{
		serializingAddonStore: serializingAddonStore{addonSubStore: addonSubStore{subID: "sub_active"}},
		leaseErr:              errors.New("db down"),
	}
	h := newLeasingAddonHandler(store)
	req := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(""))
	if _, err := h.addAddonToExistingSubscription(req, &identitykit.Profile{ID: "profile-1"}, "unknown-offer", 1); err == nil {
		t.Fatal("expected lease error")
	}
	if store.calls != 0 {
		t.Fatalf("serializer calls=%d want=0", store.calls)
	}
	if h.addonLocks.size() != 0 {
		t.Fatalf("idle addonLocks size=%d want=0", h.addonLocks.size())
	}
}

func TestRemoveAddonHoldsCrossReplicaLease(t *testing.T) {
	store := &leasingAddonStore{serializingAddonStore: serializingAddonStore{addonSubStore: addonSubStore{subID: "sub_active"}}}
	h := newLeasingAddonHandler(store)
	req := httptest.NewRequest(http.MethodDelete, "/", nil)
	_, _ = h.removeAddon(req, "profile-1", "addon_1")
	if store.acquired != 1 || store.released != 1 {
		t.Fatalf("lease acquired=%d released=%d want 1/1", store.acquired, store.released)
	}
	if store.calls != 1 || store.writesUnderLease != 1 {
		t.Fatalf("serializer calls=%d under lease=%d want 1/1", store.calls, store.writesUnderLease)
	}
	// The write reuses the lease connection instead of opening a second
	// serializing connection beside it.
	if store.poolWrites != 0 {
		t.Fatalf("writes on a second serializing connection=%d want 0", store.poolWrites)
	}
}

func TestAddAddonPersistsOnLeaseConnection(t *testing.T) {
	store := &leasingAddonStore{serializingAddonStore: serializingAddonStore{addonSubStore: addonSubStore{subID: "sub_active"}}}
	h := newLeasingAddonHandler(store)
	unlock, serializer, err := h.lockAddonProfile(context.Background(), "profile-1")
	if err != nil {
		t.Fatal(err)
	}
	_ = h.persistAddonSubscriptionItemWith(context.Background(), serializer, "profile-1", entitlement.SubscriptionItem{
		ProfileID: "profile-1", OfferID: "addon_1",
	})
	unlock()
	if store.writesUnderLease != 1 || store.poolWrites != 0 {
		t.Fatalf("under lease=%d second connection=%d want 1/0", store.writesUnderLease, store.poolWrites)
	}
}

// The lease shares WithSubscriptionEvent's slot budget (half the pool), so
// lease holders plus webhook serializers can never pin the whole pool; a
// caller without a slot waits holding no connection.
func TestAddonLeaseWaitsForSubscriptionEventSlotWithoutConnection(t *testing.T) {
	cfg, err := pgxpool.ParseConfig("postgres://u:p@127.0.0.1:1/db?pool_max_conns=2")
	if err != nil {
		t.Fatal(err)
	}
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	repo := newOwnedRepository(database.NewDB(pool))
	if cap(repo.subscriptionEventSlots) != 1 {
		t.Fatalf("slots=%d want 1 for a pool of 2", cap(repo.subscriptionEventSlots))
	}
	release, err := repo.acquireSubscriptionEventSlot(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer release()
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	if _, err := repo.AcquireAddonProfileLease(ctx, "profile-1"); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("lease err=%v want deadline waiting for slot", err)
	}
	if st := pool.Stat(); st.AcquiredConns() != 0 || st.TotalConns() != 0 {
		t.Fatalf("lease waiting for a slot touched the pool: acquired=%d total=%d", st.AcquiredConns(), st.TotalConns())
	}
}
