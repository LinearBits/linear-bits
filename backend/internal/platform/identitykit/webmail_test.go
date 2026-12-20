package identitykit

import "testing"

func TestIsWebmailDomain(t *testing.T) {
	for _, domain := range []string{
		"gmail.com", "yahoo.de", "yahoo.co.jp", "hotmail.it", "live.nl", "outlook.com.br", "proton.me",
		"comcast.net", "btinternet.com", "t-online.de", "wp.pl", "foxmail.com", "me.com",
	} {
		if !IsWebmailDomain(domain) {
			t.Errorf("%s would let strangers join a company", domain)
		}
	}
	for _, domain := range []string{"acme.com", "yahoo.acme-corp.com", "mylive.com", "gmail.acme.example", "bt.com", "linearbits.com", ""} {
		if IsWebmailDomain(domain) {
			t.Errorf("%s is a company's own domain", domain)
		}
	}
}
