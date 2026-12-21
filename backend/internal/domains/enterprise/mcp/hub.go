package mcp

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/crypto"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

var (
	errSecretsUnavailable = errors.New("secret encryption is not configured")
	errServerNotFound     = errors.New("external MCP server not found")
	errInvalidServerInput = errors.New("invalid external MCP server configuration")
)

const coachInternalSource = "linearbits"

// Service coordinates MCP server dispatch, OAuth/CIMD, PATs, external MCP servers,
// Playground execution, AI Coach tool augmentation, and persistent audit logging.
type Service struct {
	store          mcpStore
	catalog        CatalogProvider
	canAccess      ConnectorAccessChecker
	cimdHTTP       *http.Client
	externalHTTP   *http.Client
	allowLoopback bool
	appURL        string
	apiPublicURL  string
	registryAuth  string
}

type mcpStore interface {
	CreateOAuthClient(ctx context.Context, c OAuthClient) error
	UpsertCIMDClient(ctx context.Context, c OAuthClient) error
	GetOAuthClient(ctx context.Context, clientID string) (*OAuthClient, error)
	CreateOAuthCode(ctx context.Context, codeHash, clientID, profileID, redirectURI, challenge, scope string, expires time.Time) error
	TakeOAuthCode(ctx context.Context, codeHash string) (clientID, profileID, redirectURI, challenge, scope string, found bool, err error)
	IssueOAuthTokens(ctx context.Context, clientID, profileID, scope, accessHash, refreshHash string, accessExp, refreshExp time.Time) error
	LookupRefreshToken(ctx context.Context, refreshHash, clientID string) (profileID, tokenClientID string, found bool, err error)
	RotateRefreshToken(ctx context.Context, refreshHash, clientID, accessHash, newRefreshHash string, accessExp, refreshExp time.Time) (profileID, scope string, ok bool, reused bool, err error)
	LookupAccessToken(ctx context.Context, accessHash string) (*TokenGrant, error)
	ListConnectedApps(ctx context.Context, profileID string) ([]ConnectedApp, error)
	RevokeConnectedApp(ctx context.Context, profileID, clientID string) (bool, error)
	RevokeByRefresh(ctx context.Context, refreshHash, clientID string) error
	CreatePersonalToken(ctx context.Context, profileID, name, prefix, tokenHash string, scopes []string, expiresAt *time.Time) (*PersonalToken, error)
	ListPersonalTokens(ctx context.Context, profileID string) ([]PersonalToken, error)
	RevokePersonalToken(ctx context.Context, profileID, tokenID string) (bool, error)
	LookupPersonalToken(ctx context.Context, tokenHash string) (*TokenGrant, error)
	CreateExternalServer(ctx context.Context, profileID, name, endpointURL, authType string, secretEnc []byte, secretHint string, allowInCoach bool) (*ExternalServer, error)
	ListExternalServers(ctx context.Context, profileID string) ([]ExternalServer, error)
	GetExternalServer(ctx context.Context, profileID, serverID string) (*externalServerWithSecret, error)
	ListEnabledCoachServers(ctx context.Context, profileID string) ([]externalServerWithSecret, error)
	UpdateExternalServer(ctx context.Context, profileID, serverID string, name, endpointURL, authType *string, secretEnc []byte, secretHint *string, clearSecret bool, enabled, allowInCoach *bool) (bool, error)
	RecordExternalServerError(ctx context.Context, profileID, serverID, errMsg string) error
	UpdateExternalServerCache(ctx context.Context, profileID, serverID string, tools, resources, prompts, serverInfo json.RawMessage, status, errMsg string) error
	DeleteExternalServer(ctx context.Context, profileID, serverID string) (bool, error)
	InsertAuditLog(ctx context.Context, profileID string, entry AuditEntry) error
	ListAuditLogs(ctx context.Context, profileID string, limit int) ([]AuditEntry, error)
}

func clampRunes(s string, maxLen int) string {
	s = strings.TrimSpace(s)
	if maxLen <= 0 || utf8.RuneCountInString(s) <= maxLen {
		return s
	}
	var b strings.Builder
	count := 0
	for _, r := range s {
		if count >= maxLen {
			break
		}
		b.WriteRune(r)
		count++
	}
	return b.String()
}

func externalServerSecretScope(profileID string) string {
	return profileID + "/mcp_external_server"
}

func maskSecretHint(secret string) string {
	s := strings.TrimSpace(secret)
	if len(s) <= 4 {
		return "••••"
	}
	return "••••" + s[len(s)-4:]
}

