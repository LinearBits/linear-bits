package mcp

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"os/exec"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/mcp"
)

type memStore struct {
	mu       sync.Mutex
	clients  map[string]OAuthClient
	codes    map[string]memCode
	tokens   map[string]memToken
	pats     map[string]memPAT
	servers  map[string]externalServerWithSecret
	audits   []AuditEntry
	nextUUID int
}

type memCode struct {
	clientID, profileID, redirectURI, challenge, scope string
	expires                                            time.Time
}

type memToken struct {
	id, clientID, profileID, scope, accessHash, refreshHash string
	accessExp, refreshExp                                   time.Time
	revokedAt                                               *time.Time
	createdAt                                               time.Time
	lastUsed                                                *time.Time
}

type memPAT struct {
	PersonalToken
	profileID string
	hash      string
	revoked   bool
}

func newMemStore() *memStore {
	return &memStore{
		clients: map[string]OAuthClient{},
		codes:   map[string]memCode{},
		tokens:  map[string]memToken{},
		pats:    map[string]memPAT{},
		servers: map[string]externalServerWithSecret{},
	}
}

func (m *memStore) nextID() string {
	m.nextUUID++
	return "00000000-0000-4000-8000-00000000000" + string(rune('0'+m.nextUUID%10))
}

func (m *memStore) CreateOAuthClient(_ context.Context, c OAuthClient) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.clients[c.ClientID] = c
	return nil
}

func (m *memStore) UpsertCIMDClient(_ context.Context, c OAuthClient) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.clients[c.ClientID] = c
	return nil
}

func (m *memStore) GetOAuthClient(_ context.Context, clientID string) (*OAuthClient, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, ok := m.clients[clientID]
	if !ok {
		return nil, nil
	}
	return &c, nil
}

func (m *memStore) CreateOAuthCode(_ context.Context, codeHash, clientID, profileID, redirectURI, challenge, scope string, expires time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.codes[codeHash] = memCode{clientID, profileID, redirectURI, challenge, scope, expires}
	return nil
}

func (m *memStore) TakeOAuthCode(_ context.Context, codeHash string) (string, string, string, string, string, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, ok := m.codes[codeHash]
	delete(m.codes, codeHash)
	if !ok || time.Now().After(c.expires) {
		return "", "", "", "", "", false, nil
	}
	return c.clientID, c.profileID, c.redirectURI, c.challenge, c.scope, true, nil
}

func (m *memStore) IssueOAuthTokens(_ context.Context, clientID, profileID, scope, accessHash, refreshHash string, accessExp, refreshExp time.Time) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	id := m.nextID()
	m.tokens[id] = memToken{
		id: id, clientID: clientID, profileID: profileID, scope: scope,
		accessHash: accessHash, refreshHash: refreshHash,
		accessExp: accessExp, refreshExp: refreshExp, createdAt: time.Now(),
	}
	return nil
}

func (m *memStore) LookupRefreshToken(_ context.Context, refreshHash, clientID string) (string, string, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now()
	for _, t := range m.tokens {
		if t.refreshHash == refreshHash && (clientID == "" || t.clientID == clientID) && t.revokedAt == nil && now.Before(t.refreshExp) {
			return t.profileID, t.clientID, true, nil
		}
	}
	return "", "", false, nil
}

func (m *memStore) RotateRefreshToken(_ context.Context, refreshHash, clientID, accessHash, newRefreshHash string, accessExp, refreshExp time.Time) (string, string, bool, bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now()
	for id, t := range m.tokens {
		if t.refreshHash == refreshHash && t.clientID == clientID {
			if t.revokedAt != nil {
				hasUnusedSibling := false
				for _, sib := range m.tokens {
					if sib.profileID == t.profileID && sib.clientID == clientID && sib.revokedAt == nil && sib.lastUsed == nil && now.Before(sib.refreshExp) {
						hasUnusedSibling = true
						break
					}
				}
				exp := t.refreshExp
				if shouldGraceConcurrentRefresh(t.revokedAt, &exp, hasUnusedSibling, now) {
					return "", "", false, false, nil
				}
				for sid, sib := range m.tokens {
					if sib.profileID == t.profileID && sib.clientID == clientID && sib.revokedAt == nil {
						rev := now
						sib.revokedAt = &rev
						m.tokens[sid] = sib
					}
				}
				return "", "", false, true, nil
			}
			if now.After(t.refreshExp) {
				return "", "", false, false, nil
			}
			rev := now
			t.revokedAt = &rev
			m.tokens[id] = t
			nid := m.nextID()
			m.tokens[nid] = memToken{
				id: nid, clientID: clientID, profileID: t.profileID, scope: t.scope,
				accessHash: accessHash, refreshHash: newRefreshHash,
				accessExp: accessExp, refreshExp: refreshExp, createdAt: now,
			}
			return t.profileID, t.scope, true, false, nil
		}
	}
	return "", "", false, false, nil
}

func (m *memStore) LookupAccessToken(_ context.Context, accessHash string) (*TokenGrant, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now()
	for id, t := range m.tokens {
		if t.accessHash == accessHash && t.revokedAt == nil && now.Before(t.accessExp) {
			t.lastUsed = &now
			m.tokens[id] = t
			name := t.clientID
			if c, ok := m.clients[t.clientID]; ok {
				name = c.ClientName
			}
			return &TokenGrant{
				Kind: "oauth", TokenID: t.id, ProfileID: t.profileID, ClientID: t.clientID,
				ActorName: name, Scopes: strings.Fields(t.scope),
			}, nil
		}
	}
	return nil, nil
}

func (m *memStore) ListConnectedApps(_ context.Context, profileID string) ([]ConnectedApp, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	apps := []ConnectedApp{}
	for _, t := range m.tokens {
		if t.profileID == profileID && t.revokedAt == nil {
			name := t.clientID
			if c, ok := m.clients[t.clientID]; ok {
				name = c.ClientName
			}
			apps = append(apps, ConnectedApp{
				ClientID: t.clientID, ClientName: name, Scopes: strings.Fields(t.scope), ConnectedAt: t.createdAt,
			})
		}
	}
	return apps, nil
}

func (m *memStore) RevokeConnectedApp(_ context.Context, profileID, clientID string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	changed := false
	for h, c := range m.codes {
		if c.profileID == profileID && c.clientID == clientID {
			delete(m.codes, h)
			changed = true
		}
	}
	now := time.Now()
	for id, t := range m.tokens {
		if t.profileID == profileID && t.clientID == clientID && t.revokedAt == nil {
			t.revokedAt = &now
			m.tokens[id] = t
			changed = true
		}
	}
	return changed, nil
}

func (m *memStore) RevokeByRefresh(_ context.Context, refreshHash, clientID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	var targetProfile, targetClient string
	for _, t := range m.tokens {
		if t.refreshHash == refreshHash && (clientID == "" || t.clientID == clientID) {
			targetProfile = t.profileID
			targetClient = t.clientID
			break
		}
	}
	if targetProfile == "" {
		return nil
	}
	now := time.Now()
	for id, t := range m.tokens {
		if t.profileID == targetProfile && t.clientID == targetClient && t.revokedAt == nil {
			t.revokedAt = &now
			m.tokens[id] = t
		}
	}
	return nil
}

func (m *memStore) CreatePersonalToken(_ context.Context, profileID, name, prefix, tokenHash string, scopes []string, expiresAt *time.Time) (*PersonalToken, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	pt := PersonalToken{
		ID: m.nextID(), Name: name, TokenPrefix: prefix, Scopes: scopes, ExpiresAt: expiresAt, CreatedAt: time.Now(),
	}
	m.pats[pt.ID] = memPAT{PersonalToken: pt, profileID: profileID, hash: tokenHash}
	return &pt, nil
}

