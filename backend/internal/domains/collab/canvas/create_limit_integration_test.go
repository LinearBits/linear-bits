//go:build integration

package canvas

import (
	"encoding/json"
	"errors"
	"sync"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestCreateCanvasLimitIsAtomic(t *testing.T) {
	ctx, pool, repo := openCanvasTestDB(t)
	if _, err := pool.Exec(ctx, `
insert into crm_ops.collab_boards (owner_profile_id, title, doc)
select $1::uuid, 'existing', '{}'::jsonb from generate_series(1, $2::int)`,
		yjsCanvasOwnerID, MaxCanvasesPerProfile-1); err != nil {
		t.Fatal(err)
	}
	const requests = 20
	connections := make([]*pgxpool.Conn, 0, min(requests, int(pool.Config().MaxConns)))
	for range cap(connections) {
		conn, err := pool.Acquire(ctx)
		if err != nil {
			t.Fatal(err)
		}
		connections = append(connections, conn)
	}
	for _, conn := range connections {
		conn.Release()
	}
	// Hold inserts open after their count snapshot so competing saves overlap.
	if _, err := pool.Exec(ctx, `
create function public.audit_canvas_creation_delay() returns trigger language plpgsql as $$
begin perform pg_sleep(0.1); return new; end $$;
create trigger audit_canvas_creation_delay before insert on crm_ops.collab_boards
for each row execute function public.audit_canvas_creation_delay()`); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := pool.Exec(ctx, `drop trigger audit_canvas_creation_delay on crm_ops.collab_boards;
drop function public.audit_canvas_creation_delay()`); err != nil {
			t.Error(err)
		}
	})
	start := make(chan struct{})
	results := make(chan error, requests)
	var group sync.WaitGroup
	for range requests {
		group.Add(1)
		go func() {
			defer group.Done()
			<-start
			_, _, err := repo.CreateCanvas(ctx, yjsCanvasOwnerID, "concurrent", json.RawMessage(`{}`), nil)
			results <- err
		}()
	}
	close(start)
	group.Wait()
	close(results)
	accepted := 0
	for err := range results {
		if err == nil {
			accepted++
		} else if !errors.Is(err, ErrCanvasLimit) {
			t.Fatalf("create: %v", err)
		}
	}
	if accepted != 1 {
		t.Fatalf("one remaining canvas slot admitted %d concurrent saves", accepted)
	}
	var count int
	if err := pool.QueryRow(ctx, `select count(*) from crm_ops.collab_boards where owner_profile_id=$1`, yjsCanvasOwnerID).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != MaxCanvasesPerProfile {
		t.Fatalf("stored %d canvases, limit %d", count, MaxCanvasesPerProfile)
	}
}
