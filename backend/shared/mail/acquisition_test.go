package mail

import "testing"

func TestWithCampaignKeepsHashAndExistingQuery(t *testing.T) {
	t.Parallel()
	got := WithCampaign("/start#room", EmailDripCampaign)
	if got != "/start?utm_source=email&utm_medium=email&utm_campaign=email_drip#room" {
		t.Fatalf("room = %q", got)
	}
	got = WithCampaign("/pricing?offer=year", EmailDripCampaign)
	if got != "/pricing?offer=year&utm_source=email&utm_medium=email&utm_campaign=email_drip" {
		t.Fatalf("offer = %q", got)
	}
}
