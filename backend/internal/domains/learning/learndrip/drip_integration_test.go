//go:build integration

package learndrip

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The worker's SQL is the whole of its delivery guarantees — who is selected,
// in what order, and what marks a row done — and it takes a concrete pool, so
// these run against a migrated database with a recording mailer in place of the
// provider.
//
// Every recall seeded here fell due an hour ago — inside the step grace, ahead
// of anything a real signup leaves in the shared database — so a page of N
// reaches exactly the N rows a test created. The timeline follows two days
// later, as on a real account; tests that need it due say so.

var recallTitle, _, _, _ = dripCopy("recall", "", false)
var timelineTitle, _, _, _ = dripCopy("timeline", "", false)

// recordingMailer stands in for the provider. A slow send widens the window in
// which two replicas can both hold the same due row.
type recordingMailer struct {
	delay time.Duration

	mu    sync.Mutex
	calls map[string]int // "to|title" -> attempts
	sent  map[string]int // "to|title" -> deliveries
	fail  map[string]bool
	unsub map[string][]string // to -> unsubscribe URLs it was mailed
}

func newRecordingMailer(delay time.Duration) *recordingMailer {
	return &recordingMailer{
		delay: delay,
		calls: map[string]int{},
		sent:  map[string]int{},
		fail:  map[string]bool{},
		unsub: map[string][]string{},
	}
}

func (m *recordingMailer) Available() bool    { return true }
func (m *recordingMailer) AppBaseURL() string { return "https://app.example" }

func (m *recordingMailer) SendNotification(_ context.Context, to, title, _, _, _, unsubscribeURL string) error {
	if m.delay > 0 {
		time.Sleep(m.delay)
	}
	key := to + "|" + title
	m.mu.Lock()
	defer m.mu.Unlock()
	m.calls[key]++
	m.unsub[to] = append(m.unsub[to], unsubscribeURL)
	if m.fail[to] {
		return errors.New("550 5.1.1 mailbox unavailable")
	}
	m.sent[key]++
	return nil
}

func (m *recordingMailer) failFor(to string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.fail[to] = true
}

func (m *recordingMailer) deliveries(to, title string) int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.sent[to+"|"+title]
}

func (m *recordingMailer) attempts(to, title string) int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.calls[to+"|"+title]
}

func dripTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	return pool
}

func dripTestWorker(pool *pgxpool.Pool, mailer Mailer, pageSize int) *Worker {
	w := &Worker{
		unsubscribeBase: "https://api.example",
		pool:            pool,
		mail:            mailer,
		now:             func() time.Time { return time.Now().UTC() },
		recallAfter:     defaultRecallAfter,
		timelineAfter:   defaultTimelineAfter,
		enabled:         true,
		pageSize:        pageSize,
	}
	for _, opt := range TestOwnership(database.NewDB(pool)) {
		opt(w)
	}
	return w
}

type dripAccount struct {
	id    string
	email string
}

// seedDripAccount creates a free, signed-up profile whose day-two recall is due
// and whose day-four timeline is two days off. rank orders accounts within a
// test: a lower rank is due earlier.
func seedDripAccount(t *testing.T, pool *pgxpool.Pool, rank int, verified bool) dripAccount {
	t.Helper()
	ctx := context.Background()
	var acct dripAccount
	var verifiedAt any
	if verified {
		verifiedAt = time.Now().UTC()
	}
	if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, email, is_anonymous, email_verified_at)
values ('Drip test', 'drip-' || gen_random_uuid()::text || '@example.test', false, $1)
returning id::text, email`, verifiedAt).Scan(&acct.id, &acct.email); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from billing.accounts where user_id = $1::uuid`, acct.id)
		_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1::uuid`, acct.id)
	})
	if _, err := pool.Exec(ctx, `
insert into learn.learning_onboarding_drip (profile_id, started_at, recall_due_at, timeline_due_at)
values ($1::uuid, now(), now() - interval '1 hour' + $2 * interval '1 second',
        now() + interval '47 hours' + $2 * interval '1 second')`, acct.id, rank); err != nil {
		// day7/day14 stay NULL here: these tests exercise the first two steps.
		t.Fatal(err)
	}
	return acct
}

// linkGoogle records a Google sign-in whose verified address is email.
func linkGoogle(t *testing.T, pool *pgxpool.Pool, profileID, email string) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), `
insert into identity.auth_identities (profile_id, provider, provider_subject, email, email_verified)
values ($1::uuid, 'google', 'drip-sub-' || gen_random_uuid()::text, $2, true)`, profileID, email); err != nil {
		t.Fatal(err)
	}
}

// timelineDue moves an account to day four: the timeline fell due an hour ago,
// and a recall it was sent went out two days ago (a recall never sent stays
// unsent).
func timelineDue(t *testing.T, pool *pgxpool.Pool, profileID string) {
	t.Helper()
	if _, err := pool.Exec(context.Background(), `