func normalizeExternalAuthType(authType string) (string, error) {
	switch strings.TrimSpace(authType) {
	case "", "none":
		return "none", nil
	case "bearer", "headers":
		return strings.TrimSpace(authType), nil
	default:
		return "", fmt.Errorf("%w: unsupported authType", errInvalidServerInput)
	}
}

func encryptExternalSecret(profileID, authType, secret string) ([]byte, string, error) {
	secret = strings.TrimSpace(secret)
	if authType == "none" || secret == "" {
		return nil, "", nil
	}
	hint := maskSecretHint(secret)
	if authType == "headers" {
		var hdrs map[string]string
		if err := json.Unmarshal([]byte(secret), &hdrs); err != nil || len(hdrs) == 0 || len(hdrs) > 10 {
			return nil, "", fmt.Errorf("%w: headers secret must be a JSON object of header names to values", errInvalidServerInput)
		}
		for k, v := range hdrs {
			if err := mcp.ValidateCustomHeader(k, v); err != nil {
				return nil, "", fmt.Errorf("%w: %v", errInvalidServerInput, err)
			}
		}
		hint = fmt.Sprintf("%d header(s)", len(hdrs))
	} else if strings.ContainsAny(secret, "\r\n\x00") {
		return nil, "", fmt.Errorf("%w: bearer credential contains invalid characters", errInvalidServerInput)
	}
	if !crypto.SecretsEncryptionConfigured() {
		return nil, "", errSecretsUnavailable
	}
	enc, err := crypto.EncryptSecretScoped(secret, externalServerSecretScope(profileID))
	return enc, hint, err
}

func decryptExternalAuth(profileID string, rec *externalServerWithSecret) (bearer string, headers map[string]string, err error) {
	if rec == nil || rec.AuthType == "none" || len(rec.SecretEnc) == 0 {
		return "", nil, nil
	}
	if !crypto.SecretsEncryptionConfigured() {
		return "", nil, errSecretsUnavailable
	}
	plain, err := crypto.DecryptSecretScoped(rec.SecretEnc, externalServerSecretScope(profileID))
	if err != nil {
		return "", nil, err
	}
	if rec.AuthType == "headers" {
		if err := json.Unmarshal([]byte(plain), &headers); err != nil {
			return "", nil, err
		}
		return "", headers, nil
	}
	return plain, nil, nil
}

func (s *Service) newRemoteClient(ctx context.Context, profileID string, rec *externalServerWithSecret) (*mcp.Client, error) {
	bearer, headers, err := decryptExternalAuth(profileID, rec)
	if err != nil {
		return nil, err
	}
	return &mcp.Client{
		Endpoint:      rec.EndpointURL,
		BearerToken:   bearer,
		Headers:       headers,
		ClientName:    "LinearBits Hub",
		ClientVersion: mcp.ServerVersion,
		AllowLoopback: s.allowLoopback,
		HTTPClient:    s.externalHTTP,
	}, nil
}

// CreateExternalServer validates, stores, and immediately attempts discovery sync for a new external server.
func (s *Service) CreateExternalServer(ctx context.Context, profileID, name, endpointURL, authType, secret string, allowInCoach bool) (*ExternalServer, error) {
	name = sanitizeClientText(name, "", 80)
	if name == "" {
		return nil, fmt.Errorf("%w: server name is required", errInvalidServerInput)
	}
	if _, err := mcp.ValidateExternalURL(ctx, endpointURL, s.allowLoopback); err != nil {
		return nil, fmt.Errorf("%w: %v", errInvalidServerInput, err)
	}
	var err error
	authType, err = normalizeExternalAuthType(authType)
	if err != nil {
		return nil, err
	}
	if (authType == "bearer" || authType == "headers") && strings.TrimSpace(secret) == "" {
		return nil, fmt.Errorf("%w: credential is required for authType %s", errInvalidServerInput, authType)
	}
	enc, hint, err := encryptExternalSecret(profileID, authType, secret)
	if err != nil {
		return nil, err
	}
	created, err := s.store.CreateExternalServer(ctx, profileID, name, strings.TrimSpace(endpointURL), authType, enc, hint, allowInCoach)
	if err != nil {
		return nil, err
	}
	synced, _ := s.SyncExternalServer(ctx, profileID, created.ID)
	if synced != nil {
		return synced, nil
	}
	return created, nil
}

func sanitizeSyncError(err error) string {
	var userErr mcp.UserError
	if errors.As(err, &userErr) {
		return clampRunes(userErr.Error(), 240)
	}
	switch {
	case errors.Is(err, context.DeadlineExceeded):
		return "sync timed out"
	case errors.Is(err, context.Canceled):
		return "sync canceled"
	case errors.Is(err, errSecretsUnavailable):
		return "secret encryption is not configured"
	default:
		return "remote server sync failed"
	}
}

