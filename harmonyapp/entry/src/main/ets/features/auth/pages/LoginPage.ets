/**
 * 登录/注册页面
 * 两种模式：登录、注册
 * 认证成功后获取完整 profile（含 user_type）
 */

import { GlobalStateManager } from '../../../core/state/GlobalStateManager';
import { PageShellContainer } from '../../../components/PageShellContainer';
import type { BreakpointType } from '../../../core/responsive/Breakpoint';
import { ApiClient } from '../../../core/api/ApiClient';
import { HttpUtil } from '../../../core/network/HttpUtil';
import { WebSocketService } from '../../../core/network/WebSocketService';
import { AppRouter, ChatRouteParam } from '../../../core/router/AppRouter';
import { PageNames } from '../../../constants/AppConstants';
import { SystemLoadingView } from '../../../components/SystemLoadingView';
import { SystemInput } from '../../../components/SystemInput';
import { SystemButton } from '../../../components/SystemButton';
import { TabsPillGroup } from '../../../components/TabsPillGroup';
import { SystemToast } from '../../../components/SystemToast';
import { PasswordSecurityUtil } from '../../../core/security/PasswordSecurityUtil';
import { AuthData, AccountInfo, LoginRequest, RegisterRequest, SendRegisterCodeRequest, GuestRequest, UserType } from '../../../core/types/api';
import { DeviceIdUtil } from '../../../core/util/DeviceIdUtil';
import { AuthAccountManager } from '../../../core/state/AuthAccountManager';
import { getErrorMessage } from '../../../core/network/ApiErrorUtil';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { hasLetterAndDigit as hasLetterAndDigitShared, isValidNickname as isValidNicknameShared, isValidOptionalNickname as isValidOptionalNicknameShared, isPhoneOrEmailLoginId as isPhoneOrEmailLoginIdShared, isValidPassword as isValidPasswordShared } from '../../../core/utils/AccountValidation';
import { DesignConstants, lineHeightFor, textLineHeight } from '../../../constants/DesignConstants';
import { curves } from '@kit.ArkUI';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { AppIcon } from '../../../components/SystemIcon';
import { LucideIcon } from '../../../components/LucideIcon';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { KeyboardDismissManager } from '../../../core/utils/KeyboardDismissManager';
import { SafeAreaUtils } from '../../../core/utils/SafeAreaUtils';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { AppThemeVisuals, InputBorderResolution } from '../../../core/theme/AppThemeVisuals';
import { validateField, FieldRule } from '../../../core/util/FormValidator';

const LOGIN_ID_RULES: FieldRule[] = [
  { required: true, requiredMessage: '请输入账号' },
  { minLength: 3, minLengthMessage: '账号需 3-64 个字符' },
  { maxLength: 64, maxLengthMessage: '账号需 3-64 个字符' }
];
const NICKNAME_RULES: FieldRule[] = [
  { required: true, requiredMessage: '请输入昵称' },
  { maxLength: 30, maxLengthMessage: '昵称最多 30 个字符' }
];
// 访客昵称可选（null 时服务端自动生成），仅限长度校验
const GUEST_NICKNAME_RULES: FieldRule[] = [
  { maxLength: 30, maxLengthMessage: '昵称最多 30 个字符' }
];

const DOMAIN_NUMBER: number = 0xFF02;
const TAG: string = 'LoginPage';
const PASSWORD_POLICY_HINT: string = '密码需为8-128位且同时包含字母和数字';

@Preview
@Component
export struct LoginPage {
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  pathStack: NavPathStack = new NavPathStack();
  @StorageLink('isLoggedIn') isLoggedIn: boolean = false;
  @StorageLink('safeAreaTop') safeAreaTop: number = 0;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  @State loginId: string = '';
  @State password: string = '';
  @State registerNickname: string = '';
  @State registerLoginId: string = '';
  @State registerPassword: string = '';
  @State registerPasswordConfirm: string = '';
  @State registerVerificationCode: string = '';
  @State guestNickname: string = '';
  @State isLoading: boolean = false;
  @State loadingStage: string = '';
  @State loadingProgress: number = 0;
  @State loginMode: 'login' | 'register' | 'guest' = 'login';
  @State isSendingRegisterCode: boolean = false;
  @State registerCodeCountdown: number = 0;
  @State redirectUrl: string = '';
  @State redirectAction: string = '';
  @State restoreAction: string = '';
  @State restoreTargetId: string = '';
  @State restoreTitle: string = '';
  @State isBackPressed: boolean = false;
  @State isLoginBtnPressed: boolean = false;
  /** 底部链接按压态（注册/访客切换链接的按压缩放反馈） */
  @State loginIdFocused: boolean = false;
  @State passwordFocused: boolean = false;
  @State registerNicknameFocused: boolean = false;
  @State registerLoginIdFocused: boolean = false;
  @State registerPasswordFocused: boolean = false;
  @State registerPasswordConfirmFocused: boolean = false;
  @State registerVerificationCodeFocused: boolean = false;
  @State guestNicknameFocused: boolean = false;
  @State loginIdTouched: boolean = false;
  @State passwordTouched: boolean = false;
  @State registerNicknameTouched: boolean = false;
  @State registerLoginIdTouched: boolean = false;
  @State registerPasswordTouched: boolean = false;
  @State registerPasswordConfirmTouched: boolean = false;
  @State registerVerificationCodeTouched: boolean = false;
  @State guestNicknameTouched: boolean = false;

