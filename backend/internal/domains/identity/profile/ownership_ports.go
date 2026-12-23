package profile

import (
	"context"

	"github.com/jackc/pgx/v5"
)

// SupportExportQuerier is the slice of pgxpool.Pool passed to SupportTicketsExporter.
type SupportExportQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

// SupportTicketsExporter reads a member's support tickets and public replies
// from the feedback domain for GDPR portability exports.
type SupportTicketsExporter func(ctx context.Context, q SupportExportQuerier, uid any) ([]map[string]any, error)

// TermsVersionReader reads the currently published terms version from the
// auth domain's site_config table.
type TermsVersionReader func(ctx context.Context) (string, error)

type ownershipPorts struct {
	supportTicketsExporter SupportTicketsExporter
	termsVersionReader     TermsVersionReader
}

// WithSupportTicketsExporter wires the feedback-owned support ticket exporter.
func WithSupportTicketsExporter(fn SupportTicketsExporter) RepositoryOption {
	return func(r *Repository) { r.supportTicketsExporter = fn }
}

// WithTermsVersionReader wires the auth-owned published terms version reader.
func WithTermsVersionReader(fn TermsVersionReader) RepositoryOption {
	return func(r *Repository) { r.termsVersionReader = fn }
}