update learn.learning_onboarding_drip
set recall_sent_at = case when recall_sent_at is null then null
                          else least(recall_sent_at, now() - interval '2 days') end,
    timeline_due_at = now() - interval '1 hour'
where profile_id = $1::uuid`, profileID); err != nil {
		t.Fatal(err)
	}
}

func sentAt(t *testing.T, pool *pgxpool.Pool, profileID, column string) bool {
	t.Helper()
	var sent bool
	if err := pool.QueryRow(context.Background(), fmt.Sprintf(`
select %s is not null from learn.learning_onboarding_drip where profile_id = $1::uuid`, column),
		profileID).Scan(&sent); err != nil {
		t.Fatal(err)
	}
	return sent
}

func TestCancelOfferOnlyFollowsTheLatestProCancellation(t *testing.T) {
	pool := dripTestPool(t)
	ctx := context.Background()
	pro := seedDripAccount(t, pool, 1, true)
	starter := seedDripAccount(t, pool, 2, true)
	formerPro := seedDripAccount(t, pool, 3, true)
	for _, account := range []dripAccount{pro, starter, formerPro} {
		account := account
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `
				delete from billing.subscription_events where profile_id=$1::uuid`, account.id)
		})
	}
	insertEvent := func(account dripAccount, plan string, ageDays int) {
		t.Helper()
		_, err := pool.Exec(ctx, `
			insert into billing.subscription_events (
				profile_id, status, previous_status, plan_id, previous_plan,
				stripe_subscription_id, created_at
			) values ($1::uuid, 'canceled', 'active', $2, $2,
				'sub_cancel_offer_test', now() - $3::int * interval '1 day')`,
			account.id, plan, ageDays)
		if err != nil {
			t.Fatal(err)
		}
	}
	insertEvent(pro, "pro", 4000)
	insertEvent(starter, "starter", 4000)
	insertEvent(formerPro, "pro", 4001)
	insertEvent(formerPro, "starter", 4000)

	mailer := newRecordingMailer(0)
	worker := dripTestWorker(pool, mailer, 100)
	if err := worker.sendCancelOffer(ctx); err != nil {
		t.Fatal(err)
	}
	title, _, _, _ := cancelOfferCopy(dripRecipient{})
	if got := mailer.deliveries(pro.email, title); got != 1 {
		t.Fatalf("Pro cancellation deliveries = %d, want 1", got)
	}
	if got := mailer.deliveries(starter.email, title); got != 0 {
		t.Fatalf("Starter cancellation deliveries = %d, want 0", got)
	}
	if got := mailer.deliveries(formerPro.email, title); got != 0 {
		t.Fatalf("later Starter cancellation deliveries = %d, want 0", got)
	}
}

// Accounts already mailed, or never mailable, stay at the head of every
// candidate list. A pass that looked at a fixed number of rows and then dropped
// them never reached anybody behind them.
func TestSettledAccountsDoNotHideTheOnesBehindThem(t *testing.T) {
	pool := dripTestPool(t)
	ctx := context.Background()
	mailer := newRecordingMailer(0)
	worker := dripTestWorker(pool, mailer, 1)
	const settled = 9
	var last dripAccount
	for rank := range settled + 1 {
		last = seedDripAccount(t, pool, rank-7200, rank == settled)
		id := last.id
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from billing.subscription_events where profile_id=$1::uuid`, id)
		})
		if _, err := pool.Exec(ctx, `
insert into billing.subscription_events (
  profile_id, status, previous_status, plan_id, previous_plan, stripe_subscription_id, created_at
) values ($1::uuid, 'canceled', 'active', 'free', 'pro', 'sub_settled_test', now() - interval '5000 days' + $2 * interval '1 second')`,
			id, rank); err != nil {
			t.Fatal(err)
		}
		if rank < settled {
			if _, err := pool.Exec(ctx, `insert into learn.learning_winback_offer (profile_id, sent_at) values ($1::uuid, now() - interval '30 days')`, id); err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := worker.sendCancelOffer(ctx); err != nil {
		t.Fatal(err)
	}
	title, _, _, _ := cancelOfferCopy(dripRecipient{})
	if got := mailer.deliveries(last.email, title); got != 1 {
		t.Errorf("cancel offer behind %d mailed accounts was delivered %d times, want 1", settled, got)
	}
	if _, err := pool.Exec(ctx, `delete from learn.learning_winback_offer where profile_id = $1::uuid`, last.id); err != nil {
		t.Fatal(err)
	}
	if err := worker.sendStep(ctx, "recall"); err != nil {
		t.Fatal(err)
	}
	if !sentAt(t, pool, last.id, "recall_sent_at") {
		t.Errorf("recall behind %d unverified accounts was not sent", settled)
	}
}

