package engagement

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
	"github.com/LinearBits/linear-bits/shared/httproute"
	"github.com/LinearBits/linear-bits/shared/httputil"
	"github.com/LinearBits/linear-bits/shared/pgkit"
)

// WithProductUpdateOrigins configures the app links in templates and API links in sent emails.
func WithProductUpdateOrigins(appURL, apiURL string) HandlerOption {
	return func(h *Handler) {
		h.productUpdateAppURL = strings.TrimRight(strings.TrimSpace(appURL), "/")
		h.productUpdateAPIURL = strings.TrimRight(strings.TrimSpace(apiURL), "/")
	}
}

func (h *Handler) canDeliverProductUpdates() bool {
	return h != nil && h.productUpdateDeliveryWired && h.productUpdateAPIURL != ""
}

type productUpdateCampaign struct {
	ID         string    `json:"id"`
	Subject    string    `json:"subject"`
	Body       string    `json:"body"`
	Status     string    `json:"status"`
	Recipients int       `json:"recipients"`
	Delivered  int       `json:"delivered"`
	CreatedAt  time.Time `json:"createdAt"`
	LastError  string    `json:"lastError,omitempty"`
}

type productUpdateView struct {
	EligibleRecipients int                     `json:"eligibleRecipients"`
	DeliveryAvailable  bool                    `json:"deliveryAvailable"`
	Campaigns          []productUpdateCampaign `json:"campaigns"`
}

type productUpdateInput struct {
	ID      string `json:"id"`
	Subject string `json:"subject"`
	Body    string `json:"body"`
}

func (h *Handler) registerProductUpdateRoutes(mux httproute.Router) {
	mux.HandleFunc("GET /api/admin/engagement/product-updates", h.handleGetProductUpdates)
	mux.HandleFunc("POST /api/admin/engagement/product-updates", h.handlePostProductUpdates)
	h.registerProductUpdateStarterRoutes(mux)
}

func (h *Handler) handleGetProductUpdates(w http.ResponseWriter, r *http.Request) {
	if _, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner); !ok {
		return
	}
	out, err := h.productUpdateView(r.Context())
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "product updates unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusOK, out)
}

// productUpdateEmailBody is the whole text one recipient gets: the reviewed
// message, unchanged, then their own unsubscribe link.
func productUpdateEmailBody(message, unsubscribe string) string {
	return message + "\n\nStop product updates: " + unsubscribe + "\n"
}

// productUpdateFault says what is wrong with a campaign, or "" when it can be
// queued. Lengths are characters, as the table's checks count them.
func productUpdateFault(in productUpdateInput) string {
	if !pgkit.IsCanonicalUUID(in.ID) {
		return "invalid product update id"
	}
	in.Subject = strings.TrimSpace(in.Subject)
	in.Body = strings.TrimSpace(in.Body)
	if n := utf8.RuneCountInString(in.Subject); n == 0 || n > 240 || strings.ContainsAny(in.Subject, "\r\n") {
		return "subject must be one line of 1 to 240 characters"
	}
	if n := utf8.RuneCountInString(in.Body); n < 10 || n > 8000 {
		return "body must be 10 to 8000 characters"
	}
	return ""
}

// templateBlank is a value a template still asks for: {{feature}} or [[Feature]].
var templateBlank = regexp.MustCompile(`\{\{[^{}\n]*\}\}|\[\[[^\[\]\n]+\]\]`)

