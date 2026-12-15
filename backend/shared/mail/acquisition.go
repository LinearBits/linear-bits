package mail

import "strings"

// EmailDripCampaign is the closed first-touch name reserved for mailed links.
const EmailDripCampaign = "email_drip"

// WithCampaign puts closed-set UTM params on an app path. A hash stays last.
func WithCampaign(path, campaign string) string {
	if strings.TrimSpace(campaign) == "" {
		campaign = EmailDripCampaign
	}
	path = strings.TrimSpace(path)
	if path == "" {
		path = "/"
	}
	hash := ""
	if i := strings.IndexByte(path, '#'); i >= 0 {
		hash = path[i:]
		path = path[:i]
	}
	sep := "?"
	if strings.Contains(path, "?") {
		sep = "&"
	}
	return path + sep + "utm_source=email&utm_medium=email&utm_campaign=" + campaign + hash
}
