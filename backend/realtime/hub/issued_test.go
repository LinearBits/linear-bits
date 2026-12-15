package hub

import (
	"fmt"
	"testing"
	"time"
)

func TestFreshCodeForReservesTheCodeToItsIssuer(t *testing.T) {
	h := New()
	code := h.FreshCodeFor("profile-a")
	if len(code) != MaxRoomCodeLength {
		t.Fatalf("code %q: want %d chars", code, MaxRoomCodeLength)
	}
	if issuer, ok := h.IssuedTo(code); !ok || issuer != "profile-a" {
		t.Fatalf("IssuedTo = %q, %v; want profile-a, true", issuer, ok)
	}
	if _, ok := h.IssuedTo("NEVERISSUED1"); ok {
		t.Fatal("an unminted code reported an issuer")
	}
}

func TestFreshCodeForAGuestReservesNothing(t *testing.T) {
	h := New()
	code := h.FreshCodeFor("")
	if code == "" {
		t.Fatal("guest got no code")
	}
	if _, ok := h.IssuedTo(code); ok {
		t.Fatal("a guest code was reserved")
	}
	if n := h.issued.size(); n != 0 {
		t.Fatalf("guest mint grew the reservation map to %d", n)
	}
}

func TestIssuedCodeExpires(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	h := New()
	h.issued.now = func() time.Time { return now }
	code := h.FreshCodeFor("profile-a")
	now = now.Add(IssuedCodeTTL - time.Second)
	if _, ok := h.IssuedTo(code); !ok {
		t.Fatal("reservation dropped before its TTL")
	}
	now = now.Add(2 * time.Second)
	if _, ok := h.IssuedTo(code); ok {
		t.Fatal("reservation outlived its TTL")
	}
	if n := h.issued.size(); n != 0 {
		t.Fatalf("expired reservation kept: size=%d", n)
	}
}

func TestIssuedCodeIsNotReassignedToAnotherIssuer(t *testing.T) {
	var c issuedCodes
	if !c.remember("CODE12345678", "profile-a") {
		t.Fatal("first reservation refused")
	}
	if c.remember("CODE12345678", "profile-b") {
		t.Fatal("a live reservation was handed to another profile")
	}
	if !c.remember("CODE12345678", "profile-a") {
		t.Fatal("re-reserving for the same issuer was refused")
	}
	if issuer, _ := c.issuer("CODE12345678"); issuer != "profile-a" {
		t.Fatalf("issuer = %q, want profile-a", issuer)
	}
}

func TestIssuedCodesStayBounded(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	c := issuedCodes{now: func() time.Time { return now }}
	for i := 0; i < maxIssuedCodes; i++ {
		now = now.Add(time.Millisecond)
		c.remember(fmt.Sprintf("C%011d", i), fmt.Sprintf("p%d", i%1000))
	}
	now = now.Add(time.Millisecond)
	c.remember("NEWEST000000", "p")
	if n := c.size(); n != maxIssuedCodes {
		t.Fatalf("size = %d, want the cap %d", n, maxIssuedCodes)
	}
	if _, ok := c.issuer(fmt.Sprintf("C%011d", 0)); ok {
		t.Fatal("the oldest reservation survived a full map")
	}
	if _, ok := c.issuer("NEWEST000000"); !ok {
		t.Fatal("the newest reservation was dropped")
	}

	// Once everything has expired, a full map sheds all of it at the next insert.
	now = now.Add(IssuedCodeTTL)
	c.remember("AFTERTTL0000", "p")
	if n := c.size(); n != 1 {
		t.Fatalf("size after expiry = %d, want 1", n)
	}
}

func TestIssuedCodesCapOneIssuer(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	c := issuedCodes{now: func() time.Time { return now }}
	c.remember("OTHER0000000", "victim")
	for i := 0; i < maxIssuedCodesPerIssuer*3; i++ {
		now = now.Add(time.Millisecond)
		c.remember(fmt.Sprintf("A%011d", i), "abuser")
	}
	if n := c.size(); n != maxIssuedCodesPerIssuer+1 {
		t.Fatalf("size = %d, want %d", n, maxIssuedCodesPerIssuer+1)
	}
	if _, ok := c.issuer("OTHER0000000"); !ok {
		t.Fatal("another issuer's live reservation was evicted")
	}
	if _, ok := c.issuer(fmt.Sprintf("A%011d", maxIssuedCodesPerIssuer*3-1)); !ok {
		t.Fatal("the abuser's newest reservation was dropped")
	}
}
