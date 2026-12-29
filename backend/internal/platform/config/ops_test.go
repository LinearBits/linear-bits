package config

import "testing"

func TestOpsValidate(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name    string
		env     map[string]string
		wantErr bool
	}{
		{"off by default", nil, false},
		{"loopback needs no token", map[string]string{"OPS_ADDR": "127.0.0.1:9090"}, false},
		{"localhost needs no token", map[string]string{"OPS_ADDR": "localhost:9090"}, false},
		{"ipv6 loopback needs no token", map[string]string{"OPS_ADDR": "[::1]:9090"}, false},
		{"all interfaces without a token", map[string]string{"OPS_ADDR": ":9090"}, true},
		{"private address without a token", map[string]string{"OPS_ADDR": "10.0.0.5:9090"}, true},
		{"all interfaces with a token", map[string]string{"OPS_ADDR": ":9090", "OPS_METRICS_TOKEN": "s3cret"}, false},
		{"not host:port", map[string]string{"OPS_ADDR": "9090"}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			ops := loadOps(func(key string) string { return tc.env[key] })
			if err := ops.Validate(); (err != nil) != tc.wantErr {
				t.Fatalf("Validate() = %v, wantErr %v", err, tc.wantErr)
			}
		})
	}
}
