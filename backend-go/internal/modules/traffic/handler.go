package traffic

import (
	"net/http"

	"hotspot/backend-go/internal/platform/httpx"
)

type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

// Collect 匿名流量采集：无需鉴权，按 /public/v1 的 IP 限流保护。
func (h *Handler) Collect(w http.ResponseWriter, r *http.Request) {
	var req CollectRequest
	if err := httpx.DecodeStrictJSON(r, &req); err != nil {
		httpx.WriteCodeError(w, r, httpx.CodeInvalidRequest, "参数错误")
		return
	}
	apiErr, err := h.service.Collect(r.Context(), req)
	if err != nil {
		httpx.WriteAPIError(w, r, "CollectTraffic", err)
		return
	}
	if apiErr != nil {
		httpx.WriteCodeError(w, r, apiErr.Code, apiErr.Message)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, httpx.Success(map[string]bool{"ok": true}))
}
