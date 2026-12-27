package mail

import (
	"context"
	"net"
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestSMTPMessageEmitsExactlyTheRFC8058Headers(t *testing.T) {
	const unsubscribeURL = "https://api.example.com/api/learning-reminders/unsubscribe?token=opaque"
	message, err := buildSMTPMessage(
		"from@example.com", "to@example.com", "Your review", "<p>Body</p>", "Body", unsubscribeURL, "",
	)
	if err != nil {
		t.Fatal(err)
	}
	headerBlock := strings.SplitN(message, "\r\n\r\n", 2)[0]
	var got []string
	for _, line := range strings.Split(headerBlock, "\r\n") {
		if strings.HasPrefix(line, "List-") {
			got = append(got, line)
		}
	}
	want := []string{
		"List-Unsubscribe: <" + unsubscribeURL + ">",
		"List-Unsubscribe-Post: List-Unsubscribe=One-Click",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("SMTP list headers = %#v, want %#v", got, want)
	}
}

func TestSMTPMessageRejectsUnsafeListUnsubscribeURL(t *testing.T) {
	_, err := buildSMTPMessage(
		"from@example.com", "to@example.com", "Your review", "<p>Body</p>", "Body",
		"https://api.example.com/unsubscribe?token=opaque\r\nBcc: attacker@example.com", "",
	)
	if err == nil {
		t.Fatal("expected header injection to be rejected")
	}
}

func TestSMTPMessageCarriesOnlyABareReplyTo(t *testing.T) {
	message, err := buildSMTPMessage(
		"from@example.com", "ops@example.com", "Contact form", "<p>Hi</p>", "Hi", "", `"Ada" <ada@example.com>`,
	)
	if err != nil {
		t.Fatal(err)
	}
	headerBlock := strings.SplitN(message, "\r\n\r\n", 2)[0]
	if !strings.Contains(headerBlock, "\r\nReply-To: ada@example.com\r\n") {
		t.Fatalf("reply-to header missing or not bare:\n%s", headerBlock)
	}
	for _, bad := range []string{"ada@example.com\r\nBcc: x@example.com", "not an address", "a@example.com, b@example.com"} {
		if _, err := buildSMTPMessage("from@example.com", "ops@example.com", "s", "<p>b</p>", "b", "", bad); err == nil {
			t.Fatalf("reply-to %q was accepted", bad)
		}
	}
}

func TestSMTPSenderHonorsContextCancellationOnPort465AndMidSession(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()

	// Accept sockets and hold them silent so TLS handshake / SMTP banner would hang until deadline.
	accepted := make(chan net.Conn, 4)
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			accepted <- c
		}
	}()
	t.Cleanup(func() {
		for {
			select {
			case c := <-accepted:
				_ = c.Close()
			default:
				return
			}
		}
	})

	_, portStr, _ := net.SplitHostPort(ln.Addr().String())
	var port int
	for _, ch := range portStr {
		port = port*10 + int(ch-'0')
	}

	// 1. Pre-canceled context on implicit TLS port 465 must abort without dialing/stalling.
	canceledCtx, cancelNow := context.WithCancel(context.Background())
	cancelNow()
	s465 := NewSMTPSender(Config{Host: "127.0.0.1", Port: 465, From: "from@example.com"})
	start := time.Now()
	if err := s465.Send(canceledCtx, "to@example.com", "Hi", "<p>Hi</p>"); err == nil {
		t.Fatal("expected canceled port-465 Send to fail")
	}
	if elapsed := time.Since(start); elapsed > time.Second {
		t.Fatalf("port-465 Send ignored canceled context and blocked for %s", elapsed)
	}

	// 2. Active SMTP session canceled 40ms after connect must abort promptly instead of waiting 15s.
	midCtx, cancelMid := context.WithTimeout(context.Background(), 40*time.Millisecond)
	defer cancelMid()
	sLoop := NewSMTPSender(Config{Host: "127.0.0.1", Port: port, From: "from@example.com"})
	start = time.Now()
	if err := sLoop.Send(midCtx, "to@example.com", "Hi", "<p>Hi</p>"); err == nil {
		t.Fatal("expected mid-session canceled Send to fail")
	}
	if elapsed := time.Since(start); elapsed > 2*time.Second {
		t.Fatalf("active SMTP session ignored context cancellation and blocked for %s", elapsed)
	}
}

func TestSMTPMessageEncodesNonASCIIDisplayNames(t *testing.T) {
	message, err := buildSMTPMessage(`LinearBits <from@example.com>`, `"محمد" <ops@example.com>`, "s", "<p>b</p>", "b", "", "")
	if err != nil {
		t.Fatal(err)
	}
	headerBlock := strings.SplitN(message, "\r\n\r\n", 2)[0]
	if !strings.Contains(headerBlock, "To: =?utf-8?q?") || !strings.Contains(headerBlock, "<ops@example.com>") {
		t.Fatalf("display name is not RFC 2047 encoded:\n%s", headerBlock)
	}
	if !strings.Contains(headerBlock, "From: LinearBits <from@example.com>\r\n") {
		t.Fatalf("a plain ASCII sender was rewritten:\n%s", headerBlock)
	}
}
