package traffic

import (
	"github.com/go-chi/chi/v5"

	"hotspot/backend-go/internal/platform/persistence"
)

// Module 网站流量采集（公开节点）；聚合查询在 admin 模块（/admin/api/v1/stats/traffic）。
type Module struct {
	handler *Handler
}

func NewModule(factory *persistence.Factory) *Module {
	service := NewService(NewPostgresRepository(factory))
	return &Module{handler: NewHandler(service)}
}

// Mount 无登录态端点：公开节点由 MountPublic 挂载。
func (m *Module) Mount(_ chi.Router) {}

func (m *Module) MountPublic(r chi.Router) {
	r.Route("/traffic", func(trafficRouter chi.Router) {
		trafficRouter.Post("/collect", m.handler.Collect)
	})
}
