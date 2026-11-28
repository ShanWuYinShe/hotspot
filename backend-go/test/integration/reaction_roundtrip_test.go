package integration

import "testing"

// TestMessageReaction_RoundTrip 验证 reactions/set 与消息列表的 reactions 聚合一致：
// 三端消息点赞（W05）都读取 message.reactions[].{emoji,count,reacted_by_me}，
// 这里走真实 HTTP + Postgres：添加 → 双方视角 → 取消 → 清空。
func TestMessageReaction_RoundTrip(t *testing.T) {
	user1ID, tok1 := createGuestUser(t)
	user2ID, tok2 := createGuestUser(t)
	oldTok := accessToken
	accessToken = tok1
	defer func() { accessToken = oldTok }()

	apiRespOK(t, "/api/v1/private_chats/open_the_door", map[string]any{"target_user_id": user2ID}, nil)
	var sent ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/send", map[string]any{
		"target_user_id": user2ID,
		"type":           "text",
		"content":        "点赞集成测试消息",
	}, &sent)
	if sent.Data == nil {
		t.Fatalf("send message: empty data")
	}
	messageID, _ := (*sent.Data)["message_id"].(string)
	if messageID == "" {
		t.Fatalf("send message: missing message_id")
	}

	// 发送者添加 👍。
	apiRespOK(t, "/api/v1/reactions/set", map[string]any{
		"target_type": "message",
		"target_id":   messageID,
		"emoji":       "👍",
		"active":      true,
	}, nil)

	// findMessage 以指定 token/对端读取私聊历史中的目标消息。
	findMessage := func(token, peer string) map[string]any {
		prev := accessToken
		accessToken = token
		defer func() { accessToken = prev }()
		var hist ApiResponse[map[string]any]
		apiRespOK(t, "/api/v1/private_messages/fetch", map[string]any{
			"target_user_id": peer,
			"pagination":     map[string]any{"limit": 20},
		}, &hist)
		if hist.Data == nil {
			t.Fatalf("fetch history: empty data")
		}
		items, _ := (*hist.Data)["items"].([]any)
		for _, raw := range items {
			item, ok := raw.(map[string]any)
			if ok && item["message_id"] == messageID {
				return item
			}
		}
		t.Fatalf("message %s not found in history", messageID)
		return nil
	}

	assertReaction := func(item map[string]any, wantMine bool) {
		reactions, _ := item["reactions"].([]any)
		if len(reactions) != 1 {
			t.Fatalf("reactions = %#v, want 1 item", item["reactions"])
		}
		reaction, _ := reactions[0].(map[string]any)
		if reaction["emoji"] != "👍" {
			t.Fatalf("emoji = %v, want 👍", reaction["emoji"])
		}
		if count, _ := reaction["count"].(float64); count != 1 {
			t.Fatalf("count = %v, want 1", reaction["count"])
		}
		if reaction["reacted_by_me"] != wantMine {
			t.Fatalf("reacted_by_me = %v, want %v", reaction["reacted_by_me"], wantMine)
		}
	}

	// 发送者视角：1 个 👍 且 reacted_by_me=true；对方视角 reacted_by_me=false。
	assertReaction(findMessage(tok1, user2ID), true)
	assertReaction(findMessage(tok2, user1ID), false)

	// 取消反应 → reactions 为空。
	apiRespOK(t, "/api/v1/reactions/set", map[string]any{
		"target_type": "message",
		"target_id":   messageID,
		"emoji":       "👍",
		"active":      false,
	}, nil)
	cleared := findMessage(tok1, user2ID)
	if reactions, _ := cleared["reactions"].([]any); len(reactions) != 0 {
		t.Fatalf("after cancel reactions = %#v, want empty", cleared["reactions"])
	}
}
