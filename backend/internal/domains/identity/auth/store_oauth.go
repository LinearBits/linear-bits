package auth

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/domains/identity/auth/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

type OAuthState struct {
	Provider           string
	ProfileID          string
	NonceHash          []byte
	SessionBindingHash []byte
	PKCEVerifierEnc    []byte
	ReturnOrigin       string
	ReturnTo           string
	ExpiresAt          time.Time
	Native             *NativeOAuthRequest
}

func normalizeOAuthProvider(provider string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(provider)) {
	case "google", "github":
		return strings.ToLower(strings.TrimSpace(provider)), nil
	default:
		return "", fmt.Errorf("invalid OAuth provider")
	}
}

type NativeOAuthRequest struct {
	ClientID      string
	State         string
	CodeChallenge []byte
}

type NativeOAuthCode struct {
	ProfileID      string
	ClientID       string
	CodeChallenge  []byte
	SessionEpoch   int
	SignInMethod   string
	AccountCreated bool
	ExpiresAt      time.Time
}

func (r *CredentialStore) SaveOAuthState(ctx context.Context, stateHash []byte, state OAuthState) error {
	if len(stateHash) != 32 || len(state.NonceHash) != 32 || len(state.SessionBindingHash) != 32 || len(state.PKCEVerifierEnc) == 0 {
		return fmt.Errorf("invalid OAuth state")
	}
	provider, err := normalizeOAuthProvider(state.Provider)
	if err != nil {
		return err
	}
	profileID := pgtype.UUID{}
	if state.ProfileID != "" {
		parsed, err := database.ParseUUID(state.ProfileID)
		if err != nil {
			return err
		}
		profileID = parsed
	}
	if err := sqlcgen.New(r.db.Pool()).PruneAuthOAuthStates(ctx); err != nil {
		return fmt.Errorf("prune OAuth states: %w", err)
	}
	params := sqlcgen.SaveAuthOAuthStateParams{
		StateHash: stateHash, Provider: provider, ProfileID: profileID,
		NonceHash: state.NonceHash, SessionBindingHash: state.SessionBindingHash,
		PkceVerifierEnc: state.PKCEVerifierEnc, ReturnOrigin: state.ReturnOrigin,
		ReturnTo: state.ReturnTo, ExpiresAt: pgtype.Timestamptz{Time: state.ExpiresAt, Valid: true},
	}
	if state.Native != nil {
		params.NativeClientID = pgtype.Text{String: state.Native.ClientID, Valid: true}
		params.NativeState = pgtype.Text{String: state.Native.State, Valid: true}
		params.NativeCodeChallenge = state.Native.CodeChallenge
	}
	if err := sqlcgen.New(r.db.Pool()).SaveAuthOAuthState(ctx, params); err != nil {
		return fmt.Errorf("save OAuth state: %w", err)
	}
	return nil
}

func (r *CredentialStore) ConsumeOAuthState(ctx context.Context, stateHash []byte, provider string) (OAuthState, bool, error) {
	normalized, err := normalizeOAuthProvider(provider)
	if err != nil {
		return OAuthState{}, false, err
	}
	row, err := sqlcgen.New(r.db.Pool()).ConsumeAuthOAuthState(ctx, sqlcgen.ConsumeAuthOAuthStateParams{
		StateHash: stateHash, Provider: normalized,
	})
	if database.IsNoRows(err) {
		return OAuthState{}, false, nil
	}
	if err != nil {
		return OAuthState{}, false, fmt.Errorf("consume OAuth state: %w", err)
	}
	state := OAuthState{
		Provider: normalized, ProfileID: database.PgUUIDString(row.ProfileID), NonceHash: row.NonceHash,
		SessionBindingHash: row.SessionBindingHash, PKCEVerifierEnc: row.PkceVerifierEnc,
		ReturnOrigin: row.ReturnOrigin, ReturnTo: row.ReturnTo, ExpiresAt: row.ExpiresAt.Time,
	}
	if row.NativeClientID.Valid {
		state.Native = &NativeOAuthRequest{
			ClientID: row.NativeClientID.String, State: row.NativeState.String,
			CodeChallenge: row.NativeCodeChallenge,
		}
	}
	return state, true, nil
}

func (r *CredentialStore) SaveNativeOAuthCode(ctx context.Context, codeHash []byte, code NativeOAuthCode) error {
	if len(codeHash) != 32 || len(code.CodeChallenge) != 32 || code.ClientID != "linearbits-mobile" || code.SessionEpoch < 0 {
		return fmt.Errorf("invalid native OAuth code")
	}
	id, err := database.ParseUUID(code.ProfileID)
	if err != nil {
		return err
	}
	if err := sqlcgen.New(r.db.Pool()).PruneNativeOAuthCodes(ctx); err != nil {
		return fmt.Errorf("prune native OAuth codes: %w", err)
	}
	return sqlcgen.New(r.db.Pool()).SaveNativeOAuthCode(ctx, sqlcgen.SaveNativeOAuthCodeParams{
		CodeHash: codeHash, ProfileID: id, ClientID: code.ClientID, CodeChallenge: code.CodeChallenge,
		SessionEpoch: int32(code.SessionEpoch), AccountCreated: code.AccountCreated,
		SignInMethod: pgtype.Text{String: code.SignInMethod, Valid: code.SignInMethod != ""},
		ExpiresAt:    pgtype.Timestamptz{Time: code.ExpiresAt, Valid: true},
	})
}

func (r *CredentialStore) ConsumeNativeOAuthCode(ctx context.Context, codeHash, challenge []byte, clientID string) (NativeOAuthCode, bool, error) {
	if len(codeHash) != 32 || len(challenge) != 32 || clientID != "linearbits-mobile" {
		return NativeOAuthCode{}, false, nil
	}
	row, err := sqlcgen.New(r.db.Pool()).ConsumeNativeOAuthCode(ctx, sqlcgen.ConsumeNativeOAuthCodeParams{
		CodeHash: codeHash, CodeChallenge: challenge, ClientID: clientID,
	})
	if database.IsNoRows(err) {
		return NativeOAuthCode{}, false, nil
	}
	if err != nil {
		return NativeOAuthCode{}, false, fmt.Errorf("consume native OAuth code: %w", err)
	}
	return NativeOAuthCode{
		ProfileID: database.PgUUIDString(row.ProfileID), ClientID: row.ClientID,
		CodeChallenge: row.CodeChallenge, SessionEpoch: int(row.SessionEpoch), SignInMethod: row.SignInMethod.String,
		AccountCreated: row.AccountCreated, ExpiresAt: row.ExpiresAt.Time,
	}, true, nil
}
