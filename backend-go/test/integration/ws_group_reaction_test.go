package integration

import (
	"encoding/json"
	"testing"
)

// TestWebSocket_GroupReactionAddedRemoved 验证群聊消息的 ReactionAdded/ReactionRemoved
// 端到端推送：owner 发消息，第二成员（受邀入群）点赞/取消 → owner 收到帧。
// 覆盖 #467 修复的 groupMessages owner 分支（此前只有 provider 单测）。
func TestWebSocket_GroupReactionAddedRemoved(t *testing.T) {
	requireBackend(t)
	prevToken := accessToken
	accessToken = ""
	defer func() { accessToken = prevToken }()

	ownerID, ownerToken := createGuestUser(t)
	_, memberToken := createGuestUser(t)

	// 建群 + 邀请第二成员 + 接受邀请（accept 需以受邀人身份调用）。
	accessToken = ownerToken
	groupID := createGroupForReplyTest(t, "WS 群聊点赞测试")

	memberID, _ := whoAmI(memberToken)

	var invite ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/groups/admin/invites/create", map[string]any{
		"group_id": groupID,
		"user_id":  memberID,
		"message":  nil,
	}, &invite)
	if invite.Data == nil {
		t.Fatalf("invite: empty data")
	}
	inviteID, _ := (*invite.Data)["invite_id"].(string)
	if inviteID == "" {
		t.Fatalf("invite: missing invite_id: %#v", *invite.Data)
	}

	accessToken = memberToken
	apiRespOK(t, "/api/v1/groups/invites/accept", map[string]any{"invite_id": inviteID}, nil)

	// owner 连 WS 并订阅自己，等待被点赞消息的实时帧。
	accessToken = ownerToken
	conn := dialWS(t)
	sendWSEvent(t, conn, "Auth", map[string]any{
		"client_type":  "app",
		"access_token": ownerToken,
		"device_id":    uniqueDeviceID(t),
		"resume_token": nil,
	})
	expectWSEvent(t, conn, "ConnectionEstablished", 3)
	sendWSEvent(t, conn, "SetSubscriptions", map[string]any{
		"operation":         "subscribe",
		"client_request_id": "e2e-group-reaction-subscribe",
		"items":             []map[string]any{{"type": "user", "ids": []string{ownerID}}},
	})
	if ev := expectWSEvent(t, conn, "SubscribeAck", 5); ev.Type != "SubscribeAck" {
		t.Fatalf("expected SubscribeAck, got %q", ev.Type)
	}

	var sent ApiResponse[map[string]any]
	apiRespOK(t, "/api/v1/group_messages/send", map[string]any{
		"group_id": groupID,
		"type":     "text",
		"content":  "群聊被点赞的消息",
	}, &sent)
	if sent.Data == nil {
		t.Fatalf("send message: empty data")
	}
	messageID, _ := (*sent.Data)["message_id"].(string)

	expectReaction := func(wantType string) {
		ev := expectWSEvent(t, conn, wantType, 12)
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
		if actor["user_id"] != memberID {
			t.Fatalf("%s actor = %#v, want %s", wantType, payload["actor"], memberID)
		}
	}

	accessToken = memberToken
	apiRespOK(t, "/api/v1/reactions/set", map[string]any{
		"target_type": "message",
		"target_id":   messageID,
		"emoji":       "👍",
		"active":      true,
	}, nil)
	expectReaction("ReactionAdded")

	apiRespOK(t, "/api/v1/reactions/set", map[string]any{
		"target_type": "message",
		"target_id":   messageID,
		"emoji":       "👍",
		"active":      false,
	}, nil)
	expectReaction("ReactionRemoved")
}