func (m *memStore) ListPersonalTokens(_ context.Context, profileID string) ([]PersonalToken, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []PersonalToken{}
	for _, pt := range m.pats {
		if pt.profileID == profileID && !pt.revoked {
			out = append(out, pt.PersonalToken)
		}
	}
	return out, nil
}

func (m *memStore) RevokePersonalToken(_ context.Context, profileID, tokenID string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	pt, ok := m.pats[tokenID]
	if !ok || pt.profileID != profileID || pt.revoked {
		return false, nil
	}
	pt.revoked = true
	m.pats[tokenID] = pt
	return true, nil
}

func (m *memStore) LookupPersonalToken(_ context.Context, tokenHash string) (*TokenGrant, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, pt := range m.pats {
		if pt.hash == tokenHash && !pt.revoked && (pt.ExpiresAt == nil || time.Now().Before(*pt.ExpiresAt)) {
			return &TokenGrant{
				Kind: "pat", TokenID: pt.ID, ProfileID: pt.profileID, ActorName: pt.Name, Scopes: pt.Scopes,
			}, nil
		}
	}
	return nil, nil
}

func (m *memStore) CreateExternalServer(_ context.Context, profileID, name, endpointURL, authType string, secretEnc []byte, secretHint string, allowInCoach bool) (*ExternalServer, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id := m.nextID()
	now := time.Now()
	srv := externalServerWithSecret{
		ExternalServer: ExternalServer{
			ID: id, Name: name, EndpointURL: endpointURL, AuthType: authType, SecretHint: secretHint,
			Enabled: true, AllowInCoach: allowInCoach, CachedTools: []mcp.RemoteTool{},
			CachedResources: []mcp.Resource{}, CachedPrompts: []mcp.Prompt{},
			CreatedAt: now, UpdatedAt: now,
		},
		SecretEnc: secretEnc,
	}
	m.servers[id] = srv
	return &srv.ExternalServer, nil
}

func (m *memStore) ListExternalServers(_ context.Context, _ string) ([]ExternalServer, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []ExternalServer{}
	for _, s := range m.servers {
		out = append(out, s.ExternalServer)
	}
	return out, nil
}

func (m *memStore) GetExternalServer(_ context.Context, _, serverID string) (*externalServerWithSecret, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.servers[serverID]
	if !ok {
		return nil, nil
	}
	return &s, nil
}

func (m *memStore) ListEnabledCoachServers(_ context.Context, _ string) ([]externalServerWithSecret, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := []externalServerWithSecret{}
	for _, s := range m.servers {
		if s.Enabled && s.AllowInCoach {
			out = append(out, s)
		}
	}
	return out, nil
}

func (m *memStore) UpdateExternalServer(_ context.Context, _, serverID string, name, endpointURL, authType *string, secretEnc []byte, secretHint *string, clearSecret bool, enabled, allowInCoach *bool) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.servers[serverID]
	if !ok {
		return false, nil
	}
	if name != nil {
		s.Name = *name
	}
	if endpointURL != nil {
		if *endpointURL != s.EndpointURL {
			s.CachedTools, s.CachedResources, s.CachedPrompts = nil, nil, nil
		}
		s.EndpointURL = *endpointURL
	}
	if authType != nil {
		s.AuthType = *authType
	}
	if clearSecret {
		s.SecretEnc = nil
		s.SecretHint = ""
	} else if secretEnc != nil {
		s.SecretEnc = secretEnc
		if secretHint != nil {
			s.SecretHint = *secretHint
		}
	}
	if enabled != nil {
		s.Enabled = *enabled
	}
	if allowInCoach != nil {
		s.AllowInCoach = *allowInCoach
	}
	m.servers[serverID] = s
	return true, nil
}

func (m *memStore) RecordExternalServerError(ctx context.Context, _, serverID, errMsg string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	s := m.servers[serverID]
	s.LastStatus, s.LastError = "error", errMsg
	m.servers[serverID] = s
	return nil
}

func (m *memStore) UpdateExternalServerCache(_ context.Context, _, serverID string, tools, resources, prompts, serverInfo json.RawMessage, status, errMsg string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.servers[serverID]
	if !ok {
		return nil
	}
	if len(tools) > 0 {
		_ = json.Unmarshal(tools, &s.CachedTools)
	}
	if len(resources) > 0 {
		_ = json.Unmarshal(resources, &s.CachedResources)
	}
	if len(prompts) > 0 {
		_ = json.Unmarshal(prompts, &s.CachedPrompts)
	}
	if len(serverInfo) > 0 {
		_ = json.Unmarshal(serverInfo, &s.ServerInfo)
	}
	s.LastStatus = status
	s.LastError = errMsg
	now := time.Now()
	s.LastSyncedAt = &now
	m.servers[serverID] = s
	return nil
}

func (m *memStore) DeleteExternalServer(_ context.Context, _, serverID string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.servers[serverID]; !ok {
		return false, nil
	}
	delete(m.servers, serverID)
	return true, nil
}

func (m *memStore) InsertAuditLog(_ context.Context, _ string, entry AuditEntry) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	entry.ID = m.nextID()
	entry.CreatedAt = time.Now()
	m.audits = append([]AuditEntry{entry}, m.audits...)
	return nil
}

func (m *memStore) ListAuditLogs(_ context.Context, _ string, limit int) ([]AuditEntry, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if len(m.audits) > limit {
		return m.audits[:limit], nil
	}
	return m.audits, nil
}

type fakeAuth struct{ p *identitykit.Profile }

func (f fakeAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return f.p, 0, ""
}

type fakeProfiles struct{ p *identitykit.Profile }

func (f fakeProfiles) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	return f.p, nil
}

