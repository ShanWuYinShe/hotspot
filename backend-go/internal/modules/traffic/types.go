package traffic

import "time"

// CollectRequest 匿名页面访问上报（POST /public/v1/traffic/collect）。
// 契约见 spec/api_spec_public.md「流量采集（traffic）API」。
type CollectRequest struct {
	// VisitorID 客户端匿名标识（localStorage UUID），非账号身份；服务端只存其哈希。
	VisitorID string `json:"visitor_id"`
	// Path 页面 pathname（不含 query/hash）。
	Path string `json:"path"`
	// Referrer 完整 referrer URL；服务端只保留 host。
	Referrer string `json:"referrer,omitempty"`
}

// TrafficEvent 落库事件：不含 IP/UA/账号，仅聚合所需字段。
type TrafficEvent struct {
	OccurredAt   time.Time
	VisitorHash  string
	Path         string
	ReferrerHost string
}
