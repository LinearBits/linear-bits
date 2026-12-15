// Command routes prints the route inventory of the core module catalog: one
// sorted "METHOD path  module  options" line per registered route, where
// options are what the route declared at registration (who may call it, its
// own deadline, its body cap, the plan entitlement it needs) and "-" means the
// server defaults and a handler that decides its callers alone. "access=staff"
// is refused to everyone else by the guard in front of the handler, and
// "entitlement=personalization" to every caller whose plan does not grant it;
// "entitlement=none" is a route that declared it needs none, and a "(handler)"
// suffix means the registry had no guard installed.
//
// It reads the same catalog the server mounts and needs no database or
// secrets. The table is printed, never committed: diff two checkouts with
//
//	go run ./cmd/routes > /tmp/routes.txt
package main

import (
	"fmt"
	"os"

	"github.com/LinearBits/linear-bits/internal/app"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

func main() {
	if err := httproute.WriteTable(os.Stdout, app.RouteInventory()); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
