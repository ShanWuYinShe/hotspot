package bootstrap

import (
	"context"

	"hotspot/backend-go/internal/modules/comments"
	"hotspot/backend-go/internal/modules/groupmessages"
	"hotspot/backend-go/internal/modules/moments"
	"hotspot/backend-go/internal/modules/privatemessages"
	"hotspot/backend-go/internal/modules/reactions"
	"hotspot/backend-go/internal/platform/types"
)

// messageExistence is the minimal surface the message reaction provider needs
// from the chat services: existence + 目标可见性（spec reaction.md 目标可见性）。
type messageExistence interface {
	LookupMessage(ctx context.Context, messageID string) (found bool, senderID string, err error)
	IsReactionTargetVisible(ctx context.Context, messageID string) (found bool, visible bool, err error)
}

// momentReactionProvider adapts moments.Service into a reactions.TargetProvider
// for the 'moment' target kind. It reuses the existing Exists /
// NotificationContext surface so reactions never reaches into the moments repo
// directly (keeping the dependency one-way: reactions -> moments.Service only).
type momentReactionProvider struct{ moments *moments.Service }

func (p momentReactionProvider) ReactTarget() reactions.ReactTarget {
	return reactions.ReactTargetMoment
}

func (p momentReactionProvider) Resolve(ctx context.Context, momentID string) (reactions.TargetContext, bool, error) {
	if p.moments == nil {
		return reactions.TargetContext{}, true, nil
	}
	// 目标可见性（spec reaction.md）：存在但不可见（private 非拥有者）按不存在处理
	found, visible, err := p.moments.IsReactionTargetVisible(ctx, momentID)
	if err != nil {
		return reactions.TargetContext{}, false, err
	}
	if !found || !visible {
		return reactions.TargetContext{}, false, nil
	}
	mc, ok, err := p.moments.NotificationContext(ctx, momentID)
	if err != nil {
		return reactions.TargetContext{}, false, err
	}
	if !ok {
		return reactions.TargetContext{}, false, nil
	}
	summary := mc.Summary
	if summary.MomentID == "" {
		summary.MomentID = momentID
	}
	return reactions.TargetContext{OwnerUserID: mc.UserID, Summary: summary}, true, nil
}

// commentReactionProvider adapts comments.Service into a reactions.TargetProvider
// for the 'comment' target kind. moments 引用用于校验评论挂载瞬间的可见性
// （spec reaction.md 目标可见性：comment → 所属瞬间）。
type commentReactionProvider struct {
	comments *comments.Service
	moments  *moments.Service
}

func (p commentReactionProvider) ReactTarget() reactions.ReactTarget {
	return reactions.ReactTargetComment
}

func (p commentReactionProvider) Resolve(ctx context.Context, commentID string) (reactions.TargetContext, bool, error) {
	if p.comments == nil {
		return reactions.TargetContext{}, true, nil
	}
	item, found, err := p.comments.Get(ctx, commentID)
	if err != nil {
		return reactions.TargetContext{}, false, err
	}
	if !found {
		return reactions.TargetContext{}, false, nil
	}
	// 软删评论按不存在处理（与 moments/CheckCommentable 的 IsDeleted 口径一致）：
	// 此前只查存在性，软删评论（content=''）仍可被点赞，并给作者发
	// reaction_added 通知（审计 F-11）。
	if item.IsDeleted {
		return reactions.TargetContext{}, false, nil
	}
	// 目标可见性（spec reaction.md）：评论挂载的瞬间不可见（private 非拥有者）时按不存在处理
	if p.moments != nil {
		if _, visible, err := p.moments.IsReactionTargetVisible(ctx, item.MomentID); err != nil {
			return reactions.TargetContext{}, false, err
		} else if !visible {
			return reactions.TargetContext{}, false, nil
		}
	}
	// reaction_added 通知/事件载荷不含 summary 字段（spec），仅保留
	// moment_id 便于关联定位。
	return reactions.TargetContext{OwnerUserID: item.User.UserID, Summary: types.MomentSummary{MomentID: item.MomentID}}, true, nil
}