// The billing webhook records a cancellation the way clearSubscription does:
// the plan the profile moves to (free) in plan_id, the one it left in
// previous_plan. Keying only on plan_id never saw that row, so the Pro offer
// went to nobody.
func TestCancelOfferFollowsTheWebhookCancellationRow(t *testing.T) {
	pool := dripTestPool(t)
	ctx := context.Background()
	pro := seedDripAccount(t, pool, 1, true)
	starter := seedDripAccount(t, pool, 2, true)
	for _, account := range []dripAccount{pro, starter} {
		account := account
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `
				delete from billing.subscription_events where profile_id=$1::uuid`, account.id)
		})
	}
	subscribeThenCancel := func(account dripAccount, plan string) {
		t.Helper()
		_, err := pool.Exec(ctx, `
			insert into billing.subscription_events (
				profile_id, status, previous_status, plan_id, previous_plan,
				stripe_subscription_id, created_at
			) values
			($1::uuid, 'active', '', $2, '', 'sub_cancel_offer_webhook', now() - interval '4010 days'),
			($1::uuid, 'canceled', 'active', 'free', $2, 'sub_cancel_offer_webhook', now() - interval '4000 days')`,
			account.id, plan)
		if err != nil {
			t.Fatal(err)
		}
	}
	subscribeThenCancel(pro, "pro")
	subscribeThenCancel(starter, "starter")

	mailer := newRecordingMailer(0)
	worker := dripTestWorker(pool, mailer, 100)
	if err := worker.sendCancelOffer(ctx); err != nil {
		t.Fatal(err)
	}
	title, _, _, _ := cancelOfferCopy(dripRecipient{})
	if got := mailer.deliveries(pro.email, title); got != 1 {
		t.Fatalf("Pro cancellation deliveries = %d, want 1", got)
	}
	if got := mailer.deliveries(starter.email, title); got != 0 {
		t.Fatalf("Starter cancellation deliveries = %d, want 0", got)
	}
}

// Every replica runs this worker and each one sends as soon as it starts, which
// is also when most rows are due. With no claim they all selected the same rows
// before any of them marked one, so a recipient got one mail per replica.
func TestTwoReplicasSendEachDueMailOnce(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(40 * time.Millisecond)
	var accounts []dripAccount
	for rank := 0; rank < 3; rank++ {
		accounts = append(accounts, seedDripAccount(t, pool, rank, true))
	}

	replicas := []*Worker{dripTestWorker(pool, mailer, 3), dripTestWorker(pool, mailer, 3)}
	race := func() {
		start := make(chan struct{})
		var wg sync.WaitGroup
		for _, replica := range replicas {
			wg.Add(1)
			go func(w *Worker) {
				defer wg.Done()
				<-start
				w.sendDue(context.Background())
			}(replica)
		}
		close(start)
		wg.Wait()
	}

	race() // day two: the recall
	for _, acct := range accounts {
		timelineDue(t, pool, acct.id)
	}
	race() // day four: the timeline

	for _, acct := range accounts {
		for _, title := range []string{recallTitle, timelineTitle} {
			if got := mailer.deliveries(acct.email, title); got != 1 {
				t.Errorf("%s received %q %d times across two replicas, want exactly once", acct.email, title, got)
			}
		}
	}
}