func (h *Handler) handlePostProductUpdates(w http.ResponseWriter, r *http.Request) {
	actor, ok := h.adminProfileWith(w, r, (*identitykit.Profile).IsPlatformOwner)
	if !ok {
		return
	}
	if !sameOriginEngagement(r) {
		httputil.WriteErr(w, http.StatusForbidden, "same-origin request required")
		return
	}
	if !h.canDeliverProductUpdates() {
		httputil.WriteErr(w, http.StatusServiceUnavailable, "product update delivery unavailable")
		return
	}
	var in productUpdateInput
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&in); err != nil {
		httputil.WriteDecodeErr(w, err, "invalid product update", "the update is too long to send; shorten the body")
		return
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		httputil.WriteErr(w, http.StatusBadRequest, "invalid product update")
		return
	}
	if fault := productUpdateFault(in); fault != "" {
		httputil.WriteErr(w, http.StatusBadRequest, fault)
		return
	}
	in.Subject, in.Body = strings.TrimSpace(in.Subject), strings.TrimSpace(in.Body)
	// A sent email cannot be called back, so a blank is refused here as well as in the composer.
	if blank := templateBlank.FindString(in.Subject + "\n" + in.Body); blank != "" {
		httputil.WriteErr(w, http.StatusBadRequest, "fill in "+blank+" before you send this")
		return
	}
	stored, err := h.createProductUpdateCampaign(r.Context(), actor, r, in)
	if errors.Is(err, errProductUpdateConflict) {
		httputil.WriteErr(w, http.StatusConflict, "campaign id already belongs to different content")
		return
	}
	if errors.Is(err, errProductUpdateAudit) {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusInternalServerError, "product update audit failed")
		return
	}
	if err != nil {
		httputil.LogAndWriteErrForRequest(w, r, err, http.StatusServiceUnavailable, "product update unavailable")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	httputil.WriteJSON(w, http.StatusAccepted, stored)
}

type productCampaignClaim struct {
	ID         string
	Subject    string
	Body       string
	Cursor     *string
	LeaseToken string
	Attempts   int
}

type productRecipient struct{ ID, Token, Email, Timezone string }

func (h *Handler) prepareProductCampaign(ctx context.Context, c productCampaignClaim) error {
	cursor := c.Cursor
	if h.productUpdateAPIURL == "" {
		return errors.New("API_PUBLIC_URL must be configured before sending product updates")
	}
	for page := 0; page < 100; page++ {
		recipients, nextCursor, hasMore, err := h.listProductRecipients(ctx, cursor)
		if err != nil {
			return err
		}
		if len(recipients) > 0 {
			batch := make([]notificationemail.ResolvedEntry, 0, len(recipients))
			for _, recipient := range recipients {
				unsubscribe := h.productUpdateAPIURL + "/api/learning-email/unsubscribe?token=" + url.QueryEscape(recipient.Token)
				// One unreadable stored timezone would fail the whole page, and with
				// it every later one. An immediate mail does not depend on it.
				timezone := recipient.Timezone
				if _, err := notificationemail.LoadLocation(timezone); err != nil {
					timezone = "UTC"
				}
				body := productUpdateEmailBody(c.Body, unsubscribe)
				batch = append(batch, notificationemail.ResolvedEntry{
					Params: notificationemail.Params{
						ProfileID: recipient.ID, Workspace: notificationemail.WorkspaceCandidate,
						Event:     notificationemail.EventProductUpdates,
						DedupeKey: "product-update:" + c.ID, Subject: c.Subject, Body: body,
						ListUnsubscribeURL: unsubscribe,
					},
					ToAddress: recipient.Email,
					Cadence:   "immediate",
					Timezone:  timezone,
				})
			}
			if err = h.enqueueProductCampaignBatch(ctx, batch); err != nil {
				return err
			}
		}
		if nextCursor == "" {
			return h.markProductCampaignPrepared(ctx, c.ID, c.LeaseToken)
		}
		if err = h.advanceProductCampaignCursor(ctx, c.ID, c.LeaseToken, nextCursor); err != nil {
			return err
		}
		last := nextCursor
		cursor = &last
		if !hasMore {
			return h.markProductCampaignPrepared(ctx, c.ID, c.LeaseToken)
		}
	}
	return h.requeueProductCampaign(ctx, c.ID, c.LeaseToken)
}

func (h *Handler) RunProductUpdateWorker(ctx context.Context) {
	if !h.canDeliverProductUpdates() {
		return
	}
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	for {
		cycleCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
		for i := 0; i < 5; i++ {
			c, ok, err := h.claimNextProductCampaign(cycleCtx)
			if err != nil {
				slog.WarnContext(ctx, "product campaign claim failed", "error", err)
				break
			}
			if !ok {
				break
			}
			if err = h.prepareProductCampaign(cycleCtx, c); err != nil {
				slog.WarnContext(ctx, "product campaign preparation failed", "error", err)
				h.failProductCampaign(cycleCtx, c, err)
			}
		}
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
