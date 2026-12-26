/**
 * 个人中心页面
 * 三级用户体系：
 * - 匿名（无 token）：游客浏览模式，引导登录/注册
 * - 临时用户（temp）：已认证，显示升级入口
 * - 注册用户（normal）：完整功能
 */

import { GlobalStateManager, KEY_CURRENT_USER, KEY_IS_LOGGED_IN, KEY_USER_TYPE, KEY_CURRENT_LOCATION } from '../../../core/state/GlobalStateManager';
import { isValidUsernameLoginId, isValidNickname as isValidNicknameShared, isValidPassword as isValidPasswordShared } from '../../../core/utils/AccountValidation';
import { interactionEventHub, InteractionStateStore, UserRelationState, AuthUserChangedState } from '../../../core/state/InteractionStateStore';
import { interactionActions } from '../../../core/state/InteractionActions';
import { LocationInfo } from '../../../core/location/LocationUtil';
import { ApiClient } from '../../../core/api/ApiClient';
import { HttpUtil } from '../../../core/network/HttpUtil';
import { WebSocketService } from '../../../core/network/WebSocketService';
import { AppRouter, ChatRouteParam, LoginRouteParam } from '../../../core/router/AppRouter';
import { PageNames } from '../../../constants/AppConstants';
import { MediaServiceManager } from '../../../core/media/MediaServiceManager';
import { ViewedMomentThumb } from '../components/ViewedMomentThumb';
import { SystemAvatar } from '../../../components/SystemAvatar';
import { Pressable } from '../../../components/Pressable';
import { useMasterDetail, useSidebarChrome } from '../../../core/responsive/Breakpoint';
import type { BreakpointType } from '../../../core/responsive/Breakpoint';
import { PageShellContainer } from '../../../components/PageShellContainer';
import { SystemToast } from '../../../components/SystemToast';
import { SystemInput } from '../../../components/SystemInput';
import { SystemTextArea } from '../../../components/SystemTextArea';
import { SystemLoadingView } from '../../../components/SystemLoadingView';
import { LoginPromptView } from '../../../components/LoginPromptView';
import { AccountInfo, UpdateLocationRequest, UpgradeAccountRequest, UserItem, OpenUserDoorRequest, MomentItem, UserSharePayload, GroupItem, FetchUserGroupsRequest, FetchUserReactedMomentsRequest } from '../../../core/types/api';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { common } from '@kit.AbilityKit';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { BackToTopButton } from '../../../components/BackToTopButton';
import { MotionUtil } from '../../../core/accessibility/MotionUtil';
import { EmptyState } from '../../../components/EmptyState';
import { SystemPageHeader } from '../../../components/SystemPageHeader';
import { SurfaceIconButton } from '../../../components/SurfaceIconButton';
import { SystemButton } from '../../../components/SystemButton';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { MediaUrlUtil } from '../../../core/utils/MediaUrlUtil';
import { ShareActionHelper } from '../../../core/utils/ShareActionHelper';
import { NfcShareService } from '../../../core/services/NfcShareService';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { KeyboardDismissManager } from '../../../core/utils/KeyboardDismissManager';
import { SafeAreaUtils } from '../../../core/utils/SafeAreaUtils';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { AppThemeVisuals } from '../../../core/theme/AppThemeVisuals';
import { ListGroup } from '../../../components/ListGroup';
import { ProfileMenuItem } from '../components/ProfileContentAtoms';
import { ProfileDataSection } from '../components/ProfileDataSection';
import { ProfileIdentityCard } from '../components/ProfileIdentityCard';
import { ProfileGuestView } from '../components/ProfileGuestView';
import { ProfileCompletenessCard, ProfileCompletenessItem } from '../components/ProfileCompletenessCard';
import { ProfileAvatarBlock, ProfileStatsRow } from '../components/ProfileHeaderAtoms';
import { ProfileRemarkSheet } from '../components/ProfileRemarkSheet';
import { ExternalProfileView } from '../components/ExternalProfileView';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { getErrorMessage } from '../../../core/network/ApiErrorUtil';

const DOMAIN_NUMBER: number = 0xFF03;
const TAG: string = 'ProfilePage';
const PASSWORD_POLICY_HINT: string = '密码需为8-128位且同时包含字母和数字';

interface ProfilePageParams {
  userId?: string;
  user_id?: string;
}

@Preview
@Component
export struct ProfilePage {
  pathStack: NavPathStack = new NavPathStack();
  @StorageLink(KEY_CURRENT_USER) currentUser: AccountInfo | null = null;
  @StorageLink(KEY_IS_LOGGED_IN) isLoggedIn: boolean = false;
  @StorageLink(KEY_USER_TYPE) userType: string = '';
  @StorageLink(KEY_CURRENT_LOCATION) currentLocation: LocationInfo | null = null;
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  @StorageProp('currentWidthVp') currentWidthVp: number = 0;

  private stateManager = GlobalStateManager.getInstance();
  @State isEditing: boolean = false;
  @State editNickname: string = '';
  @State editBio: string = '';
  @State editAvatarPreviewUrl: string = '';
  @State editAvatarLocalUri: string = '';
  @State editAvatarFileId: string = '';
  @State isAvatarUploading: boolean = false;
  @State isLoading: boolean = false;
  @State myMomentsCount: number = 0;
  @State myGroupsCount: number = 0;
  @State myFriendsCount: number = 0;
  @State myFollowersCount: number = 0;
  @State myFollowingCount: number = 0;
  // 快速体验弹窗
  // 升级表单
  @State showUpgradeForm: boolean = false;
  @State upgradeLoginId: string = '';
  @State upgradePassword: string = '';
  @State upgradePasswordConfirm: string = '';
  @State isUpgrading: boolean = false;
  @State hasAdminPrivileges: boolean = false;
  @State viewedUserId: string = '';
  @State viewedUserProfile: UserItem | null = null;
  // 仅持被查看用户的关系态（单实体定向订阅，同 UserCard 范式）
  @State viewedUserRelation: UserRelationState | undefined = undefined;
  @State viewedFollowPending: boolean = false;
  @State viewedUserMoments: MomentItem[] = [];
  // H-11：他人主页「群组 / 反应过的瞬间」（受对方 groups_visible / reacted_moments_visible 控制，
  // 10200 privacy_setting = 对方未公开，UI 显示说明而不是空列表）
  @State private viewedUserGroups: GroupItem[] = [];
  @State private viewedUserReactedMoments: MomentItem[] = [];
  @State private viewedUserGroupsHidden: boolean = false;
  @State private viewedUserReactedHidden: boolean = false;
  @State private viewedUserCollectionsLoading: boolean = false;
  @State viewedUserLoading: boolean = false;
  @State viewedUserError: string = '';
  // 设置备注（对齐前端 users/[userId] 备注名称；仅已关注可保存）
  @State showRemarkSheet: boolean = false;
  @State remarkDraft: string = '';
  @State isSavingRemark: boolean = false;
  private isDestroyed: boolean = false;

  private webSocketService = WebSocketService.getInstance();

  private isValidLoginId(loginId: string): boolean {
    // spec user.md → upgrade：仅支持用户名型 login_id（手机号/邮箱需验证码服务，接入前拒绝）
    return isValidUsernameLoginId(loginId);
  }

  private isValidNickname(nickname: string): boolean {
    return isValidNicknameShared(nickname);
  }

  private isValidPassword(value: string): boolean {
    return isValidPasswordShared(value);
  }

  private isExternalProfileMode(): boolean {
    return this.viewedUserId.length > 0;
  }

  private resolveHeaderTitle(): string {
    if (this.isExternalProfileMode()) {
      const nickname = this.viewedUserProfile?.user?.nickname ?? '';
      return nickname.length > 0 ? nickname : '用户资料';
    }
    // 编辑态是就地切换的子视图，页头需随之切换语义，
    // 否则标题仍是「个人中心」+ 设置入口，与下方编辑表单相互矛盾
    if (this.isEditing) {
      return '编辑资料';
    }
    // 对齐前端 /me 顶栏：固定「个人中心」小标题（不随昵称变化）
    return '个人中心';
  }

