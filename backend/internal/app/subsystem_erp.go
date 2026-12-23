package app

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/enterprise/erpbridge"
	"github.com/LinearBits/linear-bits/internal/domains/identity/auth"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/domainevents"
	"github.com/LinearBits/linear-bits/internal/platform/observability"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
	"github.com/LinearBits/linear-bits/shared/mail"
)

// openERPSubsystem conditionally boots the in-process Linear ERP runtime on
// Pad's database. It also reports whether ERP was explicitly requested by
// config (so /readyz treats ERP health as mandatory for readiness).
//
// The ERP schema is part of the migration tree Pad applies (RUN_MIGRATIONS),
// so every migrated database holds it. Activation policy (cfg.ERPEnabledMode):
//   - "false": the runtime stays off (lean Learn-only mode / isolated tests).
//   - "true":  boot errors fail Service.Open loudly.
//   - "auto":  (default) boots when the ERP schema is present; failing to find
//     out fails Service.Open, so a slow database cannot turn the ERP off.
//
// When this boot migrated the database the ERP suite layout is reconciled
// before the runtime starts.
func openERPSubsystem(
	ctx context.Context,
	db *database.DB,
	cfg config.Config,
	authSvc *auth.Handler,
	billingRepo *billing.Repository,
	mailSvc *mail.Service,
	events *domainevents.Bus,
) (*erpbridge.Handler, bool, error) {
	for _, name := range cfg.ERPRetiredSettings {
		slog.Warn("erp: retired setting ignored; the ERP schema is part of the migrations RUN_MIGRATIONS applies", "setting", name)
	}
	mode := strings.ToLower(strings.TrimSpace(cfg.ERPEnabledMode))
	if mode == "false" {
		slog.Info("erp subsystem disabled via ERP_ENABLED=false")
		return nil, false, nil
	}
	if cfg.ERPDatabaseURL != "" {
		return nil, true, fmt.Errorf("ERP_DATABASE_URL is retired: the ERP runs on DATABASE_URL, and its schema is part of the migrations Pad applies; unset ERP_DATABASE_URL (or set ERP_ENABLED=false)")
	}
	requested := mode == "true"
	if !erp.HasProvider() {
		if requested {
			return nil, true, erp.ErrNotCompiled
		}
		slog.Info("erp subsystem not compiled into this binary (no ERP provider registered); serving Pad without ERP")
		return nil, false, nil
	}
	dsn := strings.TrimSpace(cfg.DatabaseURL)
	if dsn == "" || db == nil || db.Pool() == nil {
		if requested {
			return nil, true, fmt.Errorf("ERP_ENABLED=true requires DATABASE_URL")
		}
		return nil, false, nil
	}
	if !requested {
		probeCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
		defer cancel()
		var hasERP bool
		if err := db.Pool().QueryRow(probeCtx, `SELECT to_regclass('tenants') IS NOT NULL`).Scan(&hasERP); err != nil {
			return nil, false, fmt.Errorf("look for the ERP schema: %w", err)
		}
		if !hasERP {
			slog.Info("erp subsystem not mounted: the database holds no ERP schema yet (apply the migrations, or set ERP_ENABLED=true to make this fatal)")
			return nil, false, nil
		}
	}

	appEnv := cfg.Env.AppEnv
	if cfg.Env.Production {
		// Prevent APP_ENV=development on a hosted Railway deployment from
		// running embedded ERP in development mode while Pad runs in production.
		appEnv = "production"
	} else if appEnv == "" {
		appEnv = "development"
	}

	var padResolver erp.PadSessionResolver
	if authSvc != nil {
		padResolver = erpbridge.NewPadSessionResolver(authSvc)
	}

	var externalMail func(ctx context.Context, to, subject, htmlBody string) error
	var externalFileMail func(ctx context.Context, mail erp.MailWithFiles) error
	if mailSvc != nil && mailSvc.Available() {
		externalMail = mailSvc.SendRaw
		if mailSvc.SupportsExplicitFrom() {
			externalFileMail = erpFileMailer(mailSvc)
		}
	}

	var eventHook func(ctx context.Context, eventType, tenantID, companyID, entityID string)
	if events != nil {
		eventHook = func(_ context.Context, eventType, tenantID, companyID, entityID string) {
			if strings.HasPrefix(eventType, "pad.") {
				return
			}
			domainevents.Publish(events, domainevents.ERPDomainEvent, "", domainevents.ERPDomainEventPayload{
				EventType: eventType,
				TenantID:  tenantID,
				CompanyID: companyID,
				EntityID:  entityID,
			})
		}
	}

	appURL := strings.TrimSpace(cfg.AppURL)
	if appURL == "" && mailSvc != nil {
		appURL = mailSvc.AppBaseURL()
	}

	// ReconcileSuites stays off: database.Open (boot, or the --migrate-only
	// release step) laid out the suite schemas and granted the runtime roles
	// right after migrating.
	rt, err := erp.Open(ctx, erp.Options{
		AppEnv:             appEnv,
		HTTPPort:           cfg.Port,
		DatabaseURL:        dsn,
		OwnerDatabaseURL:   cfg.ERPOwnerDatabaseURL,
		Migrations:         database.MigrationFiles(),
		AllowedOrigins:     cfg.AllowedOrigins,
		APIDocsEnabled:     cfg.ERPAPIDocsEnabled,
		SharedDBPool:       db.Pool(),
		PadSessionResolver: padResolver,
		ExternalMailSender: externalMail,
		ExternalFileMailer: externalFileMail,
		DomainEventHook:    eventHook,
		AppURL:             appURL,
		ReportError:        observability.CaptureError,
		ReportPanic:        observability.CapturePanic,
	})
	if err != nil {
		if errors.Is(err, erp.ErrNotCompiled) && !requested {
			slog.Info("erp subsystem not compiled in this build; serving Pad without ERP")
			return nil, false, nil
		}
		return nil, true, err
	}
	if events != nil {
		wirePadToERPEvents(events, rt.PublishExternalEvent)
	}
	slog.Info("erp subsystem mounted in-process",
		"modules", len(rt.Modules()),
		"required", requested,
	)
	handler := erpbridge.NewHandler(rt, db, authSvc)
	handler.SubscribeLearnProgress(events)
	var refundFeed erpbridge.RevenueRefundFeed
	if billingRepo != nil {
		refundFeed = billingRefundFeedAdapter{repo: billingRepo}
	}
	handler.SetRevenuePoster(erpbridge.RevenuePosterConfig{
		Enabled:     cfg.ERPPlatformRevenueEnabled,
		TenantCode:  cfg.ERPPlatformRevenueTenantCode,
		CompanyCode: cfg.ERPPlatformRevenueCompanyCode,
		Since:       cfg.ERPPlatformRevenueSince,
		RefundFeed:  refundFeed,
	})
	return handler, requested, nil
}