// Password sign-up takes whatever address it is given, so a mailbox that never
// asked for this account would receive the first-review nudge and the pricing
// mail. Only an address the account has proved is mailed: activated by link, or
// the verified address of a linked Google sign-in.
func TestDripMailsOnlyAddressesTheAccountHasProved(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)

	unverified := seedDripAccount(t, pool, 0, false)
	activated := seedDripAccount(t, pool, 1, true)
	google := seedDripAccount(t, pool, 2, false)
	linkGoogle(t, pool, google.id, google.email)
	// A verified Google address for ANOTHER mailbox proves nothing about this one.
	elsewhere := seedDripAccount(t, pool, 3, false)
	linkGoogle(t, pool, elsewhere.id, "someone-else-"+elsewhere.email)

	w := dripTestWorker(pool, mailer, 4)
	w.sendDue(context.Background())
	for _, acct := range []dripAccount{unverified, activated, google, elsewhere} {
		timelineDue(t, pool, acct.id)
	}
	w.sendDue(context.Background())

	for name, want := range map[string]struct {
		acct dripAccount
		sent bool
	}{
		"password sign-up never activated":   {unverified, false},
		"activated by link":                  {activated, true},
		"google sign-in for this address":    {google, true},
		"google sign-in for another address": {elsewhere, false},
	} {
		if got := mailer.deliveries(want.acct.email, recallTitle) == 1; got != want.sent {
			t.Errorf("%s: recall mailed=%v, want %v", name, got, want.sent)
		}
		if got := mailer.deliveries(want.acct.email, timelineTitle) == 1; got != want.sent {
			t.Errorf("%s: timeline mailed=%v, want %v", name, got, want.sent)
		}
	}
	if sentAt(t, pool, unverified.id, "timeline_sent_at") {
		t.Error("an unmailed account was marked sent; activating later would never deliver")
	}

	// Activation is what unlocks the mail, and nothing was marked in the meantime.
	if _, err := pool.Exec(context.Background(),
		`update identity.users set email_verified_at = now() where id = $1::uuid`, unverified.id); err != nil {
		t.Fatal(err)
	}
	w.sendDue(context.Background())
	if got := mailer.deliveries(unverified.email, timelineTitle); got != 1 {
		t.Errorf("timeline after activation delivered %d times, want 1", got)
	}
}

// The page is the OLDEST due rows. A permanent per-recipient failure used to be
// retried on every tick forever, so enough of them at the head starved every
// recipient behind them.
func TestAFailingRecipientDoesNotStarveTheOnesBehindIt(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	badA := seedDripAccount(t, pool, 0, true)
	badB := seedDripAccount(t, pool, 1, true)
	goodC := seedDripAccount(t, pool, 2, true)
	goodD := seedDripAccount(t, pool, 3, true)
	mailer.failFor(badA.email)
	mailer.failFor(badB.email)

	clock := time.Now().UTC()
	w := dripTestWorker(pool, mailer, 2)
	w.now = func() time.Time { return clock }

	w.sendDue(context.Background()) // the page is exactly the two bad rows
	clock = clock.Add(15 * time.Minute)
	w.sendDue(context.Background()) // the next tick must move past them

	for _, good := range []dripAccount{goodC, goodD} {
		if got := mailer.deliveries(good.email, recallTitle); got != 1 {
			t.Errorf("%s was starved by failing rows ahead of it: recall delivered %d times", good.email, got)
		}
	}
	for _, bad := range []dripAccount{badA, badB} {
		if got := mailer.attempts(bad.email, recallTitle); got != 1 {
			t.Errorf("%s was tried %d times in two ticks, want 1: a failure has to back off, not repeat", bad.email, got)
		}
	}
}

// A mailbox the provider will never accept is tried a bounded number of times,
// then left alone. Each pass here is later than the longest retry delay, so
// every attempt the cap allows is taken.
func TestAFailingRecipientIsGivenUpOnAfterTheAttemptCap(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	// One mailbox per step, so neither step's attempts depend on the other's.
	bad := seedDripAccount(t, pool, 0, true)
	if _, err := pool.Exec(context.Background(), `
update learn.learning_onboarding_drip set timeline_due_at = now() + interval '30 days'
where profile_id = $1::uuid`, bad.id); err != nil {
		t.Fatal(err)
	}
	badTimeline := seedDripAccount(t, pool, 1, true)
	timelineDue(t, pool, badTimeline.id)
	mailer.failFor(bad.email)
	mailer.failFor(badTimeline.email)

	clock := time.Now().UTC()
	w := dripTestWorker(pool, mailer, 2)
	w.now = func() time.Time { return clock }
	for pass := 0; pass < maxSendAttempts+15; pass++ {
		w.sendDue(context.Background())
		clock = clock.Add(maxRetryDelay + time.Minute)
	}

	for to, title := range map[string]string{bad.email: recallTitle, badTimeline.email: timelineTitle} {
		if got := mailer.attempts(to, title); got != maxSendAttempts {
			t.Errorf("%q was tried %d times, want exactly the cap of %d", title, got, maxSendAttempts)
		}
	}
	if sentAt(t, pool, bad.id, "recall_sent_at") || sentAt(t, pool, badTimeline.id, "timeline_sent_at") {
		t.Error("giving up marked the mail sent; the ledger must only record deliveries")
	}
}

