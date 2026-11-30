package admin

// 流量统计（POST /admin/api/v1/stats/traffic）请求/响应类型。
// 契约见 spec/api_spec_admin.md「流量统计（traffic stats）API」。

// AdminTrafficStatsRequest 流量统计请求；range 缺省 = 24h。
type AdminTrafficStatsRequest struct {
	// Range 时间窗：24h / 7d / 30d。
	Range string `json:"range,omitempty"`
	// Bucket 分桶：hour / day；缺省按 range 推导（24h→hour，其余→day）。
	Bucket string `json:"bucket,omitempty"`
}

type AdminTrafficStatsTotals struct {
	PV int64 `json:"pv"`
	UV int64 `json:"uv"`
}

type AdminTrafficSeriesPoint struct {
	Bucket string `json:"bucket"`
	PV     int64  `json:"pv"`
	UV     int64  `json:"uv"`
}

type AdminTrafficTopPage struct {
	Path string `json:"path"`
	PV   int64  `json:"pv"`
	UV   int64  `json:"uv"`
}

type AdminTrafficStatsResponse struct {
	GeneratedAt string                    `json:"generated_at"`
	Range       string                    `json:"range"`
	Bucket      string                    `json:"bucket"`
	Start       string                    `json:"start"`
	End         string                    `json:"end"`
	Totals      AdminTrafficStatsTotals   `json:"totals"`
	Series      []AdminTrafficSeriesPoint `json:"series"`
	TopPages    []AdminTrafficTopPage     `json:"top_pages"`
}
