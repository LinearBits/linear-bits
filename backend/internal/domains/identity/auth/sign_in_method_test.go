package auth

import (
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/alexedwards/scs/v2"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func TestSignInMethodsListsOnlyWhatTheServerOffers(t *testing.T) {
	t.Setenv("APP_URL", "https://learn.example.test")
	h := &Handler{profiles: newProviderTestStore(), sessions: scs.New(), origins: config.LoadOrigins()}
	if got := h.SignInMethods(); !slices.Equal(got, []string{"password"}) {
		t.Fatalf("methods = %v, want password only", got)
	}
	h.oauthCipher = newOAuthStateCipher("test-secret")
	h.google = &nativeGoogleProvider{}
	h.otp = &fakeOTPProvider{approved: true}
	if got := h.SignInMethods(); !slices.Equal(got, []string{"password", "google", "phone"}) {
		t.Fatalf("methods = %v, want password, google and phone", got)
	}
	if got := (&Handler{profiles: newProviderTestStore()}).SignInMethods(); got != nil {
		t.Fatalf("a server without sessions offers %v", got)
	}
}

// A company workspace may accept only some ways of signing in, so each one has
// to say which it is. Reading the call sites covers the wallet and phone
// routes, whose proof is impractical to forge here, and any path added later.
func TestEverySignInNamesItsMethod(t *testing.T) {
	want := map[string]string{
		"api_password.go":  "erpcontract.SignInPassword",
		"providers_otp.go": "erpcontract.SignInPhone",
		"wallet.go":        "erpcontract.SignInWallet",
		"providers.go":     "identity.Provider",
		"native.go":        "code.SignInMethod",
	}
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	fset, found := token.NewFileSet(), map[string]int{}
	for _, name := range files {
		if strings.HasSuffix(name, "_test.go") || name == "api_session.go" {
			continue
		}
		source, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		file, err := parser.ParseFile(fset, name, source, 0)
		if err != nil {
			t.Fatal(err)
		}
		ast.Inspect(file, func(node ast.Node) bool {
			call, ok := node.(*ast.CallExpr)
			if !ok {
				return true
			}
			fun, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || (fun.Sel.Name != "issueSession" && fun.Sel.Name != "issueSessionWithProfile") {
				return true
			}
			found[name]++
			method := string(source[fset.Position(call.Args[2].Pos()).Offset:fset.Position(call.Args[2].End()).Offset])
			if want[name] == "" || method != want[name] {
				t.Errorf("%s signs in as %s, want %q", fset.Position(call.Pos()), method, want[name])
			}
			return true
		})
	}
	for name := range want {
		if found[name] == 0 {
			t.Errorf("%s issues no session: update this test", name)
		}
	}
}
