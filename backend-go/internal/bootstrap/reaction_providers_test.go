package bootstrap

import (
	"context"
	"sync"
	"testing"

	"hotspot/backend-go/internal/modules/comments"
)

// commentRepoTestStub 是 comments.Repository 的最小桩（comments 内存实现已迁入
// 其模块测试构建，P0-2）：reaction provider 用例只需要创建/读取/软删语义。
type commentRepoTestStub struct {
	comments.Repository
	mu   sync.Mutex
	byID map[string]comments.CommentItem
}

func newCommentRepoTestStub() *commentRepoTestStub {
	return &commentRepoTestStub{byID: make(map[string]comments.CommentItem)}
}

func (r *commentRepoTestStub) Create(_ context.Context, userID string, req comments.CreateCommentRequest) (comments.CommentItem, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	item := comments.CommentItem{CommentID: "comment_stub_1", MomentID: req.MomentID, User: comments.UserInfo{UserID: userID, Nickname: userID}, Content: req.Content}
	r.byID[item.CommentID] = item
	return item, nil
}

func (r *commentRepoTestStub) Get(_ context.Context, commentID string) (comments.CommentItem, bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	item, ok := r.byID[commentID]
	return item, ok, nil
}

func (r *commentRepoTestStub) SoftDelete(_ context.Context, commentID string) (bool, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	item, ok := r.byID[commentID]
	if !ok || item.IsDeleted {
		return false, nil
	}
	item.IsDeleted = true
	item.Content = ""
	r.byID[commentID] = item
	return true, nil
}

// 审计 F-11：软删评论必须按不存在处理——此前 commentReactionProvider.Resolve
// 只查评论存在性，软删评论（content 已清空）仍可被点赞并给作者发
// reaction_added 通知。这里把 moments 置 nil 以隔离该分支，只验证 IsDeleted 判定。
func TestCommentReactionProviderRejectsSoftDeletedComment(t *testing.T) {
	repo := newCommentRepoTestStub()
	svc := comments.NewServiceWithDeps(repo, nil, nil, nil, nil, nil)
	provider := commentReactionProvider{comments: svc, moments: nil}

	ctx := context.Background()
	created, err := repo.Create(ctx, "user_alice", comments.CreateCommentRequest{
		MomentID: "moment_1",
		Content:  "会被软删的评论",
	})
	if err != nil {
		t.Fatalf("create comment: %v", err)
	}

	// 软删前：可反应，owner 为评论作者
	got, ok, err := provider.Resolve(ctx, created.CommentID)
	if err != nil || !ok {
		t.Fatalf("live comment must resolve: ok=%v err=%v", ok, err)
	}
	if got.OwnerUserID != "user_alice" {
		t.Fatalf("owner = %q, want user_alice", got.OwnerUserID)
	}

	// 软删后：按不存在处理（SoftDelete 现返回是否命中，防并发双递减）
	if _, err := repo.SoftDelete(ctx, created.CommentID); err != nil {
		t.Fatalf("soft delete: %v", err)
	}
	if _, ok, err := provider.Resolve(ctx, created.CommentID); err != nil || ok {
		t.Fatalf("soft-deleted comment must not resolve: ok=%v err=%v", ok, err)
	}
}

// messageExistenceStub 供 messageReactionProvider 用例注入存在性/可见性/发送者。
type messageExistenceStub struct {
	found   bool
	visible bool
	sender  string
}

func (s messageExistenceStub) LookupMessage(_ context.Context, _ string) (bool, string, error) {
	return s.found, s.sender, nil
}

func (s messageExistenceStub) IsReactionTargetVisible(_ context.Context, _ string) (bool, bool, error) {
	return s.found, s.visible, nil
}

// 契约 api_spec_websocket.md：ReactionAdded/ReactionRemoved 推送给被反应资源的作者。
// 消息目标的作者 = 消息发送者，必须由 provider 解析出来，否则消息点赞不会触发实时帧
// 与 reaction_added 通知（修复前 OwnerUserID 恒为空，WS 集成用例实测收不到帧）。
func TestMessageReactionProviderResolvesSenderAsOwner(t *testing.T) {
	provider := messageReactionProvider{
		privateMessages: messageExistenceStub{found: true, visible: true, sender: "user_alice"},
	}
	got, ok, err := provider.Resolve(context.Background(), "pm_1")
	if err != nil || !ok {
		t.Fatalf("visible message must resolve: ok=%v err=%v", ok, err)
	}
	if got.OwnerUserID != "user_alice" {
		t.Fatalf("owner = %q, want user_alice", got.OwnerUserID)
	}
}

func TestMessageReactionProviderHidesInvisibleMessage(t *testing.T) {
	provider := messageReactionProvider{
		groupMessages: messageExistenceStub{found: true, visible: false, sender: "user_bob"},
	}
	if _, ok, err := provider.Resolve(context.Background(), "gm_1"); err != nil || ok {
		t.Fatalf("invisible message must be treated as not found: ok=%v err=%v", ok, err)
	}
}

func TestMessageReactionProviderMissingMessage(t *testing.T) {
	provider := messageReactionProvider{
		groupMessages:   messageExistenceStub{found: false},
		privateMessages: messageExistenceStub{found: false},
	}
	if _, ok, err := provider.Resolve(context.Background(), "missing"); err != nil || ok {
		t.Fatalf("missing message must resolve false: ok=%v err=%v", ok, err)
	}
}

// 群聊消息反应走 messageReactionProvider 的 groupMessages 分支：owner 同样必须解析为
// 消息发送者（#467 修复的私有分支已有用例；这里覆盖群分支，防止只修一半）。
func TestMessageReactionProviderResolvesGroupSenderAsOwner(t *testing.T) {
	provider := messageReactionProvider{
		groupMessages: messageExistenceStub{found: true, visible: true, sender: "user_group_author"},
	}
	got, ok, err := provider.Resolve(context.Background(), "gm_1")
	if err != nil || !ok {
		t.Fatalf("visible group message must resolve: ok=%v err=%v", ok, err)
	}
	if got.OwnerUserID != "user_group_author" {
		t.Fatalf("owner = %q, want user_group_author", got.OwnerUserID)
	}
}
