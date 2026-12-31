package mcp

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

const refreshReuseGrace = 20 * time.Second

// Repository persists MCP OAuth grants, Personal Access Tokens, External MCP servers,
// and MCP audit logs in PostgreSQL.
type Repository struct {
	db *database.DB
}

// NewRepository constructs an MCP Repository backed by db.
func NewRepository(db *database.DB) *Repository {
	return &Repository{db: db}
}

func hashSecret(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

// CreateOAuthClient inserts a dynamically registered OAuth client.
func (r *Repository) CreateOAuthClient(ctx context.Context, c OAuthClient) error {
	kind := c.ClientKind
	if kind == "" {
		kind = "dcr"
	}
	authMethod := c.TokenEndpointAuthMethod
	if authMethod == "" {
		authMethod = "none"
	}
	_, err := r.db.Pool().Exec(ctx, `
		INSERT INTO platform.mcp_oauth_clients
			(client_id, client_name, redirect_uris, client_kind, token_endpoint_auth_method, client_secret_hash, metadata_url, logo_uri, client_uri, refreshed_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		c.ClientID, c.ClientName, c.RedirectURIs, kind, authMethod, c.ClientSecretHash, c.MetadataURL, c.LogoURI, c.ClientURI, c.RefreshedAt)
	return err
}

// UpsertCIMDClient saves or refreshes a Client ID Metadata Document client.
func (r *Repository) UpsertCIMDClient(ctx context.Context, c OAuthClient) error {
	now := time.Now().UTC()
	_, err := r.db.Pool().Exec(ctx, `
		INSERT INTO platform.mcp_oauth_clients
			(client_id, client_name, redirect_uris, client_kind, token_endpoint_auth_method, client_secret_hash, metadata_url, logo_uri, client_uri, refreshed_at)
		VALUES ($1, $2, $3, 'cimd', 'none', '', $4, $5, $6, $7)
		ON CONFLICT (client_id) DO UPDATE SET
			client_name                = EXCLUDED.client_name,
			redirect_uris              = EXCLUDED.redirect_uris,
			client_kind                = 'cimd',
			token_endpoint_auth_method = 'none',
			client_secret_hash         = '',
			metadata_url               = EXCLUDED.metadata_url,
			logo_uri                   = EXCLUDED.logo_uri,
			client_uri                 = EXCLUDED.client_uri,
			refreshed_at               = EXCLUDED.refreshed_at`,
		c.ClientID, c.ClientName, c.RedirectURIs, c.MetadataURL, c.LogoURI, c.ClientURI, now)
	return err
}

// GetOAuthClient loads an OAuth client by ID.
func (r *Repository) GetOAuthClient(ctx context.Context, clientID string) (*OAuthClient, error) {
	var c OAuthClient
	err := r.db.Pool().QueryRow(ctx, `
		SELECT client_id, client_name, redirect_uris, client_kind, token_endpoint_auth_method, client_secret_hash, metadata_url, logo_uri, client_uri, refreshed_at
		FROM platform.mcp_oauth_clients
		WHERE client_id = $1`, clientID).
		Scan(&c.ClientID, &c.ClientName, &c.RedirectURIs, &c.ClientKind, &c.TokenEndpointAuthMethod, &c.ClientSecretHash, &c.MetadataURL, &c.LogoURI, &c.ClientURI, &c.RefreshedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// CreateOAuthCode stores a short-lived authorization code hash with PKCE challenge.
func (r *Repository) CreateOAuthCode(ctx context.Context, codeHash, clientID, profileID, redirectURI, challenge, scope string, expires time.Time) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
		INSERT INTO platform.mcp_oauth_codes (code_hash, client_id, profile_id, redirect_uri, code_challenge, scope, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		codeHash, clientID, pid, redirectURI, challenge, scope, expires)
	return err
}

// TakeOAuthCode atomically consumes a single-use authorization code if unexpired.
func (r *Repository) TakeOAuthCode(ctx context.Context, codeHash string) (clientID, profileID, redirectURI, challenge, scope string, found bool, err error) {
	var expires time.Time
	err = r.db.Pool().QueryRow(ctx, `
		DELETE FROM platform.mcp_oauth_codes WHERE code_hash = $1
		RETURNING client_id, profile_id::text, redirect_uri, code_challenge, scope, expires_at`, codeHash).
		Scan(&clientID, &profileID, &redirectURI, &challenge, &scope, &expires)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", "", "", "", false, nil
	}
	if err != nil {
		return "", "", "", "", "", false, err
	}
	if time.Now().After(expires) {
		return "", "", "", "", "", false, nil
	}
	return clientID, profileID, redirectURI, challenge, scope, true, nil
}

// IssueOAuthTokens inserts a new access/refresh token pair.
func (r *Repository) IssueOAuthTokens(ctx context.Context, clientID, profileID, scope, accessHash, refreshHash string, accessExp, refreshExp time.Time) error {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.db.Pool().Exec(ctx, `
		INSERT INTO platform.mcp_oauth_tokens
			(client_id, profile_id, access_hash, refresh_hash, scope, access_expires_at, refresh_expires_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		clientID, pid, accessHash, refreshHash, scope, accessExp, refreshExp)
	return err
}

func shouldGraceConcurrentRefresh(revoked, refreshExpires *time.Time, hasUnusedActiveSibling bool, now time.Time) bool {
	if revoked == nil || !hasUnusedActiveSibling {
		return false
	}
	if refreshExpires != nil && now.After(*refreshExpires) {
		return false
	}
	elapsed := now.Sub(*revoked)
	return elapsed >= 0 && elapsed <= refreshReuseGrace
}

// LookupRefreshToken resolves the owning profileID and clientID of an unrevoked, unexpired
// refresh token without rotating it, allowing profile/status and client ownership checks
// before consuming or revoking the token.
func (r *Repository) LookupRefreshToken(ctx context.Context, refreshHash, clientID string) (string, string, bool, error) {
	var profileID, tokenClientID string
	var err error
	if clientID != "" {
		err = r.db.Pool().QueryRow(ctx, `
			SELECT profile_id::text, client_id
			FROM platform.mcp_oauth_tokens
			WHERE refresh_hash = $1
			  AND client_id = $2
			  AND revoked_at IS NULL
			  AND (refresh_expires_at IS NULL OR refresh_expires_at > now())`, refreshHash, clientID).
			Scan(&profileID, &tokenClientID)
	} else {
		err = r.db.Pool().QueryRow(ctx, `
			SELECT profile_id::text, client_id
			FROM platform.mcp_oauth_tokens
			WHERE refresh_hash = $1
			  AND revoked_at IS NULL
			  AND (refresh_expires_at IS NULL OR refresh_expires_at > now())`, refreshHash).
			Scan(&profileID, &tokenClientID)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", false, nil
	}
	if err != nil {
		return "", "", false, err
	}
	return profileID, tokenClientID, true, nil
}

// RotateRefreshToken rotates a refresh token with reuse-detection revocation and a
// 20-second concurrent-refresh grace window when an unused active sibling exists.
func (r *Repository) RotateRefreshToken(ctx context.Context, refreshHash, clientID, accessHash, newRefreshHash string, accessExp, refreshExp time.Time) (string, string, bool, bool, error) {
	tx, err := r.db.Pool().Begin(ctx)
	if err != nil {
		return "", "", false, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var id, profileID, scope string
	var revoked, refreshExpires *time.Time
	var familyID string
	err = tx.QueryRow(ctx, `
		SELECT id::text, profile_id::text, scope, revoked_at, refresh_expires_at, family_id::text
		FROM platform.mcp_oauth_tokens
		WHERE refresh_hash = $1 AND client_id = $2
		FOR UPDATE`, refreshHash, clientID).
		Scan(&id, &profileID, &scope, &revoked, &refreshExpires, &familyID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", "", false, false, nil
	}
	if err != nil {
		return "", "", false, false, err
	}
	now := time.Now()
	if revoked != nil {
		// Allow a 20s concurrent-refresh grace window only when an unused
		// active sibling exists in this exact token family (RFC 9700).
		var dbNow time.Time
		var hasUnusedActiveSibling bool
		if err := tx.QueryRow(ctx, `
			SELECT now(), EXISTS (
				SELECT 1
				FROM platform.mcp_oauth_tokens
				WHERE family_id = $1::uuid
				  AND id <> $2::uuid
				  AND revoked_at IS NULL
				  AND last_used_at IS NULL
				  AND (refresh_expires_at IS NULL OR refresh_expires_at > now())
			)`, familyID, id).Scan(&dbNow, &hasUnusedActiveSibling); err != nil {
			return "", "", false, false, err
		}
		if shouldGraceConcurrentRefresh(revoked, refreshExpires, hasUnusedActiveSibling, dbNow) {
			return "", "", false, false, nil
		}
		// Scope reuse revocation strictly to this token family (RFC 9700) so
		// independent devices/grants using the same client_id are unaffected,
		// and a second login can never suppress theft detection.
		if _, err := tx.Exec(ctx, `
			UPDATE platform.mcp_oauth_tokens SET revoked_at = now()
			WHERE family_id = $1::uuid AND revoked_at IS NULL`,
			familyID); err != nil {
			return "", "", false, false, err
		}
		return "", "", false, true, tx.Commit(ctx)
	}
	if refreshExpires != nil && now.After(*refreshExpires) {
		return "", "", false, false, nil
	}
	if _, err := tx.Exec(ctx, `UPDATE platform.mcp_oauth_tokens SET revoked_at = now() WHERE id = $1::uuid`, id); err != nil {
		return "", "", false, false, err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO platform.mcp_oauth_tokens
			(client_id, profile_id, access_hash, refresh_hash, scope, access_expires_at, refresh_expires_at, family_id)
		VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, $8::uuid)`,
		clientID, profileID, accessHash, newRefreshHash, scope, accessExp, refreshExp, familyID); err != nil {
		return "", "", false, false, err
	}
	return profileID, scope, true, false, tx.Commit(ctx)
}

// LookupAccessToken resolves an active OAuth access token hash and refreshes
// last_used_at at most once per minute to avoid per-request row-lock contention
// and WAL churn under concurrent MCP traffic.
func (r *Repository) LookupAccessToken(ctx context.Context, accessHash string) (*TokenGrant, error) {
	var id, profileID, clientID, clientName, scope string
	err := r.db.Pool().QueryRow(ctx, `
		WITH tok AS (
			SELECT t.id, t.profile_id, t.client_id, c.client_name, t.scope, t.last_used_at
			FROM platform.mcp_oauth_tokens t
			JOIN platform.mcp_oauth_clients c ON c.client_id = t.client_id
			WHERE t.access_hash = $1
			  AND t.revoked_at IS NULL
			  AND t.access_expires_at > now()
		),
		touched AS (
			UPDATE platform.mcp_oauth_tokens t
			SET last_used_at = now()
			FROM tok
			WHERE t.id = tok.id
			  AND (tok.last_used_at IS NULL OR tok.last_used_at < now() - interval '1 minute')
		)
		SELECT id::text, profile_id::text, client_id, client_name, scope FROM tok`, accessHash).
		Scan(&id, &profileID, &clientID, &clientName, &scope)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &TokenGrant{
		Kind:      "oauth",
		TokenID:   id,
		ProfileID: profileID,
		ClientID:  clientID,
		ActorName: clientName,
		Scopes:    strings.Fields(scope),
	}, nil
}

// ListConnectedApps lists OAuth clients with live grants for profileID.
func (r *Repository) ListConnectedApps(ctx context.Context, profileID string) ([]ConnectedApp, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT c.client_id, c.client_name, c.client_kind, c.client_uri,
		       array_to_string(array_agg(DISTINCT s), ' ') AS scopes,
		       min(t.created_at) AS connected_at,
		       max(t.last_used_at) AS last_used_at
		FROM platform.mcp_oauth_tokens t
		JOIN platform.mcp_oauth_clients c ON c.client_id = t.client_id
		CROSS JOIN LATERAL regexp_split_to_table(t.scope, '\s+') AS s
		WHERE t.profile_id = $1
		  AND t.revoked_at IS NULL
		  AND (t.refresh_expires_at IS NULL OR t.refresh_expires_at > now() OR t.access_expires_at > now())
		GROUP BY c.client_id, c.client_name, c.client_kind, c.client_uri
		ORDER BY min(t.created_at) DESC`, pid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	apps := []ConnectedApp{}
	for rows.Next() {
		var app ConnectedApp
		var scopeStr string
		if err := rows.Scan(&app.ClientID, &app.ClientName, &app.ClientKind, &app.ClientURI, &scopeStr, &app.ConnectedAt, &app.LastUsedAt); err != nil {
			return nil, err
		}
		app.Scopes = strings.Fields(scopeStr)
		apps = append(apps, app)
	}
	return apps, rows.Err()
}

// RevokeAllForProfileTx withdraws every platform MCP grant (pending OAuth
// authorization codes, active OAuth tokens, and active Personal Access Tokens)
// for profileID inside the caller's transaction.
func RevokeAllForProfileTx(ctx context.Context, tx pgx.Tx, profileID string) (int64, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, err
	}
	var affected int64
	err = tx.QueryRow(ctx, `
		WITH codes AS (
			DELETE FROM platform.mcp_oauth_codes
			WHERE profile_id = $1
			RETURNING 1
		),
		oauth_toks AS (
			UPDATE platform.mcp_oauth_tokens SET revoked_at = now()
			WHERE profile_id = $1 AND revoked_at IS NULL
			RETURNING 1
		),
		pats AS (
			UPDATE platform.mcp_personal_tokens SET revoked_at = now()
			WHERE profile_id = $1 AND revoked_at IS NULL
			RETURNING 1
		)
		SELECT (SELECT count(*) FROM codes) + (SELECT count(*) FROM oauth_toks) + (SELECT count(*) FROM pats)`, pid).Scan(&affected)
	if err != nil {
		return 0, err
	}
	return affected, nil
}

// RevokeConnectedApp revokes all active OAuth tokens and pending authorization codes for a client on profileID.
func (r *Repository) RevokeConnectedApp(ctx context.Context, profileID, clientID string) (bool, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	var affected int
	err = r.db.Pool().QueryRow(ctx, `
		WITH codes AS (
			DELETE FROM platform.mcp_oauth_codes
			WHERE profile_id = $1 AND client_id = $2
			RETURNING 1
		),
		toks AS (
			UPDATE platform.mcp_oauth_tokens SET revoked_at = now()
			WHERE profile_id = $1 AND client_id = $2 AND revoked_at IS NULL
			RETURNING 1
		)
		SELECT (SELECT count(*) FROM codes) + (SELECT count(*) FROM toks)`, pid, clientID).Scan(&affected)
	if err != nil {
		return false, err
	}
	return affected > 0, nil
}

// RevokeByRefresh revokes the token family matching refreshHash (optionally scoped to clientID).
func (r *Repository) RevokeByRefresh(ctx context.Context, refreshHash, clientID string) error {
	if clientID != "" {
		_, err := r.db.Pool().Exec(ctx, `
			UPDATE platform.mcp_oauth_tokens SET revoked_at = now()
			WHERE family_id IN (
				SELECT family_id FROM platform.mcp_oauth_tokens
				WHERE refresh_hash = $1 AND client_id = $2
			) AND revoked_at IS NULL`, refreshHash, clientID)
		return err
	}
	_, err := r.db.Pool().Exec(ctx, `
		UPDATE platform.mcp_oauth_tokens SET revoked_at = now()
		WHERE family_id IN (
			SELECT family_id FROM platform.mcp_oauth_tokens
			WHERE refresh_hash = $1
		) AND revoked_at IS NULL`, refreshHash)
	return err
}

// CreatePersonalToken stores a hashed Personal Access Token for profileID.
func (r *Repository) CreatePersonalToken(ctx context.Context, profileID, name, prefix, tokenHash string, scopes []string, expiresAt *time.Time) (*PersonalToken, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	var out PersonalToken
	err = r.db.Pool().QueryRow(ctx, `
		INSERT INTO platform.mcp_personal_tokens (profile_id, name, token_prefix, token_hash, scopes, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id::text, name, token_prefix, scopes, expires_at, last_used_at, created_at`,
		pid, name, prefix, tokenHash, scopes, expiresAt).
		Scan(&out.ID, &out.Name, &out.TokenPrefix, &out.Scopes, &out.ExpiresAt, &out.LastUsedAt, &out.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// ListPersonalTokens lists active Personal Access Tokens for profileID.
func (r *Repository) ListPersonalTokens(ctx context.Context, profileID string) ([]PersonalToken, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := r.db.Pool().Query(ctx, `
		SELECT id::text, name, token_prefix, scopes, expires_at, last_used_at, created_at
		FROM platform.mcp_personal_tokens
		WHERE profile_id = $1 AND revoked_at IS NULL
		ORDER BY created_at DESC`, pid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tokens := []PersonalToken{}
	for rows.Next() {
		var t PersonalToken
		if err := rows.Scan(&t.ID, &t.Name, &t.TokenPrefix, &t.Scopes, &t.ExpiresAt, &t.LastUsedAt, &t.CreatedAt); err != nil {
			return nil, err
		}
		tokens = append(tokens, t)
	}
	return tokens, rows.Err()
}

// RevokePersonalToken revokes one PAT owned by profileID.
func (r *Repository) RevokePersonalToken(ctx context.Context, profileID, tokenID string) (bool, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	tid, err := database.ParseUUID(tokenID)
	if err != nil {
		//nolint:nilerr // malformed token UUID revokes no row
		return false, nil
	}
	tag, err := r.db.Pool().Exec(ctx, `
		UPDATE platform.mcp_personal_tokens SET revoked_at = now()
		WHERE id = $1 AND profile_id = $2 AND revoked_at IS NULL`, tid, pid)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// LookupPersonalToken resolves an active, unexpired PAT hash and refreshes
// last_used_at at most once per minute to avoid per-request row-lock contention.
func (r *Repository) LookupPersonalToken(ctx context.Context, tokenHash string) (*TokenGrant, error) {
	var id, profileID, name string
	var scopes []string
	err := r.db.Pool().QueryRow(ctx, `
		WITH tok AS (
			SELECT id, profile_id, name, scopes, last_used_at
			FROM platform.mcp_personal_tokens
			WHERE token_hash = $1
			  AND revoked_at IS NULL
			  AND (expires_at IS NULL OR expires_at > now())
		),
		touched AS (
			UPDATE platform.mcp_personal_tokens t
			SET last_used_at = now()
			FROM tok
			WHERE t.id = tok.id
			  AND (tok.last_used_at IS NULL OR tok.last_used_at < now() - interval '1 minute')
		)
		SELECT id::text, profile_id::text, name, scopes FROM tok`, tokenHash).
		Scan(&id, &profileID, &name, &scopes)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &TokenGrant{
		Kind:      "pat",
		TokenID:   id,
		ProfileID: profileID,
		ActorName: name,
		Scopes:    scopes,
	}, nil
}
