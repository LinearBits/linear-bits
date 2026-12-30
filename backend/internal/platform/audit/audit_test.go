package audit

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type captureExec struct {
	sql   string
	args  []any
	calls int
	err   error
}

func (c *captureExec) Exec(_ context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	c.calls++
	c.sql = sql
	c.args = args
	return pgconn.CommandTag{}, c.err
}

func TestInsertBindsActorRequestAndSnapshots(t *testing.T) {
	t.Parallel()
	req := httptest.NewRequest("POST", "/api/admin/x", nil)
	req.Header.Set("User-Agent", strings.Repeat("é", 400))
	req.Header.Set("X-Request-ID", "  req-1  ")
	actor := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000001", Email: "a@example.com", AdminRole: identitykit.RoleSupport}
	exec := &captureExec{}

	err := Insert(context.Background(), exec, actor, req, "update", "things", "t1", "", json.RawMessage(`{"a":1}`), nil)
	if err != nil {
		t.Fatalf("Insert: %v", err)
	}
	if !strings.Contains(exec.sql, "insert into platform.audit_logs") {
		t.Fatalf("unexpected sql: %s", exec.sql)
	}
	if len(exec.args) != 12 {
		t.Fatalf("args = %d, want 12", len(exec.args))
	}
	if id, ok := exec.args[0].(*string); !ok || id == nil || *id != actor.ID {
		t.Errorf("actor id arg = %#v", exec.args[0])
	}
	if exec.args[1] != "a@example.com" || exec.args[2] != identitykit.RoleSupport {
		t.Errorf("actor email/role args = %#v %#v", exec.args[1], exec.args[2])
	}
	if exec.args[3] != "update" || exec.args[4] != "things" || exec.args[5] != "t1" {
		t.Errorf("action/resource/record args = %#v %#v %#v", exec.args[3], exec.args[4], exec.args[5])
	}
	if exec.args[6] != nil {
		t.Errorf("empty summary must bind NULL, got %#v", exec.args[6])
	}
	if exec.args[7] != `{"a":1}` || exec.args[8] != nil {
		t.Errorf("before/after args = %#v %#v", exec.args[7], exec.args[8])
	}
	if ua, _ := exec.args[10].(string); len(ua) != 512 {
		t.Errorf("user agent clipped to %d bytes, want 512", len(ua))
	}
	if exec.args[11] != "req-1" {
		t.Errorf("request id arg = %#v", exec.args[11])
	}
}

func TestInsertWithoutActorBindsNulls(t *testing.T) {
	t.Parallel()
	exec := &captureExec{}
	req := httptest.NewRequest("POST", "/x", nil)
	req.Header.Del("User-Agent")
	if err := Insert(context.Background(), exec, nil, req, "delete", "things", "", "", nil, nil); err != nil {
		t.Fatalf("Insert: %v", err)
	}
	if id, ok := exec.args[0].(*string); !ok || id != nil {
		t.Errorf("actor id arg = %#v, want nil *string", exec.args[0])
	}
	for _, i := range []int{1, 2, 5, 6, 7, 8, 10, 11} {
		if exec.args[i] != nil {
			t.Errorf("arg %d = %#v, want NULL", i, exec.args[i])
		}
	}
}

func TestInsertRequiresExecutorAndRequest(t *testing.T) {
	t.Parallel()
	req := httptest.NewRequest("POST", "/x", nil)
	if err := Insert(context.Background(), nil, nil, req, "a", "r", "", "", nil, nil); err == nil {
		t.Error("nil executor must be an error")
	}
	exec := &captureExec{}
	if err := Insert(context.Background(), exec, nil, nil, "a", "r", "", "", nil, nil); err == nil {
		t.Error("nil request must be an error")
	}
	if exec.calls != 0 {
		t.Errorf("exec called %d times", exec.calls)
	}
}

func TestRecordIsBestEffort(t *testing.T) {
	t.Parallel()
	req := httptest.NewRequest("POST", "/x", nil)
	Record(context.Background(), nil, nil, req, "a", "r", "", "")
	exec := &captureExec{err: errors.New("down")}
	Record(context.Background(), exec, nil, nil, "a", "r", "", "")
	if exec.calls != 0 {
		t.Fatalf("nil request must not reach the executor")
	}
	Record(context.Background(), exec, nil, req, "a", "r", "id", "s")
	if exec.calls != 1 {
		t.Fatalf("exec calls = %d, want 1", exec.calls)
	}
}

func TestClipUTF8(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		in   string
		max  int
		want string
	}{
		{"curl/8.0", 512, "curl/8.0"},
		{"héllo", 2, "h"},
		{"héllo", 3, "hé"},
		{"a\xffb", 10, "ab"},
	} {
		if got := ClipUTF8(tc.in, tc.max); got != tc.want {
			t.Errorf("ClipUTF8(%q, %d) = %q, want %q", tc.in, tc.max, got, tc.want)
		}
	}
}

// Staff reads of a learner's data left no trace. A view row names the actor,
// the person and the block read, and a reload inside the window adds nothing.
func TestInsertViewOnceIsKeyedOnActorSubjectAndBlock(t *testing.T) {
	t.Parallel()
	actor := &identitykit.Profile{ID: "00000000-0000-0000-0000-000000000001", Email: "a@example.com", AdminRole: identitykit.RoleSupport}
	exec := &captureExec{}
	meta := RequestMeta{UserAgent: "ua", RequestID: " req-9 "}
	if _, err := InsertViewOnce(context.Background(), exec, actor, meta, "profiles", "subject-1", "learning",
		"Viewed the learning record of subject-1", 30*time.Minute); err != nil {
		t.Fatalf("InsertViewOnce: %v", err)
	}
	flat := strings.Join(strings.Fields(exec.sql), " ")
	for _, want := range []string{
		"insert into platform.audit_logs",
		"'view', $4, $5, $6, $7::jsonb",
		"where not exists (",
		"resource = $4 and record_id = $5 and action = 'view'",
		"actor_profile_id = $1::uuid and after_json ->> 'block' = $11",
		"created_at > now() - $12::int * interval '1 second'",
	} {
		if !strings.Contains(flat, want) {
			t.Errorf("view audit SQL lacks %q:\n%s", want, flat)
		}
	}
	if id, ok := exec.args[0].(*string); !ok || id == nil || *id != actor.ID {
		t.Errorf("actor arg = %#v", exec.args[0])
	}
	if exec.args[3] != "profiles" || exec.args[4] != "subject-1" || exec.args[10] != "learning" {
		t.Errorf("resource/subject/block args = %#v %#v %#v", exec.args[3], exec.args[4], exec.args[10])
	}
	if exec.args[6] != `{"block":"learning"}` || exec.args[9] != "req-9" || exec.args[11] != 1800 {
		t.Errorf("after/request/window args = %#v %#v %#v", exec.args[6], exec.args[9], exec.args[11])
	}
	exec.err = errors.New("boom")
	if _, err := InsertViewOnce(context.Background(), exec, actor, meta, "profiles", "subject-1", "learning", "", time.Minute); err == nil {
		t.Error("an audit failure must reach the caller, which refuses the read")
	}
}