// A failure is not a verdict: a recipient whose mailbox comes back is mailed on
// the next try, and the wait it had accumulated is forgotten.
func TestARecipientThatRecoversIsMailedOnTheNextTry(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	flaky := seedDripAccount(t, pool, 0, true)
	mailer.failFor(flaky.email)

	clock := time.Now().UTC()
	w := dripTestWorker(pool, mailer, 2)
	w.now = func() time.Time { return clock }

	w.sendDue(context.Background())
	if got := mailer.deliveries(flaky.email, recallTitle); got != 0 {
		t.Fatalf("delivered %d times while failing", got)
	}
	mailer.mu.Lock()
	delete(mailer.fail, flaky.email)
	mailer.mu.Unlock()

	w.sendDue(context.Background()) // still inside the retry delay: left alone
	if got := mailer.attempts(flaky.email, recallTitle); got != 1 {
		t.Fatalf("retried inside its delay: %d attempts, want 1", got)
	}
	clock = clock.Add(retryDelay(1) + time.Second)
	w.sendDue(context.Background())
	if got := mailer.deliveries(flaky.email, recallTitle); got != 1 {
		t.Fatalf("recovered recipient delivered %d times, want 1", got)
	}
	if !sentAt(t, pool, flaky.id, "recall_sent_at") {
		t.Error("a delivered mail was not recorded as sent")
	}
	if held := w.failures.held("recall", clock); len(held) != 0 {
		t.Errorf("a delivered recipient is still held back: %v", held)
	}
}

// The weekly-to-year offer is the same kind of send, so it gets the same gates:
// a proved address only, once, and one delivery however many replicas run.
func TestYearOfferFollowsTheSameGates(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(40 * time.Millisecond)

	seedWeekly := func(rank int, verified bool) dripAccount {
		acct := seedDripAccount(t, pool, rank, verified)
		if _, err := pool.Exec(context.Background(), `
insert into billing.accounts (user_id, plan_id, subscription_status, billing_interval, current_period_end)
values ($1::uuid, 'pro', 'active', 'week', now() + interval '1 day' + $2 * interval '1 second')
on conflict (user_id) do update set
  plan_id = excluded.plan_id, subscription_status = excluded.subscription_status,
  billing_interval = excluded.billing_interval, current_period_end = excluded.current_period_end`, acct.id, rank); err != nil {
			t.Fatal(err)
		}
		return acct
	}
	proved := seedWeekly(0, true)
	unproved := seedWeekly(1, false)
	expired := seedWeekly(2, true)
	if _, err := pool.Exec(context.Background(), `
update billing.accounts set current_period_end = now() - interval '1 day'
where user_id = $1::uuid`, expired.id); err != nil {
		t.Fatal(err)
	}
	cancelling := seedWeekly(3, true)
	if _, err := pool.Exec(context.Background(), `
update billing.accounts set subscription_cancel_at_period_end = true
where user_id = $1::uuid`, cancelling.id); err != nil {
		t.Fatal(err)
	}

	start := make(chan struct{})
	var wg sync.WaitGroup
	for range 2 {
		wg.Add(1)
		go func(w *Worker) {
			defer wg.Done()
			<-start
			w.sendDue(context.Background())
		}(dripTestWorker(pool, mailer, 2))
	}
	close(start)
	wg.Wait()

	const yearOfferTitle = "A yearly option for Weekly Pro"
	if got := mailer.deliveries(proved.email, yearOfferTitle); got != 1 {
		t.Errorf("proved weekly subscriber got the year offer %d times, want once", got)
	}
	if got := mailer.attempts(unproved.email, yearOfferTitle); got != 0 {
		t.Errorf("an address the account has not proved was sent the year offer %d times", got)
	}
	if got := mailer.attempts(expired.email, yearOfferTitle); got != 0 {
		t.Errorf("a weekly plan with a past period end was sent the year offer %d times", got)
	}
	if got := mailer.attempts(cancelling.email, yearOfferTitle); got != 0 {
		t.Errorf("a weekly plan already set to end was sent the year offer %d times", got)
	}
	var latched int
	if err := pool.QueryRow(context.Background(), `
select count(*) from learn.learning_year_offer where profile_id = any($1::uuid[])`,
		[]string{proved.id, unproved.id, expired.id, cancelling.id}).Scan(&latched); err != nil || latched != 1 {
		t.Errorf("year-offer latches = %d err=%v, want only the mailed subscriber", latched, err)
	}
}

