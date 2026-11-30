package traffic

import (
	"context"

	"hotspot/backend-go/internal/platform/persistence"
)

type PostgresRepository struct {
	factory *persistence.Factory
}

func NewPostgresRepository(factory *persistence.Factory) *PostgresRepository {
	return &PostgresRepository{factory: factory}
}

func (r *PostgresRepository) queryable(ctx context.Context) (persistence.Queryable, error) {
	queryable, ok := persistence.RepoQueryable(ctx, r.factory)
	if !ok {
		return nil, persistence.ErrNotImplemented
	}
	return queryable, nil
}

const queryInsertTrafficEvent = `
INSERT INTO traffic_events (occurred_at, visitor_hash, path, referrer_host)
VALUES ($1, $2, $3, $4)`

func (r *PostgresRepository) InsertEvent(ctx context.Context, event TrafficEvent) error {
	queryable, err := r.queryable(ctx)
	if err != nil {
		return err
	}
	return queryable.Exec(ctx, queryInsertTrafficEvent, event.OccurredAt, event.VisitorHash, event.Path, event.ReferrerHost)
}
