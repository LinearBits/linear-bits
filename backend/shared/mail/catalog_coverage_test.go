package mail

import (
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// New send owners must be reviewable from Admin Templates as well as compilable.
func TestCatalogCoversOutboundMailOwners(t *testing.T) {
	sources := map[string]bool{}
	for _, spec := range Messages() {
		sources[spec.SourcePath] = true
	}
	carriers := map[string]bool{
		"internal/domains/admin/admin/templates.go":     true,
		"internal/platform/notificationemail/worker.go": true,
		// The ERP writes its own emails; the host only sends them.
		"internal/app/erp_mail.go": true,
		// Learning wallet mail constructs its own notifications (catalogued under learning/wallet_mail.go);
		// this adapter only forwards them to mail.Service.
		"internal/app/learn_boot_adapters.go": true,
	}
	methods := map[string]bool{"SendNotification": true, "SendFrom": true, "SendPlain": true, "SendPlainReplyTo": true, "SendRaw": true, "SendTemplate": true, "SendPasswordReset": true, "SendAccountActivation": true, "SendCompInvitation": true, "SendCompGranted": true, "SendVerificationCode": true, "SendPlatformReport": true}
	roots := []struct {
		dir  string
		base string
	}{
		{dir: "../../internal", base: "../.."},
	}
	for _, scan := range roots {
		if _, err := os.Stat(scan.dir); err != nil {
			continue
		}
		err := filepath.WalkDir(scan.dir, func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if d.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
				return nil
			}
			file, err := parser.ParseFile(token.NewFileSet(), path, nil, parser.SkipObjectResolution)
			if err != nil {
				return err
			}
			relative, _ := filepath.Rel(scan.base, path)
			relative = filepath.ToSlash(relative)
			ast.Inspect(file, func(node ast.Node) bool {
				call, ok := node.(*ast.CallExpr)
				if !ok {
					return true
				}
				selector, ok := call.Fun.(*ast.SelectorExpr)
				if !ok || !methods[selector.Sel.Name] {
					return true
				}
				if !sources[relative] && !carriers[relative] {
					t.Errorf("outbound owner %s (%s) has no catalog message", relative, selector.Sel.Name)
				}
				return true
			})
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	}
}
