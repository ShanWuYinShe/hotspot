package integration

import (
	"net/http"
	"strings"
	"testing"
)

// createGroupForReplyTest 建一个群并返回 group_id（创建者自动成为成员）。
func createGroupForReplyTest(t *testing.T, name string) string {
	t.Helper()
	var createResp ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/groups/create", map[string]any{
		"name":        name,
		"description": "cross-group reply integration test",
		"location": map[string]any{
			"point": map[string]any{
				"latitude":  37.7749,
				"longitude": -122.4194,
			},
			"location_name": "Test City",
		},
	}, &createResp)
	if createResp.Data == nil {
		t.Fatalf("create group %q: empty data (code=%d message=%s)", name, createResp.Code, createResp.Message)
	}
	// groups/create 的 data 形状是 { group: { group_id, ... }, viewer_state: ... }
	group, _ := (*createResp.Data)["group"].(map[string]any)
	if group == nil {
		t.Fatalf("create group %q: missing group object: %#v", name, *createResp.Data)
	}
	gid, _ := group["group_id"].(string)
	if gid == "" {
		t.Fatalf("create group %q: missing group_id: %#v", name, group)
	}
	return gid
}

// TestGroupMessages_ReplyTargetCrossGroupRejected 验证 reply_to_message_id 必须属于同一个群：
// 跨群引用返回 10300 且文案不含其他群内容；同群引用正常放行。（#452 的接口级回归）
func TestGroupMessages_ReplyTargetCrossGroupRejected(t *testing.T) {
	withAuth(t, func(token string) {
		groupA := createGroupForReplyTest(t, "跨群引用测试 A")
		groupB := createGroupForReplyTest(t, "跨群引用测试 B")

		var sent ApiResponse[map[string]any]
		apiRespOK(t, "/api/v1/group_messages/send", map[string]any{
			"group_id": groupA,
			"type":     "text",
			"content":  "A 群被引用的消息",
		}, &sent)
		if sent.Data == nil {
			t.Fatalf("send in A: empty data (code=%d message=%s)", sent.Code, sent.Message)
		}
		messageID, _ := (*sent.Data)["message_id"].(string)
		if messageID == "" {
			t.Fatalf("send in A: missing message_id: %#v", *sent.Data)
		}

		// 在 B 群引用 A 群消息：必须 10300，且不回显 A 群内容。
		var cross ApiResponse[map[string]any]
		status, err := post("/api/v1/group_messages/send", map[string]any{
			"group_id":            groupB,
			"type":                "text",
			"content":             "跨群引用尝试",
			"reply_to_message_id": messageID,
		}, &cross)
		if err != nil {
			t.Fatalf("cross-group reply: %v", err)
		}
		if status != http.StatusOK || cross.Code != 10300 {
			t.Fatalf("cross-group reply: status=%d code=%d message=%s, want 200/10300", status, cross.Code, cross.Message)
		}
		if !strings.Contains(cross.Message, "引用") {
			t.Fatalf("cross-group reply message = %q, want 含「引用」", cross.Message)
		}

		// 同群引用：正常成功（code=0）。
		var same ApiResponse[map[string]any]
		apiRespOK(t, "/api/v1/group_messages/send", map[string]any{
			"group_id":            groupA,
			"type":                "text",
			"content":             "同群引用",
			"reply_to_message_id": messageID,
		}, &same)
	})
}
