package admin

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"hotspot/backend-go/internal/platform/httpx"
)

func TestNewTrafficStatsQuery(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 34, 0, 0, trafficZone)
	query, apiErr := newTrafficStatsQuery(AdminTrafficStatsRequest{}, now)
	if apiErr != nil {
		t.Fatalf("unexpected apiErr: %v", apiErr)
	}
	if query.RangeKey != "24h" || query.Bucket != "hour" {
		t.Fatalf("defaults = %+v", query)
	}
	if want := now.Truncate(time.Hour).Add(-23 * time.Hour); !query.Start.Equal(want) {
		t.Fatalf("start = %v, want %v", query.Start, want)
	}

	query, apiErr = newTrafficStatsQuery(AdminTrafficStatsRequest{Range: "7d"}, now)
	if apiErr != nil || query.Bucket != "day" {
		t.Fatalf("7d = %+v apiErr=%v", query, apiErr)
	}
	if want := time.Date(2026, 11, 24, 0, 0, 0, 0, trafficZone); !query.Start.Equal(want) {
		t.Fatalf("7d start = %v, want %v", query.Start, want)
	}

	query, apiErr = newTrafficStatsQuery(AdminTrafficStatsRequest{Range: "30d"}, now)
	if apiErr != nil || query.Bucket != "day" {
		t.Fatalf("30d = %+v apiErr=%v", query, apiErr)
	}
	if want := time.Date(2026, 11, 1, 0, 0, 0, 0, trafficZone); !query.Start.Equal(want) {
		t.Fatalf("30d start = %v, want %v", query.Start, want)
	}

	if _, apiErr = newTrafficStatsQuery(AdminTrafficStatsRequest{Range: "90d"}, now); apiErr == nil {
		t.Fatal("expected invalid range error")
	}
	if _, apiErr = newTrafficStatsQuery(AdminTrafficStatsRequest{Range: "24h", Bucket: "week"}, now); apiErr == nil {
		t.Fatal("expected invalid bucket error")
	}
}

func TestServiceStatsTraffic(t *testing.T) {
	svc, _, _, _ := newTestService()
	resp, apiErr, err := svc.StatsTraffic(adminCtx("admin"), AdminTrafficStatsRequest{Range: "7d"})
	if err != nil || apiErr != nil {
		t.Fatalf("unexpected error: apiErr=%v err=%v", apiErr, err)
	}
	if resp.Range != "7d" || resp.Bucket != "day" {
		t.Fatalf("resp = %+v", resp)
	}
	if resp.Series == nil || resp.TopPages == nil {
		t.Fatal("series/top_pages must be non-nil slices")
	}
}

func TestServiceStatsTrafficInvalidRange(t *testing.T) {
	svc, _, _, _ := newTestService()
	_, apiErr, err := svc.StatsTraffic(adminCtx("admin"), AdminTrafficStatsRequest{Range: "90d"})
	if err != nil || apiErr == nil || apiErr.Code != httpx.CodeInvalidRequest {
		t.Fatalf("apiErr=%v err=%v", apiErr, err)
	}
}

func TestServiceStatsTrafficRequiresPermission(t *testing.T) {
	svc, _, _, _ := newTestService()
	_, apiErr, err := svc.StatsTraffic(adminCtx("not-admin"), AdminTrafficStatsRequest{})
	if err != nil || apiErr == nil || apiErr.Code != httpx.CodeForbidden {
		t.Fatalf("apiErr=%v err=%v", apiErr, err)
	}
}

func TestHandlerStatsTraffic(t *testing.T) {
	svc, _, _, _ := newTestService()
	h := NewHandler(svc)
	rr := httptest.NewRecorder()
	req := adminContext(httptest.NewRequest(http.MethodPost, "/stats/traffic", strings.NewReader(`{"range":"7d"}`)), "admin", true)
	h.StatsTraffic(rr, req)
	resp := decodeResponse[AdminTrafficStatsResponse](t, rr)
	if resp.Code != 0 || resp.Data == nil || resp.Data.Range != "7d" {
		t.Fatalf("unexpected response: %+v", resp)
	}
}

func TestHandlerStatsTrafficInvalidBody(t *testing.T) {
	svc, _, _, _ := newTestService()
	h := NewHandler(svc)
	rr := httptest.NewRecorder()
	h.StatsTraffic(rr, adminContext(httptest.NewRequest(http.MethodPost, "/stats/traffic", strings.NewReader(`{"range":`)), "admin", true))
	resp := decodeResponse[AdminTrafficStatsResponse](t, rr)
	if resp.Code != httpx.CodeInvalidRequest {
		t.Fatalf("code = %d", resp.Code)
	}
}
