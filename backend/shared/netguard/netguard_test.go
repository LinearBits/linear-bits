package netguard

import (
	"net"
	"testing"
)

func TestIsBlockedIP(t *testing.T) {
	blocked := []string{
		"127.0.0.1",
		"10.0.0.1",
		"172.16.5.4",
		"192.168.1.1",
		"169.254.169.254",
		"100.64.0.1",
		"100.100.100.200",
		"0.0.0.0",
		"0.1.2.3",
		"192.0.0.1",
		"198.18.0.1",
		"224.0.0.1",
		"240.0.0.1",
		"255.255.255.255",
		"::1",
		"::",
		"fe80::1",
		"fc00::1",
		"fd00:ec2::254",
		"64:ff9b::127.0.0.1",
		"64:ff9b:1::1",
		"2002:7f00:0001::1",
		"2001::1",
		"ff02::1",
		"::ffff:127.0.0.1",
		"::ffff:169.254.169.254",
		"::ffff:100.64.0.1",
	}
	for _, s := range blocked {
		ip := net.ParseIP(s)
		if !IsBlockedIP(ip) {
			t.Errorf("expected %s to be blocked", s)
		}
		if IsPublicIP(ip) {
			t.Errorf("expected %s not to be public", s)
		}
	}
	if !IsBlockedIP(nil) {
		t.Error("expected nil IP to be blocked (fail closed)")
	}

	allowed := []string{
		"1.1.1.1",
		"8.8.8.8",
		"93.184.216.34",
		"2606:4700:4700::1111",
		"203.0.113.10", // TEST-NET allowed by IsBlockedIP, flagged by IsDocumentationIP
	}
	for _, s := range allowed {
		ip := net.ParseIP(s)
		if IsBlockedIP(ip) {
			t.Errorf("expected %s to be allowed by IsBlockedIP", s)
		}
	}
}

func TestIsDocumentationIP(t *testing.T) {
	for _, s := range []string{"192.0.2.1", "198.51.100.7", "203.0.113.42", "2001:db8::1", "::ffff:203.0.113.42"} {
		if !IsDocumentationIP(net.ParseIP(s)) {
			t.Errorf("expected %s to be recognized as documentation IP", s)
		}
	}
	if IsDocumentationIP(net.ParseIP("8.8.8.8")) {
		t.Error("expected 8.8.8.8 not to be a documentation IP")
	}
}