func (m *recordingMailer) unsubscribeLinks(to string) []string {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]string(nil), m.unsub[to]...)
}

// A recipient could not stop these mails at all. Every one now carries a link on
// the API's own origin, and the same recipient keeps the same token.
func TestEveryDripMailCarriesTheRecipientsUnsubscribeLink(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	acct := seedDripAccount(t, pool, 0, true)
	w := dripTestWorker(pool, mailer, 5)

	w.sendDue(context.Background())
	timelineDue(t, pool, acct.id)
	w.sendDue(context.Background())

	links := mailer.unsubscribeLinks(acct.email)
	if len(links) != 2 {
		t.Fatalf("mails sent = %d, want the recall and timeline mails", len(links))
	}
	for _, link := range links {
		if !strings.HasPrefix(link, "https://api.example"+UnsubscribePath+"?token=") {
			t.Fatalf("unsubscribe link = %q", link)
		}
	}
	if links[0] != links[1] {
		t.Fatalf("one recipient got two different tokens: %v", links)
	}
}

func TestAnUnsubscribedRecipientGetsNoFurtherDripMail(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	acct := seedDripAccount(t, pool, 0, true)
	w := dripTestWorker(pool, mailer, 5)

	// Only the recall mail is due; the timeline mail is held back for later.
	if _, err := pool.Exec(context.Background(), `
update learn.learning_onboarding_drip set timeline_due_at = now() + interval '1 day'
where profile_id = $1::uuid`, acct.id); err != nil {
		t.Fatal(err)
	}
	w.sendDue(context.Background())
	links := mailer.unsubscribeLinks(acct.email)
	if len(links) != 1 {
		t.Fatalf("mails sent = %d, want 1", len(links))
	}
	token := links[0][strings.Index(links[0], "token=")+len("token="):]

	if matched, err := w.OptOutByToken(context.Background(), "not-a-token"); err != nil || matched {
		t.Fatalf("unknown token: matched=%v err=%v", matched, err)
	}
	if matched, err := w.OptOutByToken(context.Background(), token); err != nil || !matched {
		t.Fatalf("real token: matched=%v err=%v", matched, err)
	}
	if matched, _ := w.OptOutByToken(context.Background(), token); matched {
		t.Fatal("the same token must not report a second opt-out")
	}

	// The timeline mail falls due, and the weekly-to-year offer would too.
	if _, err := pool.Exec(context.Background(), `
update learn.learning_onboarding_drip set timeline_due_at = now() - interval '1 hour'
where profile_id = $1::uuid`, acct.id); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(context.Background(), `
insert into billing.accounts (user_id, billing_interval, plan_id, subscription_status, current_period_end)
values ($1::uuid, 'week', 'pro', 'active', now() + interval '1 day')
on conflict (user_id) do update set
  billing_interval = excluded.billing_interval, plan_id = excluded.plan_id,
  subscription_status = excluded.subscription_status, current_period_end = excluded.current_period_end`, acct.id); err != nil {
		t.Fatal(err)
	}
	w.sendDue(context.Background())
	if got := len(mailer.unsubscribeLinks(acct.email)); got != 1 {
		t.Fatalf("an unsubscribed recipient was mailed again (%d mails in total)", got)
	}
}

func TestNothingIsSentWithoutAnAPIOriginForTheUnsubscribeLink(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	acct := seedDripAccount(t, pool, 0, true)
	w := dripTestWorker(pool, mailer, 5)
	w.unsubscribeBase = ""

	w.sendDue(context.Background())

	if got := len(mailer.unsubscribeLinks(acct.email)); got != 0 {
		t.Fatalf("%d mails went out with no way to unsubscribe", got)
	}
}

