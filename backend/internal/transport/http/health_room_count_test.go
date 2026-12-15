package server

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"
)

func TestHealthzTracksRealtimeRoomCleanup(t *testing.T) {
	ts := newTestServer()
	defer ts.Close()
	roomCount := func() int {
		t.Helper()
		res, err := http.Get(ts.URL + "/healthz")
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		var body struct {
			Rooms *int `json:"rooms"`
		}
		if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != http.StatusOK || body.Rooms == nil {
			t.Fatalf("health status=%d rooms=%v", res.StatusCode, body.Rooms)
		}
		return *body.Rooms
	}
	if got := roomCount(); got != 0 {
		t.Fatalf("empty rooms=%d", got)
	}
	client := dialWS(t, ts.URL, "/ws?room=HEALTHROOM&name=Health")
	defer client.close()
	if message := client.readMessage(t); message["t"] != "welcome" {
		t.Fatalf("join message=%v", message)
	}
	if got := roomCount(); got != 1 {
		t.Fatalf("active rooms=%d", got)
	}
	client.close()
	deadline := time.Now().Add(2 * time.Second)
	for roomCount() != 0 {
		if time.Now().After(deadline) {
			t.Fatal("health did not reflect realtime room cleanup")
		}
		time.Sleep(10 * time.Millisecond)
	}
}
