package traffic

import (
	"testing"

	"github.com/go-chi/chi/v5"
)

func TestModuleMountsPublicCollectRoute(t *testing.T) {
	module := NewModule(nil)
	if module == nil || module.handler == nil {
		t.Fatal("module not constructed")
	}
	root := chi.NewRouter()
	module.Mount(root)
	public := chi.NewRouter()
	module.MountPublic(public)
	if !public.Match(chi.NewRouteContext(), "POST", "/traffic/collect") {
		t.Fatalf("collect route not mounted: %+v", public.Routes())
	}
}
