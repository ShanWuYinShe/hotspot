package groupmessages

import (
	"context"
	"errors"
	"testing"
	"time"

	platformauth "hotspot/backend-go/internal/platform/auth"
)

func TestSendRejectsReplyToMessageFromAnotherGroup(t *testing.T) {
	repo := NewInMemoryRepository()
	svc := NewServiceWithRepo(repo)
	ctx := platformauth.WithPrincipal(context.Background(), platformauth.Principal{UserID: "u1"})
	repo.SeedMember("g1", "u1", time.Now().UTC())
	repo.SeedMember("g2", "u1", time.Now().UTC())

	sent, err := svc.Send(ctx, SendGroupMessageRequest{GroupID: "g1", Type: "text", Content: "被引用的消息"})
	if err != nil {
		t.Fatalf("send in g1: %v", err)
	}

	// 在 g2 里引用 g1 的消息：必须拒绝，避免跨群内容经 reply_to 摘要泄漏。
	_, err = svc.Send(ctx, SendGroupMessageRequest{
		GroupID:          "g2",
		Type:             "text",
		Content:          "跨群引用",
		ReplyToMessageID: sent.MessageID,
	})
	if !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("expected ErrMessageNotFound, got %v", err)
	}
}

func TestSendAcceptsReplyWithinSameGroup(t *testing.T) {
	repo := NewInMemoryRepository()
	svc := NewServiceWithRepo(repo)
	ctx := platformauth.WithPrincipal(context.Background(), platformauth.Principal{UserID: "u1"})
	repo.SeedMember("g1", "u1", time.Now().UTC())

	sent, err := svc.Send(ctx, SendGroupMessageRequest{GroupID: "g1", Type: "text", Content: "被引用的消息"})
	if err != nil {
		t.Fatalf("send in g1: %v", err)
	}
	if _, err := svc.Send(ctx, SendGroupMessageRequest{
		GroupID:          "g1",
		Type:             "text",
		Content:          "同群引用",
		ReplyToMessageID: sent.MessageID,
	}); err != nil {
		t.Fatalf("same-group reply should succeed: %v", err)
	}
}