  private stateManager = GlobalStateManager.getInstance();
  private webSocketService = WebSocketService.getInstance();
  private isDestroyed: boolean = false;
  private registerCodeTimerId: number = -1;

  private isValidLoginId(loginId: string): boolean {
    const trimmed = loginId.trim();
    return trimmed.length >= 3 && trimmed.length <= 64;
  }

  private isValidNickname(nickname: string): boolean {
    return isValidNicknameShared(nickname);
  }

  /** 访客昵称可选：留空合法（提交 null，服务端自动生成），非空时限 30 字符 */
  private isValidOptionalNickname(nickname: string): boolean {
    return isValidOptionalNicknameShared(nickname);
  }

  /**
   * 手机号（纯数字）或邮箱（含 '@'）型 login_id 需验证码（spec public.md →
   * auth/register 所有权验证；用户名型 verification_code 必须不传）
   */
  private isPhoneOrEmailLoginId(loginId: string): boolean {
    return isPhoneOrEmailLoginIdShared(loginId);
  }

  private isValidPassword(value: string): boolean {
    return isValidPasswordShared(value);
  }

  private getHeaderTopPadding(): number {
    return (this.safeAreaTop > 0 ? this.safeAreaTop : DesignConstants.SPACING.LG) + DesignConstants.SPACING.SM;
  }

  aboutToAppear(): void {
    SystemUiController.syncWithCurrentTheme();
  }

