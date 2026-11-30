-- 网站流量统计：匿名页面访问事件（PV/UV 聚合源）。
-- 隐私口径：只存 visitor_hash（客户端匿名 id 的 sha256，按天加盐）、path、referrer_host；
-- 不存 IP / UA / 账号身份；管理端仅做聚合展示。

CREATE TABLE IF NOT EXISTS traffic_events (
    id BIGSERIAL PRIMARY KEY,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    visitor_hash TEXT NOT NULL,
    path TEXT NOT NULL,
    referrer_host TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_traffic_events_occurred_at
    ON traffic_events (occurred_at);

CREATE INDEX IF NOT EXISTS idx_traffic_events_occurred_visitor
    ON traffic_events (occurred_at, visitor_hash);

CREATE INDEX IF NOT EXISTS idx_traffic_events_path_occurred
    ON traffic_events (path, occurred_at);
