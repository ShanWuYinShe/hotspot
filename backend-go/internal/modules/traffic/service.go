package traffic

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/url"
	"strings"
	"time"
	"unicode"

	"hotspot/backend-go/internal/platform/httpx"
)

const (
	maxVisitorIDLength = 128
	minVisitorIDLength = 8
	maxPathLength      = 512
	maxReferrerHost    = 255
)

var shanghai = time.FixedZone("Asia/Shanghai", 8*60*60)

type Service struct {
	repo Repository
	now  func() time.Time
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo, now: time.Now}
}

// Collect 校验并落库一次页面访问。路径/visitor 非法返回 10000；
// API/静态资源路径直接忽略（前端只报页面路由，服务端再兜底一次）。
func (s *Service) Collect(ctx context.Context, req CollectRequest) (*httpx.APIError, error) {
	visitorID := strings.TrimSpace(req.VisitorID)
	if len(visitorID) < minVisitorIDLength || len(visitorID) > maxVisitorIDLength {
		return httpx.InvalidRequest("参数错误"), nil
	}
	for _, r := range visitorID {
		if unicode.IsControl(r) || unicode.IsSpace(r) {
			return httpx.InvalidRequest("参数错误"), nil
		}
	}
	path := normalizePath(req.Path)
	if path == "" || !strings.HasPrefix(path, "/") || len(path) > maxPathLength {
		return httpx.InvalidRequest("参数错误"), nil
	}
	if strings.HasPrefix(path, "/api/") || strings.HasPrefix(path, "/public/") || strings.HasPrefix(path, "/_app/") {
		return nil, nil
	}
	now := s.now().UTC()
	day := now.In(shanghai).Format("2006-01-02")
	sum := sha256.Sum256([]byte(visitorID + "|" + day))
	event := TrafficEvent{
		OccurredAt:   now,
		VisitorHash:  hex.EncodeToString(sum[:]),
		Path:         path,
		ReferrerHost: referrerHost(req.Referrer),
	}
	return nil, s.repo.InsertEvent(ctx, event)
}

// normalizePath 去掉 query/fragment 与首尾空白；空串或含控制字符视为非法。
func normalizePath(raw string) string {
	path := strings.TrimSpace(raw)
	if i := strings.IndexAny(path, "?#"); i >= 0 {
		path = path[:i]
	}
	for _, r := range path {
		if unicode.IsControl(r) || unicode.IsSpace(r) {
			return ""
		}
	}
	return path
}

// referrerHost 只保留 http(s) referrer 的 host（小写、去端口之外的路径）。
func referrerHost(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	if len(host) > maxReferrerHost {
		return ""
	}
	return host
}
