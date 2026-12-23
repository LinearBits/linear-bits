//go:build erp_embedded && !no_erp

package profile

// Linking linear-erp's module registers its plan, so this build's tests run
// against the plan production erases and exports with.
import _ "github.com/LinearBits/linear-erp/erp"