// recordSyncFailure stores why a sync failed and returns the server as it now
// reads. The failure is often ctx's own deadline, so the write outlives it.
func (s *Service) recordSyncFailure(ctx context.Context, profileID string, rec *externalServerWithSecret, cause error) *ExternalServer {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	slog.WarnContext(ctx, "mcp: remote server sync failed", "server", rec.ID, "error", cause)
	if err := s.store.RecordExternalServerError(ctx, profileID, rec.ID, sanitizeSyncError(cause)); err != nil {
		slog.ErrorContext(ctx, "mcp: sync failure not recorded", "server", rec.ID, "error", err)
	}
	if updated, err := s.store.GetExternalServer(ctx, profileID, rec.ID); err == nil && updated != nil {
		return &updated.ExternalServer
	}
	return &rec.ExternalServer
}

// SyncExternalServer connects to the remote MCP server, discovers tools/resources/prompts,
// and updates the cached catalog in PostgreSQL.
func (s *Service) SyncExternalServer(ctx context.Context, profileID, serverID string) (*ExternalServer, error) {
	rec, err := s.store.GetExternalServer(ctx, profileID, serverID)
	if err != nil {
		return nil, err
	}
	if rec == nil {
		return nil, errServerNotFound
	}
	client, err := s.newRemoteClient(ctx, profileID, rec)
	if err != nil {
		return s.recordSyncFailure(ctx, profileID, rec, err), err
	}
	disc, err := client.Discover(ctx)
	if err != nil {
		return s.recordSyncFailure(ctx, profileID, rec, err), err
	}
	toolsJSON, _ := json.Marshal(disc.Tools)
	resJSON, _ := json.Marshal(disc.Resources)
	promptsJSON, _ := json.Marshal(disc.Prompts)
	infoJSON, _ := json.Marshal(map[string]any{
		"name":            disc.ServerName,
		"title":           disc.ServerTitle,
		"version":         disc.ServerVersion,
		"protocolVersion": disc.ProtocolVersion,
		"instructions":    disc.Instructions,
	})
	if err := s.store.UpdateExternalServerCache(ctx, profileID, serverID, toolsJSON, resJSON, promptsJSON, infoJSON, "connected", ""); err != nil {
		return nil, err
	}
	updated, err := s.store.GetExternalServer(ctx, profileID, serverID)
	if err != nil || updated == nil {
		return &rec.ExternalServer, err
	}
	return &updated.ExternalServer, nil
}

// RecordAudit persists an MCP audit log entry best-effort without failing the request.
func (s *Service) RecordAudit(ctx context.Context, profileID string, entry AuditEntry) {
	if profileID == "" || s.store == nil {
		return
	}
	_ = s.store.InsertAuditLog(ctx, profileID, entry)
}

func (s *Service) memberScopes(ctx context.Context, p *identitykit.Profile) []string {
	scopes := []string{}
	if s.catalog != nil {
		cat := s.catalog(ctx, p)
		for _, t := range cat.Tools {
			if t.Scope != "" && !slices.Contains(scopes, t.Scope) {
				scopes = append(scopes, t.Scope)
			}
		}
		for _, r := range cat.Resources {
			if r.Scope != "" && !slices.Contains(scopes, r.Scope) {
				scopes = append(scopes, r.Scope)
			}
		}
		for _, tpl := range cat.ResourceTemplates {
			if tpl.Scope != "" && !slices.Contains(scopes, tpl.Scope) {
				scopes = append(scopes, tpl.Scope)
			}
		}
	}
	return scopes
}

func (s *Service) memberServer(ctx context.Context, p *identitykit.Profile, scopes []string, direction, actorName string) mcp.Server {
	var cat Catalog
	if s.catalog != nil {
		cat = s.catalog(ctx, p)
	}
	return mcp.Server{
		Scopes:            scopes,
		Tools:             cat.Tools,
		Resources:         cat.Resources,
		ResourceTemplates: cat.ResourceTemplates,
		Prompts:           cat.Prompts,
		WebsiteURL:        s.appURL,
		OnAudit: func(auditCtx context.Context, ev mcp.AuditEvent) {
			if p == nil {
				return
			}
			s.RecordAudit(auditCtx, p.ID, AuditEntry{
				Direction:    direction,
				ActorName:    actorName,
				Method:       ev.Method,
				Target:       ev.Target,
				Scope:        ev.Scope,
				OK:           ev.OK,
				ErrorCode:    ev.ErrorCode,
				ErrorSummary: ev.ErrorMessage,
				DurationMs:   int(ev.Duration.Milliseconds()),
			})
		},
	}
}

