package integration

import (
	"encoding/json"
	"testing"
	"time"
)

// TestWebSocket_GroupMessageNewCarriesReplyTo 验证群聊 GroupMessageNew 帧按契约携带
// reply_to: MessageBrief（Web 群聊引用块、鸿蒙/Android 群聊实时引用展示依赖该字段）。
func TestWebSocket_GroupMessageNewCarriesReplyTo(t *testing.T) {
	requireBackend(t)
	prevToken := accessToken
	accessToken = ""
	defer func() { accessToken = prevToken }()

	_, token := createGuestUser(t)
	accessToken = token
	groupID := createGroupForReplyTest(t, "WS 群聊引用帧测试")

	// 作为群成员订阅该群频道。
	conn := dialWS(t)
	sendWSEvent(t, conn, "Auth", map[string]any{
		"client_type":  "app",
		"access_token": token,
		"device_id":    uniqueDeviceID(t),
		"resume_token": nil,
	})
	expectWSEvent(t, conn, "ConnectionEstablished", 3)
	sendWSEvent(t, conn, "SetSubscriptions", map[string]any{
		"operation":         "subscribe",
		"client_request_id": "e2e-group-reply-subscribe",
		"items":             []map[string]any{{"type": "group", "ids": []string{groupID}}},
	})
	ackEvent := expectWSEvent(t, conn, "SubscribeAck", 5)
	var ack wsSubscribeAck
	if err := json.Unmarshal(ackEvent.Payload, &ack); err != nil {
		t.Fatalf("decode SubscribeAck: %v", err)
	}
	if ack.Code != 0 {
		t.Fatalf("SubscribeAck code = %d", ack.Code)
	}

	var sent ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/group_messages/send", map[string]any{
		"group_id": groupID,
		"type":     "text",
		"content":  "WS 群聊引用原文",
	}, &sent)
	if sent.Data == nil {
		t.Fatalf("send original: empty data")
	}
	originalID, _ := (*sent.Data)["message_id"].(string)

	var reply ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/group_messages/send", map[string]any{
		"group_id":            groupID,
		"type":                "text",
		"content":             "WS 群聊引用回复",
		"reply_to_message_id": originalID,
	}, &reply)
	if reply.Data == nil {
		t.Fatalf("send reply: empty data")
	}
	replyID, _ := (*reply.Data)["message_id"].(string)

	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		ev := readWSEvent(t, conn, 5*time.Second)
		if ev.Type != "GroupMessageNew" {
			continue
		}
		var payload map[string]any
		if err := json.Unmarshal(ev.Payload, &payload); err != nil {
			t.Fatalf("decode GroupMessageNew: %v", err)
		}
		if payload["message_id"] != replyID {
			continue
		}
		brief, ok := payload["reply_to"].(map[string]any)
		if !ok || brief == nil {
			t.Fatalf("GroupMessageNew reply_to missing: %#v", payload)
		}
		if brief["message_id"] != originalID {
			t.Fatalf("reply_to.message_id = %v, want %s", brief["message_id"], originalID)
		}
		if content, _ := brief["content"].(string); content != "WS 群聊引用原文" {
			t.Fatalf("reply_to.content = %q", content)
		}
		return
	}
	t.Fatalf("GroupMessageNew for reply %s not received", replyID)
}
