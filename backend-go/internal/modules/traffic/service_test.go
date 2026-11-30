package traffic

import (
	"context"
	"errors"
	"testing"
	"time"
)

type fakeRepo struct {
	event TrafficEvent
	err   error
	calls int
}

func (r *fakeRepo) InsertEvent(_ context.Context, event TrafficEvent) error {
	r.calls++
	r.event = event
	return r.err
}

func newFixedService(repo Repository) *Service {
	s := NewService(repo)
	s.now = func() time.Time { return time.Date(2026, 11, 30, 12, 34, 0, 0, time.UTC) }
	return s
}

func TestCollectNormalizesAndHashes(t *testing.T) {
	repo := &fakeRepo{}
	svc := newFixedService(repo)
	apiErr, err := svc.Collect(context.Background(), CollectRequest{
		VisitorID: "visitor-abc-123",
		Path:      "/nearby?tab=moments#top",
		Referrer:  "https://Example.com/some/page",
	})
	if apiErr != nil || err != nil {
		t.Fatalf("unexpected error: apiErr=%v err=%v", apiErr, err)
	}
	if repo.calls != 1 {
		t.Fatalf("expected one insert, got %d", repo.calls)
	}
	if repo.event.Path != "/nearby" {
		t.Fatalf("path not normalized: %q", repo.event.Path)
	}
	if repo.event.ReferrerHost != "example.com" {
		t.Fatalf("referrer host = %q", repo.event.ReferrerHost)
	}
	if len(repo.event.VisitorHash) != 64 {
		t.Fatalf("visitor hash length = %d", len(repo.event.VisitorHash))
	}
	if repo.event.OccurredAt.IsZero() {
		t.Fatal("occurred_at not set")
	}
}

func TestCollectRejectsInvalidInput(t *testing.T) {
	svc := newFixedService(&fakeRepo{})
	cases := []CollectRequest{
		{VisitorID: "short", Path: "/home"},
		{VisitorID: "visitor-abc-123", Path: "home"},
		{VisitorID: "visitor-abc-123", Path: "/home with space"},
		{VisitorID: "visitor abc 123", Path: "/home"},
	}
	for _, tc := range cases {
		apiErr, err := svc.Collect(context.Background(), tc)
		if err != nil || apiErr == nil {
			t.Fatalf("expected validation error for %+v, got apiErr=%v err=%v", tc, apiErr, err)
		}
	}
}

func TestCollectIgnoresInfrastructurePaths(t *testing.T) {
	repo := &fakeRepo{}
	svc := newFixedService(repo)
	for _, path := range []string{"/api/v1/users/search", "/public/v1/system/meta", "/_app/immutable/x.js"} {
		apiErr, err := svc.Collect(context.Background(), CollectRequest{VisitorID: "visitor-abc-123", Path: path})
		if apiErr != nil || err != nil {
			t.Fatalf("path %s: apiErr=%v err=%v", path, apiErr, err)
		}
	}
	if repo.calls != 0 {
		t.Fatalf("infrastructure paths must not be stored, calls=%d", repo.calls)
	}
}

func TestCollectPropagatesRepoError(t *testing.T) {
	want := errors.New("db down")
	svc := newFixedService(&fakeRepo{err: want})
	apiErr, err := svc.Collect(context.Background(), CollectRequest{VisitorID: "visitor-abc-123", Path: "/home"})
	if apiErr != nil || !errors.Is(err, want) {
		t.Fatalf("apiErr=%v err=%v", apiErr, err)
	}
}

func TestReferrerHost(t *testing.T) {
	cases := map[string]string{
		"https://Example.com/a/b":       "example.com",
		"http://sub.example.com:8080/x": "sub.example.com",
		"":                              "",
		"not a url":                     "",
		"ftp://example.com/x":           "",
	}
	for input, want := range cases {
		if got := referrerHost(input); got != want {
			t.Fatalf("referrerHost(%q) = %q, want %q", input, got, want)
		}
	}
}
