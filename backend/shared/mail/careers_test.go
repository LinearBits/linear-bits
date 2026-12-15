package mail

import (
	"context"
	"strings"
	"testing"
)

func TestCareersDomainConfigurationRetainsReceiveOnlyAliases(t *testing.T) {
	t.Setenv("APP_URL", "https://linearbits.com")
	t.Setenv("CAREERS_MAIL_DOMAIN", "")
	t.Setenv("APPLY_MAIL_DOMAIN", "")
	for _, tc := range []struct{ career, legacy, want, receive string }{
		{"", "", "careers.linearbits.com", "apply.linearbits.com"},
		{"", "apply.example.com", "careers.example.com", "apply.example.com"},
		{"careers.new.example", "apply.old.example", "careers.new.example", "apply.old.example"},
		{"apply.example.com", "", "careers.example.com", "apply.linearbits.com"},
	} {
		t.Setenv("CAREERS_MAIL_DOMAIN", tc.career)
		t.Setenv("APPLY_MAIL_DOMAIN", tc.legacy)
		svc := NewService(nil, ConfigFromEnv())
		if svc.ApplyMailDomain() != tc.want {
			t.Errorf("preferred=%s want=%s", svc.ApplyMailDomain(), tc.want)
		}
		domains := svc.InboundMailDomains()
		if len(domains) != 2 || domains[1] != tc.receive {
			t.Errorf("receive domains=%v", domains)
		}
	}
}

func TestSelfHostedCareersMailRequiresOperatorDomains(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	t.Setenv("CAREERS_MAIL_DOMAIN", "")
	t.Setenv("APPLY_MAIL_DOMAIN", "")
	svc := NewService(nil, ConfigFromEnv())
	if svc.ApplyMailDomain() != "" || len(svc.InboundMailDomains()) != 0 {
		t.Fatal("unconfigured instance inherited a mail domain")
	}

	t.Setenv("CAREERS_MAIL_DOMAIN", "careers.example.test")
	svc = NewService(nil, ConfigFromEnv())
	domains := svc.InboundMailDomains()
	if len(domains) != 1 || domains[0] != "careers.example.test" {
		t.Fatalf("unexpected inbound domains: %v", domains)
	}
}

func TestRetiredApplySenderCannotReachTransport(t *testing.T) {
	sender := &basicDeliverer{}
	svc := NewService(sender, Config{From: "notifications@example.com"})
	for _, params := range []SendParams{
		{From: `"Ada" <ada@apply.linearbits.com>`, To: "hr@example.com", Subject: "Application", Text: "hello"},
		{From: "ada@careers.linearbits.com", ReplyTo: "ada@APPLY.linearbits.com", To: "hr@example.com", Subject: "Application", Text: "hello"},
	} {
		if _, err := svc.SendFrom(context.Background(), params); err == nil || !strings.Contains(err.Error(), "careers") {
			t.Fatalf("unexpected error %v", err)
		}
	}
	if sender.calls != 0 {
		t.Fatal("legacy sender reached transport")
	}
}