// Nothing resets an expired gift/referral comp's status, so the paid filter
// must read the period: an expired comp is a Free learner again.
func TestAnExpiredCompIsMailedLikeAFreeLearner(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	expired := seedDripAccount(t, pool, 0, true)
	current := seedDripAccount(t, pool, 1, true)
	w := dripTestWorker(pool, mailer, 5)
	for id, end := range map[string]string{
		expired.id: "now() - interval '1 day'",
		current.id: "now() + interval '5 days'",
	} {
		if _, err := pool.Exec(context.Background(), `
insert into billing.accounts (user_id, plan_id, subscription_status, current_period_end)
values ($1::uuid, 'pro', 'comp', `+end+`)
on conflict (user_id) do update set
  plan_id = excluded.plan_id, subscription_status = excluded.subscription_status,
  current_period_end = excluded.current_period_end`, id); err != nil {
			t.Fatal(err)
		}
	}
	w.sendDue(context.Background())
	if got := len(mailer.unsubscribeLinks(expired.email)); got == 0 {
		t.Fatal("a learner whose comp expired got no lifecycle mail")
	}
	if got := len(mailer.unsubscribeLinks(current.email)); got != 0 {
		t.Fatalf("a learner inside their comp was sold the plan (%d mails)", got)
	}
}

// A step that fell due while the account could not be mailed — a paid plan,
// an unproved address, the worker switched off — is moot by the time it can
// be. It must not go out late; a step inside the grace still does.
func TestAStepLongPastItsDueIsNotSentLate(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	stale := seedDripAccount(t, pool, 0, true)
	fresh := seedDripAccount(t, pool, 1, true)
	freshTimeline := seedDripAccount(t, pool, 2, true)
	timelineDue(t, pool, freshTimeline.id)
	if _, err := pool.Exec(context.Background(), `
update learn.learning_onboarding_drip
set recall_due_at = now() - interval '90 days', timeline_due_at = now() - interval '88 days'
where profile_id = $1::uuid`, stale.id); err != nil {
		t.Fatal(err)
	}
	w := dripTestWorker(pool, mailer, 5)

	w.sendDue(context.Background())

	for _, title := range []string{recallTitle, timelineTitle} {
		if got := mailer.attempts(stale.email, title); got != 0 {
			t.Errorf("%q went out %d times, months after it fell due", title, got)
		}
	}
	if got := mailer.deliveries(fresh.email, recallTitle); got != 1 {
		t.Errorf("recall inside the grace delivered %d times, want 1", got)
	}
	if got := mailer.deliveries(freshTimeline.email, timelineTitle); got != 1 {
		t.Errorf("timeline inside the grace delivered %d times, want 1", got)
	}
}

// The step grace keeps the day-two recall open until day five, so an account
// first mailable on day four (an address proved late, a paid plan ending, the
// worker switched back on) had both the recall and the timeline due, and got
// both in one pass, minutes apart. The timeline supersedes the recall: one
// mail, and the recall never follows.
func TestRecallAndTimelineDueTogetherSendOneMail(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	acct := seedDripAccount(t, pool, 0, false)
	// Signed up 100 hours ago; the address is proved only now.
	if _, err := pool.Exec(context.Background(), `
update learn.learning_onboarding_drip
set recall_due_at = now() - interval '52 hours', timeline_due_at = now() - interval '4 hours'
where profile_id = $1::uuid`, acct.id); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(context.Background(),
		`update identity.users set email_verified_at = now() where id = $1::uuid`, acct.id); err != nil {
		t.Fatal(err)
	}

	clock := time.Now().UTC()
	w := dripTestWorker(pool, mailer, 5)
	w.now = func() time.Time { return clock }
	w.sendDue(context.Background())

	if got := len(mailer.unsubscribeLinks(acct.email)); got != 1 {
		t.Fatalf("mails sent in one pass = %d, want 1", got)
	}
	if got := mailer.deliveries(acct.email, timelineTitle); got != 1 {
		t.Fatalf("timeline delivered %d times, want 1", got)
	}

	// The next day the recall is still inside its grace, but it is moot.
	clock = clock.Add(24 * time.Hour)
	w.sendDue(context.Background())
	if got := mailer.attempts(acct.email, recallTitle); got != 0 {
		t.Fatalf("the superseded recall went out %d times", got)
	}
}

