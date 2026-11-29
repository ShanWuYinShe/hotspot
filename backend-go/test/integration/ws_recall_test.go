package integration

import (
	"encoding/json"
	"testing"
)

// TestWebSocket_PrivateMessageRecalledFrame 验证撤回帧（三端撤回回写/引用预览
// 同步依赖 payload.message_id）。接收方订阅自己，发送方撤回后应收到 PrivateMessageRecalled。
func TestWebSocket_PrivateMessageRecalledFrame(t *testing.T) {
	requireBackend(t)
	prevToken := accessToken
	accessToken = ""
	defer func() { accessToken = prevToken }()

	_, senderToken := createGuestUser(t)
	receiverID, receiverToken := createGuestUser(t)

	// 接收方订阅自己，等待撤回帧。
	conn := dialWS(t)
	sendWSEvent(t, conn, "Auth", map[string]any{
		"client_type":  "app",
		"access_token": receiverToken,
		"device_id":    uniqueDeviceID(t),
		"resume_token": nil,
	})
	expectWSEvent(t, conn, "ConnectionEstablished", 3)
	sendWSEvent(t, conn, "SetSubscriptions", map[string]any{
		"operation":         "subscribe",
		"client_request_id": "e2e-recall-subscribe",
		"items":             []map[string]any{{"type": "user", "ids": []string{receiverID}}},
	})
	if ev := expectWSEvent(t, conn, "SubscribeAck", 5); ev.Type != "SubscribeAck" {
		t.Fatalf("expected SubscribeAck, got %q", ev.Type)
	}

	accessToken = senderToken
	apiRespOK(t, "/api/v1/private_chats/open_the_door", map[string]any{"target_user_id": receiverID}, nil)
	var sent ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/private_messages/send", map[string]any{
		"target_user_id": receiverID,
		"type":           "text",
		"content":        "将被撤回的消息",
	}, &sent)
	if sent.Data == nil {
		t.Fatalf("send: empty data")
	}
	messageID, _ := (*sent.Data)["message_id"].(string)

	apiRespOK(t, "/api/v1/private_messages/recall", map[string]any{"message_id": messageID}, nil)

	ev := expectWSEvent(t, conn, "PrivateMessageRecalled", 12)
	var payload map[string]any
	if err := json.Unmarshal(ev.Payload, &payload); err != nil {
		t.Fatalf("decode PrivateMessageRecalled: %v", err)
	}
	if payload["message_id"] != messageID {
		t.Fatalf("recalled message_id = %v, want %s", payload["message_id"], messageID)
	}
}
