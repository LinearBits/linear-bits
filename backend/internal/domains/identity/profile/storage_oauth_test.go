package profile

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

// Dropbox access tokens expire after about four hours; revoking with an expired
// one answers 401 and revokes nothing. That 401 used to count as revoked, so the
// row was deleted while the refresh token behind it could still write files.
func TestDropboxRevokeRefreshesAStaleAccessTokenBeforeRevoking(t *testing.T) {
	for name, tc := range map[string]struct {
		tokenStatus int
		tokenBody   string
		configured  bool
		wantErr     bool
		wantRevokes []string
	}{
		"refreshed and revoked": {
			tokenStatus: http.StatusOK,
			tokenBody:   `{"access_token":"fresh","token_type":"bearer","expires_in":14400}`,
			configured:  true,
			wantRevokes: []string{"Bearer stale", "Bearer fresh"},
		},
		"refresh token already dead": {
			tokenStatus: http.StatusBadRequest,
			tokenBody:   `{"error":"invalid_grant"}`,
			configured:  true,
			wantRevokes: []string{"Bearer stale"},
		},
		"refresh unavailable keeps the grant": {
			tokenStatus: http.StatusInternalServerError,
			tokenBody:   `{}`,
			configured:  true,
			wantErr:     true,
			wantRevokes: []string{"Bearer stale"},
		},
		"no client to refresh with keeps the grant": {
			configured:  false,
			wantErr:     true,
			wantRevokes: []string{"Bearer stale"},
		},
	} {
		t.Run(name, func(t *testing.T) {
			var revokes []string
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				switch r.URL.Path {
				case "/revoke":
					auth := r.Header.Get("Authorization")
					revokes = append(revokes, auth)
					if auth != "Bearer fresh" {
						w.WriteHeader(http.StatusUnauthorized)
						return
					}
					_ = json.NewEncoder(w).Encode(nil)
				case "/token":
					if err := r.ParseForm(); err != nil || r.PostForm.Get("refresh_token") != "refresh-1" {
						t.Errorf("refresh form = %v (%v)", r.PostForm, err)
					}
					w.WriteHeader(tc.tokenStatus)
					_, _ = w.Write([]byte(tc.tokenBody))
				default:
					t.Errorf("unexpected path %s", r.URL.Path)
				}
			}))
			t.Cleanup(srv.Close)
			config := storageOAuthProviderConfig{
				Provider: "dropbox", ClientID: "client", ClientSecret: "secret", TokenURL: srv.URL + "/token",
			}
			err := revokeDropboxOAuthToken(t.Context(), srv.URL+"/revoke", config, tc.configured,
				oauthCredentialPayload{AccessToken: "stale", RefreshToken: "refresh-1"})
			if (err != nil) != tc.wantErr {
				t.Fatalf("err = %v, wantErr %v", err, tc.wantErr)
			}
			if len(revokes) != len(tc.wantRevokes) {
				t.Fatalf("revocations = %v, want %v", revokes, tc.wantRevokes)
			}
			for i := range revokes {
				if revokes[i] != tc.wantRevokes[i] {
					t.Fatalf("revocations = %v, want %v", revokes, tc.wantRevokes)
				}
			}
		})
	}
}
