package admin

import (
	"context"
	"time"

	"hotspot/backend-go/internal/platform/persistence"
)

// StatsTraffic 流量聚合（spec api_spec_admin.md「流量统计（traffic stats）API」）：
// PV = 事件数；UV = 时间桶内 visitor_hash 去重数；分桶按 Asia/Shanghai 本地时间。
func (r *PostgresRepository) StatsTraffic(ctx context.Context, query trafficStatsQuery) (AdminTrafficStatsResponse, error) {
	queryable, ok := r.queryable(ctx)
	if !ok {
		return AdminTrafficStatsResponse{}, persistence.ErrNotImplemented
	}
	totals := AdminTrafficStatsTotals{}
	if err := queryable.QueryRow(ctx, queryTrafficTotals, query.Start, query.End).Scan(&totals.PV, &totals.UV); err != nil {
		return AdminTrafficStatsResponse{}, err
	}
	rows, err := queryable.Query(ctx, queryTrafficSeries(query.Bucket), query.Start, query.End)
	if err != nil {
		return AdminTrafficStatsResponse{}, err
	}
	defer rows.Close()
	byBucket := map[string]AdminTrafficSeriesPoint{}
	for rows.Next() {
		var point AdminTrafficSeriesPoint
		if err := rows.Scan(&point.Bucket, &point.PV, &point.UV); err != nil {
			return AdminTrafficStatsResponse{}, err
		}
		byBucket[point.Bucket] = point
	}
	if err := rows.Err(); err != nil {
		return AdminTrafficStatsResponse{}, err
	}
	series := fillTrafficSeries(query, byBucket)

	topRows, err := queryable.Query(ctx, queryTrafficTopPages, query.Start, query.End, trafficTopLimit)
	if err != nil {
		return AdminTrafficStatsResponse{}, err
	}
	defer topRows.Close()
	topPages := []AdminTrafficTopPage{}
	for topRows.Next() {
		var item AdminTrafficTopPage
		if err := topRows.Scan(&item.Path, &item.PV, &item.UV); err != nil {
			return AdminTrafficStatsResponse{}, err
		}
		topPages = append(topPages, item)
	}
	if err := topRows.Err(); err != nil {
		return AdminTrafficStatsResponse{}, err
	}

	return AdminTrafficStatsResponse{
		GeneratedAt: time.Now().UTC().Format(time.RFC3339),
		Range:       query.RangeKey,
		Bucket:      query.Bucket,
		Start:       query.Start.Format(time.RFC3339),
		End:         query.End.Format(time.RFC3339),
		Totals:      totals,
		Series:      series,
		TopPages:    topPages,
	}, nil
}

const queryTrafficTotals = `
SELECT count(*), count(DISTINCT visitor_hash)
FROM traffic_events
WHERE occurred_at >= $1 AND occurred_at <= $2`

const queryTrafficTopPages = `
SELECT path, count(*), count(DISTINCT visitor_hash)
FROM traffic_events
WHERE occurred_at >= $1 AND occurred_at <= $2
GROUP BY path
ORDER BY count(*) DESC, path ASC
LIMIT $3`

func queryTrafficSeries(bucket string) string {
	trunc := "hour"
	if bucket == "day" {
		trunc = "day"
	}
	return `
SELECT to_char(date_trunc('` + trunc + `', occurred_at AT TIME ZONE 'Asia/Shanghai'), 'YYYY-MM-DD"T"HH24:MI:SS'),
       count(*), count(DISTINCT visitor_hash)
FROM traffic_events
WHERE occurred_at >= $1 AND occurred_at <= $2
GROUP BY 1
ORDER BY 1`
}

// fillTrafficSeries 补齐空桶，保证前端拿到连续坐标轴。
func fillTrafficSeries(query trafficStatsQuery, byBucket map[string]AdminTrafficSeriesPoint) []AdminTrafficSeriesPoint {
	series := []AdminTrafficSeriesPoint{}
	loc := query.Start.Location()
	cursor := query.Start.In(loc)
	for !cursor.After(query.End) {
		key := cursor.Format("2006-01-02T15:04:05")
		point, ok := byBucket[key]
		if !ok {
			point = AdminTrafficSeriesPoint{}
		}
		point.Bucket = key + "+08:00"
		series = append(series, point)
		if query.Bucket == "day" {
			cursor = cursor.AddDate(0, 0, 1)
		} else {
			cursor = cursor.Add(time.Hour)
		}
	}
	return series
}
