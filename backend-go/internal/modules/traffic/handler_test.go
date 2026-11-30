package traffic

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"hotspot/backend-go/internal/platform/httpx"
)

func TestHandlerCollectSuccess(t *testing.T) {
	repo := &fakeRepo{}
	h := NewHandler(newFixedService(repo))
	rr := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/public/v1/traffic/collect", strings.NewReader(`{"visitor_id":"visitor-abc-123","path":"/home"}`))
	h.Collect(rr, req)
	var resp httpx.ApiResponse[map[string]bool]
	if err := jsonUnmarshal(rr.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if resp.Code != 0 || resp.Data == nil || !(*resp.Data)["ok"] {
		t.Fatalf("unexpected response: %+v", resp)
	}
	if repo.calls != 1 {
		t.Fatalf("expected insert, got %d", repo.calls)
	}
}

func TestHandlerCollectInvalidJSON(t *testing.T) {
	h := NewHandler(newFixedService(&fakeRepo{}))
	rr := httptest.NewRecorder()
	h.Collect(rr, httptest.NewRequest(http.MethodPost, "/public/v1/traffic/collect", strings.NewReader(`{"visitor_id":`)))
	var resp httpx.ApiResponse[map[string]bool]
	if err := jsonUnmarshal(rr.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if resp.Code != httpx.CodeInvalidRequest {
		t.Fatalf("code = %d", resp.Code)
	}
}

func TestHandlerCollectRepoError(t *testing.T) {
	h := NewHandler(newFixedService(&fakeRepo{err: errors.New("db down")}))
	rr := httptest.NewRecorder()
	h.Collect(rr, httptest.NewRequest(http.MethodPost, "/public/v1/traffic/collect", strings.NewReader(`{"visitor_id":"visitor-abc-123","path":"/home"}`)))
	var resp httpx.ApiResponse[map[string]bool]
	if err := jsonUnmarshal(rr.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if resp.Code != httpx.CodeInternalUnavailable {
		t.Fatalf("code = %d", resp.Code)
	}
}

var _ = context.Background
