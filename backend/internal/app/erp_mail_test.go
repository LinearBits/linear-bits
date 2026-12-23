package app

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/mail"
)

func TestERPMailMessageSenderCarriesTheWholeMessage(t *testing.T) {
	var got map[string]any
	var key string
	resend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key = r.Header.Get("Idempotency-Key")
		if err := json.NewDecoder(r.Body).Decode(&got); err != nil {
			t.Error(err)
		}
		_, _ = w.Write([]byte(`{"id":"re_1"}`))
	}))
	defer resend.Close()
	cfg := mail.Config{From: "LinearBits <no-reply@example.com>", ResendAPIKey: "re_test", ResendAPIBaseURL: resend.URL}
	svc := mail.NewService(mail.NewDeliverer(cfg), cfg)
	if !svc.SupportsExplicitFrom() {
		t.Fatal("the Resend transport no longer takes an explicit sender")
	}
	id, err := erpMailMessageSender(svc)(context.Background(), erp.MailMessage{
		To: "mona@example.com", FromName: "Nile Repairs", ReplyTo: "shop@example.com", Subject: "TKT-1",
		HTML: "<p>Fixed</p>", Text: "Fixed", IdempotencyKey: "erp-mail:1:0",
		Attachments: []erp.MailAttachment{{Filename: "booking.ics", ContentType: "text/calendar", Content: []byte("x")}},
	})
	if err != nil || id != "re_1" {
		t.Fatalf("id=%q err=%v", id, err)
	}
	if got["from"] != `"Nile Repairs" <no-reply@example.com>` || got["reply_to"] != "shop@example.com" || got["text"] != "Fixed" || key != "erp-mail:1:0" {
		t.Fatalf("payload = %v, key = %q", got, key)
	}
	if files, _ := got["attachments"].([]any); len(files) != 1 {
		t.Fatalf("attachments = %v", got["attachments"])
	}
}
