package app

import (
	"context"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/feedback"
	"github.com/LinearBits/linear-bits/shared/mail"
)

type platformReportBasicDeliverer struct{}

func (platformReportBasicDeliverer) Available() bool { return true }
func (platformReportBasicDeliverer) Send(context.Context, string, string, string) error {
	return nil
}

func TestPlatformReportMailerRequiresIdempotentTransport(t *testing.T) {
	if (platformReportMailAdapter{}).Available() {
		t.Fatal("nil mail service reported available")
	}
	basic := mail.NewService(platformReportBasicDeliverer{}, mail.Config{From: "reports@example.com"})
	if (platformReportMailAdapter{svc: basic}).Available() {
		t.Fatal("basic SMTP-like transport reported durable report support")
	}
	resend := mail.NewService(mail.NewResendSender("re_test", "reports@example.com"), mail.Config{From: "reports@example.com"})
	if !(platformReportMailAdapter{svc: resend}).Available() {
		t.Fatal("idempotency-capable transport was rejected")
	}
}

func TestSupportReplyNotificationIsCompleteAndProfessional(t *testing.T) {
	got := supportReplyNotification(feedback.SupportReplyMail{
		Reference:   "FB-2K4M",
		Subject:     "Replay stalls on the third step",
		OriginalMsg: "The replay freezes on Safari.",
		ReplyBody:   "We shipped a fix this morning. A refresh should clear the issue.",
		ThreadURL:   "https://linearbits.com/support/FB-2K4M",
	})

	if got.Title != "Re: Replay stalls on the third step" {
		t.Fatalf("title = %q", got.Title)
	}
	for _, want := range []string{
		"An update from LinearBits Support",
		"We shipped a fix this morning",
		"Your original message",
		"> The replay freezes on Safari.",
		"Support reference: FB-2K4M",
		"Thank you for helping us make LinearBits better.",
	} {
		if !strings.Contains(got.Message, want) {
			t.Errorf("message missing %q: %s", want, got.Message)
		}
	}
	if got.ActionText != "Continue the conversation" || got.ActionURL == "" {
		t.Fatalf("action = %q %q", got.ActionText, got.ActionURL)
	}
}

func TestSupportReplyNotificationFallsBackWithoutReference(t *testing.T) {
	got := supportReplyNotification(feedback.SupportReplyMail{ReplyBody: "Thanks for writing."})
	if got.Title != "We replied to your message" {
		t.Fatalf("title = %q", got.Title)
	}
	if strings.Contains(got.Message, "Support reference:") {
		t.Fatalf("message invented a reference: %s", got.Message)
	}
}

func TestQuoteExcerptTruncatesOnRuneBoundary(t *testing.T) {
	got := quoteExcerpt(strings.Repeat("é", 700), 600)
	if !utf8.ValidString(got) {
		t.Fatalf("excerpt is not valid UTF-8: %q", got)
	}
	if want := "> " + strings.Repeat("é", 600) + "…"; got != want {
		t.Fatalf("excerpt = %q, want 600 runes plus an ellipsis", got)
	}
}

func TestSupportStatusCatalogCoversEveryStatus(t *testing.T) {
	ids := map[string]bool{}
	for _, spec := range mail.Messages() {
		ids[spec.ID] = true
	}
	for status := range feedbackStatusCopy {
		if !ids["support_status_"+status] {
			t.Errorf("missing email preview for support status %s", status)
		}
	}
}

func TestBuildDripNotificationTailorsChromeAndProblemsPerStep(t *testing.T) {
	steps := []struct {
		step          string
		ranCode       bool
		wantHero      string
		wantSecondary string
		wantProblems  bool
	}{
		{"recall", false, mail.HeroMemory, "/learn/memory", true},
		{"timeline", false, mail.HeroWhiteboard, "/interviews", true},
		{"day7", false, mail.HeroChallenge, "/learn/dojo", true},
		{"day7", true, mail.HeroChallenge, "/learn/dojo", true},
		{"day14", true, mail.HeroDojo, "/learn/plans", true},
		{"winback", true, mail.HeroMemory, "/learn/dojo", true},
		{"quota", true, mail.HeroProgress, "/learn/memory/rooms", false},
		{"year", true, mail.HeroBilling, "", false},
	}
	for _, tc := range steps {
		got := buildDripNotification(
			"https://linearbits.com", tc.step, tc.ranCode,
			"Title", "Body", "https://linearbits.com/learn", "Open",
			"https://linearbits.com/api/learning-drip/unsubscribe?token=t",
		)
		if got.Hero != tc.wantHero {
			t.Errorf("step %s ran=%v: hero = %q, want %q", tc.step, tc.ranCode, got.Hero, tc.wantHero)
		}
		if got.Preheader == "" {
			t.Errorf("step %s ran=%v: expected custom preheader", tc.step, tc.ranCode)
		}
		if tc.wantSecondary != "" && !strings.Contains(got.SecondaryURL, tc.wantSecondary) {
			t.Errorf("step %s ran=%v: secondary = %q, want %q", tc.step, tc.ranCode, got.SecondaryURL, tc.wantSecondary)
		}
		if tc.wantProblems && len(got.Problems) == 0 {
			t.Errorf("step %s ran=%v: expected curated problems", tc.step, tc.ranCode)
		}
		if !tc.wantProblems && len(got.Problems) != 0 {
			t.Errorf("step %s ran=%v: unexpected problem list on focused billing/quota mail", tc.step, tc.ranCode)
		}
	}
}
