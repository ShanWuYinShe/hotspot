package integration

import (
	"testing"
)

// TestGroupMessages_ReplyRoundTrip 验证 reply_to_message_id 发送后，历史接口会回填
// reply_to: MessageBrief（三端引用块与引用跳转都依赖该字段）。真实 HTTP + Postgres。
func TestGroupMessages_ReplyRoundTrip(t *testing.T) {
	withAuth(t, func(token string) {
		groupID := createGroupForReplyTest(t, "引用回填集成测试")

		var sent ApiResponse[map[string]any]
		apiRespOK(t, "/api/v1/group_messages/send", map[string]any{
			"group_id": groupID,
			"type":     "text",
			"content":  "原始消息（被引用）",
		}, &sent)
		if sent.Data == nil {
			t.Fatalf("send original: empty data")
		}
		originalID, _ := (*sent.Data)["message_id"].(string)
		if originalID == "" {
			t.Fatalf("send original: missing message_id")
		}

		var reply ApiResponse[map[string]any]
		apiRespOK(t, "/api/v1/group_messages/send", map[string]any{
			"group_id":            groupID,
			"type":                "text",
			"content":             "引用回复",
			"reply_to_message_id": originalID,
		}, &reply)
		if reply.Data == nil {
			t.Fatalf("send reply: empty data")
		}
		replyID, _ := (*reply.Data)["message_id"].(string)

		var history ApiResponse[map[string]any]
		apiRespOK(t, "/api/v1/group_messages/fetch", map[string]any{
			"group_id":   groupID,
			"pagination": map[string]any{"limit": 20},
		}, &history)
		if history.Data == nil {
			t.Fatalf("fetch history: empty data")
		}
		items, _ := (*history.Data)["items"].([]any)
		if len(items) < 2 {
			t.Fatalf("history items = %d, want >=2", len(items))
		}
		var found map[string]any
		for _, raw := range items {
			item, ok := raw.(map[string]any)
			if !ok {
				continue
			}
			if item["message_id"] == replyID {
				found = item
				break
			}
		}
		if found == nil {
			t.Fatalf("reply %s not found in history", replyID)
		}
		brief, ok := found["reply_to"].(map[string]any)
		if !ok || brief == nil {
			t.Fatalf("reply_to missing: %#v", found["reply_to"])
		}
		if brief["message_id"] != originalID {
			t.Fatalf("reply_to.message_id = %v, want %s", brief["message_id"], originalID)
		}
		if content, _ := brief["content"].(string); content != "原始消息（被引用）" {
			t.Fatalf("reply_to.content = %q", content)
		}
	})
}