  aboutToDisappear(): void {
    this.isDestroyed = true;
    this.stopRegisterCodeCountdown();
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

  private fieldBorder(focused: boolean, hasError: boolean): InputBorderResolution {
    return AppThemeVisuals.resolveInputBorder({
      backgroundColor: this.getSurfaceSubtle(),
      borderColor: this.getSurfaceBorder(),
      borderWidth: 1,
      borderRadius: DesignConstants.SHAPE.INPUT,
      shadow: { radius: 0, color: DesignConstants.COLOR.TRANSPARENT, offsetX: 0, offsetY: 0 },
      height: DesignConstants.COMPONENT.INPUT_HEIGHT,
      horizontalPadding: DesignConstants.SPACING.MD
    }, focused, hasError, this.resolvedThemeId);
  }

  private getLoginIdError(): string | undefined {
    return this.loginIdTouched ? validateField(this.loginId, LOGIN_ID_RULES) : undefined;
  }

  private getPasswordError(): string | undefined {
    if (!this.passwordTouched) {
      return undefined;
    }
    return validateField(this.password, [
      { required: true, requiredMessage: '请输入密码' },
      { minLength: 8, minLengthMessage: '密码需为 8-128 位且同时包含字母和数字' },
      { maxLength: 128, maxLengthMessage: '密码需为 8-128 位且同时包含字母和数字' },
      { custom: (v: string) => (v && !hasLetterAndDigitShared(v) ? '密码需为 8-128 位且同时包含字母和数字' : undefined) }
    ]);
  }

  private getRegisterNicknameError(): string | undefined {
    return this.registerNicknameTouched ? validateField(this.registerNickname, NICKNAME_RULES) : undefined;
  }

  private getRegisterLoginIdError(): string | undefined {
    return this.registerLoginIdTouched ? validateField(this.registerLoginId, LOGIN_ID_RULES) : undefined;
  }

  private getRegisterPasswordError(): string | undefined {
    if (!this.registerPasswordTouched) {
      return undefined;
    }
    return validateField(this.registerPassword, [
      { required: true, requiredMessage: '请输入密码' },
      { minLength: 8, minLengthMessage: '密码需为 8-128 位且同时包含字母和数字' },
      { maxLength: 128, maxLengthMessage: '密码需为 8-128 位且同时包含字母和数字' },
      { custom: (v: string) => (v && !hasLetterAndDigitShared(v) ? '密码需为 8-128 位且同时包含字母和数字' : undefined) }
    ]);
  }

  private getRegisterPasswordConfirmError(): string | undefined {
    if (!this.registerPasswordConfirmTouched) {
      return undefined;
    }
    return validateField(this.registerPasswordConfirm, [
      { required: true, requiredMessage: '请确认密码' },
      { custom: (v: string) => (v && v !== this.registerPassword ? '两次密码不一致' : undefined) }
    ]);
  }

  private needsRegisterVerificationCode(): boolean {
    return this.isPhoneOrEmailLoginId(this.registerLoginId);
  }

  private getRegisterVerificationCodeError(): string | undefined {
    if (!this.needsRegisterVerificationCode()) {
      return undefined;
    }
    return this.registerVerificationCodeTouched
      ? validateField(this.registerVerificationCode, [
          { required: true, requiredMessage: '请输入验证码' }
        ])
      : undefined;
  }

  private getGuestNicknameError(): string | undefined {
    return this.guestNicknameTouched ? validateField(this.guestNickname, GUEST_NICKNAME_RULES) : undefined;
  }

  build() {
    NavDestination() {
    PageShellContainer({ variant: 'form', currentBreakpoint: this.currentBreakpoint, noHorizontalPadding: true }) {
      Column() {
      if (this.isLoading) {
        SystemLoadingView({
          message: this.loadingStage || '加载中…',
          progressType: 'determinate',
          showProgress: true,
          externalProgress: this.loadingProgress
        })
          .transition(
            TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
              .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
          )
      } else {
        Column() {
          // 顶部品牌行（对齐 web 移动端认证页：图片 logo 26 圆 + HotSpot 14/700；
          // 返回钮保留：App 以 NavDestination 推入，必须有可预期返回入口）
          Row({ space: DesignConstants.SPACING.MD }) {
            LucideIcon({
              icon: AppIcon.BACK,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_MD,
              paletteRole: 'textPrimary'
            })
            .accessibilityText('返回')
            .width(DesignConstants.COMPONENT.AVATAR_SIZE.MEDIUM)
            .height(DesignConstants.COMPONENT.AVATAR_SIZE.MEDIUM)
            .responseRegion({
              x: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.AVATAR_SIZE.MEDIUM) / 2,
              y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.COMPONENT.AVATAR_SIZE.MEDIUM) / 2,
              width: DesignConstants.LAYOUT.MIN_HIT_TARGET,
              height: DesignConstants.LAYOUT.MIN_HIT_TARGET
            })
            .onClick(() => { AppRouter.pop(); })

            Blank()

            Row({ space: DesignConstants.SPACING.SM2 }) {
              Image($r('app.media.hotspot_logo'))
                .width(DesignConstants.SPACING.XL + DesignConstants.SPACING.HALF)
                .height(DesignConstants.SPACING.XL + DesignConstants.SPACING.HALF)
                .borderRadius(DesignConstants.RADIUS.FULL)
                .objectFit(ImageFit.Cover)
              Text('HotSpot')
                .fontSize(DesignConstants.FONT.SIZE.MD)
                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
                .fontWeight(DesignConstants.FONT.WEIGHT.BOLD)
                .fontColor(this.getCurrentThemePalette().textPrimary)
            }
            .alignItems(VerticalAlign.Center)
          }
          .width('100%')
          .alignItems(VerticalAlign.Center)
          .padding({
            left: DesignConstants.SPACING.LG,
            right: DesignConstants.SPACING.LG,
            top: this.getHeaderTopPadding(),
            bottom: DesignConstants.SPACING.SM
          })
          .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP])

          Scroll() {
            Column() {
              // 居中认证卡（web：surface-primary 底 + 20 圆角 + 阴影 + p-6；移动端单列）
              Column() {
                Text(this.getModeEyebrow())
                  .fontSize(DesignConstants.FONT.SIZE.XS2)
                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
                  .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
                  .letterSpacing(DesignConstants.FONT.LETTER_SPACING.EYEBROW)
                  .textCase(TextCase.UpperCase)
                  .fontColor(this.getCurrentThemePalette().accentBackground)
                  .width('100%')
                  .textAlign(TextAlign.Start)

                Text(this.getModeTitle())
                  .fontSize(DesignConstants.FONT.SIZE.XXL)
                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XXL))
                  .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
                  .letterSpacing(DesignConstants.FONT.LETTER_SPACING.TITLE)
                  .fontColor(this.getCurrentThemePalette().textPrimary)
                  .width('100%')
                  .textAlign(TextAlign.Start)
                  .margin({ top: DesignConstants.SPACING.SM2 })

                Text(this.getModeSubtitle())
                  .fontSize(DesignConstants.FONT.SIZE.XS)
                  .lineHeight(lineHeightFor(DesignConstants.FONT.SIZE.XS, 1.625))
                  .fontColor(this.getCurrentThemePalette().textSecondary)
                  .width('100%')
                  .textAlign(TextAlign.Start)
                  .margin({ top: DesignConstants.SPACING.SM2 })

                // 登录 / 注册 / 访客 三态切换（segmented）
                TabsPillGroup({
                  variant: 'segmented',
                  tabs: [{ label: '登录' }, { label: '注册' }, { label: '访客' }],
                  activeIndex: Math.max(0, ['login', 'register', 'guest'].indexOf(this.loginMode)),
                  actions: {
                    onChange: (index: number) => {
                      const mode = ['login', 'register', 'guest'][index] || 'login';
                      this.switchLoginMode(mode === 'register' ? 'register' : (mode === 'guest' ? 'guest' : 'login'));
                    }
                  }
                })
                  .margin({ top: DesignConstants.SPACING.LG2 })

                // 表单（不再套第二层卡片：web 表单直接排在卡片内）
                Column() {
                  if (this.loginMode === 'login') {
                    this.buildLoginForm()
                  } else if (this.loginMode === 'register') {
                    this.buildRegisterForm()
                  } else {
                    this.buildGuestForm()
                  }
                }
                .width('100%')
                .margin({ top: DesignConstants.SPACING.LG })

                // 次要链接组（web 登录页：注册新账号 / 忘记密码 / 访客模式；本端无找回密码流程，不展示死链）
                this.buildModeLinks()
              }
              .width('100%')
              .constraintSize({ maxWidth: DesignConstants.LAYOUT.LOGIN_CARD_MAX_WIDTH })
              // 320vp 逻辑宽机型上 web p-6 会把 24vp 标题逼成两行；横向收到 16、纵向保留 20
              .padding({
                left: DesignConstants.SPACING.LG,
                right: DesignConstants.SPACING.LG,
                top: DesignConstants.SPACING.LG2,
                bottom: DesignConstants.SPACING.LG2
              })
              .backgroundColor(this.getSurfaceBackground())
              .borderRadius(DesignConstants.RADIUS.LG)
              .shadow(this.getCurrentThemePalette().surfaceShadow)

              // 卡片外页脚标语（web 移动端：让附近有温度 · 随时可以退出）
              Text('让附近有温度 · 随时可以退出')
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                .fontColor(this.getCurrentThemePalette().textSecondary)
                .textAlign(TextAlign.Center)
                .width('100%')
                .margin({ top: DesignConstants.SPACING.LG2 })
            }
            .width('100%')
            .alignItems(HorizontalAlign.Center)
            .padding({
              left: DesignConstants.SPACING.LG2,
              right: DesignConstants.SPACING.LG2,
              top: DesignConstants.SPACING.MD,
              bottom: SafeAreaUtils.resolveBottomPadding(this.safeAreaBottom, DesignConstants.SPACING.XL, DesignConstants.SPACING.LG)
            })
          }
          .width('100%')
          .layoutWeight(1)
          .align(Alignment.Top)
          .scrollBar(BarState.Off)
        }
          .width('100%')
          .height('100%')
        .transition(
          TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
            .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
        )
      }
    }
    .width('100%')
    .height('100%')
    // 不铺 pageBackground：容器里已挂氛围画布（全站唯一装饰层），登录页与其它页同一世界层；
    // 图设计稿 87:1818 也带氛围渐变层。此处铺实底会把画布整块盖成平色
    }
    }
    .hideTitleBar(true)
    .onReady((context: NavDestinationContext) => {
      this.pathStack = context.pathStack;
      const params = context.pathInfo?.param as Record<string, Object> | undefined;
      if (params) {
        const redirect = params.redirectUrl as string;
        if (redirect) {
          this.redirectUrl = redirect;
        }
        const action = params.action as string;
        if (action) {
          this.redirectAction = action;
        }
        const restoreAction = params.restoreAction as string;
        if (restoreAction) {
          this.restoreAction = restoreAction;
        }
        const restoreTargetId = params.restoreTargetId as string;
        if (restoreTargetId) {
          this.restoreTargetId = restoreTargetId;
        }
        const restoreTitle = params.restoreTitle as string;
        if (restoreTitle) {
          this.restoreTitle = restoreTitle;
        }
      }
    })
  }

  /** 切换登录/注册/访客（分段器与次要链接共用；切模式时清空另一模式输入，避免脏值串用） */
  private switchLoginMode(mode: 'login' | 'register' | 'guest'): void {
    if (mode === this.loginMode) {
      return;
    }
    if (mode === 'login') {
      this.loginMode = 'login';
      this.registerNickname = '';
      this.registerLoginId = '';
      this.registerPassword = '';
      this.registerPasswordConfirm = '';
      this.resetRegisterCodeState();
    } else if (mode === 'register') {
      this.loginMode = 'register';
      this.loginId = '';
      this.password = '';
    } else {
      this.loginMode = 'guest';
      this.loginId = '';
      this.password = '';
      this.registerNickname = '';
      this.registerLoginId = '';
      this.registerPassword = '';
      this.registerPasswordConfirm = '';
      this.resetRegisterCodeState();
    }
  }

  private getModeEyebrow(): string {
    if (this.loginMode === 'register') {
      return '加入 HotSpot';
    }
    if (this.loginMode === 'guest') {
      return '访客模式';
    }
    return '欢迎回来';
  }

  private getModeTitle(): string {
    if (this.loginMode === 'register') {
      return '创建账号，探索附近。';
    }
    if (this.loginMode === 'guest') {
      return '以访客身份逛逛附近的故事。';
    }
    return '回来看看附近的故事。';
  }

  private getModeSubtitle(): string {
    if (this.loginMode === 'register') {
      return '一个账号即可发现周边的人、群组与故事。';
    }
    if (this.loginMode === 'guest') {
      return '免注册进入，随时可以绑定账号。';
    }
    return '使用手机号、邮箱或账号登录。';
  }

  /** 次要链接（web 登录页链接行；无找回密码流程，只保留可用的模式切换入口） */
  @Builder
  private buildModeLinks() {
    Row({ space: DesignConstants.SPACING.MD3 }) {
      if (this.loginMode !== 'login') {
        Text('返回登录')
          .fontSize(DesignConstants.FONT.SIZE.XS)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.getCurrentThemePalette().accentBackground)
          .padding({ top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
          .onClick(() => { this.switchLoginMode('login'); })
      }
      if (this.loginMode === 'login') {
        Text('注册新账号')
          .fontSize(DesignConstants.FONT.SIZE.XS)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.getCurrentThemePalette().accentBackground)
          .padding({ top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
          .onClick(() => { this.switchLoginMode('register'); })
      }
      if (this.loginMode !== 'guest') {
        Text('访客模式')
          .fontSize(DesignConstants.FONT.SIZE.XS)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .fontColor(this.getCurrentThemePalette().accentBackground)
          .padding({ top: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
          .onClick(() => { this.switchLoginMode('guest'); })
      }
    }
    .width('100%')
    .justifyContent(FlexAlign.Center)
    .alignItems(VerticalAlign.Center)
    .margin({ top: DesignConstants.SPACING.MD2 })
  }

  @Builder
  private buildLoginForm() {
    Column({ space: DesignConstants.SPACING.LG }) {
      SystemInput({
        value: this.loginId,
        placeholder: '手机号、邮箱或账号',
        fontSize: DesignConstants.FONT.SIZE.MD,
        hasError: this.getLoginIdError() !== undefined,
        onChange: (value: string) => { this.loginId = value; },
        onFocusChange: (focused: boolean) => {
          this.loginIdFocused = focused;
          if (!focused) {
            this.loginIdTouched = true;
            KeyboardDismissManager.getInstance().dismiss();
          }
        }
      })

      // 错误提示**常驻槽位**（固定高度，无错时留空）：
      // 此前是 `if (err) { Text }` 条件渲染，导致两个 SystemInput 之间的子节点结构在提交
      // （失焦 → touched → 错误提示出现）时变化；ArkUI 按位置复用组件，会把两个输入框的
      // 内部文本/onChange 回调串位 —— 端上表现为「提交瞬间账号框变成密码值、校验报密码策略、
      // 请求根本不发」。结构恒定后即不再串位（2026-10-21 复现与修复）。
      Column() {
        if (this.getLoginIdError()) {
          Text(this.getLoginIdError())
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getCurrentThemePalette().error)
            .width('100%')
            .padding({ left: DesignConstants.SPACING.MD })
        }
      }
      .width('100%')
      .height(textLineHeight(DesignConstants.FONT.SIZE.SM))

      SystemInput({
        value: this.password,
        placeholder: '密码',
        passwordMode: true,
        fontSize: DesignConstants.FONT.SIZE.MD,
        hasError: this.getPasswordError() !== undefined,
        onChange: (value: string) => { this.password = value; },
        onFocusChange: (focused: boolean) => {
          this.passwordFocused = focused;
          if (!focused) {
            this.passwordTouched = true;
            KeyboardDismissManager.getInstance().dismiss();
          }
        }
      })

      // 同上：密码错误提示也用常驻槽位，保证两个输入框与按钮之间的结构恒定
      Column() {
        if (this.getPasswordError()) {
          Text(this.getPasswordError())
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getCurrentThemePalette().error)
            .width('100%')
            .padding({ left: DesignConstants.SPACING.MD })
        }
      }
      .width('100%')
      .height(textLineHeight(DesignConstants.FONT.SIZE.SM))

      SystemButton({
        label: '登录',
        variant: 'primary',
        buttonSize: 'large',
        fullWidth: true,
        // 复杂度校验（8-128 位字母+数字）只约束注册新密码；存量弱密码账号
        // 必须可登录，登录态仅要求账号与密码非空
        disabled: !(this.isValidLoginId(this.loginId) && this.password.length > 0),
        onPress: () => { this.userLogin(); }
      })
        .scale(this.isLoginBtnPressed ?
          { x: DesignConstants.INTERACTION.SCALE_PRESSED_BUTTON, y: DesignConstants.INTERACTION.SCALE_PRESSED_BUTTON } :
          { x: 1, y: 1 })
        .animation({
          curve: curves.springMotion(
            DesignConstants.INTERACTION.SPRING_RESPONSE_PRESS,
            DesignConstants.INTERACTION.SPRING_DAMPING_PRESS
          )
        })
        .onTouch((event: TouchEvent) => {
          if (event.type === TouchType.Down) {
            this.isLoginBtnPressed = true;
          } else if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
            this.isLoginBtnPressed = false;
          }
        })
    }
    .width('100%')
    .transition(
      TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
        .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
    )
  }

  @Builder
  private buildRegisterForm() {
    Column({ space: DesignConstants.SPACING.LG }) {
      SystemInput({
        value: this.registerNickname,
        placeholder: '昵称（必填）',
        fontSize: DesignConstants.FONT.SIZE.MD,
        hasError: this.getRegisterNicknameError() !== undefined,
        onChange: (value: string) => { this.registerNickname = value; },
        onFocusChange: (focused: boolean) => {
          this.registerNicknameFocused = focused;
          if (!focused) {
            this.registerNicknameTouched = true;
            KeyboardDismissManager.getInstance().dismiss();
          }
        }
      })

      if (this.getRegisterNicknameError()) {
        Text(this.getRegisterNicknameError())
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .fontColor(this.getCurrentThemePalette().error)
          .width('100%')
          .padding({ left: DesignConstants.SPACING.MD })
      }

      SystemInput({
        value: this.registerLoginId,
        placeholder: '手机号、邮箱或账号',
        fontSize: DesignConstants.FONT.SIZE.MD,
        hasError: this.getRegisterLoginIdError() !== undefined,
        onChange: (value: string) => { this.registerLoginId = value; },
        onFocusChange: (focused: boolean) => {
          this.registerLoginIdFocused = focused;
          if (!focused) {
            this.registerLoginIdTouched = true;
            KeyboardDismissManager.getInstance().dismiss();
          }
        }
      })

      if (this.getRegisterLoginIdError()) {
        Text(this.getRegisterLoginIdError())
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
          .fontColor(this.getCurrentThemePalette().error)
          .width('100%')
          .padding({ left: DesignConstants.SPACING.MD })
      }

      // 手机号/邮箱型 login_id 需验证码（所有权验证）；用户名型不显示
      if (this.needsRegisterVerificationCode()) {
        Text('手机号 / 邮箱需验证码验证所有权；改用纯用户名注册则无需验证码')
          .fontSize(DesignConstants.FONT.SIZE.XS2)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
          .fontColor(this.getCurrentThemePalette().textSecondary)
          .width('100%')
        Row({ space: DesignConstants.SPACING.SM }) {
          SystemInput({
            value: this.registerVerificationCode,
            placeholder: '验证码',
            inputType: 'number',
            maxLength: 6,
            fontSize: DesignConstants.FONT.SIZE.MD,
            hasError: this.getRegisterVerificationCodeError() !== undefined,
            onChange: (value: string) => { this.registerVerificationCode = value; },
            onFocusChange: (focused: boolean) => {
              this.registerVerificationCodeFocused = focused;
              if (!focused) {
                this.registerVerificationCodeTouched = true;
                KeyboardDismissManager.getInstance().dismiss();
              }
            }
          })
            .layoutWeight(1)

          SystemButton({
            label: this.registerCodeCountdown > 0 ? `${this.registerCodeCountdown}s 后重发` : '发送验证码',
            variant: 'secondary',
            buttonSize: 'small',
            loading: this.isSendingRegisterCode,
            disabled: this.isSendingRegisterCode || this.registerCodeCountdown > 0,
            onPress: () => { this.sendRegisterVerificationCode(); }
          })
        }
        .width('100%')
        .alignItems(VerticalAlign.Center)

        if (this.getRegisterVerificationCodeError()) {
          Text(this.getRegisterVerificationCodeError())
            .fontSize(DesignConstants.FONT.SIZE.SM)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
            .fontColor(this.getCurrentThemePalette().error)
            .width('100%')
            .padding({ left: DesignConstants.SPACING.MD })
        }
      }

      SystemInput({
        value: this.registerPassword,
        placeholder: '密码（8-128位，含字母+数字）',
        passwordMode: true,
        fontSize: DesignConstants.FONT.SIZE.MD,
        hasError: this.getRegisterPasswordError() !== undefined,
        onChange: (value: string) => { this.registerPassword = value; },
        onFocusChange: (focused: boolean) => {
          this.registerPasswordFocused = focused;
          if (!focused) {
            this.registerPasswordTouched = true;
            KeyboardDismissManager.getInstance().dismiss();
          }
        }
      })

      if (this.getRegisterPasswordError()) {
        Text(this.getRegisterPasswordError())
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
          .fontColor(this.getCurrentThemePalette().error)
          .width('100%')
          .padding({ left: DesignConstants.SPACING.MD })
      }

      SystemInput({
        value: this.registerPasswordConfirm,
        placeholder: '确认密码',
        passwordMode: true,
        fontSize: DesignConstants.FONT.SIZE.MD,
        hasError: this.getRegisterPasswordConfirmError() !== undefined,
        onChange: (value: string) => { this.registerPasswordConfirm = value; },
        onFocusChange: (focused: boolean) => {
          this.registerPasswordConfirmFocused = focused;
          if (!focused) {
            this.registerPasswordConfirmTouched = true;
            KeyboardDismissManager.getInstance().dismiss();
          }
        }
      })

      if (this.getRegisterPasswordConfirmError()) {
        Text(this.getRegisterPasswordConfirmError())
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
          .fontColor(this.getCurrentThemePalette().error)
          .width('100%')
          .padding({ left: DesignConstants.SPACING.MD })
      }

      SystemButton({
        label: '注册并登录',
        variant: 'primary',
        buttonSize: 'large',
        fullWidth: true,
        disabled: !(this.isValidNickname(this.registerNickname)
          && this.isValidLoginId(this.registerLoginId)
          && this.isValidPassword(this.registerPassword)
          && this.registerPasswordConfirm === this.registerPassword
          && (!this.needsRegisterVerificationCode() || this.registerVerificationCode.trim().length > 0)),
        onPress: () => { this.userRegister(); }
      })
    }
    .width('100%')
    .transition(
      TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
        .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
    )
  }

  // ==================== 认证逻辑 ====================

  @Builder
  private buildGuestForm() {
    Column({ space: DesignConstants.SPACING.LG }) {
      Text('访客模式可快速体验，部分功能受限。昵称可留空，系统将自动生成。')
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
        .fontColor(this.getCurrentThemePalette().textSecondary)
        .width('100%')
        .padding(DesignConstants.SPACING.MD)
        .backgroundColor(this.getSurfaceSubtle())
        .borderRadius(DesignConstants.RADIUS.LG)

      SystemInput({
        value: this.guestNickname,
        placeholder: '昵称（可选）',
        fontSize: DesignConstants.FONT.SIZE.MD,
        hasError: this.getGuestNicknameError() !== undefined,
        onChange: (value: string) => { this.guestNickname = value; },
        onFocusChange: (focused: boolean) => {
          this.guestNicknameFocused = focused;
          if (!focused) {
            this.guestNicknameTouched = true;
            KeyboardDismissManager.getInstance().dismiss();
          }
        }
      })

      if (this.getGuestNicknameError()) {
        Text(this.getGuestNicknameError())
          .fontSize(DesignConstants.FONT.SIZE.SM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
          .maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
          .fontColor(this.getCurrentThemePalette().error)
          .width('100%')
          .padding({ left: DesignConstants.SPACING.MD })
      }

      SystemButton({
        label: '以访客身份继续',
        variant: 'primary',
        buttonSize: 'large',
        fullWidth: true,
        disabled: !this.isValidOptionalNickname(this.guestNickname),
        onPress: () => { this.userGuestLogin(); }
      })

      Text('随时可在「登录」或「注册」升级为正式账号')
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
        .fontColor(this.getCurrentThemePalette().textSecondary)
        .textAlign(TextAlign.Center)
    }
    .width('100%')
    .transition(
      TransitionEffect.OPACITY.animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN })
        .combine(TransitionEffect.move(TransitionEdge.BOTTOM).animation({ duration: DesignConstants.ANIMATION.DURATION_SHEET, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }))
    )
  }

  private async userGuestLogin() {
    // 昵称可选：留空提交 null，服务端自动生成默认昵称（spec auth.md → guest）
    const nickname = this.guestNickname.trim();
    if (!this.isValidOptionalNickname(nickname)) {
      SystemToast.showWarning('昵称最多 30 个字符', this.getUIContext());
      return;
    }

    this.isLoading = true;
    this.loadingProgress = 0;

    try {
      await LoadingUtil.withMinimumTime(async () => {
        this.loadingStage = '正在创建访客身份…';
        this.loadingProgress = 40;

        const request: GuestRequest = {
          nickname: nickname.length > 0 ? nickname : null,
          client_type: 'app',
          device_id: DeviceIdUtil.getDeviceId()
        };
        const response = await ApiClient.createTempUser(request);
        if (response.code === 0 && response.data) {
          this.loadingStage = '创建成功，正在初始化…';
          this.loadingProgress = 70;
          await this.handleAuthSuccess(response.data, 'temp');
          this.loadingProgress = 100;
        } else {
          SystemToast.showError(getErrorMessage(response, '创建失败'), this.getUIContext());
        }
      }, LoadingUtil.DEFAULT_ACTION_MS);
    } catch (error) {
      SystemToast.showError(error instanceof Error ? error.message : '创建失败', this.getUIContext());
    } finally {
      this.isLoading = false;
      this.loadingStage = '';
      this.loadingProgress = 0;
    }
  }

  private async userLogin() {
    const trimmedLoginId = this.loginId.trim();
    if (!trimmedLoginId || !this.password.trim()) {
      SystemToast.showWarning('请输入邮箱和密码', this.getUIContext());
      return;
    }
    if (!this.isValidLoginId(trimmedLoginId)) {
      SystemToast.showWarning('登录账号长度需在3-64字符之间', this.getUIContext());
      return;
    }
    if (!this.isValidPassword(this.password)) {
      SystemToast.showWarning(PASSWORD_POLICY_HINT, this.getUIContext());
      return;
    }

    this.isLoading = true;
    this.loadingProgress = 0;

    try {
      await LoadingUtil.withMinimumTime(async () => {
        this.loadingStage = '正在验证登录信息…';
        this.loadingProgress = 40;

        const loginRequest: LoginRequest = {
          login_id: trimmedLoginId,
          password: this.password,
          client_type: 'app',
          device_id: DeviceIdUtil.getDeviceId()
        };

        const response = await ApiClient.login(loginRequest);
        if (response.code === 0 && response.data) {
          this.loadingStage = '登录成功，正在初始化…';
          this.loadingProgress = 70;

          await this.handleAuthSuccess(response.data, 'normal');
          this.loadingProgress = 100;
        } else {
          SystemToast.showError(getErrorMessage(response, '登录失败'), this.getUIContext());
        }
      }, LoadingUtil.DEFAULT_ACTION_MS);
    } catch (error) {
      SystemToast.showError(error instanceof Error ? error.message : '登录失败', this.getUIContext());
    } finally {
      this.isLoading = false;
      this.loadingStage = '';
      this.loadingProgress = 0;
    }
  }

  // ==================== 注册验证码 ====================

  private resetRegisterCodeState(): void {
    this.registerVerificationCode = '';
    this.registerVerificationCodeTouched = false;
    this.stopRegisterCodeCountdown();
  }

  private stopRegisterCodeCountdown(): void {
    if (this.registerCodeTimerId >= 0) {
      clearInterval(this.registerCodeTimerId);
      this.registerCodeTimerId = -1;
    }
    this.registerCodeCountdown = 0;
  }

  private startRegisterCodeCountdown(): void {
    this.stopRegisterCodeCountdown();
    this.registerCodeCountdown = 60;
    this.registerCodeTimerId = setInterval(() => {
      if (this.registerCodeCountdown <= 1) {
        this.stopRegisterCodeCountdown();
        return;
      }
      this.registerCodeCountdown -= 1;
    }, 1000);
  }

  private async sendRegisterVerificationCode(): Promise<void> {
    const trimmedLoginId = this.registerLoginId.trim();
    if (!this.isValidLoginId(trimmedLoginId)) {
      SystemToast.showWarning('请输入有效的手机号或邮箱', this.getUIContext());
      return;
    }
    if (this.isSendingRegisterCode || this.registerCodeCountdown > 0) {
      return;
    }
    this.isSendingRegisterCode = true;
    try {
      const request: SendRegisterCodeRequest = { login_id: trimmedLoginId, client_type: 'app' };
      const response = await ApiClient.sendRegisterCode(request);
      if (response.code === 0) {
        SystemToast.showSuccess('验证码已发送', this.getUIContext());
        this.startRegisterCodeCountdown();
      } else {
        SystemToast.showError(getErrorMessage(response, '验证码发送失败'), this.getUIContext());
      }
    } catch (error) {
      SystemToast.showError(error instanceof Error ? error.message : '验证码发送失败', this.getUIContext());
    } finally {
      this.isSendingRegisterCode = false;
    }
  }

  private async userRegister() {
    const trimmedNickname = this.registerNickname.trim();
    const trimmedLoginId = this.registerLoginId.trim();
    if (!trimmedNickname) {
      SystemToast.showWarning('请输入昵称', this.getUIContext());
      return;
    }
    if (!trimmedLoginId) {
      SystemToast.showWarning('请输入邮箱或用户名', this.getUIContext());
      return;
    }
    if (!this.isValidNickname(trimmedNickname)) {
      SystemToast.showWarning('昵称长度需在1-30字符之间', this.getUIContext());
      return;
    }
    if (!this.isValidLoginId(trimmedLoginId)) {
      SystemToast.showWarning('登录账号长度需在3-64字符之间', this.getUIContext());
      return;
    }
    if (!this.isValidPassword(this.registerPassword)) {
      SystemToast.showWarning(PASSWORD_POLICY_HINT, this.getUIContext());
      return;
    }
    if (this.registerPassword !== this.registerPasswordConfirm) {
      SystemToast.showWarning('两次输入的密码不一致', this.getUIContext());
      return;
    }
    // 手机号/邮箱型 login_id 必须携带验证码（所有权验证）；用户名型不传
    const needsCode = this.isPhoneOrEmailLoginId(trimmedLoginId);
    const trimmedCode = this.registerVerificationCode.trim();
    if (needsCode && !trimmedCode) {
      this.registerVerificationCodeTouched = true;
      SystemToast.showWarning('请输入验证码', this.getUIContext());
      return;
    }

    this.isLoading = true;
    this.loadingProgress = 0;

    try {
      await LoadingUtil.withMinimumTime(async () => {
        this.loadingStage = '正在注册…';
        this.loadingProgress = 40;

        const registerRequest: RegisterRequest = {
          nickname: trimmedNickname,
          login_id: trimmedLoginId,
          verification_code: needsCode ? trimmedCode : null,
          password: this.registerPassword,
          client_type: 'app',
          device_id: DeviceIdUtil.getDeviceId()
        };

        const response = await ApiClient.register(registerRequest);
        if (response.code === 0 && response.data) {
          this.loadingStage = '注册成功，正在初始化…';
          this.loadingProgress = 70;

          await this.handleAuthSuccess(response.data, 'normal');
          this.loadingProgress = 100;
        } else {
          SystemToast.showError(getErrorMessage(response, '注册失败'), this.getUIContext());
        }
      }, LoadingUtil.DEFAULT_ACTION_MS);
    } catch (error) {
      SystemToast.showError(error instanceof Error ? error.message : '注册失败', this.getUIContext());
    } finally {
      this.isLoading = false;
      this.loadingStage = '';
      this.loadingProgress = 0;
    }
  }

  private finishAuthNavigation(): void {
    if (this.restoreAction === 'open_private_chat' && this.restoreTargetId.trim().length > 0) {
      const params = new ChatRouteParam();
      params.chatId = this.restoreTargetId.trim();
      params.chatType = 'private_chat';
      params.targetId = this.restoreTargetId.trim();
      params.title = this.restoreTitle.trim().length > 0 ? this.restoreTitle.trim() : '私聊';
      AppRouter.push(PageNames.CHAT, params);
      return;
    }

    const redirectTarget = this.redirectUrl.trim();
    if (redirectTarget === PageNames.PROFILE || redirectTarget === PageNames.INDEX) {
      // Tab 根页不能作为 NavDestination replacePath（会留下空白 NavDestination，实测登录后白屏）：
      // 清栈回 Tabs，并通过 AppStorage 指定要落到的 Tab（0 首页 / 4 我的）。
      AppStorage.setOrCreate<number>('mainTabIndex', redirectTarget === PageNames.PROFILE ? 4 : 0);
      AppRouter.clear();
      return;
    }
    if (redirectTarget.length > 0) {
      AppRouter.replacePath(redirectTarget);
      if (this.restoreAction === 'open_create_sheet' && redirectTarget === PageNames.INDEX) {
        AppStorage.setOrCreate<boolean>('openCreateSheet', true);
      }
      return;
    }
    // 登录页由深层页面推入时，单次 pop 在端上会留下空白 NavDestination（访客登录后白屏实测）；
    // 无 redirect 目标时统一清栈回根 Tabs，保证登录后一定落到主界面。
    AppRouter.clear();
  }

  /** userType 为登录来源的账号类型（createTempUser='temp'，login/register='normal'），
   *  用作获取完整资料前的占位值；user_type 是服务端权威字段，不得硬编码伪造。 */
  private async handleAuthSuccess(authData: AuthData, userType: UserType) {
    await AuthAccountManager.upsertAndActivate(authData);
    await HttpUtil.setToken(authData.access_token);

    const basicUserInfo: AccountInfo = {
      user_id: authData.user_id,
      nickname: '',
      avatar_url: '',
      user_type: userType,
      bio: '',
      tags: [],
      email: '',
      phone: '',
      location: { point: { latitude: 0, longitude: 0 }, location_name: '' },
      presence_status: 'online',
      last_online_at: '',
      created_at: new Date().toISOString(),
      stats: {
        moments_count: 0,
        friends_count: 0,
        followers_count: 0,
        following_count: 0,
        groups_count: 0
      }
    };
    this.stateManager.updateUser(basicUserInfo);

    try {
      const profileResp = await ApiClient.getAccountInfo();
      if (this.isDestroyed) return;
      if (profileResp.code === 0 && profileResp.data) {
        this.stateManager.updateUser(profileResp.data);
        hilog.info(DOMAIN_NUMBER, TAG, `用户类型: ${profileResp.data.user_type || 'unknown'}`);
      }
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, `获取用户资料失败，使用基础信息: ${JSON.stringify(error)}`);
    }

    try {
      await this.webSocketService.connect(authData.access_token);
    } catch (error) {
      hilog.warn(DOMAIN_NUMBER, TAG, `WebSocket连接失败: ${JSON.stringify(error)}`);
    }

    this.finishAuthNavigation();
    SystemToast.showSuccess('欢迎！', this.getUIContext());
  }
}

@Builder
export function LoginPageBuilder() {
  LoginPage()
}