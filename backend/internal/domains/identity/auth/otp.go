package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/shared/egress"
)

const twilioVerifyBaseURL = "https://verify.twilio.com/v2"

type OTPProvider interface {
	Enabled() bool
	Start(context.Context, string, string) (string, error)
	Check(context.Context, string, string) (bool, error)
}

type twilioVerifyProvider struct {
	accountSID string
	authToken  string
	serviceSID string
	client     *http.Client
	baseURL    string
}

type twilioVerifyHTTPError struct {
	status int
}

func (e *twilioVerifyHTTPError) Error() string {
	return fmt.Sprintf("Twilio Verify returned status %d", e.status)
}

var twilioVerifyHTTPClient = egress.NewClient(egress.Options{
	Name:       "twilio_verify",
	Timeout:    12 * time.Second,
	NoRedirect: true,
})

func newTwilioVerifyProviderFromEnv() OTPProvider {
	tw := config.LoadTwilio()
	provider := &twilioVerifyProvider{
		accountSID: tw.AccountSID,
		authToken:  tw.AuthToken,
		serviceSID: tw.VerifyService,
		baseURL:    twilioVerifyBaseURL,
		client:     twilioVerifyHTTPClient,
	}
	if !provider.Enabled() {
		configured := provider.accountSID != "" || provider.authToken != "" || provider.serviceSID != "" || config.Enabled("TWILIO_VERIFY_WHATSAPP_ENABLED")
		if configured {
			missing := make([]string, 0, 3)
			if provider.accountSID == "" {
				missing = append(missing, "TWILIO_ACCOUNT_SID")
			}
			if provider.authToken == "" {
				missing = append(missing, "TWILIO_AUTH_TOKEN")
			}
			if provider.serviceSID == "" {
				missing = append(missing, "TWILIO_VERIFY_SERVICE_SID")
			}
			slog.Warn("auth: phone sign-in disabled due to incomplete Twilio Verify configuration", "missing", strings.Join(missing, ","))
		}
		return nil
	}
	return provider
}

func (p *twilioVerifyProvider) Enabled() bool {
	return p != nil && p.accountSID != "" && p.authToken != "" && p.serviceSID != ""
}

func (p *twilioVerifyProvider) Start(ctx context.Context, phone, channel string) (string, error) {
	values := url.Values{"To": {phone}, "Channel": {channel}}
	var response struct {
		SID    string `json:"sid"`
		Status string `json:"status"`
	}
	endpoint := strings.TrimRight(p.baseURL, "/") + "/Services/" + url.PathEscape(p.serviceSID) + "/Verifications"
	if err := p.postForm(ctx, endpoint, values, &response); err != nil {
		return "", err
	}
	if strings.TrimSpace(response.SID) == "" {
		return "", fmt.Errorf("verification provider omitted verification SID")
	}
	if !strings.EqualFold(strings.TrimSpace(response.Status), "pending") {
		return "", fmt.Errorf("verification provider returned unexpected verification status")
	}
	return response.SID, nil
}

func (p *twilioVerifyProvider) Check(ctx context.Context, providerChallengeID, code string) (bool, error) {
	values := url.Values{"VerificationSid": {providerChallengeID}, "Code": {code}}
	var response struct {
		Status string `json:"status"`
		Valid  bool   `json:"valid"`
	}
	endpoint := strings.TrimRight(p.baseURL, "/") + "/Services/" + url.PathEscape(p.serviceSID) + "/VerificationCheck"
	if err := p.postForm(ctx, endpoint, values, &response); err != nil {
		var httpErr *twilioVerifyHTTPError
		if errors.As(err, &httpErr) && httpErr.status == http.StatusNotFound {
			return false, nil
		}
		return false, err
	}
	return response.Valid && strings.EqualFold(response.Status, "approved"), nil
}

func (p *twilioVerifyProvider) postForm(ctx context.Context, endpoint string, values url.Values, out any) error {
	//nolint:gosec // G704: endpoint is constructed from configured provider baseURL and PathEscape'd SID.
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(values.Encode()))
	if err != nil {
		return err
	}
	request.SetBasicAuth(p.accountSID, p.authToken)
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	request.Header.Set("Accept", "application/json")
	//nolint:gosec // G704: endpoint is constructed from configured provider baseURL and PathEscape'd SID.
	response, err := p.client.Do(request)
	if err != nil {
		return fmt.Errorf("verification provider request: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return &twilioVerifyHTTPError{status: response.StatusCode}
	}
	decoder := json.NewDecoder(io.LimitReader(response.Body, 1<<20))
	if err := decoder.Decode(out); err != nil {
		return fmt.Errorf("decode Twilio Verify response: %w", err)
	}
	return nil
}

var e164Pattern = regexp.MustCompile(`^\+[1-9][0-9]{7,14}$`)

func normalizePhoneE164(raw string) (string, bool) {
	var normalized strings.Builder
	for i, r := range strings.TrimSpace(raw) {
		switch {
		case r >= '0' && r <= '9':
			normalized.WriteRune(r)
		case r == '+' && i == 0:
			normalized.WriteRune(r)
		case r == ' ' || r == '-' || r == '(' || r == ')' || r == '.':
			continue
		default:
			return "", false
		}
	}
	phone := normalized.String()
	return phone, e164Pattern.MatchString(phone)
}

func validOTPCode(code string) bool {
	if len(code) < 4 || len(code) > 10 {
		return false
	}
	for _, r := range code {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}
