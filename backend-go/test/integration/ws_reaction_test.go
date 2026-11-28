package integration

import (
	"encoding/json"
	"testing"
)

// TestWebSocket_ReactionAddedRemoved 验证 ReactionAdded/ReactionRemoved 实时帧：
// 三端消息点赞条依赖 { target_type, target_id, emoji, actor.user_id } 做 ±1 合并。
func TestWebSocket_ReactionAddedRemoved(t *testing.T) {
	requireBackend(t)
	prevToken := accessToken
	accessToken = ""
	defer func() { accessToken = prevToken }()

	user1ID, tok1 := createGuestUser(t)
	user2ID, tok2 := createGuestUser(t)

	// 被反应消息作者（user1）连 WS 并订阅自己。
	conn := dialWS(t)
	sendWSEvent(t, conn, "Auth", map[string]any{
		"client_type":  "app",
		"access_token": tok1,
		"device_id":    uniqueDeviceID(t),
		"resume_token": nil,
	})
	expectWSEvent(t, conn, "ConnectionEstablished", 3)
	sendWSEvent(t, conn, "SetSubscriptions", map[string]any{
		"operation":         "subscribe",
		"client_request_id": "e2e-reaction-subscribe",
		"items":             []map[string]any{{"type": "user", "ids": []string{user1ID}}},
	})
	if ev := expectWSEvent(t, conn, "SubscribeAck", 5); ev.Type != "SubscribeAck" {
		t.Fatalf("expected SubscribeAck, got %q", ev.Type)
	}

	accessToken = tok1
	apiRespOK(t, "/api/v1/private_chats/open_the_door", map[string]any{"target_user_id": user2ID}, nil)
	var sent ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/send", map[string]any{
		"target_user_id": user2ID,
		"type":           "text",
		"content":        "被点赞的消息",
	}, &sent)
	if sent.Data == nil {
		t.Fatalf("send message: empty data")
	}
	messageID, _ := (*sent.Data)["message_id"].(string)

	expectReaction := func(wantType string) {
		ev := expectWSEvent(t, conn, wantType, 10)
		var payload map[string]any
		if err := json.Unmarshal(ev.Payload, &payload); err != nil {
			t.Fatalf("decode %s: %v", wantType, err)
		}
		if payload["target_type"] != "message" || payload["target_id"] != messageID {
			t.Fatalf("%s target = %v/%v, want message/%s", wantType, payload["target_type"], payload["target_id"], messageID)
		}
		if payload["emoji"] != "👍" {
			t.Fatalf("%s emoji = %v", wantType, payload["emoji"])
		}
		actor, _ := payload["actor"].(map[string]any)
		if actor["user_id"] != user2ID {
			t.Fatalf("%s actor = %#v, want %s", wantType, payload["actor"], user2ID)
		}
	}

	// user2 对 user1 的消息点赞 → user1 收到 ReactionAdded。
	accessToken = tok2
	apiRespOK(t, "/api/v1/reactions/set", map[string]any{
		"target_type": "message",
		"target_id":   messageID,
		"emoji":       "👍",
		"active":      true,
	}, nil)
	expectReaction("ReactionAdded")

	// 取消 → ReactionRemoved。
	apiRespOK(t, "/api/v1/reactions/set", map[string]any{
		"target_type": "message",
		"target_id":   messageID,
		"emoji":       "👍",
		"active":      false,
	}, nil)
	expectReaction("ReactionRemoved")
}