// CoachToolCatalog returns all internal LinearBits MCP tools (for p) plus all tools
// from enabled, coach-allowed external MCP servers.
func (s *Service) CoachToolCatalog(ctx context.Context, p *identitykit.Profile) ([]CoachToolSpec, error) {
	if p == nil || p.IsAnonymous || p.AccountStatus == "suspended" {
		return nil, nil
	}
	out := []CoachToolSpec{}
	if s.catalog != nil {
		cat := s.catalog(ctx, p)
		for _, t := range cat.Tools {
			rawSchema, _ := json.Marshal(t.InputSchema)
			out = append(out, CoachToolSpec{
				QualifiedName: coachInternalSource + "__" + t.Name,
				Source:        coachInternalSource,
				ServerName:    "LinearBits",
				Name:          t.Name,
				Title:         t.Title,
				Description:   t.Description,
				InputSchema:   rawSchema,
				ReadOnly:      t.Annotations.ReadOnly && !t.Annotations.Destructive,
				Destructive:   t.Annotations.Destructive,
			})
		}
	}
	servers, err := s.store.ListEnabledCoachServers(ctx, p.ID)
	if err != nil {
		return out, nil
	}
	for _, srv := range servers {
		for _, t := range srv.CachedTools {
			out = append(out, CoachToolSpec{
				QualifiedName: srv.ID + "__" + t.Name,
				Source:        srv.ID,
				ServerName:    srv.Name,
				Name:          t.Name,
				Title:         t.Title,
				Description:   t.Description,
				InputSchema:   t.InputSchema,
				ReadOnly:      t.Annotations.ReadOnly && !t.Annotations.Destructive,
				Destructive:   t.Annotations.Destructive,
			})
		}
	}
	return out, nil
}

