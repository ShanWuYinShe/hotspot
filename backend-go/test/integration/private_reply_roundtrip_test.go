package integration

import "testing"

// TestPrivateMessages_ReplyRoundTrip 验证私聊 reply_to_message_id 发送后，历史接口会回填
// reply_to: MessageBrief（私聊引用块与跳转依赖该字段）。真实 HTTP + Postgres。
func TestPrivateMessages_ReplyRoundTrip(t *testing.T) {
	_, tok1 := createGuestUser(t)
	peerID, _ := createGuestUser(t)
	oldTok := accessToken
	accessToken = tok1
	defer func() { accessToken = oldTok }()

	apiRespOK(t, "/api/v1/private_chats/open_the_door", map[string]any{"target_user_id": peerID}, nil)

	var sent ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/send", map[string]any{
		"target_user_id": peerID,
		"type":           "text",
		"content":        "私聊原始消息（被引用）",
	}, &sent)
	if sent.Data == nil {
		t.Fatalf("send original: empty data")
	}
	originalID, _ := (*sent.Data)["message_id"].(string)
	if originalID == "" {
		t.Fatalf("send original: missing message_id")
	}

	var reply ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/send", map[string]any{
		"target_user_id":      peerID,
		"type":                "text",
		"content":             "私聊引用回复",
		"reply_to_message_id": originalID,
	}, &reply)
	if reply.Data == nil {
		t.Fatalf("send reply: empty data")
	}
	replyID, _ := (*reply.Data)["message_id"].(string)

	var history ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/fetch", map[string]any{
		"target_user_id": peerID,
		"pagination":     map[string]any{"limit": 20},
	}, &history)
	if history.Data == nil {
		t.Fatalf("fetch history: empty data")
	}
	items, _ := (*history.Data)["items"].([]any)
	var found map[string]any
	for _, raw := range items {
		item, ok := raw.(map[string]any)
		if ok && item["message_id"] == replyID {
			found = item
			break
		}
	}
	if found == nil {
		t.Fatalf("reply %s not found in private history", replyID)
	}
	brief, ok := found["reply_to"].(map[string]any)
	if !ok || brief == nil {
		t.Fatalf("reply_to missing: %#v", found["reply_to"])
	}
	if brief["message_id"] != originalID {
		t.Fatalf("reply_to.message_id = %v, want %s", brief["message_id"], originalID)
	}
	if content, _ := brief["content"].(string); content != "私聊原始消息（被引用）" {
		t.Fatalf("reply_to.content = %q", content)
	}
}
