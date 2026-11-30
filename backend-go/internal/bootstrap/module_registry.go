package bootstrap

import (
	"context"
	"errors"
	"time"

	"github.com/redis/go-redis/v9"

	"hotspot/backend-go/internal/modules/admin"
	"hotspot/backend-go/internal/modules/auth"
	"hotspot/backend-go/internal/modules/comments"
	"hotspot/backend-go/internal/modules/groupmessages"
	"hotspot/backend-go/internal/modules/groups"
	"hotspot/backend-go/internal/modules/mapmodule"
	"hotspot/backend-go/internal/modules/media"
	"hotspot/backend-go/internal/modules/moments"
	"hotspot/backend-go/internal/modules/notify"
	"hotspot/backend-go/internal/modules/privatechats"
	"hotspot/backend-go/internal/modules/privatemessages"
	"hotspot/backend-go/internal/modules/reactions"
	"hotspot/backend-go/internal/modules/reports"
	"hotspot/backend-go/internal/modules/search"
	"hotspot/backend-go/internal/modules/share"
	"hotspot/backend-go/internal/modules/system"
	"hotspot/backend-go/internal/modules/traffic"
	"hotspot/backend-go/internal/modules/users"
	"hotspot/backend-go/internal/platform/appconfig"
	platformauth "hotspot/backend-go/internal/platform/auth"
	"hotspot/backend-go/internal/platform/config"
	"hotspot/backend-go/internal/platform/hotcache"
	"hotspot/backend-go/internal/platform/httpx"
	"hotspot/backend-go/internal/platform/modulekit"
	"hotspot/backend-go/internal/platform/observability"
	"hotspot/backend-go/internal/platform/outbox"
	"hotspot/backend-go/internal/platform/persistence"
	"hotspot/backend-go/internal/platform/ratelimit"
	"hotspot/backend-go/internal/platform/types"
)

// momentsFollowRelationReader 把 users 模块的双向关系批量查询适配成 moments 的
// FollowRelationReader（跨模块视图类型转换集中在此，避免任一模块依赖另一模块的类型）。
type momentsFollowRelationReader struct {
	users *users.Service
}

func (r momentsFollowRelationReader) AuthorRelations(ctx context.Context, viewerID string, authorIDs []string) (map[string]moments.UserRelationView, error) {
	rels, err := r.users.RelationshipBatch(ctx, viewerID, authorIDs)
	if err != nil {
		return nil, err
	}
	out := make(map[string]moments.UserRelationView, len(rels))
	for id, rel := range rels {
		out[id] = moments.UserRelationView{IsFollowing: rel.IsFollowing, IsFollowedBy: rel.IsFollowedBy}
	}
	return out, nil
}

func BuildModules(cfg config.Config, factory *persistence.Factory) []modulekit.Module {
	// 传 nil 缓存（*hotcache.Cache 的 nil 接收者方法均为 no-op miss）：测试辅助构建
	// 不应创建带本地清扫协程的缓存实例，否则每次 BuildModules 都泄漏一个后台 goroutine。
	modules, _ := BuildModulesWithRedisPinger(context.Background(), cfg, factory, nil, nil, platformauth.NewServiceWithPersistence(cfg, factory))
	return modules
}

