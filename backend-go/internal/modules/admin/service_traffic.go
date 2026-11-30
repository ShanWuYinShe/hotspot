package admin

import (
	"context"
	"strings"
	"time"

	"hotspot/backend-go/internal/platform/httpx"
)

const trafficTopLimit = 10

var trafficZone = time.FixedZone("Asia/Shanghai", 8*60*60)

type trafficStatsQuery struct {
	Start    time.Time
	End      time.Time
	Bucket   string
	RangeKey string
}

// StatsTraffic 流量统计（POST /admin/api/v1/stats/traffic）：权限 → 参数规整 → 聚合。
func (s *Service) StatsTraffic(ctx context.Context, req AdminTrafficStatsRequest) (AdminTrafficStatsResponse, *httpx.APIError, error) {
	if _, apiErr, err := s.requirePermission(ctx, permissionStatsRead); apiErr != nil || err != nil {
		return AdminTrafficStatsResponse{}, apiErr, err
	}
	query, apiErr := newTrafficStatsQuery(req, time.Now())
	if apiErr != nil {
		return AdminTrafficStatsResponse{}, apiErr, nil
	}
	resp, err := s.repo.StatsTraffic(ctx, query)
	if err != nil {
		return AdminTrafficStatsResponse{}, nil, err
	}
	return resp, nil, nil
}

// newTrafficStatsQuery：24h 按小时（含当前小时共 24 桶），7d/30d 按天（含今天共 7/30 桶）；
// 分桶与「今天」均按 Asia/Shanghai。
func newTrafficStatsQuery(req AdminTrafficStatsRequest, now time.Time) (trafficStatsQuery, *httpx.APIError) {
	rangeKey := strings.TrimSpace(req.Range)
	if rangeKey == "" {
		rangeKey = "24h"
	}
	bucket := strings.TrimSpace(req.Bucket)
	localNow := now.In(trafficZone)
	var start time.Time
	switch rangeKey {
	case "24h":
		if bucket == "" {
			bucket = "hour"
		}
		start = localNow.Truncate(time.Hour).Add(-23 * time.Hour)
	case "7d", "30d":
		if bucket == "" {
			bucket = "day"
		}
		days := 7
		if rangeKey == "30d" {
			days = 30
		}
		today := time.Date(localNow.Year(), localNow.Month(), localNow.Day(), 0, 0, 0, 0, trafficZone)
		start = today.AddDate(0, 0, -(days - 1))
	default:
		return trafficStatsQuery{}, httpx.InvalidRequest("参数错误")
	}
	if bucket != "hour" && bucket != "day" {
		return trafficStatsQuery{}, httpx.InvalidRequest("参数错误")
	}
	return trafficStatsQuery{Start: start, End: localNow, Bucket: bucket, RangeKey: rangeKey}, nil
}
