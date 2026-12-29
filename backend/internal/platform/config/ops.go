package config

import (
	"errors"
	"fmt"
	"net"
	"strings"
)

// Ops configures the operations listener: a second, private HTTP listener that
// serves /metrics and nothing else. It is off unless OPS_ADDR is set, and it is
// never mounted on the public mux.
type Ops struct {
	// Addr is OPS_ADDR, e.g. 127.0.0.1:9090 or [::]:9090 on a private network.
	Addr string
	// MetricsToken is OPS_METRICS_TOKEN: a bearer token a scraper must send.
	// Required when Addr is not a loopback address.
	MetricsToken string
}

func loadOps(get Lookup) Ops {
	return Ops{
		Addr:         strings.TrimSpace(get("OPS_ADDR")),
		MetricsToken: strings.TrimSpace(get("OPS_METRICS_TOKEN")),
	}
}

// Enabled reports whether the operations listener should run.
func (o Ops) Enabled() bool { return o.Addr != "" }

// Validate refuses an address that is not host:port, and a listener reachable
// beyond this machine without a token. It names variables, never values.
func (o Ops) Validate() error {
	if !o.Enabled() {
		return nil
	}
	host, port, err := net.SplitHostPort(o.Addr)
	if err != nil || port == "" {
		return errors.New("OPS_ADDR must be host:port, e.g. 127.0.0.1:9090")
	}
	if o.MetricsToken == "" && !loopbackHost(host) {
		return fmt.Errorf("OPS_METRICS_TOKEN is required when OPS_ADDR is not a loopback address")
	}
	return nil
}

func loopbackHost(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}