func TestHostMCPOAuthPATPlaygroundCoachAndAudit(t *testing.T) {
	profile := &identitykit.Profile{
		ID:            "11111111-1111-4111-8111-111111111111",
		Email:         "member@example.test",
		AccountStatus: "active",
	}
	store := newMemStore()

	// Remote external MCP server for Hub + Playground + AI Coach tests
	remoteMCP := mcp.Server{
		Scopes: []string{"ext:read", "ext:write"},
		Tools: []mcp.Tool{
			{
				Name: "ext_lookup", Title: "External Lookup", Description: "Read external doc",
				Scope: "ext:read", Annotations: mcp.ReadOnly(),
				InputSchema: mcp.Input(mcp.Fields{"q": mcp.Text("q", 100)}, "q"),
				Run: func(_ context.Context, args map[string]any) (any, error) {
					return map[string]any{"found": args["q"]}, nil
				},
			},
			{
				Name: "ext_mutate", Title: "External Mutate", Description: "Write external doc",
				Scope: "ext:write", Annotations: mcp.Hints{Destructive: true},
				InputSchema: mcp.Input(mcp.Fields{"id": mcp.Text("id", 50)}, "id"),
				Run: func(_ context.Context, args map[string]any) (any, error) {
					return map[string]any{"mutated": args["id"]}, nil
				},
			},
		},
	}
	remoteTS := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s := mcp.Server{Scopes: []string{"ext:read", "ext:write"}, Tools: remoteMCP.Tools}
		s.ServeHTTP(w, r)
	}))
	defer remoteTS.Close()

	h := New(Deps{
		Store:         store,
		Auth:          fakeAuth{profile},
		Profiles:      fakeProfiles{profile},
		AppURL:        "https://app.example.test",
		APIPublicURL:  "https://api.example.test",
		AllowLoopback: true,
		Catalog: func(_ context.Context, _ *identitykit.Profile) Catalog {
			return Catalog{
				Tools: []mcp.Tool{
					{
						Name: "get_learning_progress", Title: "Progress", Scope: ScopeLearnRead, Annotations: mcp.ReadOnly(),
						InputSchema: mcp.Input(nil),
						Run: func(context.Context, map[string]any) (any, error) {
							return map[string]any{"courses": []string{"dsa"}}, nil
						},
					},
					{
						Name: "save_scratch_note", Title: "Save note", Scope: ScopeLearnWrite,
						Annotations: mcp.Hints{Idempotent: true},
						InputSchema: mcp.Input(mcp.Fields{"note": mcp.Text("note", 200)}, "note"),
						Run: func(_ context.Context, args map[string]any) (any, error) {
							return map[string]any{"saved": args["note"]}, nil
						},
					},
				},
				Resources: []mcp.Resource{
					{
						URI: "linearbits://learn/progress", Name: "progress", MIMEType: "application/json", Scope: ScopeLearnRead,
						Read: func(context.Context, string) (*mcp.ResourceContents, error) {
							return &mcp.ResourceContents{URI: "linearbits://learn/progress", MIMEType: "application/json", Text: `{"ok":true}`}, nil
						},
					},
				},
				Prompts: []mcp.Prompt{
					{
						Name: "study_next", Title: "Study next", Requires: []string{"get_learning_progress"},
						Arguments: []mcp.PromptArgument{{Name: "focus", Required: true}},
						Render: func(_ context.Context, args map[string]string) (string, error) {
							return "Focus on " + args["focus"], nil
						},
					},
				},
			}
		},
	})

	mux := http.NewServeMux()
	h.Register(mux)

	do := func(method, path, body, bearer string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		if bearer != "" {
			req.Header.Set("Authorization", "Bearer "+bearer)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}

	// 1. Metadata & DCR + PKCE OAuth flow
	metaRec := do("GET", "/.well-known/oauth-authorization-server", "", "")
	if metaRec.Code != 200 || !strings.Contains(metaRec.Body.String(), `"client_id_metadata_document_supported":true`) || !strings.Contains(metaRec.Body.String(), "https://app.example.test/connect") {
		t.Fatalf("auth metadata = %d %s", metaRec.Code, metaRec.Body.String())
	}

	regRec := do("POST", "/api/oauth/register", `{"client_name":"Claude Code","redirect_uris":["http://127.0.0.1:43210/cb"]}`, "")
	var regOut struct {
		ClientID string `json:"client_id"`
	}
	if regRec.Code != 201 || json.Unmarshal(regRec.Body.Bytes(), &regOut) != nil {
		t.Fatalf("register = %d %s", regRec.Code, regRec.Body.String())
	}

	verifier := strings.Repeat("a", 50)
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])
	authBody, _ := json.Marshal(map[string]string{
		"clientId": regOut.ClientID, "redirectUri": "http://127.0.0.1:43210/cb",
		"codeChallenge": challenge, "codeChallengeMethod": "S256",
		"scope": "learn:write", "resource": "https://api.example.test/api/mcp",
	})
	authRec := do("POST", "/api/mcp/oauth/authorize", string(authBody), "")
	var authOut struct{ Redirect string }
	if authRec.Code != 200 || json.Unmarshal(authRec.Body.Bytes(), &authOut) != nil {
		t.Fatalf("authorize = %d %s", authRec.Code, authRec.Body.String())
	}
	parsedRedir, _ := url.Parse(authOut.Redirect)
	code := parsedRedir.Query().Get("code")

	form := url.Values{
		"grant_type": {"authorization_code"}, "code": {code}, "client_id": {regOut.ClientID},
		"redirect_uri": {"http://127.0.0.1:43210/cb"}, "code_verifier": {verifier},
	}
	tokReq := httptest.NewRequest("POST", "/api/oauth/token", strings.NewReader(form.Encode()))
	tokReq.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	tokRec := httptest.NewRecorder()
	mux.ServeHTTP(tokRec, tokReq)
	var tokOut issuedTokens
	if tokRec.Code != 200 || json.Unmarshal(tokRec.Body.Bytes(), &tokOut) != nil || !slices.Contains(strings.Fields(tokOut.Scope), ScopeLearnRead) {
		t.Fatalf("token = %d %s", tokRec.Code, tokRec.Body.String())
	}

	// Call /api/mcp with OAuth token
	mcpRec := do("POST", "/api/mcp", `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_learning_progress"}}`, tokOut.AccessToken)
	if mcpRec.Code != 200 || !strings.Contains(mcpRec.Body.String(), `"dsa"`) {
		t.Fatalf("oauth mcp call = %d %s", mcpRec.Code, mcpRec.Body.String())
	}

	// 2. Personal Access Token creation + MCP call + revocation
	patRec := do("POST", "/api/mcp/tokens", `{"name":"Cursor CLI","scopes":["learn:read"],"expiresInDays":30}`, "")
	var patOut createPersonalTokenResponse
	if patRec.Code != 201 || json.Unmarshal(patRec.Body.Bytes(), &patOut) != nil || !strings.HasPrefix(patOut.Plaintext, mcpPATPrefix) {
		t.Fatalf("create pat = %d %s", patRec.Code, patRec.Body.String())
	}
	patMCP := do("POST", "/api/mcp", `{"jsonrpc":"2.0","id":2,"method":"resources/read","params":{"uri":"linearbits://learn/progress"}}`, patOut.Plaintext)
	if patMCP.Code != 200 || !strings.Contains(patMCP.Body.String(), `\"ok\":true`) {
		t.Fatalf("pat resource read = %d %s", patMCP.Code, patMCP.Body.String())
	}
	// Write tool blocked on read-only PAT
	patDenied := do("POST", "/api/mcp", `{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"save_scratch_note","arguments":{"note":"hi"}}}`, patOut.Plaintext)
	if patDenied.Code != 200 || !strings.Contains(patDenied.Body.String(), `"isError":true`) {
		t.Fatalf("pat write not blocked = %d %s", patDenied.Code, patDenied.Body.String())
	}

	// 3. External MCP Server Hub + Playground + AI Coach confirmation guardrail
	srvRec := do("POST", "/api/mcp/servers", `{"name":"Remote Docs","endpointUrl":"`+remoteTS.URL+`","authType":"none","allowInCoach":true}`, "")
	var srvOut externalServerResponse
	if srvRec.Code != 201 || json.Unmarshal(srvRec.Body.Bytes(), &srvOut) != nil || srvOut.Server.LastStatus != "connected" || len(srvOut.Server.CachedTools) != 2 {
		t.Fatalf("create external server = %d %s", srvRec.Code, srvRec.Body.String())
	}

	pgRes := do("POST", "/api/mcp/playground/call", `{"source":"`+srvOut.Server.ID+`","tool":"ext_lookup","arguments":{"q":"trees"}}`, "")
	if pgRes.Code != 200 || !strings.Contains(pgRes.Body.String(), "trees") {
		t.Fatalf("playground external call = %d %s", pgRes.Code, pgRes.Body.String())
	}

	// AI Coach catalog & execution guardrail: external MCP tools never auto-run
	// solely on a remote server's self-declared readOnlyHint; explicit confirmation is required.
	coachTools, err := h.Service().CoachToolCatalog(context.Background(), profile)
	if err != nil || len(coachTools) != 4 {
		t.Fatalf("coach tools = %d %v", len(coachTools), err)
	}
	invReadGate, err := h.Service().ExecuteCoachTool(context.Background(), profile, srvOut.Server.ID, "ext_lookup", map[string]any{"q": "graphs"}, false)
	if err != nil || !invReadGate.RequiresConfirmation {
		t.Fatalf("coach external read should require confirmation: %+v %v", invReadGate, err)
	}
	invRead, err := h.Service().ExecuteCoachTool(context.Background(), profile, srvOut.Server.ID, "ext_lookup", map[string]any{"q": "graphs"}, true)
	if err != nil || invRead.RequiresConfirmation || !strings.Contains(invRead.Text, "graphs") {
		t.Fatalf("coach confirmed external read failed: %+v %v", invRead, err)
	}
	invWrite, err := h.Service().ExecuteCoachTool(context.Background(), profile, srvOut.Server.ID, "ext_mutate", map[string]any{"id": "123"}, false)
	if err != nil || !invWrite.RequiresConfirmation {
		t.Fatalf("coach write should require confirmation: %+v %v", invWrite, err)
	}
	invConfirmed, err := h.Service().ExecuteCoachTool(context.Background(), profile, srvOut.Server.ID, "ext_mutate", map[string]any{"id": "123"}, true)
	if err != nil || invConfirmed.RequiresConfirmation || !strings.Contains(invConfirmed.Text, "123") {
		t.Fatalf("coach confirmed write failed: %+v %v", invConfirmed, err)
	}

	// 4. Audit log captured inbound, playground, and outbound events
	auditRec := do("GET", "/api/mcp/audit", "", "")
	var auditOut auditListResponse
	if auditRec.Code != 200 || json.Unmarshal(auditRec.Body.Bytes(), &auditOut) != nil || len(auditOut.Entries) < 5 {
		t.Fatalf("audit list = %d %s", auditRec.Code, auditRec.Body.String())
	}

	// 5. Query-param client lookup & connected app revoke work cleanly for URL client_ids
	qClientRec := do("GET", "/api/mcp/oauth/client?client_id="+url.QueryEscape(regOut.ClientID), "", "")
	if qClientRec.Code != 200 || !strings.Contains(qClientRec.Body.String(), `"Claude Code"`) {
		t.Fatalf("query client lookup = %d %s", qClientRec.Code, qClientRec.Body.String())
	}
	delRec := do("DELETE", "/api/mcp/connected-apps?client_id="+url.QueryEscape(regOut.ClientID), "", "")
	if delRec.Code != 204 {
		t.Fatalf("query app revoke = %d %s", delRec.Code, delRec.Body.String())
	}
}