  private async loadViewedUserProfile(): Promise<void> {
    if (!this.viewedUserId) {
      return;
    }
    this.viewedUserLoading = true;
    this.viewedUserError = '';
    this.viewedUserProfile = null;
    this.viewedUserMoments = [];
    this.viewedUserGroups = [];
    this.viewedUserReactedMoments = [];
    this.viewedUserGroupsHidden = false;
    this.viewedUserReactedHidden = false;
    try {
      const response = await LoadingUtil.withMinimumTime(() =>
        ApiClient.getUserProfile({ user_id: this.viewedUserId, include_recent_moments: true } as OpenUserDoorRequest),
      DesignConstants.ANIMATION.DURATION_CONTENT_SWITCH);
      if (this.isDestroyed) return;
      if (response.code === 0 && response.data?.user?.user?.user_id) {
        this.viewedUserProfile = response.data.user;
        // web 他人主页「最近瞬间」只展示带图瞬间；文字瞬间不计入画廊
        this.viewedUserMoments = (response.data.recent_moments?.items ?? [])
          .filter((moment: MomentItem) => (moment.images?.length ?? 0) > 0);
        // 集合内容与资料并行加载，不阻塞首屏
        void this.loadViewedUserCollections();
        InteractionStateStore.getInstance().patchUserFromItem(this.viewedUserProfile);
        // 播种：patch 已写入 store，读取快照恢复本页关系态
        const existing = interactionEventHub.getUserState(this.viewedUserProfile.user?.user_id ?? '');
        if (existing) {
          this.viewedUserRelation = existing;
        }
      } else {
        this.viewedUserError = getErrorMessage(response, '无法获取该用户资料');
      }
    } catch {
      this.viewedUserError = '加载用户资料失败';
    } finally {
      this.viewedUserLoading = false;
    }
  }

  /** H-11：他人主页的群组 / 反应过的瞬间（各 6 条；10200 表示对方未公开）。 */
  private async loadViewedUserCollections(): Promise<void> {
    const uid = this.viewedUserId;
    if (!uid) {
      return;
    }
    this.viewedUserCollectionsLoading = true;
    try {
      const results = await Promise.all([
        ApiClient.getUserGroups({ user_id: uid, pagination: { limit: 6 } } as FetchUserGroupsRequest),
        ApiClient.getUserReactedMoments({ user_id: uid, pagination: { limit: 6 } } as FetchUserReactedMomentsRequest)
      ]);
      const groupsRes = results[0];
      const reactedRes = results[1];
      if (this.isDestroyed || this.viewedUserId !== uid) {
        return;
      }
      if (groupsRes.code === 0) {
        this.viewedUserGroups = groupsRes.data?.items ?? [];
      }
      this.viewedUserGroupsHidden = groupsRes.code === 10200;
      if (reactedRes.code === 0) {
        this.viewedUserReactedMoments = reactedRes.data?.items ?? [];
      }
      this.viewedUserReactedHidden = reactedRes.code === 10200;
    } catch {
      // 集合区加载失败静默：不打断资料主流程
    } finally {
      this.viewedUserCollectionsLoading = false;
    }
  }

  private isViewedUserFollowing(): boolean {
    const uid = this.viewedUserProfile?.user?.user_id ?? '';
    return (this.viewedUserRelation?.user_id === uid ? this.viewedUserRelation?.relation?.is_following : undefined) ?? false;
  }

  private async toggleViewedUserFollow(): Promise<void> {
    const uid = this.viewedUserProfile?.user?.user_id ?? '';
    if (!uid || this.viewedFollowPending) {
      return;
    }
    this.viewedFollowPending = true;
    try {
      const isFollowing = this.isViewedUserFollowing();
      const ok = await interactionActions.setFollowUser(uid, !isFollowing, isFollowing ? '已取消关注' : '已关注');
      if (!ok) {
        SystemToast.showError('操作失败', this.getUIContext());
      }
    } finally {
      this.viewedFollowPending = false;
    }
  }

