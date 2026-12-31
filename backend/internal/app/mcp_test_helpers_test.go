package app

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/domains/enterprise/search"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

const testTenant = "395b4dbc-2574-4014-a18c-d82178f1344a"

type mcpSources struct {
	member, email, tenant, query string
	kinds                        []string
	limit                        int
	disabled                     bool
}

func (s *mcpSources) SearchKinds(_ context.Context, member, q string, limit int, kinds []string) ([]search.Hit, error) {
	s.member, s.query, s.limit, s.kinds = member, q, limit, kinds
	return []search.Hit{
		{Kind: "course", Title: "Data structures", URL: "/learn/map/data", Subtitle: "private"},
		{Kind: "room", Title: "Workshop", URL: "/room/private", Subtitle: "private"},
		{Kind: "interview", Title: "Hidden interview"},
		{Kind: "person", Title: "private"},
	}, nil
}

func (s *mcpSources) Available(context.Context) bool { return !s.disabled }

func (s *mcpSources) MemberWorkspaces(_ context.Context, member, email string) ([]erp.WorkspaceSummary, error) {
	s.member, s.email = member, email
	return []erp.WorkspaceSummary{{TenantID: testTenant, TenantName: "Engineering", Email: "private", ERPUserID: "private"}}, nil
}

func (s *mcpSources) SearchWorkspaceEntities(_ context.Context, member, email, tenant, q string, limit int) ([]erp.ERPSearchHit, error) {
	s.member, s.email, s.tenant, s.query, s.limit = member, email, tenant, q, limit
	return []erp.ERPSearchHit{
		{TenantID: "another", Title: "private"},
		{TenantID: tenant, Title: "Invoice", URL: "//private", Subtitle: "private"},
	}, nil
}
