package billing

import (
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func TestStripeClientsKeepConcurrentHandlerKeysSeparate(t *testing.T) {
	type request struct{ id, authorization string }
	requests := make(chan request, 2)
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimPrefix(r.URL.Path, "/v1/customers/")
		requests <- request{id: id, authorization: r.Header.Get("Authorization")}
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"id":%q,"object":"customer"}`, id)
	}))

	var wg sync.WaitGroup
	errors := make(chan error, 2)
	for _, tc := range []struct{ id, key string }{
		{id: "cus_first", key: "sk_test_first"},
		{id: "cus_second", key: "sk_test_second"},
	} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			h := NewHandler(nil, nil, config.Config{StripeSecretKey: tc.key})
			_, err := h.stripe.client.V1Customers.Retrieve(t.Context(), tc.id, &stripe.CustomerRetrieveParams{})
			errors <- err
		}()
	}
	wg.Wait()
	close(errors)
	for err := range errors {
		if err != nil {
			t.Fatal(err)
		}
	}
	for range 2 {
		got := <-requests
		if want := "Bearer sk_test_" + strings.TrimPrefix(got.id, "cus_"); got.authorization != want {
			t.Fatalf("%s used the wrong Stripe key", got.id)
		}
	}
}