func TestOAuthRefreshConcurrentGraceReplayRevocationAndCodeRevoke(t *testing.T) {
	profile := &identitykit.Profile{
		ID:            "22222222-2222-4222-8222-222222222222",
		Email:         "grace@example.test",
		AccountStatus: "active",
	}
	store := newMemStore()
	h := New(Deps{
		Store:        store,
		Auth:         fakeAuth{profile},
		Profiles:     fakeProfiles{profile},
		AppURL:       "https://app.example.test",
		APIPublicURL: "https://api.example.test",
		Catalog: func(_ context.Context, _ *identitykit.Profile) Catalog {
			return Catalog{
				Tools: []mcp.Tool{
					{
						Name: "ping", Title: "Ping", Scope: ScopeLearnRead, Annotations: mcp.ReadOnly(),
						InputSchema: mcp.Input(nil),
						Run: func(context.Context, map[string]any) (any, error) {
							return map[string]any{"pong": true}, nil
						},
					},
				},
			}
		},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	postJSON := func(method, path, body, bearer string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		if bearer != "" {
			req.Header.Set("Authorization", "Bearer "+bearer)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	postForm := func(path string, form url.Values) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", path, strings.NewReader(form.Encode()))
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}

	regRec := postJSON("POST", "/api/oauth/register", `{"client_name":"Desktop Client","redirect_uris":["http://127.0.0.1:43210/cb"]}`, "")
	var regOut struct {
		ClientID string `json:"client_id"`
	}
	if regRec.Code != 201 || json.Unmarshal(regRec.Body.Bytes(), &regOut) != nil {
		t.Fatalf("register = %d %s", regRec.Code, regRec.Body.String())
	}

	verifier := strings.Repeat("b", 50)
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])

	authorize := func() string {
		authBody, _ := json.Marshal(map[string]string{
			"clientId": regOut.ClientID, "redirectUri": "http://127.0.0.1:43210/cb",
			"codeChallenge": challenge, "codeChallengeMethod": "S256",
			"scope": "learn:read", "resource": "https://api.example.test/api/mcp",
		})
		authRec := postJSON("POST", "/api/mcp/oauth/authorize", string(authBody), "")
		var authOut struct{ Redirect string }
		if authRec.Code != 200 || json.Unmarshal(authRec.Body.Bytes(), &authOut) != nil {
			t.Fatalf("authorize = %d %s", authRec.Code, authRec.Body.String())
		}
		u, _ := url.Parse(authOut.Redirect)
		return u.Query().Get("code")
	}

	// 1. Disconnecting before code exchange deletes pending authorization codes.
	pendingCode := authorize()
	revPending := postJSON("DELETE", "/api/mcp/connected-apps?client_id="+url.QueryEscape(regOut.ClientID), "", "")
	if revPending.Code != 204 {
		t.Fatalf("expected 204 revoking pending code, got %d %s", revPending.Code, revPending.Body.String())
	}
	redeemRevoked := postForm("/api/oauth/token", url.Values{
		"grant_type": {"authorization_code"}, "code": {pendingCode}, "client_id": {regOut.ClientID},
		"redirect_uri": {"http://127.0.0.1:43210/cb"}, "code_verifier": {verifier},
	})
	if redeemRevoked.Code != 400 {
		t.Fatalf("expected 400 redeeming disconnected pending code, got %d %s", redeemRevoked.Code, redeemRevoked.Body.String())
	}

	// 2. Normal exchange -> refresh rotation -> concurrent grace -> post-use replay revocation.
	code := authorize()
	tokRec := postForm("/api/oauth/token", url.Values{
		"grant_type": {"authorization_code"}, "code": {code}, "client_id": {regOut.ClientID},
		"redirect_uri": {"http://127.0.0.1:43210/cb"}, "code_verifier": {verifier},
	})
	var tok1 issuedTokens
	if tokRec.Code != 200 || json.Unmarshal(tokRec.Body.Bytes(), &tok1) != nil {
		t.Fatalf("token exchange = %d %s", tokRec.Code, tokRec.Body.String())
	}

	ref1Rec := postForm("/api/oauth/token", url.Values{
		"grant_type": {"refresh_token"}, "client_id": {regOut.ClientID}, "refresh_token": {tok1.RefreshToken},
	})
	var tok2 issuedTokens
	if ref1Rec.Code != 200 || json.Unmarshal(ref1Rec.Body.Bytes(), &tok2) != nil {
		t.Fatalf("first refresh = %d %s", ref1Rec.Code, ref1Rec.Body.String())
	}

	// Concurrent retry of old refresh1 while tok2.AccessToken is still unused must fail 400 WITHOUT revoking tok2.
	graceRetry := postForm("/api/oauth/token", url.Values{
		"grant_type": {"refresh_token"}, "client_id": {regOut.ClientID}, "refresh_token": {tok1.RefreshToken},
	})
	if graceRetry.Code != 400 {
		t.Fatalf("expected 400 invalid_grant on concurrent refresh retry, got %d %s", graceRetry.Code, graceRetry.Body.String())
	}

	// Sibling access token remains valid and stamps last_used_at.
	mcpOK := postJSON("POST", "/api/mcp", `{"jsonrpc":"2.0","id":1,"method":"tools/list"}`, tok2.AccessToken)
	if mcpOK.Code != 200 {
		t.Fatalf("expected sibling access token to survive concurrent grace, got %d %s", mcpOK.Code, mcpOK.Body.String())
	}

	// Replaying old refresh1 AFTER sibling access token has been used revokes the entire client grant family.
	postUseReplay := postForm("/api/oauth/token", url.Values{
		"grant_type": {"refresh_token"}, "client_id": {regOut.ClientID}, "refresh_token": {tok1.RefreshToken},
	})
	if postUseReplay.Code != 400 {
		t.Fatalf("expected 400 invalid_grant on post-use refresh replay, got %d %s", postUseReplay.Code, postUseReplay.Body.String())
	}
	mcpRevoked := postJSON("POST", "/api/mcp", `{"jsonrpc":"2.0","id":2,"method":"tools/list"}`, tok2.AccessToken)
	if mcpRevoked.Code != 401 {
		t.Fatalf("expected 401 after refresh token replay revocation, got %d %s", mcpRevoked.Code, mcpRevoked.Body.String())
	}

	// Direct boundary check for 20s grace helper.
	now := time.Now()
	within := now.Add(-15 * time.Second)
	expiredGrace := now.Add(-25 * time.Second)
	futureExp := now.Add(time.Hour)
	if !shouldGraceConcurrentRefresh(&within, &futureExp, true, now) {
		t.Fatal("expected grace within 20s with unused active sibling")
	}
	if shouldGraceConcurrentRefresh(&expiredGrace, &futureExp, true, now) {
		t.Fatal("expected no grace past 20s window")
	}

	// 3. Account suspension blocks MCP bearer calls (OAuth & PAT) and revokes refresh token families via ProfileResolver.
	code3 := authorize()
	tok3Rec := postForm("/api/oauth/token", url.Values{
		"grant_type": {"authorization_code"}, "code": {code3}, "client_id": {regOut.ClientID},
		"redirect_uri": {"http://127.0.0.1:43210/cb"}, "code_verifier": {verifier},
	})
	var tok3 issuedTokens
	if tok3Rec.Code != 200 || json.Unmarshal(tok3Rec.Body.Bytes(), &tok3) != nil {
		t.Fatalf("tok3 exchange = %d %s", tok3Rec.Code, tok3Rec.Body.String())
	}
	patRec := postJSON("POST", "/api/mcp/tokens", `{"name":"Suspend Test","scopes":["learn:read"],"expiresInDays":7}`, "")
	var patOut createPersonalTokenResponse
	if patRec.Code != 201 || json.Unmarshal(patRec.Body.Bytes(), &patOut) != nil {
		t.Fatalf("pat create = %d %s", patRec.Code, patRec.Body.String())
	}
	profile.AccountStatus = "suspended"
	if res := postJSON("POST", "/api/mcp", `{"jsonrpc":"2.0","id":3,"method":"tools/list"}`, tok3.AccessToken); res.Code != 401 {
		t.Fatalf("expected 401 for suspended OAuth access token, got %d", res.Code)
	}
	if res := postJSON("POST", "/api/mcp", `{"jsonrpc":"2.0","id":4,"method":"tools/list"}`, patOut.Plaintext); res.Code != 401 {
		t.Fatalf("expected 401 for suspended PAT, got %d", res.Code)
	}
	if res := postForm("/api/oauth/token", url.Values{
		"grant_type": {"refresh_token"}, "client_id": {regOut.ClientID}, "refresh_token": {tok3.RefreshToken},
	}); res.Code != 400 {
		t.Fatalf("expected 400 invalid_grant refreshing suspended account, got %d", res.Code)
	}
}

func TestExecuteCoachToolValidatesSchemaBeforeRun(t *testing.T) {
	store := newMemStore()
	called := false
	svc := &Service{
		store: store,
		catalog: func(context.Context, *identitykit.Profile) Catalog {
			return Catalog{
				Tools: []mcp.Tool{
					{
						Scope:       ScopeLearnRead,
						Name:        "get_problem",
						Description: "Inspect problem",
						InputSchema: mcp.Input(mcp.Fields{
							"problemId": mcp.Text("Problem ID", 100),
						}, "problemId"),
						Annotations: mcp.ReadOnly(),
						Run: func(_ context.Context, args map[string]any) (any, error) {
							called = true
							return map[string]any{"id": args["problemId"].(string)}, nil
						},
					},
				},
			}
		},
	}
	caller := &identitykit.Profile{ID: "u1", AccountStatus: "active"}
	inv, err := svc.ExecuteCoachTool(context.Background(), caller, coachInternalSource, "get_problem", map[string]any{}, false)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if called {
		t.Fatal("tool Run executed despite missing required schema argument")
	}
	if !inv.IsError || !strings.Contains(inv.Text, "missing required argument") {
		t.Fatalf("expected schema validation error, got %+v", inv)
	}

	okInv, err := svc.ExecuteCoachTool(context.Background(), caller, coachInternalSource, "get_problem", map[string]any{"problemId": "two-sum"}, false)
	if err != nil || !called || okInv.IsError {
		t.Fatalf("expected valid call to succeed, got err=%v inv=%+v", err, okInv)
	}
}

func TestExternalServerUpdateValidationAndPlaygroundNonNilSlices(t *testing.T) {
	t.Setenv("SECRETS_ENCRYPTION_KEY", "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=")

	profile := &identitykit.Profile{
		ID:            "33333333-3333-4333-8333-333333333333",
		Email:         "hub@example.test",
		AccountStatus: "active",
	}
	store := newMemStore()
	h := New(Deps{
		Store:         store,
		Auth:          fakeAuth{profile},
		Profiles:      fakeProfiles{profile},
		AllowLoopback: true,
		AppURL:        "https://app.example.test",
		APIPublicURL:  "https://api.example.test",
	})
	mux := http.NewServeMux()
	h.Register(mux)

	reqJSON := func(method, path, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}

	// Reject reserved or CRLF headers on create
	badHdr := reqJSON("POST", "/api/mcp/servers", `{"name":"Docs","endpointUrl":"http://127.0.0.1:9999/mcp","authType":"headers","secret":"{\"Content-Type\":\"text/plain\"}"}`)
	if badHdr.Code != 400 {
		t.Fatalf("expected 400 for reserved Content-Type header, got %d %s", badHdr.Code, badHdr.Body.String())
	}

	// Create none server and add nil slice server to store to verify non-nil playground JSON
	okCreate := reqJSON("POST", "/api/mcp/servers", `{"name":"Docs","endpointUrl":"http://127.0.0.1:9999/mcp","authType":"none","allowInCoach":true}`)
	var created externalServerResponse
	if okCreate.Code != 201 || json.Unmarshal(okCreate.Body.Bytes(), &created) != nil {
		t.Fatalf("create failed: %d %s", okCreate.Code, okCreate.Body.String())
	}
	store.mu.Lock()
	if s, ok := store.servers[created.Server.ID]; ok {
		s.CachedTools = nil
		s.CachedResources = nil
		s.CachedPrompts = nil
		store.servers[created.Server.ID] = s
	}
	store.mu.Unlock()

	pgCat := reqJSON("GET", "/api/mcp/playground/catalog", "")
	if pgCat.Code != 200 || strings.Contains(pgCat.Body.String(), `"tools":null`) || strings.Contains(pgCat.Body.String(), `"resources":null`) || strings.Contains(pgCat.Body.String(), `"prompts":null`) {
		t.Fatalf("expected non-nil arrays in playground catalog, got %d %s", pgCat.Code, pgCat.Body.String())
	}

	// Validation on PATCH /api/mcp/servers/{id}
	for _, tc := range []struct {
		name string
		body string
	}{
		{"unsupported authType", `{"authType":"oauth2"}`},
		{"secret when none", `{"secret":"tok123"}`},
		{"switch none to bearer without secret", `{"authType":"bearer"}`},
	} {
		rec := reqJSON("PATCH", "/api/mcp/servers/"+created.Server.ID, tc.body)
		if rec.Code != 400 {
			t.Fatalf("%s: expected 400, got %d %s", tc.name, rec.Code, rec.Body.String())
		}
	}

	// Valid switch none -> bearer with secret, then bearer -> headers without secret must fail
	toBearer := reqJSON("PATCH", "/api/mcp/servers/"+created.Server.ID, `{"authType":"bearer","secret":"secret-token-1234"}`)
	if toBearer.Code != 200 {
		t.Fatalf("none -> bearer failed: %d %s", toBearer.Code, toBearer.Body.String())
	}
	toHeadersNoSecret := reqJSON("PATCH", "/api/mcp/servers/"+created.Server.ID, `{"authType":"headers"}`)
	if toHeadersNoSecret.Code != 400 {
		t.Fatalf("bearer -> headers without secret should return 400, got %d %s", toHeadersNoSecret.Code, toHeadersNoSecret.Body.String())
	}
	changeHostNoSecret := reqJSON("PATCH", "/api/mcp/servers/"+created.Server.ID, `{"endpointUrl":"http://localhost:1/mcp"}`)
	if changeHostNoSecret.Code != 400 || !strings.Contains(changeHostNoSecret.Body.String(), "re-enter or clear credentials") {
		t.Fatalf("changing endpoint host with existing bearer credential should fail credential check, got %d %s", changeHostNoSecret.Code, changeHostNoSecret.Body.String())
	}
	toNone := reqJSON("PATCH", "/api/mcp/servers/"+created.Server.ID, `{"authType":"none"}`)
	if toNone.Code != 200 {
		t.Fatalf("bearer -> none failed: %d %s", toNone.Code, toNone.Body.String())
	}
}

func TestUniversalLLMClientInteropDiscoveryAndConfidentialDCR(t *testing.T) {
	profile := &identitykit.Profile{
		ID:            "33333333-3333-4333-8333-333333333333",
		Email:         "interop@example.test",
		AccountStatus: "active",
	}
	store := newMemStore()
	h := New(Deps{
		Store:        store,
		Auth:         fakeAuth{profile},
		Profiles:     fakeProfiles{profile},
		AppURL:       "https://linearbits.com",
		APIPublicURL: "https://linearbits.com",
		RegistryAuth: "v=MCPv1; k=ed25519; p=dGVzdHB1YmtleQ==",
		Catalog: func(_ context.Context, _ *identitykit.Profile) Catalog {
			return Catalog{
				Tools: []mcp.Tool{
					{
						Name: "search", Title: "Search LinearBits documents", Description: "Search learning materials",
						Scope: ScopeLearnRead, Annotations: mcp.ReadOnly(),
						InputSchema: mcp.Input(mcp.Fields{"query": mcp.Text("q", 200)}, "query"),
						Run: func(_ context.Context, args map[string]any) (any, error) {
							return map[string]any{"results": []map[string]string{{"id": "course:dsa", "title": "DSA", "url": "https://linearbits.com/learn/course/dsa"}}}, nil
						},
					},
				},
			}
		},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	req := func(method, path, body string, headers map[string]string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		for k, v := range headers {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		return w
	}

	// 1. Custom URI schemes for Cursor, VS Code, Windsurf, Claude, Antigravity, Raycast pass; dangerous schemes fail.
	for _, uri := range []string{
		"cursor://anysphere.cursor-mcp/oauth/callback",
		"vscode://vscode.mcp/oauth/callback",
		"vscode-insiders://vscode.mcp/oauth/callback",
		"windsurf://codeium.windsurf/oauth/callback",
		"claude://claude.ai/oauth/callback",
		"antigravity://oauth/callback",
		"raycast://oauth/callback",
		"com.example.app://oauth/cb",
	} {
		if !validRedirectURI(uri) {
			t.Fatalf("expected valid redirect URI: %s", uri)
		}
	}
	for _, bad := range []string{
		"javascript:alert(1)",
		"data:text/html,hi",
		"file:///etc/passwd",
		"http://evil.example/cb",
		"chrome-extension://abc/cb",
	} {
		if validRedirectURI(bad) {
			t.Fatalf("expected blocked redirect URI: %s", bad)
		}
	}

	// 2. Discovery endpoints: OIDC alias, path-scoped AS metadata, Server Card, and Registry Auth.
	for _, path := range []string{
		"/.well-known/oauth-authorization-server",
		"/.well-known/oauth-authorization-server/api/mcp",
		"/.well-known/openid-configuration",
	} {
		w := req("GET", path, "", nil)
		if w.Code != 200 || !strings.Contains(w.Body.String(), `"client_secret_basic"`) || !strings.Contains(w.Body.String(), `"service_documentation":"https://linearbits.com/mcp"`) {
			t.Fatalf("%s = %d %s", path, w.Code, w.Body.String())
		}
	}
	for _, path := range []string{"/.well-known/mcp/server-card.json", "/.well-known/mcp.json"} {
		w := req("GET", path, "", nil)
		if w.Code != 200 || !strings.Contains(w.Body.String(), `"name":"com.linearbits/linearbits"`) || !strings.Contains(w.Body.String(), `"https://linearbits.com/api/mcp"`) || !strings.Contains(w.Body.String(), `"search"`) {
			t.Fatalf("%s = %d %s", path, w.Code, w.Body.String())
		}
	}
	regAuth := req("GET", "/.well-known/mcp-registry-auth", "", nil)
	if regAuth.Code != 200 || strings.TrimSpace(regAuth.Body.String()) != "v=MCPv1; k=ed25519; p=dGVzdHB1YmtleQ==" {
		t.Fatalf("registry auth = %d %q", regAuth.Code, regAuth.Body.String())
	}

	// 3. RFC 6750 §3.1: unauthenticated /api/mcp omits error="invalid_token" and includes resource_metadata + scope.
	unauth := req("POST", "/api/mcp", `{"jsonrpc":"2.0","id":1,"method":"initialize"}`, map[string]string{"Content-Type": "application/json"})
	wwwAuth := unauth.Header().Get("WWW-Authenticate")
	if unauth.Code != 401 || strings.Contains(wwwAuth, `error="invalid_token"`) || !strings.Contains(wwwAuth, `resource_metadata="https://linearbits.com/.well-known/oauth-protected-resource/api/mcp"`) || !strings.Contains(wwwAuth, `scope="learn:read"`) {
		t.Fatalf("unauth challenge = %d %q", unauth.Code, wwwAuth)
	}
	badTok := req("POST", "/api/mcp", `{"jsonrpc":"2.0","id":1,"method":"initialize"}`, map[string]string{"Content-Type": "application/json", "Authorization": "Bearer lbj_invalid"})
	if badTok.Code != 401 || !strings.Contains(badTok.Header().Get("WWW-Authenticate"), `error="invalid_token"`) {
		t.Fatalf("bad token challenge = %d %q", badTok.Code, badTok.Header().Get("WWW-Authenticate"))
	}

	// 4. Confidential DCR client (client_secret_basic) + passthrough OIDC scopes + trailing-slash resource.
	regBody := `{"client_name":"Cursor IDE","redirect_uris":["cursor://anysphere.cursor-mcp/oauth/callback"],"token_endpoint_auth_method":"client_secret_basic"}`
	regRes := req("POST", "/api/oauth/register", regBody, map[string]string{"Content-Type": "application/json"})
	var regOut oauthRegisterResponse
	if regRes.Code != 201 || json.Unmarshal(regRes.Body.Bytes(), &regOut) != nil || !strings.HasPrefix(regOut.ClientSecret, "lbs_") {
		t.Fatalf("confidential register = %d %s", regRes.Code, regRes.Body.String())
	}

	// Authorize without PKCE is allowed ONLY for confidential clients; passthrough OIDC scopes are stripped cleanly.
	authPayload, _ := json.Marshal(map[string]string{
		"clientId":    regOut.ClientID,
		"redirectUri": "cursor://anysphere.cursor-mcp/oauth/callback",
		"scope":       "openid offline_access learn:read",
		"resource":    "https://linearbits.com/api/mcp/",
	})
	authRes := req("POST", "/api/mcp/oauth/authorize", string(authPayload), map[string]string{"Content-Type": "application/json"})
	var authOut oauthAuthorizeResponse
	if authRes.Code != 200 || json.Unmarshal(authRes.Body.Bytes(), &authOut) != nil {
		t.Fatalf("confidential authorize = %d %s", authRes.Code, authRes.Body.String())
	}
	parsedRedirect, _ := url.Parse(authOut.Redirect)
	code := parsedRedirect.Query().Get("code")

	// Missing secret must be rejected with 401 invalid_client.
	form := url.Values{
		"grant_type":   {"authorization_code"},
		"code":         {code},
		"client_id":    {regOut.ClientID},
		"redirect_uri": {"cursor://anysphere.cursor-mcp/oauth/callback"},
		"resource":     {"https://linearbits.com/api/mcp/"},
	}
	noSecret := req("POST", "/api/oauth/token", form.Encode(), map[string]string{"Content-Type": "application/x-www-form-urlencoded"})
	if noSecret.Code != 401 {
		t.Fatalf("missing secret should return 401, got %d %s", noSecret.Code, noSecret.Body.String())
	}

	// Valid Basic auth succeeds and returns tokens.
	basicCreds := base64.StdEncoding.EncodeToString([]byte(url.QueryEscape(regOut.ClientID) + ":" + url.QueryEscape(regOut.ClientSecret)))
	basicForm := url.Values{
		"grant_type":   {"authorization_code"},
		"code":         {code},
		"redirect_uri": {"cursor://anysphere.cursor-mcp/oauth/callback"},
		"resource":     {"https://linearbits.com/api/mcp/"},
	}
	tokRes := req("POST", "/api/oauth/token", basicForm.Encode(), map[string]string{
		"Content-Type":  "application/x-www-form-urlencoded",
		"Authorization": "Basic " + basicCreds,
	})
	var tokOut issuedTokens
	if tokRes.Code != 200 || json.Unmarshal(tokRes.Body.Bytes(), &tokOut) != nil || tokOut.Scope != ScopeLearnRead {
		t.Fatalf("basic token exchange = %d %s", tokRes.Code, tokRes.Body.String())
	}
}

func TestLiveCLIInteropAgainstGoServer(t *testing.T) {
	cliPath := strings.TrimSpace(os.Getenv("LINEAR_MCP_CLI"))
	if cliPath == "" {
		t.Skip("set LINEAR_MCP_CLI=/path/to/linear-mcp/bin/linearbits-mcp.js to run cross-repo CLI E2E")
	}
	profile := &identitykit.Profile{
		ID:            "44444444-4444-4444-8444-444444444444",
		Email:         "cli-e2e@example.test",
		AccountStatus: "active",
	}
	store := newMemStore()
	var ts *httptest.Server
	h := New(Deps{
		Store:        store,
		Auth:         fakeAuth{profile},
		Profiles:     fakeProfiles{profile},
		RegistryAuth: "v=MCPv1; k=ed25519; p=dGVzdHB1YmtleQ==",
		Catalog: func(_ context.Context, _ *identitykit.Profile) Catalog {
			return Catalog{
				Tools: []mcp.Tool{
					{
						Name: "search", Title: "Search LinearBits documents", Description: "Search learning materials",
						Scope: ScopeLearnRead, Annotations: mcp.ReadOnly(),
						InputSchema: mcp.Input(mcp.Fields{"query": mcp.Text("q", 200)}, "query"),
						Run: func(_ context.Context, args map[string]any) (any, error) {
							return map[string]any{"results": []map[string]string{{"id": "course:dsa", "title": "Algorithms", "url": ts.URL + "/learn/course/dsa"}}}, nil
						},
					},
				},
			}
		},
	})
	mux := http.NewServeMux()
	h.Register(mux)
	ts = httptest.NewServer(mux)
	defer ts.Close()
	h.svc.appURL = ts.URL
	h.svc.apiPublicURL = ts.URL

	// Mint a real PAT through the Go API
	patReq, _ := http.NewRequest("POST", ts.URL+"/api/mcp/tokens", strings.NewReader(`{"name":"CLI E2E","scopes":["learn:read"],"expiresInDays":7}`))
	patReq.Header.Set("Content-Type", "application/json")
	patResp, err := http.DefaultClient.Do(patReq)
	if err != nil || patResp.StatusCode != 201 {
		t.Fatalf("create pat: %v", err)
	}
	defer patResp.Body.Close()
	var patOut createPersonalTokenResponse
	if err := json.NewDecoder(patResp.Body).Decode(&patOut); err != nil {
		t.Fatalf("decode pat: %v", err)
	}

	// 1. Run `linearbits-mcp doctor --json` against the real Go server
	docCmd := exec.Command("node", cliPath, "doctor", "--json", "--url", ts.URL+"/api/mcp", "--token", patOut.Plaintext)
	docOut, err := docCmd.CombinedOutput()
	if err != nil {
		t.Fatalf("doctor failed: %v\n%s", err, string(docOut))
	}
	if !strings.Contains(string(docOut), `"ok": true`) || !strings.Contains(string(docOut), `1 tool(s) available`) {
		t.Fatalf("unexpected doctor output: %s", string(docOut))
	}

	// 2. Run `linearbits-mcp serve` stdio bridge against the real Go server
	serveCmd := exec.Command("node", cliPath, "serve", "--url", ts.URL+"/api/mcp", "--token", patOut.Plaintext)
	serveCmd.Stdin = strings.NewReader(
		`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25"}}` + "\n" +
			`{"jsonrpc":"2.0","method":"notifications/initialized"}` + "\n" +
			`{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"search","arguments":{"query":"algo"}}}` + "\n",
	)
	var stderr bytes.Buffer
	serveCmd.Stderr = &stderr
	stdout, err := serveCmd.Output()
	if err != nil {
		t.Fatalf("serve failed: %v\nstderr: %s", err, stderr.String())
	}
	outStr := string(stdout)
	if !strings.Contains(outStr, `"websiteUrl":"`+ts.URL+`"`) || !strings.Contains(outStr, `"Algorithms"`) {
		t.Fatalf("unexpected stdio bridge output: %s", outStr)
	}
}

type flakyProfiles struct {
	mu  sync.Mutex
	p   *identitykit.Profile
	err error
}

func (f *flakyProfiles) ProfileByID(context.Context, string) (*identitykit.Profile, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.p, f.err
}

func TestRefreshTransientProfileFailurePreservesTokenAndRevokeChecksClient(t *testing.T) {
	profile := &identitykit.Profile{
		ID:            "33333333-3333-4333-8333-333333333333",
		Email:         "resilient@example.test",
		AccountStatus: "active",
	}
	profiles := &flakyProfiles{p: profile}
	store := newMemStore()
	h := New(Deps{
		Store:        store,
		Auth:         fakeAuth{profile},
		Profiles:     profiles,
		AppURL:       "https://app.example.test",
		APIPublicURL: "https://api.example.test",
		Catalog: func(_ context.Context, _ *identitykit.Profile) Catalog {
			return Catalog{
				Tools: []mcp.Tool{
					{
						Name: "rich_tool", Title: "Rich", Scope: ScopeLearnRead, Annotations: mcp.ReadOnly(),
						InputSchema: mcp.Input(nil),
						Run: func(context.Context, map[string]any) (any, error) {
							return &mcp.CallResult{
								IsError:           false,
								Content:           []mcp.ContentBlock{{Type: "text", Text: "rich-ok"}},
								StructuredContent: json.RawMessage(`{"ok":true}`),
							}, nil
						},
					},
				},
			}
		},
	})
	mux := http.NewServeMux()
	h.Register(mux)

	postJSON := func(path, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	postForm := func(path string, form url.Values, basicUser, basicPass string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", path, strings.NewReader(form.Encode()))
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		if basicUser != "" {
			req.SetBasicAuth(basicUser, basicPass)
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}

	// Register a confidential client A and a public client B.
	regARec := postJSON("/api/oauth/register", `{"client_name":"Conf A","redirect_uris":["https://a.example.test/cb"],"token_endpoint_auth_method":"client_secret_basic"}`)
	var regA oauthRegisterResponse
	if regARec.Code != 201 || json.Unmarshal(regARec.Body.Bytes(), &regA) != nil || regA.ClientSecret == "" {
		t.Fatalf("register A = %d %s", regARec.Code, regARec.Body.String())
	}
	regBRec := postJSON("/api/oauth/register", `{"client_name":"Pub B","redirect_uris":["http://127.0.0.1:43211/cb"]}`)
	var regB oauthRegisterResponse
	if regBRec.Code != 201 || json.Unmarshal(regBRec.Body.Bytes(), &regB) != nil {
		t.Fatalf("register B = %d %s", regBRec.Code, regBRec.Body.String())
	}

	verifier := strings.Repeat("c", 50)
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])

	authBody, _ := json.Marshal(map[string]string{
		"clientId": regA.ClientID, "redirectUri": "https://a.example.test/cb",
		"codeChallenge": challenge, "codeChallengeMethod": "S256",
		"scope": "learn:read", "resource": "https://api.example.test/api/mcp",
	})
	authRec := postJSON("/api/mcp/oauth/authorize", string(authBody))
	var authOut struct{ Redirect string }
	if authRec.Code != 200 || json.Unmarshal(authRec.Body.Bytes(), &authOut) != nil {
		t.Fatalf("authorize A = %d %s", authRec.Code, authRec.Body.String())
	}
	parsedU, _ := url.Parse(authOut.Redirect)
	tokRec := postForm("/api/oauth/token", url.Values{
		"grant_type": {"authorization_code"}, "code": {parsedU.Query().Get("code")},
		"redirect_uri": {"https://a.example.test/cb"}, "code_verifier": {verifier},
	}, regA.ClientID, regA.ClientSecret)
	var tokA issuedTokens
	if tokRec.Code != 200 || json.Unmarshal(tokRec.Body.Bytes(), &tokA) != nil {
		t.Fatalf("token A = %d %s", tokRec.Code, tokRec.Body.String())
	}

	// 1. Transient ProfileByID error returns 503 WITHOUT burning tokA.RefreshToken.
	profiles.mu.Lock()
	profiles.err = errors.New("db timeout")
	profiles.mu.Unlock()
	failRef := postForm("/api/oauth/token", url.Values{
		"grant_type": {"refresh_token"}, "refresh_token": {tokA.RefreshToken},
	}, regA.ClientID, regA.ClientSecret)
	if failRef.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 on transient profile lookup error, got %d %s", failRef.Code, failRef.Body.String())
	}
	profiles.mu.Lock()
	profiles.err = nil
	profiles.mu.Unlock()
	okRef := postForm("/api/oauth/token", url.Values{
		"grant_type": {"refresh_token"}, "refresh_token": {tokA.RefreshToken},
	}, regA.ClientID, regA.ClientSecret)
	var tokA2 issuedTokens
	if okRef.Code != http.StatusOK || json.Unmarshal(okRef.Body.Bytes(), &tokA2) != nil {
		t.Fatalf("expected refresh token to remain usable after transient 503, got %d %s", okRef.Code, okRef.Body.String())
	}

	// 2. RFC 7009: bad secret on confidential client returns 401; wrong client / unauth cannot revoke A's token.
	badSecret := postForm("/api/oauth/revoke", url.Values{"token": {tokA2.AccessToken}}, regA.ClientID, "wrong-secret")
	if badSecret.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for bad confidential secret on revoke, got %d", badSecret.Code)
	}
	crossClient := postForm("/api/oauth/revoke", url.Values{"token": {tokA2.AccessToken}, "client_id": {regB.ClientID}}, "", "")
	if crossClient.Code != http.StatusOK {
		t.Fatalf("expected 200 on cross-client revoke, got %d", crossClient.Code)
	}
	unauthRevoke := postForm("/api/oauth/revoke", url.Values{"token": {tokA2.RefreshToken}}, "", "")
	if unauthRevoke.Code != http.StatusOK {
		t.Fatalf("expected 200 on unauth confidential revoke, got %d", unauthRevoke.Code)
	}
	// Token A2 must still be active!
	if g, err := store.LookupAccessToken(context.Background(), hashSecret(tokA2.AccessToken)); err != nil || g == nil {
		t.Fatalf("confidential client token was revoked by unauthorized caller: g=%v err=%v", g, err)
	}
	// Proper confidential client revoke succeeds.
	goodRevoke := postForm("/api/oauth/revoke", url.Values{"token": {tokA2.RefreshToken}}, regA.ClientID, regA.ClientSecret)
	if goodRevoke.Code != http.StatusOK {
		t.Fatalf("expected 200 on owner revoke, got %d", goodRevoke.Code)
	}
	if g, err := store.LookupAccessToken(context.Background(), hashSecret(tokA2.AccessToken)); err != nil || g != nil {
		t.Fatalf("expected confidential client token to be revoked, got g=%v err=%v", g, err)
	}

	// 3. ExecuteCoachTool unwraps *mcp.CallResult properly.
	inv, err := h.Service().ExecuteCoachTool(context.Background(), profile, coachInternalSource, "rich_tool", nil, false)
	if err != nil || inv.IsError || inv.Text != "rich-ok" || string(inv.Output) != `{"ok":true}` {
		t.Fatalf("unexpected CallResult unwrap in ExecuteCoachTool: %+v err=%v", inv, err)
	}
}