  /** 分享他人主页（对齐 web users/[userId] 右上分享：share_code → 系统分享面板） */
  private async shareViewedUser(): Promise<void> {
    if (this.isDestroyed || !this.viewedUserId) {
      return;
    }
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const nickname = this.viewedUserProfile?.user?.nickname ?? '用户';
      const payload: UserSharePayload = { shared_user_id: this.viewedUserId };
      await ShareActionHelper.shareResource(
        context,
        'user',
        payload,
        `${nickname} 的个人主页`,
        '来 HotSpot 看看 TA 的主页'
      );
    } catch {
      // 用户取消分享
    }
  }

  // ==================== 设置备注（对齐前端 users/[userId] set_remark） ====================

  private openRemarkSheet(): void {
    if (!this.ensureLoggedIn('设置备注')) {
      return;
    }
    // 对齐前端：仅已关注可设置备注（disabled={!followed}）
    if (!this.isViewedUserFollowing()) {
      SystemToast.showWarning('关注对方后可设备注', this.getUIContext());
      return;
    }
    this.remarkDraft = '';
    this.showRemarkSheet = true;
  }

  private async saveRemark(): Promise<void> {
    const uid = this.viewedUserProfile?.user?.user_id ?? '';
    if (!uid || !this.isViewedUserFollowing() || this.isSavingRemark) {
      return;
    }
    this.isSavingRemark = true;
    try {
      const response = await ApiClient.setFriendRemark({ user_id: uid, remark: this.remarkDraft.trim() });
      if (response.code === 0) {
        this.showRemarkSheet = false;
        SystemToast.showSuccess('备注已保存', this.getUIContext());
      } else {
        SystemToast.showError(getErrorMessage(response, '保存失败'), this.getUIContext());
      }
    } catch {
      SystemToast.showError('保存失败，请重试', this.getUIContext());
    } finally {
      this.isSavingRemark = false;
    }
  }

  private ensureLoggedIn(actionName: string): boolean {
    if (this.isLoggedIn) {
      return true;
    }
    const loginParams = new LoginRouteParam();
    loginParams.reason = 'action_required';
    loginParams.action = actionName;
    loginParams.redirectUrl = PageNames.PROFILE;
    if (actionName === '发起私聊') {
      const profile = this.viewedUserProfile;
      const userId = profile?.user?.user_id ?? '';
      if (userId) {
        loginParams.restoreAction = 'open_private_chat';
        loginParams.restoreTargetId = userId;
        loginParams.restoreTitle = profile?.user?.nickname ?? '私聊';
      }
    }
    AppRouter.push(PageNames.LOGIN, loginParams);
    return false;
  }

  private startPrivateChatWithViewedUser(): void {
    const profile = this.viewedUserProfile;
    const userId = profile?.user?.user_id ?? '';
    if (!userId) {
      return;
    }
    if (!this.ensureLoggedIn('发起私聊')) {
      return;
    }
    const params = new ChatRouteParam();
    params.chatId = userId;
    params.chatType = 'private_chat';
    params.targetId = userId;
    params.title = profile?.user?.nickname ?? '私聊';
    AppRouter.push(PageNames.CHAT, params);
  }

  // 登录/登出/切号后刷新管理员行：常驻 Tab 不会重新 mount，
  // aboutToAppear 只在首次挂载跑一次，此处补上身份变更时的刷新。
  // 注意：必须经箭头函数持有 this 后再订阅——hub 以裸函数调用 handler，
  // 直接传 this.handleX 会丢绑定（实测 EventHub handler error），刷新永不执行。
  private authUserChangedListener: (payload: Object) => void = (payload: Object): void => {
    this.handleAuthUserChanged(payload);
  };

  private handleAuthUserChanged(payload: Object): void {
    const state = payload as AuthUserChangedState;
    if (!state) {
      return;
    }
    // 有意不等待：后台刷新 rbac/me，结果经 @State 自动刷 UI；
    // 方法内部全路径捕获异常，无未处理 rejection。
    this.refreshAdminPrivileges();
  }

  // 被查看用户的关系态定向更新（单实体，同 UserCard 范式）
  private handleViewedUserStateUpdate = (payload: Object): void => {
    const state = payload as UserRelationState;
    const uid = this.viewedUserProfile?.user?.user_id ?? '';
    if (state && uid && state.user_id === uid) {
      this.viewedUserRelation = state;
    }
  };

  async aboutToAppear() {
    // 推入的他人主页必须在首帧 build 前判定为 external，否则先走 Tab 分支、不创建
    // NavDestination，onReady 永不触发，页面白屏。此处同步读栈顶参数兜底。
    if (this.viewedUserId.length === 0) {
      const topParam = AppRouter.getTopParam() as ProfilePageParams | undefined;
      const routeUserId = topParam?.userId ?? topParam?.user_id ?? '';
      const selfId = this.currentUser?.user_id ?? '';
      if (routeUserId.length > 0 && routeUserId !== selfId) {
        this.viewedUserId = routeUserId;
      }
    }
    // appear 即存活：常驻 Tab 被全屏页覆盖会触发 aboutToDisappear，
    // 返回时 aboutToAppear 重跑，若不复位，后续刷新（含事件触发）将永久早退。
    this.isDestroyed = false;
    // 全屏编辑/被推入页覆盖后回到个人中心：非编辑态必须恢复底部 Dock
    if (!this.isEditing) {
      AppStorage.setOrCreate('hideMainTabBar', false);
    }
    SystemUiController.syncWithCurrentTheme();
    interactionEventHub.on('user_relation_updated', this.handleViewedUserStateUpdate);
    interactionEventHub.on('auth_user_changed', this.authUserChangedListener);
    if (this.currentUser) {
      this.editNickname = this.currentUser.nickname;
      this.editBio = this.currentUser.bio || '';
      this.editAvatarPreviewUrl = this.currentUser.avatar_url || '';
      try {
        NfcShareService.getInstance().setShareData(
          NfcShareService.buildUserProfileShare(
            this.currentUser.user_id,
            this.currentUser.nickname,
            this.currentUser.bio,
            this.currentUser.avatar_url
          )
        );
      } catch (_) {
        // NFC 不可用或失败时静默忽略
      }
    }
    await this.loadUserStats();
    await this.refreshAdminPrivileges();
  }

  aboutToDisappear(): void {
    // 兜底：被全屏页覆盖/切走时不让底栏保持隐藏
    AppStorage.setOrCreate('hideMainTabBar', false);
    this.isDestroyed = true;
    interactionEventHub.off('user_relation_updated', this.handleViewedUserStateUpdate);
    interactionEventHub.off('auth_user_changed', this.authUserChangedListener);
    KeyboardDismissManager.getInstance().dismiss();
    try {
      NfcShareService.getInstance().clearShareData();
    } catch (_) {
      // 静默忽略
    }
  }

  private getCurrentThemePalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  private getSurfaceBackground(): string {
    return this.getCurrentThemePalette().surfaceBackground;
  }

  private getSurfaceSubtle(): string {
    return this.getCurrentThemePalette().surfaceSubtle;
  }

  private getSurfaceBorder(): string {
    return this.getCurrentThemePalette().borderColor;
  }

  private getAccentBackground(): string {
    return this.getCurrentThemePalette().accentBackground;
  }

  private getAccentText(): string {
    return this.getCurrentThemePalette().accentText;
  }

  private getPrimaryTextColor(): string {
    return this.getCurrentThemePalette().textPrimary;
  }

  private getSecondaryTextColor(): string {
    return this.getCurrentThemePalette().textSecondary;
  }

  private getWarningTextColor(): string {
    return this.getCurrentThemePalette().warning;
  }

  private getProfileVisualStyle() {
    return AppThemeVisuals.getProfileVisualStyle(this.resolvedThemeId);
  }

  private async loadUserStats(): Promise<void> {
    if (!this.isLoggedIn || !this.currentUser) {
      return;
    }
    if (this.currentUser.stats) {
      this.myMomentsCount = this.currentUser.stats.moments_count || 0;
      this.myGroupsCount = this.currentUser.stats.groups_count || 0;
      this.myFriendsCount = this.currentUser.stats.friends_count || 0;
      this.myFollowersCount = this.currentUser.stats.followers_count || 0;
      this.myFollowingCount = this.currentUser.stats.following_count || 0;
    }
  }


  private openMyMoments(): void {
    AppRouter.push(PageNames.MOMENT);
  }

  private openMyGroups(): void {
    AppRouter.push(PageNames.GROUP);
  }

  private openRelationshipHub(): void {
    AppRouter.push(PageNames.RELATIONSHIP_HUB);
  }

  private isAdminUser(): boolean {
    return this.hasAdminPrivileges;
  }

  private async refreshAdminPrivileges(): Promise<void> {
    if (!this.isLoggedIn || !this.currentUser || this.userType === 'temp') {
      this.hasAdminPrivileges = false;
      return;
    }

    try {
      const response = await ApiClient.getMyAdminPermissions();
      if (this.isDestroyed) return;
      if (response.code === 0 && response.data) {
        this.hasAdminPrivileges = true;
        return;
      }
    } catch (_) {
      // 非管理员返回 10200，静默降级为普通用户视图
    }

    this.hasAdminPrivileges = false;
  }

  private openAdminPanel(): void {
    if (!this.isAdminUser()) {
      SystemToast.showWarning('仅管理员可访问', this.getUIContext());
      return;
    }
    // 管理员工具台落点为管理后台概览页（此前误指向调试面板，功能名与落点不符）；
    // 调试面板保留在高级设置的 DEBUG_BUILD 门控入口内。
    AppRouter.push(PageNames.ADMIN_OVERVIEW);
  }

  private startEdit(): void {
    if (this.currentUser) {
      this.editNickname = this.currentUser.nickname;
      this.editBio = this.currentUser.bio || '';
      this.editAvatarPreviewUrl = this.currentUser.avatar_url || '';
      this.editAvatarLocalUri = '';
      this.editAvatarFileId = '';
      this.isEditing = true;
      // 编辑期间隐藏底栏：防止切 tab 丢草稿（见 PhoneLayout 同名状态注释）
      AppStorage.setOrCreate('hideMainTabBar', true);
    }
  }

  private cancelEdit(): void {
    this.editAvatarLocalUri = '';
    this.editAvatarFileId = '';
    this.editAvatarPreviewUrl = this.currentUser?.avatar_url || '';
    this.isEditing = false;
    AppStorage.setOrCreate('hideMainTabBar', false);
  }

  private async selectAvatarForEdit(): Promise<void> {
    if (this.isLoading || this.isAvatarUploading) {
      return;
    }
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const selectedUris = await MediaServiceManager.selectImages(context, 1);
      if (selectedUris.length === 0) {
        return;
      }
      this.editAvatarLocalUri = selectedUris[0];
      this.editAvatarPreviewUrl = selectedUris[0];
      this.editAvatarFileId = '';
      SystemToast.show('头像已选择，保存后生效', this.getUIContext());
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `选择头像失败: ${JSON.stringify(error)}`);
      SystemToast.showError('选择头像失败，请重试', this.getUIContext());
    }
  }

  /**
   * 身份卡/头像相机按钮（非编辑态）：选图后直接上传并更新头像。
   * 此前复用 selectAvatarForEdit，仅写入编辑态暂存字段，
   * 未进入编辑态时用户没有保存入口，头像变更会丢失。
   */
  private async changeAvatarDirectly(): Promise<void> {
    if (this.isLoading || this.isAvatarUploading) {
      return;
    }
    try {
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const selectedUris = await MediaServiceManager.selectImages(context, 1);
      if (selectedUris.length === 0) {
        return;
      }
      this.isAvatarUploading = true;
      const compressedPath = await MediaServiceManager.compressImage(context, selectedUris[0], 80, 1024 * 1024 * 2);
      const uploadUri = await MediaServiceManager.prepareFileForUpload(context, compressedPath);
      const uploadResult = await ApiClient.uploadFile(context, uploadUri, 'avatar');
      if (!uploadResult.file_id) {
        throw new Error('头像上传失败');
      }
      const updateResponse = await ApiClient.updateProfile({ avatar_file_id: uploadResult.file_id });
      if (updateResponse.code !== 0) {
        throw new Error(getErrorMessage(updateResponse, '头像更新失败'));
      }
      const accountResponse = await ApiClient.getAccountInfo();
      if (accountResponse.code === 0 && accountResponse.data) {
        this.stateManager.updateUser(accountResponse.data);
      }
      SystemToast.showSuccess('头像已更新', this.getUIContext());
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `更换头像失败: ${JSON.stringify(error)}`);
      const message = error instanceof Error ? error.message : '更换头像失败，请重试';
      SystemToast.showError(message, this.getUIContext());
    } finally {
      this.isAvatarUploading = false;
    }
  }

  private async ensureEditAvatarUploaded(context: common.UIAbilityContext): Promise<string | undefined> {
    if (!this.editAvatarLocalUri) {
      return undefined;
    }
    if (this.editAvatarFileId) {
      return this.editAvatarFileId;
    }
    this.isAvatarUploading = true;
    try {
      const compressedPath = await MediaServiceManager.compressImage(context, this.editAvatarLocalUri, 80, 1024 * 1024 * 2);
      const uploadUri = await MediaServiceManager.prepareFileForUpload(context, compressedPath);
      const uploadResult = await ApiClient.uploadFile(context, uploadUri, 'avatar');
      if (!uploadResult.file_id) {
        throw new Error('头像上传失败');
      }
      this.editAvatarFileId = uploadResult.file_id;
      return this.editAvatarFileId;
    } finally {
      this.isAvatarUploading = false;
    }
  }

  private async saveEdit(): Promise<void> {
    const trimmedNickname = this.editNickname.trim();
    const trimmedBio = this.editBio.trim();
    if (!trimmedNickname) {
      SystemToast.showWarning('昵称不能为空', this.getUIContext());
      return;
    }
    if (!this.isValidNickname(trimmedNickname)) {
      SystemToast.showWarning('昵称长度需在1-30字符之间', this.getUIContext());
      return;
    }
    if (trimmedBio.length > 500) {
      SystemToast.showWarning('个人简介不能超过500字符', this.getUIContext());
      return;
    }

    this.isLoading = true;
    try {
      await LoadingUtil.withMinimumTime(async () => {
        if (this.currentUser) {
          const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
          const avatarFileId = await this.ensureEditAvatarUploaded(context);
          const updateProfileResponse = await ApiClient.updateProfile({
            nickname: trimmedNickname,
            bio: trimmedBio,
            avatar_file_id: avatarFileId
          });
          if (updateProfileResponse.code !== 0) {
            throw new Error(getErrorMessage(updateProfileResponse, '资料更新失败'));
          }

          const response = await ApiClient.getAccountInfo();
          if (response.code === 0 && response.data) {
            this.stateManager.updateUser(response.data);
          }
        }

        this.editAvatarLocalUri = '';
        this.editAvatarFileId = '';
        this.isEditing = false;
        AppStorage.setOrCreate('hideMainTabBar', false);
        SystemToast.showSuccess('资料更新成功', this.getUIContext());
      }, LoadingUtil.DEFAULT_ACTION_MS);
    } catch (error) {
      const message = error instanceof Error ? error.message : '更新失败';
      SystemToast.showError(message, this.getUIContext());
    } finally {
      this.isLoading = false;
    }
  }

  private async updateLocation(): Promise<void> {
    if (!this.currentLocation) {
      SystemToast.show('当前位置不可用', this.getUIContext());
      return;
    }

    try {
      const request: UpdateLocationRequest = {
        location: {
          point: {
            latitude: this.currentLocation.latitude,
            longitude: this.currentLocation.longitude
          },
          location_name: this.currentLocation.locationName || '未知位置'
        }
      };
      await ApiClient.updateLocation(request);
      SystemToast.showSuccess('位置更新成功', this.getUIContext());
    } catch (error) {
      SystemToast.showError('位置更新失败', this.getUIContext());
    }
  }

  private async logout(): Promise<void> {
    try {
      // 1. 先尝试通知服务端（失败不阻塞本地清理）
      try {
        await ApiClient.logout();
      } catch (e) {
        hilog.warn(DOMAIN_NUMBER, TAG, `服务端登出失败: ${JSON.stringify(e)}`);
      }

      // 2. 断开 WebSocket
      this.webSocketService.disconnect();

      // 3. 清理本地认证数据：只清 token/会话账号，不动 device_id、服务器地址、
      //    主题等用户配置（spec：device_id 登出不清除；PreferencesUtil.clear()
      //    全量清空会连带抹掉它们，导致幂等 client_id 漂移、自定义服务器丢失）
      await HttpUtil.clearAuthData();

      // 4. 重置 AppStorage（PersistentStorage 会自动同步到磁盘）
      this.stateManager.clear();
      // 同步清零管理员行：clear() 经 auth_user_changed 事件触发的刷新是异步的，
      // 先行清零避免登出瞬间残留上一账号的管理员入口。
      this.hasAdminPrivileges = false;

      // 5. 跳转到首页
      AppRouter.clear();
      SystemToast.show('已退出登录', this.getUIContext());
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `退出登录异常: ${JSON.stringify(error)}`);
      // 即使出现异常，也强制清理状态，避免用户卡在"已登录但无法操作"的死胡同
      try {
        this.stateManager.clear();
        await HttpUtil.clearAuthData();
      } catch (_) {
        // ignore
      }
      SystemToast.show('退出登录遇到问题，请重启应用', this.getUIContext());
    }
  }

  private async upgradeAccount(): Promise<void> {
    const trimmedLoginId = this.upgradeLoginId.trim();
    if (!trimmedLoginId) {
      SystemToast.showWarning('请输入用户名（手机号/邮箱升级需验证码，暂未开放）', this.getUIContext());
      return;
    }
    if (!this.isValidLoginId(trimmedLoginId)) {
      SystemToast.showWarning('登录账号长度需在3-64字符之间', this.getUIContext());
      return;
    }
    if (!this.isValidPassword(this.upgradePassword)) {
      SystemToast.showWarning(PASSWORD_POLICY_HINT, this.getUIContext());
      return;
    }
    if (this.upgradePassword !== this.upgradePasswordConfirm) {
      SystemToast.showWarning('两次输入的密码不一致', this.getUIContext());
      return;
    }

    this.isUpgrading = true;
    try {
      const request: UpgradeAccountRequest = {
        login_id: trimmedLoginId,
        password: this.upgradePassword
      };
      const response = await ApiClient.upgradeAccount(request);
      if (response.code === 0) {
        // 升级成功，刷新用户信息
        const profileResp = await ApiClient.getAccountInfo();
        if (profileResp.code === 0 && profileResp.data) {
          this.stateManager.updateUser(profileResp.data);
        }
        this.showUpgradeForm = false;
        this.upgradeLoginId = '';
        this.upgradePassword = '';
        this.upgradePasswordConfirm = '';
        SystemToast.showSuccess('账号升级成功！', this.getUIContext());
      } else {
        SystemToast.showError(getErrorMessage(response, '升级失败'), this.getUIContext());
      }
    } catch (error) {
      SystemToast.showError(error instanceof Error ? error.message : '升级失败', this.getUIContext());
    } finally {
      this.isUpgrading = false;
    }
  }

  // 端侧补充分组（前端 ProfileMobile 无对应区块）：位置上报 / 临时账号升级 / 管理员工具台。
  // 前端位置由浏览器地理定位自动上报、无临时账号形态、亦无移动端管理台入口，故三项属端侧独有；
  // 2026-10-17 移动端对齐：从「个人数据」卡拆出单列一组（保持个人数据卡 = 前端 5 行契约），
  // 设置入口上移身份卡操作行、退出登录移至设置页（P0-4：全端单入口，本组不再承载导航与登出）。
  @Builder
  private buildAppOnlyActionRows() {
    ListGroup() {
      if (this.userType === 'temp') {
        ProfileMenuItem({ title: '升级为完整账号', icon: AppIcon.EDIT, divider: true, onTap: () => { this.showUpgradeForm = true; }, resolvedThemeId: this.resolvedThemeId })
      }
      ProfileMenuItem({ title: '更新位置', icon: AppIcon.LOCATION, divider: this.isAdminUser(), onTap: () => this.updateLocation(), resolvedThemeId: this.resolvedThemeId })
      if (this.isAdminUser()) {
        ProfileMenuItem({ title: '管理员工具台', icon: AppIcon.SHIELD, onTap: () => this.openAdminPanel(), resolvedThemeId: this.resolvedThemeId })
      }
    }
  }

  // ── 长页面回顶（个人中心：身份卡 + 数据行 + 完整度 + 端侧分组，可滚动超一屏）──
  // 注意：勿用 .overlay(空 builder)（空 overlay 节点会拦截滚动手势）；回顶按钮以 Stack
  // 同级子节点 + HitTestMode.Transparent 渲染，空白区域手势穿透给下层 Scroll。
  @State private showBackToTop: boolean = false;
  private backToTopScroller: Scroller = new Scroller();

  private updateBackToTop(): void {
    const offset: OffsetResult | undefined = this.backToTopScroller.currentOffset();
    const y: number = offset ? offset.yOffset : 0;
    // 个人页内容高度约 1.5 屏：滚动范围有限，阈值取 240vp（约一屏的 1/4）
    const next: boolean = y > 240;
    if (next !== this.showBackToTop) {
      this.showBackToTop = next;
    }
  }

  private scrollToTop(): void {
    this.showBackToTop = false;
    this.backToTopScroller.scrollTo({
      xOffset: 0,
      yOffset: 0,
      animation: { duration: MotionUtil.reduced() ? 0 : 300, curve: Curve.EaseInOut }
    });
  }

  @Builder
  private buildBackToTopOverlay() {
    Row() {
      if (this.showBackToTop) {
        BackToTopButton({
          visible: true,
          onTap: () => { this.scrollToTop(); }
        })
      }
    }
    .width('100%')
    .height('100%')
    .padding({ right: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.XXL })
    .justifyContent(FlexAlign.End)
    .alignItems(VerticalAlign.Bottom)
    .hitTestBehavior(HitTestMode.Transparent)
  }

  build() {
    // 作为底部 Tab 根页时不能包 NavDestination：宿在 Navigation 之外会按系统页面卡片
    // 渲染成带外边距/圆角的浮层，标题与状态栏区域宽度不铺满（与 Web 全幅页头不一致）。
    // 仅「他人主页」这种推入场景才需要 NavDestination 提供路由壳。
    if (this.isExternalProfileMode()) {
      NavDestination() {
        this.buildProfileContent()
      }
      .width('100%')
      .height('100%')
      .backgroundColor(this.getCurrentThemePalette().pageBackground)
      .hideTitleBar(true)
      .onReady((context: NavDestinationContext) => {
        this.pathStack = context.pathStack;
        const params = context.pathInfo?.param as ProfilePageParams | undefined;
        const routeUserId = params?.userId ?? params?.user_id ?? '';
        const selfUserId = this.currentUser?.user_id ?? '';
        if (routeUserId && routeUserId !== selfUserId) {
          this.viewedUserId = routeUserId;
          this.loadViewedUserProfile();
        } else {
          this.viewedUserId = '';
          this.viewedUserProfile = null;
          this.viewedUserLoading = false;
          this.viewedUserError = '';
        }
      })
    } else {
      this.buildProfileContent()
    }
  }

  @Builder
  private buildProfileContent() {
      // 推入的他人主页不是 Tab 页：按「推送页 ambientTabIndex = -1 全挂」的容器契约始终挂氛围层，
      // 否则从非「我的」Tab 进入时会因索引不匹配而丢掉氛围层（整页变成平色）
      PageShellContainer({
        variant: 'default',
        currentBreakpoint: this.currentBreakpoint,
        ambientTabIndex: this.isExternalProfileMode() ? -1 : 4
      }) {
        Stack({ alignContent: Alignment.Top }) {
          Column() {
          if (!this.isLoggedIn && !this.isExternalProfileMode() && !this.isLoading) {
            // 未登录：web ProfileMobile 游客分支（页头 + 身份式游客卡 + 探索推荐）
            Column() {
              this.buildSelfPageHeader()
              this.buildGuestView()
            }
            .width('100%')
            .height('100%')
          } else {
            // 编辑态与常态用 if 分支重建 SystemPageHeader：其 onBack/rightAction
            // 是普通成员（非 @Prop），组件复用时不会被父级刷新，必须整颗重建
            if (this.isEditing) {
              SystemPageHeader({
                title: '编辑资料',
                showBackButton: true,
                onBack: () => { this.cancelEdit(); }
              })
            } else if (this.isExternalProfileMode()) {
              // 外部主页对齐 web users/[userId]：无标准页头，返回/更多为内容顶部浮层圆钮
              // （见 buildExternalFloatingTools；内容顶部由 ExternalProfileView.topInset 让位）。
              Row()
                .width('100%')
                .height(0)
            } else if (this.showUpgradeForm) {
              // 升级态：与编辑态同规格的页头（返回 = 取消升级），
              // 否则此聚焦任务页没有返回钮、且顶部空洞
              SystemPageHeader({
                title: '升级为完整账号',
                showBackButton: true,
                onBack: () => { this.cancelUpgrade(); }
              })
            } else {
              // 页头对齐 web ProfileMobile PageHeader（sticky, titleSize=xl）：
              // 「个人中心」20/600 leading-none，pt-2.5(10) / pb-2(8)，无返回、无 trailing。
              // 横向留白由 PageShellContainer gutter 提供；设置入口只在身份卡操作行
              //（Web 同款契约：同页仅一处设置入口）。
              this.buildSelfPageHeader()
            }

            if (this.isExternalProfileMode()) {
              Column() {
                Stack({ alignContent: Alignment.TopStart }) {
                  this.buildExternalProfileView()
                  this.buildExternalFloatingTools()
                }
                .width('100%')
                .height('100%')
              }
              .width('100%')
              .justifyContent(FlexAlign.Start)
              .alignItems(HorizontalAlign.Start)
              .layoutWeight(1)
              .transition(
                TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
                  .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
              )
            } else if (this.isLoading) {
              SystemLoadingView({ message: '正在更新…' })
                .layoutWeight(1)
                .transition(
                  TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
                    .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
                )
            } else if (this.showUpgradeForm) {
              Column() {
                this.buildUpgradeFormView()
              }
              .layoutWeight(1)
              .transition(
                TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
                  .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
              )
            } else {
              // 对齐前端：游客(temp)与注册用户共用同一套 ProfileMobile 形态，
              // 不再单独渲染「临时用户视图」（前端 /me 无此分叉）
              Column() {
                this.buildRegisteredUserView()
              }
              .layoutWeight(1)
              .transition(
                TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
                  .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
              )
            }
          }
        }
        .width('100%')
        .height('100%')
        .constraintSize({ maxWidth: useMasterDetail(this.currentBreakpoint, this.currentWidthVp) ? 720 : '100%' })

        // 回顶浮动按钮（Stack 子节点，手势穿透，见 builder 注释）
        this.buildBackToTopOverlay()

        // 退出登录已按 P0-4 收敛到设置页（全端单入口），本页不再承载确认弹窗
      }
      .width('100%')
      .height('100%')
      // 不铺 pageBackground：容器里已挂氛围画布（全站唯一装饰层），此处再铺一层实底会把画布整个盖掉，
      // 页面顶部只剩一块与其它页不一致的平色（深色下最明显）
      .bindSheet($$this.showRemarkSheet, this.buildRemarkSheet(), {
        height: SheetSize.FIT_CONTENT,
        showClose: true,
        dragBar: true,
        backgroundColor: this.getCurrentThemePalette().sheetBackground
      })
      }
  }

  /** 胶囊内的无底色图标钮（外框由右侧玻璃胶囊统一承担） */
  @Builder
  private buildExternalPillButton(icon: AppIcon, label: string, onPress: () => void) {
    Row() {
      LucideIcon({
        icon: icon,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
        color: this.getCurrentThemePalette().textPrimary
      })
    }
    .width(DesignConstants.LAYOUT.ICON_BUTTON_SIZE)
    .height(DesignConstants.LAYOUT.ICON_BUTTON_SIZE)
    .justifyContent(FlexAlign.Center)
    .borderRadius(DesignConstants.RADIUS.FULL)
    .responseRegion({
      x: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.ICON_BUTTON_SIZE) / 2,
      y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.ICON_BUTTON_SIZE) / 2,
      width: DesignConstants.LAYOUT.MIN_HIT_TARGET,
      height: DesignConstants.LAYOUT.MIN_HIT_TARGET
    })
    .accessibilityText(label)
    .onClick(onPress)
  }

  @Builder
  private buildExternalGlassButton(icon: AppIcon, label: string, onPress: () => void) {
    Row() {
      LucideIcon({
        icon: icon,
        iconSize: DesignConstants.COMPONENT.ICON_SIZE_XS,
        color: this.getCurrentThemePalette().textPrimary
      })
    }
    .width(DesignConstants.LAYOUT.ICON_BUTTON_SIZE)
    .height(DesignConstants.LAYOUT.ICON_BUTTON_SIZE)
    .justifyContent(FlexAlign.Center)
    .borderRadius(DesignConstants.RADIUS.FULL)
    .backgroundColor(this.getCurrentThemePalette().surfaceIsland)
    .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getCurrentThemePalette().borderColor })
    .shadow(this.getCurrentThemePalette().controlShadow)
    .responseRegion({
      x: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.ICON_BUTTON_SIZE) / 2,
      y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.ICON_BUTTON_SIZE) / 2,
      width: DesignConstants.LAYOUT.MIN_HIT_TARGET,
      height: DesignConstants.LAYOUT.MIN_HIT_TARGET
    })
    .accessibilityText(label)
    .onClick(onPress)
  }

  /** 外部主页浮层工具（对齐 web DetailHeader：返回 + 分享/更多玻璃胶囊） */
  @Builder
  private buildExternalFloatingTools() {
    Row() {
      this.buildExternalGlassButton(AppIcon.BACK, '返回', () => { AppRouter.pop(); })

      Blank()

      Row({ space: DesignConstants.SPACING.XS }) {
        if (this.viewedUserId.length > 0) {
          this.buildExternalPillButton(AppIcon.SHARE, '分享资料', () => { this.shareViewedUser(); })
        }
        Row() {
          // 系统符号 more 在端上渲染成四宫格，与 web 横向省略号不一致；用文本点阵兜底
          Text('…')
            .fontSize(DesignConstants.FONT.SIZE.XL)
            .fontWeight(DesignConstants.FONT.WEIGHT.BOLD)
            .fontColor(this.getCurrentThemePalette().textPrimary)
        }
        .width(DesignConstants.LAYOUT.ICON_BUTTON_SIZE)
        .height(DesignConstants.LAYOUT.ICON_BUTTON_SIZE)
        .justifyContent(FlexAlign.Center)
        .borderRadius(DesignConstants.RADIUS.FULL)
        .responseRegion({
          x: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.ICON_BUTTON_SIZE) / 2,
          y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.ICON_BUTTON_SIZE) / 2,
          width: DesignConstants.LAYOUT.MIN_HIT_TARGET,
          height: DesignConstants.LAYOUT.MIN_HIT_TARGET
        })
        .bindMenu([
          {
            value: '设置备注',
            action: () => { this.openRemarkSheet(); }
          }
        ])
        .accessibilityText('更多操作')
      }
      .padding(DesignConstants.SPACING.HALF)
      .borderRadius(DesignConstants.RADIUS.FULL)
      .backgroundColor(this.getCurrentThemePalette().surfaceIsland)
      .border({ width: DesignConstants.BORDER_WIDTH.HAIRLINE, color: this.getCurrentThemePalette().borderColor })
      .shadow(this.getCurrentThemePalette().controlShadow)
    }
    .width('100%')
    .padding({
      top: SafeAreaUtils.resolveTopPadding(this.safeAreaTop, DesignConstants.SPACING.MD)
    })
    .hitTestBehavior(HitTestMode.Transparent)
  }

  /** 他人资料视图：渲染在 ExternalProfileView 组件（资料/统计/回调经 props 注入） */
  @Builder
  private buildExternalProfileView(): void {
    ExternalProfileView({
      resolvedThemeId: this.resolvedThemeId,
      topInset: SafeAreaUtils.resolveTopPadding(this.safeAreaTop, DesignConstants.SPACING.MD) +
        DesignConstants.LAYOUT.ICON_BUTTON_SIZE + DesignConstants.SPACING.LG,
      loading: this.viewedUserLoading,
      errorMessage: this.viewedUserError,
      hasProfile: this.viewedUserProfile !== null,
      avatarUrl: this.viewedUserProfile?.user?.avatar_url ?? '',
      nickname: this.viewedUserProfile?.user?.nickname ?? '',
      handle: this.viewedUserId,
      locationName: this.viewedUserProfile?.location?.location_name ?? '',
      bio: this.viewedUserProfile?.bio ?? '',
      isOnline: this.viewedUserProfile?.presence_status === 'online',
      presenceKnown: this.viewedUserProfile?.presence_status != null,
      tags: this.viewedUserProfile?.tags ?? [],
      momentsCount: `${this.viewedUserProfile?.stats?.moments_count ?? 0}`,
      followersCount: `${this.viewedUserProfile?.stats?.followers_count ?? 0}`,
      followingCount: `${this.viewedUserProfile?.stats?.following_count ?? 0}`,
      moments: this.viewedUserMoments,
      groups: this.viewedUserGroups,
      reactedMoments: this.viewedUserReactedMoments,
      groupsHidden: this.viewedUserGroupsHidden,
      reactedHidden: this.viewedUserReactedHidden,
      collectionsLoading: this.viewedUserCollectionsLoading,
      isFollowing: this.isViewedUserFollowing(),
      followPending: this.viewedFollowPending,
      safeAreaBottom: this.safeAreaBottom,
      onRetry: () => { this.loadViewedUserProfile(); },
      onPrivateChat: () => { this.startPrivateChatWithViewedUser(); },
      onToggleFollow: () => { this.toggleViewedUserFollow(); },
      onOpenRemark: () => { this.openRemarkSheet(); }
    })
  }

  // ==================== 备注编辑半模态（对齐前端备注名称输入，仅已关注可保存） ====================
  /** 备注半模态：渲染在 ProfileRemarkSheet 组件（草稿/保存态/回调经 props 注入） */
  @Builder
  private buildRemarkSheet() {
    ProfileRemarkSheet({
      resolvedThemeId: this.resolvedThemeId,
      nickname: this.viewedUserProfile?.user?.nickname ?? '',
      draft: this.remarkDraft,
      isSaving: this.isSavingRemark,
      canSave: this.isViewedUserFollowing(),
      onDraftChange: (value: string) => { this.remarkDraft = value; },
      onCancel: () => { this.showRemarkSheet = false; },
      onSave: () => { this.saveRemark(); }
    })
  }

  // ==================== 匿名用户 - 游客界面 ====================
  /**
   * 游客「我的」= web ProfileMobile 未登录分支（21-guest-me）：
   * 身份式游客卡（封面 + 字母头像 + 三统计 + 登录/注册开启 + 随便逛逛）+ 探索推荐 3 行，
   * 不使用通用 spotlight 空态（游客可以继续浏览附近内容，是导流页而非死胡同）。
   */
  /** 个人中心页头（web ProfileMobile PageHeader sticky 2xl）：24/600、无返回、无 trailing */
  @Builder
  private buildSelfPageHeader() {
    Row() {
      Text('个人中心')
        .fontSize(DesignConstants.FONT.SIZE.XL)
        .lineHeight(DesignConstants.FONT.SIZE.XL)
        .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
        .fontColor(this.getCurrentThemePalette().textPrimary)
        .maxLines(1)
        .textOverflow({ overflow: TextOverflow.Ellipsis })
      Blank()
      // C141：桌面形态（≥1024vp）通知入口唯一化 —— 桌面壳层顶栏已有铃铛，页头不再重复挂
      // （对齐 web 桌面顶栏；手机 / 平板保留，对齐 Android PageHeader 右上角通知入口）。
      if (!useSidebarChrome(this.currentBreakpoint, this.currentWidthVp)) {
        // 对齐 Android PageHeader：个人中心右上角通知入口（复用首页铃铛动作）
        SurfaceIconButton({
          icon: AppIcon.NOTIFICATION,
          accessibilityLabel: '通知',
          kind: 'neutral',
          buttonSize: 36,
          // 页头动作字形 24（`docs/harmony-rebuild-decisions.md` 页头契约：36 视觉圆 + 24 图标）；
          // 此前未传 glyphSize，走 0.42 默认推导只有 15vp，与全站页头图标明显不一致。
          glyphSize: DesignConstants.COMPONENT.ICON_SIZE_MD,
          onPress: () => AppStorage.setOrCreate<boolean>('openNotificationCenter', true)
        })
      }
    }
    .width('100%')
    .alignItems(VerticalAlign.Center)
    .padding({
      top: SafeAreaUtils.resolveTopPadding(this.safeAreaTop, DesignConstants.SPACING.MD2),
      bottom: DesignConstants.SPACING.SM
    })
  }

  @Builder
  private buildGuestView() {
    Scroll() {
      Column() {
        ProfileGuestView({
          resolvedThemeId: this.resolvedThemeId,
          onLogin: () => {
            const loginParams = new LoginRouteParam();
            loginParams.reason = 'action_required';
            loginParams.action = '查看个人中心';
            loginParams.redirectUrl = PageNames.PROFILE;
            AppRouter.push(PageNames.LOGIN, loginParams);
          },
          onBrowseMoments: () => { AppRouter.push(PageNames.NEARBY_MOMENTS); },
          onBrowseGroups: () => { AppRouter.push(PageNames.NEARBY_GROUPS); },
          onBrowsePeople: () => { AppRouter.push(PageNames.NEARBY_USERS); }
        })
      }
      .width('100%')
      .padding({
        top: DesignConstants.PAGE_SHELL.PAGE_TOP_GAP,
        bottom: SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom)
      })
      .alignItems(HorizontalAlign.Start)
    }
    .layoutWeight(1)
    .width('100%')
    .scrollBar(BarState.Off)
    .align(Alignment.Top)
  }

  /** 资料完整度条目（与 web ProfileCompleteness 同口径：头像/昵称/简介/位置/群组） */
  private getCompletenessItems(): ProfileCompletenessItem[] {
    return [
      { id: 'avatar', label: '上传一张头像', done: (this.currentUser?.avatar_url ?? '') !== '' },
      { id: 'nickname', label: '设置昵称', done: (this.currentUser?.nickname ?? '').trim() !== '' },
      { id: 'bio', label: '写一句个人简介', done: (this.currentUser?.bio ?? '').trim() !== '' },
      { id: 'location', label: '选择所在位置', done: (this.currentUser?.location?.location_name ?? '') !== '' },
      { id: 'group', label: '加入一个群组', done: this.myGroupsCount > 0 }
    ];
  }

  private handleCompletenessTap(id: string): void {
    if (id === 'group') {
      AppRouter.push(PageNames.NEARBY_GROUPS);
      return;
    }
    // 资料字段补全进入完整编辑页（对齐 web /me/edit：基本资料 + 更多信息 + sticky 保存）
    AppRouter.push(PageNames.PROFILE_EDIT);
  }

  private showCreateSheet(): void {
    // 委托父级 Index 处理创建动作（通过 AppStorage 通信）
    AppStorage.setOrCreate('triggerCreateAction', Date.now());
  }


  // ==================== 临时用户界面 ====================
  // ==================== 注册用户界面 ====================
  @Builder
  private buildRegisteredUserView() {
    Column() {
      if (this.isEditing) {
        Scroll() {
          this.EditFormContent()
        }
        .layoutWeight(1)
        .scrollBar(BarState.Off)
        // 同升级表单：内容短于视口时 Scroll 默认居中，表单一律顶部对齐
        .align(Alignment.Top)
      } else {
        Scroll(this.backToTopScroller) {
          Column() {
            if (useMasterDetail(this.currentBreakpoint, this.currentWidthVp)) {
              // ======== 宽端（≥960）：保留垂直居中形态 ========
              ProfileAvatarBlock({
                resolvedThemeId: this.resolvedThemeId,
                avatarUrl: this.currentUser?.avatar_url || '',
                nickname: this.currentUser?.nickname || '',
                onChangeAvatar: () => { this.changeAvatarDirectly(); }
              })

              if (this.currentUser?.bio) {
                Text(this.currentUser.bio)
                  .fontSize(DesignConstants.FONT.SIZE.SM)
                  .fontColor(this.getSecondaryTextColor())
                  .textAlign(TextAlign.Center)
                  .lineHeight(DesignConstants.FONT.LINE_HEIGHT.SM)
                  .margin({ top: DesignConstants.SPACING.XS })
              }

              if (this.currentUser?.location?.location_name) {
                Row({ space: DesignConstants.SPACING.XS }) {
                  LucideIcon({
                    icon: AppIcon.LOCATION,
                    iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                    color: this.getAccentBackground()
                  })
                  Text(this.currentUser.location.location_name)
                    .fontSize(DesignConstants.FONT.SIZE.XS)
                    .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                    .maxLines(1)
                    .textOverflow({ overflow: TextOverflow.Ellipsis })
                    .fontColor(this.getSecondaryTextColor())
                }
                .margin({ top: DesignConstants.SPACING.SM })
              }

              Button() {
                Row({ space: DesignConstants.SPACING.SM2 }) {
                  LucideIcon({
                    icon: AppIcon.EDIT,
                    iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                    color: this.getSecondaryTextColor()
                  })
                  Text('编辑资料')
                    .fontSize(DesignConstants.FONT.SIZE.SM)
                    .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
                    .fontColor(this.getSecondaryTextColor())
                }
              }
              .type(ButtonType.Normal)
              .width('100%')
              .height(DesignConstants.COMPONENT.SHEET_ACTION_HEIGHT)
              // r3：次级动作安静化（软填底、无描边）
              .borderRadius(DesignConstants.SHAPE.BUTTON)
              .backgroundColor(AppThemeVisuals.withAlpha(this.getCurrentThemePalette().surfaceSubtle, 0.60))
              .margin({ top: DesignConstants.SPACING.LG, bottom: DesignConstants.SPACING.LG })
              .onClick(() => AppRouter.push(PageNames.PROFILE_EDIT))

              ProfileStatsRow({
                resolvedThemeId: this.resolvedThemeId,
                momentsCount: this.myMomentsCount,
                followersCount: this.myFollowersCount,
                groupsCount: this.myGroupsCount
              })
            } else {
              // ======== 移动/平板：前端 ProfileMobile 形态（身份卡 + 个人数据列表） ========
              ProfileIdentityCard({
                resolvedThemeId: this.resolvedThemeId,
                avatarUrl: this.currentUser?.avatar_url || '',
                nickname: this.currentUser?.nickname || '',
                locationName: this.currentUser?.location?.location_name || '',
                bio: this.currentUser?.bio || '',
                momentsCount: this.myMomentsCount,
                followersCount: this.myFollowersCount,
                groupsCount: this.myGroupsCount,
                onEditProfile: () => { AppRouter.push(PageNames.PROFILE_EDIT); },
                onOpenSettings: () => { AppRouter.push(PageNames.SETTINGS); }
              })
              // 个人数据：只保留前端 ProfileMobile 的 5 行（我的瞬间/我的群组/好友/关注/粉丝）
              ProfileDataSection({
                resolvedThemeId: this.resolvedThemeId,
                myMomentsCount: this.myMomentsCount,
                myGroupsCount: this.myGroupsCount,
                myFriendsCount: this.myFriendsCount,
                myFollowingCount: this.myFollowingCount,
                myFollowersCount: this.myFollowersCount
              })
              // 资料状态（web ProfileCompleteness：完整度分段点 + 建议补全入口）
              Column() {
                ProfileCompletenessCard({
                  resolvedThemeId: this.resolvedThemeId,
                  items: this.getCompletenessItems(),
                  onItemTap: (id: string) => { this.handleCompletenessTap(id); }
                })
              }
              .width('100%')
              .margin({ top: DesignConstants.PAGE_SHELL.SECTION_GAP })
              // 端侧补充分组：见 buildAppOnlyActionRows 注释（前端无对应区块）
              Column() {
                // 分区头与 web SectionHead 同语言（14/600 + 11 次色说明），卡外
                Column({ space: DesignConstants.SPACING.HALF }) {
                  Text('账号与位置')
                    .fontSize(DesignConstants.FONT.SIZE.MD)
                    .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
                    .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
                    .fontColor(this.getCurrentThemePalette().textPrimary)
                  Text('端侧独有：同步当前位置、账号升级与管理入口')
                    .fontSize(DesignConstants.FONT.SIZE.XS)
                    .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                    .fontColor(this.getCurrentThemePalette().textSecondary)
                }
                .width('100%')
                .alignItems(HorizontalAlign.Start)
                .margin({ bottom: DesignConstants.SPACING.MD })
                this.buildAppOnlyActionRows()
              }
              .width('100%')
              .alignItems(HorizontalAlign.Start)
              .margin({ top: DesignConstants.PAGE_SHELL.SECTION_GAP })
            }

            // 2026-10-17 移动端对齐：移除「帖子」Tab + 我的瞬间画廊。
            // 前端 ProfileMobile 只有「身份卡 + 个人数据列表」两卡（无 Tab/画廊），
            // 端侧画廊是 app 独有形态；且「喜欢/收藏」无数据源（spec UserProfileBundle
            // 仅 recent_moments），单 tab 悬浮在数据卡下方视觉上像错位元素。

          }
          .alignItems(HorizontalAlign.Center)
          // 横向留白统一由容器 gutter 提供，这里只保留纵向节奏
          // （顶部 PAGE_TOP_GAP(16) 对齐前端 pt-4：卡片顶边距页头分隔线 16）
          // 底部 Dock 覆盖内容：净空加在滚动内容末尾，滚到底最后一张卡完整停在 Dock 上方
          .padding({
            top: DesignConstants.PAGE_SHELL.PAGE_TOP_GAP,
            bottom: SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom)
          })
        }
        .layoutWeight(1)
        .scrollBar(BarState.Off)
        .onDidScroll(() => { this.updateBackToTop(); })
      }
    }
  }




  // ==================== 升级表单界面 ====================
  /** 取消升级：关表单并清空输入（页头返回与「取消」按钮共用） */
  private cancelUpgrade(): void {
    this.showUpgradeForm = false;
    this.upgradeLoginId = '';
    this.upgradePassword = '';
    this.upgradePasswordConfirm = '';
  }

  @Builder
  private buildUpgradeFormView() {
    Scroll() {
      Column({ space: DesignConstants.SPACING.LG }) {
        Text('设置用户名与密码后，临时账号将升级为完整账号，所有数据都会保留。')
          .fontSize(DesignConstants.FONT.SIZE.MD)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
          .fontColor(this.getSecondaryTextColor())

        SystemInput({
          value: this.upgradeLoginId,
          // spec user.md → upgrade：仅用户名型 login_id（手机/邮箱需验证码服务），
          // placeholder 直接言明，避免用户填完密码才被拒
          placeholder: '用户名（暂不支持手机号 / 邮箱）',
          inputType: 'email',
          fontSize: DesignConstants.FONT.SIZE.LG,
          onChange: (value: string) => { this.upgradeLoginId = value; },
          onFocusChange: (focused: boolean) => {
            if (!focused) KeyboardDismissManager.getInstance().dismiss();
          }
        })

        SystemInput({
          value: this.upgradePassword,
          placeholder: '密码（8-128位，含字母+数字）',
          passwordMode: true,
          fontSize: DesignConstants.FONT.SIZE.LG,
          onChange: (value: string) => { this.upgradePassword = value; },
          onFocusChange: (focused: boolean) => {
            if (!focused) KeyboardDismissManager.getInstance().dismiss();
          }
        })

        SystemInput({
          value: this.upgradePasswordConfirm,
          placeholder: '确认密码',
          passwordMode: true,
          fontSize: DesignConstants.FONT.SIZE.LG,
          onChange: (value: string) => { this.upgradePasswordConfirm = value; },
          onFocusChange: (focused: boolean) => {
            if (!focused) KeyboardDismissManager.getInstance().dismiss();
          }
        })

        Row({ space: DesignConstants.SPACING.MD }) {
          Button('取消')
            .type(ButtonType.Normal)
            .backgroundColor(this.getProfileVisualStyle().secondaryButton.backgroundColor)
            .fontColor(this.getProfileVisualStyle().secondaryButton.textColor)
            .layoutWeight(1)
            .height(this.getProfileVisualStyle().secondaryButton.height)
            // .border 先于 .borderRadius：border 写在后面会把圆角重置为直角（实拍确认）
            .border({ width: this.getProfileVisualStyle().secondaryButton.borderWidth, color: this.getProfileVisualStyle().secondaryButton.borderColor })
            .borderRadius(this.getProfileVisualStyle().secondaryButton.borderRadius)
            .shadow(this.getProfileVisualStyle().secondaryButton.shadow)
            .enabled(!this.isUpgrading)
            .opacity(this.isUpgrading ? DesignConstants.OPACITY.LOADING : 1)
            .onClick(() => {
              this.cancelUpgrade();
            })

          Button(this.isUpgrading ? '升级中…' : '确认升级')
            .type(ButtonType.Normal)
            .backgroundColor(this.getProfileVisualStyle().primaryButton.backgroundColor)
            .fontColor(this.getProfileVisualStyle().primaryButton.textColor)
            .layoutWeight(1)
            .height(this.getProfileVisualStyle().primaryButton.height)
            .borderRadius(this.getProfileVisualStyle().primaryButton.borderRadius)
            .shadow(this.getProfileVisualStyle().primaryButton.shadow)
            .enabled(!this.isUpgrading)
            .opacity(this.isUpgrading ? DesignConstants.OPACITY.LOADING : 1)
            .onClick(() => this.upgradeAccount())
        }
        .width('100%')
      }
      .width('100%')
      // 升级表单无卡片外框 → 横向留白由容器 gutter 提供（此前自带 XXL 32 会叠成 52，
      // 比页头多缩进一大截）；只保留纵向节奏
      // 底部 Dock 覆盖内容：净空加在滚动内容末尾，表单滚到底停在 Dock 上方
      .padding({ top: DesignConstants.SPACING.XL, bottom: SafeAreaUtils.resolveDockContentInset(this.safeAreaBottom) })
    }
    .layoutWeight(1)
    // 内容短于视口时 Scroll 默认垂直居中——表单会飘在页中段，
    // 页头下方留出大空隙；表单一律顶部对齐
    .align(Alignment.Top)
  }

  // ==================== 公共 Builder ====================

  @Builder
  private EditFormContent(): void {
    Column({ space: DesignConstants.SPACING.LG }) {
      Column({ space: DesignConstants.SPACING.SM }) {
        Button() {
          SystemAvatar({
            avatarUrl: this.editAvatarPreviewUrl || this.currentUser?.avatar_url || '',
            name: this.editNickname,
            avatarSize: DesignConstants.COMPONENT.AVATAR_SIZE.LARGE
          })
        }
        .type(ButtonType.Normal)
        .backgroundColor(DesignConstants.COLOR.TRANSPARENT)
        .enabled(!this.isLoading && !this.isAvatarUploading)
        .opacity(this.isLoading || this.isAvatarUploading ? DesignConstants.OPACITY.LOADING : 1)
        .onClick(() => {
          this.selectAvatarForEdit();
        })

        if (this.isAvatarUploading) {
          Text('头像上传中…')
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getSecondaryTextColor())
        } else {
          Text('点击头像更换')
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getSecondaryTextColor())
        }
      }

        SystemInput({
          value: this.editNickname,
          placeholder: '请输入昵称',
          inputHeight: DesignConstants.COMPONENT.BUTTON_HEIGHT_LG,
          fontSize: DesignConstants.FONT.SIZE.LG,
          onChange: (value: string) => { this.editNickname = value; },
          onFocusChange: (focused: boolean) => {
            if (!focused) KeyboardDismissManager.getInstance().dismiss();
          }
        })

      SystemTextArea({
        value: this.editBio,
        placeholder: '请输入个人简介',
        minHeight: DesignConstants.COMPONENT.AVATAR_SIZE.LARGE,
        fontSize: DesignConstants.FONT.SIZE.MD,
        onChange: (value: string) => {
          this.editBio = value;
        }
      })

      Row({ space: DesignConstants.SPACING.MD }) {
        Button('取消')
          .type(ButtonType.Normal)
          .backgroundColor(DesignConstants.COLOR.TRANSPARENT)
          .fontColor(this.getPrimaryTextColor())
          .layoutWeight(1)
          // r3：次级动作安静化（软填底、无描边）
          .backgroundColor(AppThemeVisuals.withAlpha(this.getCurrentThemePalette().surfaceSubtle, 0.60))
          .borderRadius(this.getProfileVisualStyle().card.borderRadius)
          .enabled(!this.isLoading && !this.isAvatarUploading)
          .opacity(this.isLoading || this.isAvatarUploading ? DesignConstants.OPACITY.LOADING : 1)
          .onClick(() => this.cancelEdit())

        Button(this.isLoading ? '保存中…' : '保存')
          .type(ButtonType.Normal)
          .backgroundColor(this.getAccentBackground())
          .fontColor(this.getAccentText())
          .layoutWeight(1)
          .borderRadius(this.getProfileVisualStyle().card.borderRadius)
          .enabled(!this.isLoading && !this.isAvatarUploading)
          .opacity(this.isLoading || this.isAvatarUploading ? DesignConstants.OPACITY.LOADING : 1)
          .onClick(() => this.saveEdit())
      }
      .width('100%')
    }
    .width('100%')
  }

}

@Builder
export function ProfilePageBuilder() {
  ProfilePage()
}