// The calendar steps share the one-mail-per-day cap with every other lifecycle
// mail: a recall delivered today holds a timeline that falls due the same UTC
// day until the next one.
func TestTheTimelineWaitsForTheNextDayAfterTheRecall(t *testing.T) {
	pool := dripTestPool(t)
	mailer := newRecordingMailer(0)
	acct := seedDripAccount(t, pool, 0, true)
	clock := time.Now().UTC()
	if _, err := pool.Exec(context.Background(), `
update learn.learning_onboarding_drip
set recall_sent_at = $2, timeline_due_at = $2::timestamptz - interval '1 minute'
where profile_id = $1::uuid`, acct.id, clock); err != nil {
		t.Fatal(err)
	}
	w := dripTestWorker(pool, mailer, 5)
	w.now = func() time.Time { return clock }

	w.sendDue(context.Background())
	if got := mailer.attempts(acct.email, timelineTitle); got != 0 {
		t.Fatalf("timeline went out %d times on the recall's day", got)
	}
	clock = clock.Add(24 * time.Hour)
	w.sendDue(context.Background())
	if got := mailer.deliveries(acct.email, timelineTitle); got != 1 {
		t.Fatalf("timeline on the next day delivered %d times, want 1", got)
	}
}

func TestWinbackReachesALearnerWhoReturnedOnTheMailDayAndWentQuietAgain(t *testing.T) {
	pool := dripTestPool(t)
	ctx := context.Background()
	acct := seedDripAccount(t, pool, 0, true)
	if _, err := pool.Exec(ctx, `delete from learn.learning_onboarding_drip where profile_id = $1::uuid`, acct.id); err != nil {
		t.Fatal(err)
	}
	// Win-back sent eleven days ago at 01:00 UTC; the learner answered it the
	// same day at 02:00, then went quiet past the ten-day threshold.
	mailDay := time.Now().UTC().Truncate(24*time.Hour).AddDate(0, 0, -11)
	if _, err := pool.Exec(ctx, `
insert into learn.learning_lifecycle_mail (profile_id, kind, sent_on, sent_at)
values ($1::uuid, 'winback', $2::date, $3)`, acct.id, mailDay, mailDay.Add(time.Hour)); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.learning_activity_days (profile_id, day, kind, first_at, last_at, count)
values ($1::uuid, $2::date, 'recall', $3, $3, 1)`, acct.id, mailDay, mailDay.Add(2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	mailer := newRecordingMailer(0)
	if err := dripTestWorker(pool, mailer, 10000).sendWinback(ctx); err != nil {
		t.Fatal(err)
	}
	title, _, _, _ := winbackCopy(dripRecipient{})
	if got := mailer.attempts(acct.email, title); got != 1 {
		t.Fatalf("win-back attempts = %d, want 1: the return after the last mail opened a new quiet episode", got)
	}
}

// A pass longer than the pool's idle_session_timeout keeps the lock, and the
// connection goes back to the pool with the timeout it came with.
func TestSendLockOutlivesTheIdleSessionTimeout(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	cfg.ConnConfig.RuntimeParams["idle_session_timeout"] = "100"
	pool, err := pgxpool.NewWithConfig(t.Context(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	other, err := pgxpool.New(t.Context(), url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(other.Close)

	ran, err := (&Worker{pool: pool}).withSendLock(t.Context(), func(ctx context.Context) {
		time.Sleep(400 * time.Millisecond)
		second, err := (&Worker{pool: other}).withSendLock(ctx, func(context.Context) {})
		if err != nil || second {
			t.Errorf("second replica ran=%v err=%v while the first was still working", second, err)
		}
	})
	if err != nil || !ran {
		t.Fatalf("first replica ran=%v err=%v", ran, err)
	}
	var timeout string
	if err := pool.QueryRow(t.Context(), `show idle_session_timeout`).Scan(&timeout); err != nil || timeout != "100ms" {
		t.Fatalf("returned connection has idle_session_timeout %q, %v", timeout, err)
	}
	if again, err := (&Worker{pool: other}).withSendLock(t.Context(), func(context.Context) {}); err != nil || !again {
		t.Fatalf("after release ran=%v err=%v", again, err)
	}
}
