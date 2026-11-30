package admin

import (
	"net/http"

	"hotspot/backend-go/internal/platform/httpx"
)

// StatsTraffic 流量统计（POST /admin/api/v1/stats/traffic）。
func (h *Handler) StatsTraffic(w http.ResponseWriter, r *http.Request) {
	var req AdminTrafficStatsRequest
	if err := httpx.DecodeStrictJSON(r, &req); err != nil {
		h.writeAPIError(w, r, httpx.InvalidRequest("参数错误"))
		return
	}
	payload, apiErr, err := h.service.StatsTraffic(r.Context(), req)
	if err != nil {
		h.writeUnavailable(w, r, err)
		return
	}
	if apiErr != nil {
		h.writeAPIError(w, r, apiErr)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, httpx.Success(payload))
}
