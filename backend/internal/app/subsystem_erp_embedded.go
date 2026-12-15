//go:build erp_embedded && !no_erp

package app

// Importing github.com/LinearBits/linear-erp registers the ERP
// embedded runtime provider with shared/erpcontract via init().
// Default builds omit `erp_embedded` so open-source Pad builds require no
// linear-erp checkout; build with `-tags erp_embedded` to embed ERP.
import _ "github.com/LinearBits/linear-erp/erp"
