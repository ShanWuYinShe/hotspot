package traffic

import "context"

// Repository 流量采集写路径（聚合查询在 admin 模块，见 admin/repo_postgres_traffic.go）。
type Repository interface {
	InsertEvent(context.Context, TrafficEvent) error
}
