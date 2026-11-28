package integration

import (
	"encoding/json"
	"testing"
	"time"
)

// TestWebSocket_PrivateMessageNewCarriesReplyTo 验证 PrivateMessageNew 帧按契约携带
// reply_to: MessageBrief——Web 的引用块（WS 路径）与鸿蒙/Android 的实时引用展示都依赖它。
func TestWebSocket_PrivateMessageNewCarriesReplyTo(t *testing.T) {
	requireBackend(t)
	prevToken := accessToken
	accessToken = ""
	defer func() { accessToken = prevToken }()

	_, tok1 := createGuestUser(t)
	user2ID, tok2 := createGuestUser(t)

	// 以接收方身份连 WS 并订阅自己（canSubscribeUser 允许 viewer==target）。
	conn := dialWS(t)
	sendWSEvent(t, conn, "Auth", map[string]any{
		"client_type":  "app",
		"access_token": tok2,
		"device_id":    uniqueDeviceID(t),
		"resume_token": nil,
	})
	expectWSEvent(t, conn, "ConnectionEstablished", 3)
	sendWSEvent(t, conn, "SetSubscriptions", map[string]any{
		"operation":         "subscribe",
		"client_request_id": "e2e-reply-subscribe",
		"items":             []map[string]any{{"type": "user", "ids": []string{user2ID}}},
	})
	ackEvent := expectWSEvent(t, conn, "SubscribeAck", 5)
	var ack wsSubscribeAck
	if err := json.Unmarshal(ackEvent.Payload, &ack); err != nil {
		t.Fatalf("decode SubscribeAck: %v", err)
	}
	if ack.Code != 0 {
		t.Fatalf("SubscribeAck code = %d", ack.Code)
	}

	// 发送方：建立私聊 → 发原文 → 带引用发送回复。
	accessToken = tok1
	apiRespOK(t, "/api/v1/private_chats/open_the_door", map[string]any{"target_user_id": user2ID}, nil)
	var sent ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/send", map[string]any{
		"target_user_id": user2ID,
		"type":           "text",
		"content":        "WS 引用原文",
	}, &sent)
	if sent.Data == nil {
		t.Fatalf("send original: empty data")
	}
	originalID, _ := (*sent.Data)["message_id"].(string)

	var reply ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/send", map[string]any{
		"target_user_id":      user2ID,
		"type":                "text",
		"content":             "WS 引用回复",
		"reply_to_message_id": originalID,
	}, &reply)
	if reply.Data == nil {
		t.Fatalf("send reply: empty data")
	}
	replyID, _ := (*reply.Data)["message_id"].(string)

	// 在 WS 事件流里等待该回复帧，断言 reply_to 摘要。
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		ev := readWSEvent(t, conn, 5*time.Second)
		if ev.Type != "PrivateMessageNew" {
			continue
		}
		var payload map[string]any
		if err := json.Unmarshal(ev.Payload, &payload); err != nil {
			t.Fatalf("decode PrivateMessageNew: %v", err)
		}
		if payload["message_id"] != replyID {
			continue
		}
		brief, ok := payload["reply_to"].(map[string]any)
		if !ok || brief == nil {
			t.Fatalf("PrivateMessageNew reply_to missing: %#v", payload)
		}
		if brief["message_id"] != originalID {
			t.Fatalf("reply_to.message_id = %v, want %s", brief["message_id"], originalID)
		}
		if content, _ := brief["content"].(string); content != "WS 引用原文" {
			t.Fatalf("reply_to.content = %q", content)
		}
		return
	}
	t.Fatalf("PrivateMessageNew for reply %s not received", replyID)
}