type billingRefundFeedAdapter struct {
	repo *billing.Repository
}

func (a billingRefundFeedAdapter) ListSucceededRefundsSince(ctx context.Context, since time.Time) ([]erpbridge.RevenueRefund, error) {
	items, err := a.repo.ListSucceededRefundsSince(ctx, since)
	if err != nil {
		return nil, err
	}
	out := make([]erpbridge.RevenueRefund, 0, len(items))
	for _, it := range items {
		out = append(out, erpbridge.RevenueRefund{
			StripeRefundID: it.StripeRefundID,
			StripeChargeID: it.StripeChargeID,
			AmountCents:    it.AmountCents,
			Currency:       it.Currency,
			OccurredAt:     it.OccurredAt,
			ProfileID:      it.ProfileID,
			Email:          it.Email,
			DisplayName:    it.DisplayName,
		})
	}
	return out, nil
}

// wirePadToERPEvents forwards Pad domain events onto the ERP domain event bus
// under the "pad." namespace (carrying identifiers only, never PII), completing
// the bidirectional in-process event bus without feedback loops.
func wirePadToERPEvents(
	events *domainevents.Bus,
	publish func(ctx context.Context, eventType, actorID, entityID string, payload map[string]any),
) {
	if events == nil || publish == nil {
		return
	}
	domainevents.SubscribeAll(events, "erp_domain_event_bridge", func(ctx context.Context, ev domainevents.AnyEvent) {
		if ev.Topic == domainevents.ERPDomainEvent.Name() {
			return
		}
		entityID, meta := padEventMetadata(ev.Payload)
		publish(ctx, "pad."+ev.Topic, ev.ProfileID, entityID, meta)
	})
}

func padEventMetadata(payload any) (string, map[string]any) {
	switch p := payload.(type) {
	case domainevents.AccountCreatedPayload:
		return "", map[string]any{"method": p.Method}
	case domainevents.AttemptRecordedPayload:
		return p.ItemID, map[string]any{"attempt_id": p.AttemptID, "kind": p.Kind, "correct": p.Correct}
	case domainevents.ProblemVerifiedPayload:
		return p.ProblemID, map[string]any{"language": p.Language, "content_version": p.ContentVersion}
	case domainevents.LessonCompletedPayload:
		return p.LessonID, map[string]any{"course_id": p.CourseID}
	case domainevents.CourseCompletedPayload:
		return p.CourseID, map[string]any{"course_id": p.CourseID}
	case domainevents.CredentialIssuedPayload:
		return p.CredentialID, map[string]any{"subject_kind": p.SubjectKind, "subject_id": p.SubjectID, "revoked": p.Revoked}
	case domainevents.BookingChangedPayload:
		return p.BookingID, map[string]any{"event_type_id": p.EventTypeID, "action": p.Action, "interview_session_id": p.InterviewSessionID}
	case domainevents.TicketRepliedPayload:
		return p.TicketID, map[string]any{"comment_id": p.CommentID, "author_role": p.AuthorRole}
	default:
		return "", nil
	}
}

// erpFileMailer sends the ERP's emails that carry files, such as an invoice
// with its PDF.
func erpFileMailer(mailSvc *mail.Service) func(ctx context.Context, m erp.MailWithFiles) error {
	return func(ctx context.Context, m erp.MailWithFiles) error {
		params := mail.SendParams{To: m.To, Subject: m.Subject, HTML: m.HTML, IdempotencyKey: m.IdempotencyKey}
		for _, file := range m.Files {
			params.Attachments = append(params.Attachments, mail.Attachment{Filename: file.Name, ContentType: file.ContentType, Content: file.Content})
		}
		_, err := mailSvc.SendFrom(ctx, params)
		return err
	}
}