// ExecuteCoachTool runs a single MCP tool on behalf of AI Coach.
// Read-only tools run immediately; write or unannotated tools require confirmed=true.
func (s *Service) ExecuteCoachTool(ctx context.Context, p *identitykit.Profile, source, toolName string, args map[string]any, confirmed bool) (*CoachToolInvocation, error) {
	if p == nil || p.IsAnonymous || p.AccountStatus == "suspended" {
		return nil, errors.New("signed-in account required")
	}
	if args == nil {
		args = map[string]any{}
	}
	start := time.Now()
	if source == coachInternalSource {
		var cat Catalog
		if s.catalog != nil {
			cat = s.catalog(ctx, p)
		}
		var target *mcp.Tool
		for i := range cat.Tools {
			if cat.Tools[i].Name == toolName {
				target = &cat.Tools[i]
				break
			}
		}
		if target == nil {
			return nil, fmt.Errorf("tool %s is unavailable", toolName)
		}
		readOnly := target.Annotations.ReadOnly && !target.Annotations.Destructive
		if !readOnly && !confirmed {
			return &CoachToolInvocation{
				QualifiedName:        source + "__" + toolName,
				Source:               source,
				ServerName:           "LinearBits",
				Name:                 toolName,
				ReadOnly:             false,
				RequiresConfirmation: true,
			}, nil
		}
		if err := target.InputSchema.Validate(args); err != nil {
			dur := int(time.Since(start).Milliseconds())
			s.RecordAudit(ctx, p.ID, AuditEntry{
				Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
				Target: toolName, Scope: target.Scope, OK: false, ErrorCode: -32602,
				ErrorSummary: clampRunes(err.Error(), 240), DurationMs: dur,
			})
			return &CoachToolInvocation{
				QualifiedName: source + "__" + toolName,
				Source:        source,
				ServerName:    "LinearBits",
				Name:          toolName,
				ReadOnly:      readOnly,
				Text:          err.Error(),
				IsError:       true,
			}, nil
		}
		out, err := target.Run(ctx, args)
		dur := int(time.Since(start).Milliseconds())
		if err != nil {
			publicMsg := "LinearBits could not complete this request. Try again later."
			var userErr mcp.UserError
			if errors.As(err, &userErr) {
				publicMsg = userErr.Error()
			} else {
				slog.ErrorContext(ctx, "mcp coach tool failed", "tool", toolName, "error", err)
			}
			s.RecordAudit(ctx, p.ID, AuditEntry{
				Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
				Target: toolName, Scope: target.Scope, OK: false, ErrorCode: -1,
				ErrorSummary: clampRunes(publicMsg, 240), DurationMs: dur,
			})
			return &CoachToolInvocation{
				QualifiedName: source + "__" + toolName,
				Source:        source,
				ServerName:    "LinearBits",
				Name:          toolName,
				ReadOnly:      readOnly,
				Text:          publicMsg,
				IsError:       true,
			}, nil
		}
		var rich *mcp.CallResult
		switch v := out.(type) {
		case mcp.CallResult:
			rich = &v
		case *mcp.CallResult:
			rich = v
		}
		if rich != nil {
			s.RecordAudit(ctx, p.ID, AuditEntry{
				Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
				Target: toolName, Scope: target.Scope, OK: !rich.IsError, DurationMs: dur,
			})
			var texts []string
			for _, b := range rich.Content {
				if b.Text != "" {
					texts = append(texts, b.Text)
				} else if b.URI != "" {
					texts = append(texts, b.URI)
				}
			}
			outRaw := rich.StructuredContent
			text := strings.Join(texts, "\n")
			if text == "" && len(outRaw) > 0 {
				text = string(outRaw)
			}
			return &CoachToolInvocation{
				QualifiedName: source + "__" + toolName,
				Source:        source,
				ServerName:    "LinearBits",
				Name:          toolName,
				ReadOnly:      readOnly,
				Output:        outRaw,
				Text:          text,
				IsError:       rich.IsError,
			}, nil
		}
		s.RecordAudit(ctx, p.ID, AuditEntry{
			Direction: "outbound", ActorName: "AI Coach", Method: "tools/call",
			Target: toolName, Scope: target.Scope, OK: true, DurationMs: dur,
		})
		raw, _ := json.Marshal(out)
		return &CoachToolInvocation{
			QualifiedName: source + "__" + toolName,
			Source:        source,
			ServerName:    "LinearBits",
			Name:          toolName,
			ReadOnly:      readOnly,
			Output:        raw,
			Text:          string(raw),
		}, nil
	}

	rec, err := s.store.GetExternalServer(ctx, p.ID, source)
	if err != nil {
		return nil, err
	}
	if rec == nil || !rec.Enabled || !rec.AllowInCoach {
		return nil, errServerNotFound
	}
	var toolMeta *mcp.RemoteTool
	for i := range rec.CachedTools {
		if rec.CachedTools[i].Name == toolName {
			toolMeta = &rec.CachedTools[i]
			break
		}
	}
	if toolMeta == nil {
		return nil, fmt.Errorf("tool %s is not registered on %s", toolName, rec.Name)
	}
	readOnly := toolMeta.Annotations.ReadOnly && !toolMeta.Annotations.Destructive
	if !readOnly && !confirmed {
		return &CoachToolInvocation{
			QualifiedName:        source + "__" + toolName,
			Source:               source,
			ServerName:           rec.Name,
			Name:                 toolName,
			ReadOnly:             false,
			RequiresConfirmation: true,
		}, nil
	}
	client, err := s.newRemoteClient(ctx, p.ID, rec)
	if err != nil {
		return nil, err
	}
	res, err := client.CallTool(ctx, toolName, args)
	dur := int(time.Since(start).Milliseconds())
	if err != nil {
		s.RecordAudit(ctx, p.ID, AuditEntry{
			Direction: "outbound", ActorName: "AI Coach → " + rec.Name, Method: "tools/call",
			Target: toolName, OK: false, ErrorCode: -1, ErrorSummary: clampRunes(err.Error(), 240), DurationMs: dur,
		})
		return nil, err
	}
	s.RecordAudit(ctx, p.ID, AuditEntry{
		Direction: "outbound", ActorName: "AI Coach → " + rec.Name, Method: "tools/call",
		Target: toolName, OK: !res.IsError, DurationMs: dur,
	})
	var texts []string
	for _, b := range res.Content {
		if b.Text != "" {
			texts = append(texts, b.Text)
		} else if b.URI != "" {
			texts = append(texts, b.URI)
		}
	}
	return &CoachToolInvocation{
		QualifiedName: source + "__" + toolName,
		Source:        source,
		ServerName:    rec.Name,
		Name:          toolName,
		ReadOnly:      readOnly,
		Output:        res.StructuredContent,
		Text:          strings.Join(texts, "\n"),
		IsError:       res.IsError,
	}, nil
}

func parseURLParam(rawQuery, key string) string {
	vals, err := url.ParseQuery(rawQuery)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(vals.Get(key))
}

func buildAuthorizeRedirect(redirectURI, code, state, iss string) string {
	target, _ := url.Parse(redirectURI)
	vals, _ := url.ParseQuery(target.RawQuery)
	vals.Set("code", code)
	if state != "" {
		vals.Set("state", state)
	}
	vals.Set("iss", iss)
	target.RawQuery = vals.Encode()
	return target.String()
}
