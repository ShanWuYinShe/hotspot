package traffic

import (
	"context"
	"errors"
	"testing"
	"time"

	"hotspot/backend-go/internal/platform/persistence"
)

type fakeQueryable struct {
	execErr  error
	execSQL  string
	execArgs []any
}

func (q *fakeQueryable) Exec(_ context.Context, sql string, args ...any) error {
	q.execSQL = sql
	q.execArgs = args
	return q.execErr
}

func (q *fakeQueryable) QueryRow(context.Context, string, ...any) persistence.Row { return nil }
func (q *fakeQueryable) Query(context.Context, string, ...any) (persistence.Rows, error) {
	return nil, errors.New("not used")
}

func TestPostgresInsertEvent(t *testing.T) {
	q := &fakeQueryable{}
	repo := NewPostgresRepository(nil)
	ctx := persistence.WithTx(context.Background(), q, nil)
	event := TrafficEvent{OccurredAt: time.Now(), VisitorHash: "hash", Path: "/home", ReferrerHost: "example.com"}
	if err := repo.InsertEvent(ctx, event); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if q.execSQL == "" || len(q.execArgs) != 4 {
		t.Fatalf("sql=%q args=%v", q.execSQL, q.execArgs)
	}
}

func TestPostgresInsertEventErrors(t *testing.T) {
	repo := NewPostgresRepository(nil)
	if err := repo.InsertEvent(context.Background(), TrafficEvent{}); !errors.Is(err, persistence.ErrNotImplemented) {
		t.Fatalf("err = %v", err)
	}
	want := errors.New("db down")
	q := &fakeQueryable{execErr: want}
	ctx := persistence.WithTx(context.Background(), q, nil)
	if err := repo.InsertEvent(ctx, TrafficEvent{}); !errors.Is(err, want) {
		t.Fatalf("err = %v", err)
	}
}