// BuildModulesWithRedisPinger is like BuildModules but additionally wires the
// redis client into the shared-state stores: the system module's health check
// probe, the auth module's Redis login-failure tracker (P2-2：多实例共享爆破
// 计数且重启不丢), and (via the caller handing this same client to
// idempotency/ratelimit) cross-instance idempotency and rate limiting. Pass
// nil when redis is not configured (single-instance mode) — those stores then
// keep their in-process implementations. ctx governs the lifetime of
// module-owned background goroutines (e.g. the auth login-tracker sweeper)
// and should be the application root context.
//
// The second return value is the admin repository exposed as the platform-wide
// ban checker (IsBanned); bootstrap hands it to the realtime handler so the WS
// handshake enforces bans exactly like the HTTP RequiredAuth middleware.
func BuildModulesWithRedisPinger(ctx context.Context, cfg config.Config, factory *persistence.Factory, rdb *redis.Client, hotCache *hotcache.Cache, platformAuth *platformauth.Service) ([]modulekit.Module, admin.Repository) {
	sharedAppConfig := appconfig.NewPersistenceSource(cfg, factory)
	ratelimit.SetSource(sharedAppConfig)
	// system 模块先于 notify 构建：公告通知已虚拟化，notify 读取公告列表/已读
	// 状态必须经 system 模块的所有者接口（不再直查 system_announcements）。
	systemModule := system.NewModule(factory, sharedAppConfig)
	systemModule.SetHealthRedisPinger(redisPinger(rdb))
	// 通知服务全应用单一实例：此前 moments/groups/users/admin 各自再建一份
	// notify.Service（共 5 个实例），装配属 bootstrap 职责，现统一注入。
	notificationRepo := notify.NewPostgresRepository(factory)
	notificationRepo.SetAnnouncementNotificationSource(systemModule.AnnouncementNotificationStore())
	notificationService := notify.NewServiceWithRepo(notificationRepo)
	// 通知后台清理（NOTIFY_PRUNE_ENABLED，默认开启）：每 24h 删除已读超 90 天
	// 的通知，防止表无限增长；goroutine 绑定 ctx 随优雅停机退出。
	if cfg.NotifyPruneEnabled {
		notificationService.StartPruneSweeper(ctx)
	}
	usersModule := users.NewModule(factory, sharedAppConfig, notificationService)
	usersModule.Service.SetSettingsCache(hotCache)
	groupsModule := groups.NewModule(factory, usersModule.Service, notificationService)
	mediaModule := media.NewModule(cfg, factory)
	mediaModule.Service.SetAppConfig(sharedAppConfig)
	// 账户注销级联的媒体对象清理改异步 outbox：会话行删除后按批入队，由
	// bootstrap/app.go 的 dispatcher 在请求生命周期外删除（超大媒体账户不再
	// 拖住注销请求）；未注入或入队失败时 Service 回退同步删除
	// （见 media/user_purge.go）。writer 无事务上下文时退化为池直写。
	if eventWriter := outbox.NewWriter(factory); eventWriter != nil {
		mediaModule.Service.SetEventOutbox(eventWriter)
	}
	// 群头像归属校验 + 稳定代理路径转换（groups create/update；对齐 users 的
	// AccountAvatarMediaResolver 注入，groupsModule 创建在先，此处回填注入）。
	groupsModule.Service.SetGroupAvatarMediaResolver(mediaModule.Service)
	// 数据保留期清理（RETENTION_SWEEP_ENABLED，默认开启）：未完成上传会话
	// 超期后删对象+删行（孤儿文件此前永不清理）。
	if cfg.RetentionSweepEnabled {
		mediaModule.Service.StartRetentionSweeper(ctx)
	}
	imageResolver := NewMomentImageResolver(mediaModule.Service)
	momentsModule := moments.NewModule(factory, usersModule.Service, sharedAppConfig, imageResolver, notificationService)
	// 评论是一等模块（架构审计 P1-6）：由 bootstrap 显式装配与挂载，不再由
	// moments 模块内部构造；MomentProvider 依赖 moments.Service。
	commentsModule := comments.NewModule(factory, momentsModule.Service, notificationService, usersModule.Service, sharedAppConfig)
	// 附近新瞬间通知接线（spec api_spec_websocket.md NearbyNewMoment）：
	// 目标查询（users 侧 nearby_moment_notify 开启者）+ 通知发布（notify 侧
	// 落库 + WS 推送）。users.NearbyNotifyTarget → moments.NearbyNotifyTarget
	// 在接线处转换，避免模块间类型耦合。
	momentsModule.Service.SetNearbyNotifyTargetsReader(func(ctx context.Context, centerLat, centerLng float64, radiusMeters int, excludeUserID string, limit int) ([]moments.NearbyNotifyTarget, error) {
		targets, err := usersModule.Service.NearbyMomentNotifyTargets(ctx, centerLat, centerLng, radiusMeters, excludeUserID, limit)
		if err != nil {
			return nil, err
		}
		out := make([]moments.NearbyNotifyTarget, 0, len(targets))
		for _, t := range targets {
			out = append(out, moments.NearbyNotifyTarget{UserID: t.UserID, Latitude: t.Latitude, Longitude: t.Longitude})
		}
		return out, nil
	})
	momentsModule.Service.SetNearbyNotifyPublisher(notificationService)
	shareModule := share.NewModule(factory)
	// share 创建成功后维护 moments.interaction_count（模块自身不再私建 moments 服务实例）。
	shareModule.Service.SetInteractionCounter(momentsModule.Service)
	// moment 分享封面用瞬间第一张图片（产品决策）：media.Service 把仓储带出的
	// 封面 storage key 签成读 URL；无图的纯文字瞬间仍回退作者头像（见
	// share.Service.applyMomentCover）。
	shareModule.Service.SetCoverResolver(mediaModule.Service)

	gmModule := groupmessages.NewModule(factory, usersModule.Service, notificationService, shareModule.Service)
	groupsModule.Service.SetMemberCache(hotCache)
	gmModule.Service.SetMemberCache(hotCache)
	// 消息撤回时间窗接线（spec chat.md：AppConfig.limits.message_recall_window_seconds）
	gmModule.Service.SetAppConfig(sharedAppConfig)
	// 私聊消息是一等模块（架构审计 P1-6）：由 bootstrap 显式装配与挂载；
	// privatechats 只消费其 ReadService 接口。
	pmModule := privatemessages.NewModule(factory, sharedAppConfig, shareModule.Service, usersModule.Service)
	// 聊天媒体读 URL 签名接线：历史/WS 负载里的 storage key 由 media 模块签成短时
	// 读 URL（spec api_spec_media.md「媒体读取」：客户端不拼接存储地址）。
	gmModule.Service.SetMediaURLSigner(mediaModule.Service)
	pmModule.SetMediaURLSigner(mediaModule.Service)
	pcModule := privatechats.NewModule(factory, sharedAppConfig, usersModule.Service, pmModule.MessageService())
	pmModule.SetChatEnsurer(pcModule.Service())

	// 冷启动未读摘要：通知 + 私聊/群聊未读聚合（跨模块只经各自 Service 的
	// CountUnreadForUser 接口消费，不直查对方表）。
	systemModule.Service().SetBootstrapResolver(systemBootstrapResolver{
		users:        usersModule.Service,
		notify:       notificationService,
		privateChats: pcModule.Service(),
		groupChats:   groupsModule.Service,
	})

	reactionProviders := []reactions.TargetProvider{
		momentReactionProvider{moments: momentsModule.Service},
		commentReactionProvider{comments: commentsModule.Service, moments: momentsModule.Service},
		messageReactionProvider{groupMessages: gmModule.Service, privateMessages: pmModule.MessageService()},
	}
	reactionsModule := reactions.NewModule(factory, reactionProviders, notificationService, usersModule.Service)
	// 消息 reactions 聚合下发（spec api_spec_chat.md：消息项 reactions 恒在
	// 数组，空数组 = 无）。reactionProviders 承担「对谁可反应」的正向鉴权，
	// 这里是反向读路径：聊天消息拉取批量取聚合（reacted_by_me 按查看者）。
	gmModule.Service.SetReactionsSource(groupMessageReactionsSource{svc: reactionsModule.Service})
	pmModule.SetMessageReactionsSource(privateMessageReactionsSource{svc: reactionsModule.Service})
	// reaction emoji 白名单校验依赖 AppConfig.limits.reaction_emojis
	reactionsModule.Service.SetAppConfig(sharedAppConfig)
	// 内部互动热度维护（nearby/popular 排序的读侧加速）:
	// reactions set/unreact 成功后增量增减 moments.interaction_count（契约计数已
	// 改读时聚合，本列不对外）。
	reactionsModule.Service.SetInteractionCounter(momentsModule.Service)
	// Wire the reactions aggregator into moments/comments so MomentItem.reactions[]
	// and CommentItem.reactions[] get filled at read time. Done after both
	// modules exist to break the import cycle.
	momentsModule.Service.SetReactionAggregator(momentReactionAggregator{reactions: reactionsModule.Service})
	// 首页/附近卡片上的「已关注」标注：查看者 → 作者的双向关系（spec MomentItem.author_relation）。
	// 关系数据归 users 模块所有，经适配器转成 moments 侧的视图类型（同样为避免 import 循环）。
	momentsModule.Service.SetFollowRelationReader(momentsFollowRelationReader{users: usersModule.Service})
	commentsModule.Service.SetReactionAggregator(commentReactionAggregator{reactions: reactionsModule.Service})
	// 评论拉黑拦截（spec api_spec_authz.md comments/create：黑名单 → 10200 + blocked_by_user）。
	// fn 签名无 ctx，此处用独立超时上下文单查双向拉黑表；查询出错向上返回错误
	// （fail-closed，由 comments service 映射统一 10600）。双向任一成立即阻断。
	commentsModule.Service.SetBlockChecker(func(callerID, authorID string) (callerBlocked, authorBlocked bool, err error) {
		checkCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		// 双向任一成立即阻断（对齐 reaction/私聊/presence 口径；此前仅以后者
		// 定向判定，被拉黑方仍可评论并触发通知）。
		return usersModule.Service.BlockStateBetween(checkCtx, callerID, authorID)
	})
	// 动态收藏/reaction 拉黑拦截（对齐评论与私聊口径：双向拉黑即不可交互，
	// 防止 reaction 击穿拉黑关系触发对方通知）。fail-closed 同上。
	momentsModule.Service.SetBlockChecker(func(callerID, authorID string) (bool, error) {
		checkCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		callerBlocked, authorBlocked, err := usersModule.Service.BlockStateBetween(checkCtx, callerID, authorID)
		return callerBlocked || authorBlocked, err
	})
	// reference_point 回退链第 2 级：已登录用户最近位置（users 模块实现，
	// 经 Service 接口注入 moments fetch_nearby/fetch_following 与各 search 端点）。
	momentsModule.Service.SetLocationProvider(usersModule.Service)
	groupsModule.Service.SetLocationProvider(usersModule.Service)
	// users 个人主页聚合的跨模块读（fetch_groups/fetch_moments/list_reacted/
	// 共同群组数）：注入 groups/moments Service，替代 users repo 直查对方表。
	usersModule.Service.SetContentProviders(groupsModule.Service, momentsModule.Service)
	groupsModule.Service.SetAppConfig(sharedAppConfig)
	// groups.Update 的 读-改-再读 序列包事务（对齐 moments.Update 纪律）。
	groupsModule.Service.SetTxRunner(persistence.NewTxRunner(factory))
	searchModule := search.NewModule(factory, sharedAppConfig)
	searchModule.Service.SetLocationProvider(usersModule.Service)
	// Construct auth + admin before the module slice so the admin repo's
	// IsBanned can be wired into the platform auth Service (BanChecker),
	// enforcing httpx.CodeAccountBanned for banned accounts on RequiredAuth endpoints.
	authModule := auth.NewModule(ctx, cfg, factory, sharedAppConfig, platformAuth)
	authModule.SetProfileWriter(usersModule.Service)
	// 数据保留期清理：已撤销会话（含 IP PII）与过期验证码行到期物理删除。
	if cfg.RetentionSweepEnabled {
		authModule.StartRetentionSweeper(ctx)
	}
	if rdb != nil {
		// 登录失败锁定切 Redis（P2-2）：多实例共享计数，重启不丢锁定状态。
		authModule.SetLoginTracker(auth.NewRedisLoginTracker(rdb))
	}
	// upgrade 凭证写入接线（spec api_spec_user.md → upgrade 契约级语义）：
	// users.Upgrade 在同一事务内写 auth_accounts 凭证与 user_type。
	usersModule.Service.SetCredentialWriter(upgradeCredentialWriter{svc: authModule.Service()}, persistence.NewTxRunner(factory))
	// update_account 的 avatar_file_id 归属校验接线（spec 10300）。
	usersModule.Service.SetAvatarMediaResolver(mediaModule.Service)
	adminModule := admin.NewModule(factory, sharedAppConfig, notificationService, systemModule.Service(), momentsModule.Service)
	// 举报裁决跨模块编排（删内容/封禁/举报终态）包事务；审计/通知 aftercommit。
	adminModule.Service.SetTxRunner(persistence.NewTxRunner(factory))
	// 系统公告 WS 广播走通用 outbox（创建公告与事件入队同事务，dispatcher 在
	// 主 bootstrap 启动后补投）；writer 无事务上下文时退化为池直写。
	adminModule.Service.SetEventOutbox(outbox.NewWriter(factory))
	// 举报裁决的内容删除/消息撤回走归属模块服务（admin 不再直接写
	// moments/comments/group_messages/private_messages 表）。
	adminModule.Service.SetMomentModerator(momentsModule.Service)
	adminModule.Service.SetCommentModerator(commentsModule.Service)
	adminModule.Service.SetMessageModerators(gmModule.Service, pmModule.Service())
	adminModule.Service.SetGroupModerator(groupsModule.Service)
	// 封禁状态与会话撤销走归属模块（users 表 / auth_sessions 表），admin 只做编排。
	adminModule.Service.SetAccountStateWriter(usersModule.Service)
	adminModule.Service.SetSessionAdmin(authModule.PlatformAuth())
	// 审计日志/终态举报保留期清理（RETENTION_SWEEP_ENABLED；各条目天数 <=0 关闭
	// 该类清理）。后台幂等删除，不阻塞启动/请求。
	if cfg.RetentionSweepEnabled {
		adminModule.Service.StartRetentionSweeper(ctx, cfg.AdminAuditRetentionDays, cfg.ReportRetentionDays)
	}
	// 举报快照源接线（spec api_spec_types.md ReportSnapshot：服务端生成）：
	// 群聊 + 私聊两个消息源在各自模块构造完成后注入 reports；mediaFiles 经
	// factory 解析媒体元数据，使 snapshot_media 为完整 MessageMedia。
	reportsModule := reports.NewModule(factory)
	adminModule.Service.SetReportAdminStore(reportsModule.Service)
	reportsModule.Service.SetMessageSnapshotSource(reports.NewMessageSnapshotSource(gmModule.Service, pmModule.MessageService(), reportsMediaSource{svc: mediaModule.Service}))
	if platformAuth != nil {
		platformAuth.SetBanChecker(adminModule.Repo)
		// 封禁缓存失效接线：admin 封禁/解封状态变更后即时失效平台 auth 的
		// 进程内缓存（banCacheTTL 窗口内的撤销延迟归零）。
		adminModule.Service.SetBanCacheInvalidator(platformAuth.InvalidateBanCache)
	}
	// 首管理员引导（ADMIN_BOOTSTRAP_USER_ID，见 config.AdminBootstrapUserID）：
	// admin_users 表为空时把指定已注册用户提权为超管，解决「授权端点要求已是
	// 管理员」的鸡生蛋死锁。仅此一次成立——已有任意（未撤销）管理员即为 no-op。
	// 查询/写入失败只记日志不阻断启动（新环境首次启动迁移刚跑完，表必为空态可用）。
	if cfg.AdminBootstrapUserID != "" {
		adminPage, err := adminModule.Repo.ListAdmins(ctx, types.PaginationParams{Limit: 1})
		switch {
		case err != nil:
			observability.L().Warn("admin bootstrap: 无法读取管理员列表，跳过首管理员引导", "error", err)
		case len(adminPage.Items) > 0:
			observability.L().Info("admin bootstrap: 已存在平台管理员，跳过引导")
		default:
			if grantErr := adminModule.Repo.GrantAdmin(ctx, admin.AdminGrantUpsert{UserID: cfg.AdminBootstrapUserID, GrantAllPermissions: true}); grantErr != nil {
				observability.L().Error("admin bootstrap: 首管理员提权失败（确认该用户已完成注册）",
					"user_id", cfg.AdminBootstrapUserID, "error", grantErr)
			} else {
				observability.L().Info("admin bootstrap: 已授予首个平台超管", "user_id", cfg.AdminBootstrapUserID)
			}
		}
	}
	// Owner-dismiss audit entries are written through the admin module (spec
	// api_spec_group.md: dismiss reason is audit-only).
	groupsModule.Service.SetGroupDismissAuditWriter(adminModule)
	// 守卫子树依赖接线（spec api_spec_authz.md）：
	// - 被屏蔽标签检查（groups/create tags → 10400，admin 实现）
	// - 管理员撤回任意成员消息（groups/admin/messages/recall，groupmessages 实现）
	groups.SetBlockedTagChecker(adminModule.BlockedTagChecker())
	groups.RecallMessageAsAdmin = func(ctx context.Context, groupID, messageID, operatorID string) error {
		err := gmModule.Service.RecallMessageAsAdmin(ctx, operatorID, groupID, messageID)
		// groupmessages 侧缺失消息返回 sentinel（其自助撤回入口同款映射 10300）：
		// 跨模块错误翻译归装配层，对齐 spec admin recall 10300。
		if errors.Is(err, groupmessages.ErrMessageNotFound) {
			return &httpx.APIError{Code: httpx.CodeNotFound, Message: "消息不存在"}
		}
		return err
	}
	// 账户注销级联编排（组合根）：用户数据按归属模块清理，users 只负责自身行
	// 与匿名化（架构审计 P0-4：数据所有权）。
	usersModule.Service.SetAccountPurger(accountPurgeCoordinator{targets: []accountPurgeTarget{
		authModule.Service(),
		groupsModule.Service,
		mediaModule.Service,
		momentsModule.Service,
		notificationService,
		pcModule.Service(),
		pmModule.Service(),
	}})

	return []modulekit.Module{
		adminModule,
		authModule,
		gmModule,
		groupsModule,
		mapmodule.NewModule(factory),
		mediaModule,
		momentsModule,
		commentsModule,
		notify.NewModuleWithService(notificationService),
		pcModule,
		pmModule,
		reactionsModule,
		reportsModule,
		searchModule,
		shareModule,
		systemModule,
		traffic.NewModule(factory),
		usersModule,
	}, adminModule.Repo
}
