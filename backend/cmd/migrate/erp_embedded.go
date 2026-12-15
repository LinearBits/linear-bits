//go:build erp_embedded && !no_erp

package main

// Register the optional embedded ERP post-migration suite schema reconciler.
import _ "github.com/LinearBits/linear-erp/erp"