// messageReactionProvider resolves message existence for the 'message'
// reaction target kind. Owner = 消息发送者（spec api_spec_websocket.md：ReactionAdded/
// ReactionRemoved 推送给被反应资源的作者），由 LookupMessage 解出；这样消息点赞
// 也能产生实时帧与 reaction_added 通知（此前 OwnerUserID 为空导致消息反应无任何推送，
// 契约（api_spec_reaction.md「WS 推送」）实测不满足）。provider 依次探测群聊/私聊
// 后端，命中其一即认为目标存在。
type messageReactionProvider struct {
	groupMessages   messageExistence
	privateMessages messageExistence
}

func (p messageReactionProvider) ReactTarget() reactions.ReactTarget {
	return reactions.ReactTargetMessage
}

func (p messageReactionProvider) Resolve(ctx context.Context, messageID string) (reactions.TargetContext, bool, error) {
	// 目标可见性（spec reaction.md）：私聊仅参与者、群聊仅群成员可见；
	// 存在但不可见（被移除/退群/非参与者）按不存在处理。
	if p.groupMessages != nil {
		found, visible, err := p.groupMessages.IsReactionTargetVisible(ctx, messageID)
		if err != nil {
			return reactions.TargetContext{}, false, err
		}
		if found {
			if !visible {
				return reactions.TargetContext{}, false, nil
			}
			return reactions.TargetContext{OwnerUserID: messageSenderID(ctx, p.groupMessages, messageID)}, true, nil
		}
	}
	if p.privateMessages != nil {
		found, visible, err := p.privateMessages.IsReactionTargetVisible(ctx, messageID)
		if err != nil {
			return reactions.TargetContext{}, false, err
		}
		if found {
			if !visible {
				return reactions.TargetContext{}, false, nil
			}
			return reactions.TargetContext{OwnerUserID: messageSenderID(ctx, p.privateMessages, messageID)}, true, nil
		}
	}
	return reactions.TargetContext{}, false, nil
}

// messageSenderID 返回消息发送者（reaction 通知/实时帧的接收者）；失败时返回空串，
// 由 reactions.Service 退化为「不通知」而不是让整个点赞失败。
func messageSenderID(ctx context.Context, backend messageExistence, messageID string) string {
	if backend == nil {
		return ""
	}
	found, senderID, err := backend.LookupMessage(ctx, messageID)
	if err != nil || !found {
		return ""
	}
	return senderID
}

// ── 反向读路径适配：聊天消息 reactions 聚合下发 ─────────────────────────
// reactions 模块的 AggregateBatch 经此适配给聊天读服务（private_messages/fetch、
// private_chats/open_the_door.recent_messages、group_messages/fetch）。本地
// Reaction 类型与 chat 模块声明一一对应，由适配器转换（避免 chat→reactions
// import 依赖）。

type privateMessageReactionsSource struct{ svc *reactions.Service }

func (s privateMessageReactionsSource) AggregatedMessageReactions(ctx context.Context, messageIDs []string) (map[string][]privatemessages.Reaction, error) {
	agg, err := s.svc.AggregateBatch(ctx, reactions.ReactTargetMessage, messageIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string][]privatemessages.Reaction, len(agg))
	for id, rs := range agg {
		items := make([]privatemessages.Reaction, 0, len(rs))
		for _, r := range rs {
			items = append(items, privatemessages.Reaction{Emoji: r.Emoji, Count: r.Count, ReactedByMe: r.ReactedByMe})
		}
		out[id] = items
	}
	return out, nil
}

type groupMessageReactionsSource struct{ svc *reactions.Service }

func (s groupMessageReactionsSource) AggregatedGroupMessageReactions(ctx context.Context, messageIDs []string) (map[string][]groupmessages.Reaction, error) {
	agg, err := s.svc.AggregateBatch(ctx, reactions.ReactTargetMessage, messageIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string][]groupmessages.Reaction, len(agg))
	for id, rs := range agg {
		items := make([]groupmessages.Reaction, 0, len(rs))
		for _, r := range rs {
			items = append(items, groupmessages.Reaction{Emoji: r.Emoji, Count: r.Count, ReactedByMe: r.ReactedByMe})
		}
		out[id] = items
	}
	return out, nil
}
