/**
 * 主题系统常量
 * 统一管理所有主题的颜色值，避免重复定义
 */

import { AppThemeShadow } from './AppThemeTypes';

export interface ColorConfig {
  pageBackground: string;
  surfaceBackground: string;
  /** 软岛底色（对齐 Web --cst-surface-island / Figma surface-island / Android surfaceIsland，C48） */
  surfaceIsland: string;
  surfaceSubtle: string;
  surfaceElevated: string;
  borderColor: string;
  /** 强描边（对齐 Web --cst-border-strong / Figma border-strong，hover 描边加深，C56；ArkTS #AARRGGBB） */
  borderStrongColor: string;
  floatingBorderColor: string;
  sheetBackground: string;
  accentBackground: string;
  accentText: string;
  accentMuted: string;
  /** 行式条头像 1px 描边（对齐 Web --cst-accent-border-soft / Figma accent-border-soft，C90；ArkTS #AARRGGBB） */
  accentBorderSoft: string;
  chatBackground: string;
  systemSurfaceBaseColor: string;
  overlayStrong: string;
  /** 在线状态色（对齐前端 --cst-palette-online，随主题变） */
  online: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  iconMuted: string;
  buttonSecondaryBackground: string;
  buttonSecondaryText: string;
  primaryButtonBorderColor: string;
  inputBackgroundColor: string;
  /** 禁用态输入框底（对齐 web --cst-field-bg-disabled = surface-subtle，C52） */
  inputBackgroundDisabled: string;
  /** Toggle 关闭轨道 / 滑块（对齐 web --cst-surface-toggle-off / -thumb，C45） */
  surfaceToggleOff: string;
  surfaceToggleThumb: string;
  tabBarInactive: string;
  tabBarActiveBackground: string;
  isDarkTheme: boolean;
  // 语义色(对齐前端每主题族值,随主题变)
  warning: string;
  success: string;
  error: string;
  info: string;
  /** 地图标记主色（对齐前端 --cst-marker-user/group/moment，随主题族/明暗变） */
  mapUser: string;
  mapGroup: string;
  mapMoment: string;
  /** 状态色淡底（对齐前端 --cst-status-*-bg 的 color-mix 12~14% 预混近似，随主题变） */
  dangerSoft: string;
  warningSoft: string;
  /** R12 on-soft 文字色（80% 语义色 + 20% textPrimary，仅用于淡软底上的文字；对齐 web --cst-text-*-on-soft） */
  accentOnSoft: string;
  onlineOnSoft: string;
  warningOnSoft: string;
  dangerOnSoft: string;
  /**
   * 整卡图片卡遮罩（R2 新增，对齐 web --cst-surface-card-scrim-top / -bottom）：
   * 带主题色调的深色遮罩（三主题各自色调，alpha 固定），保证压图白字对比度；
   * 值直接镜像 frontend themes/*.css（2026-10-27 实测）。
   */
  cardScrimTop: string;
  /** 顶部遮罩 40% 中段（三段 0.86/0.64/透明，提升作者行对比度） */
  cardScrimTopMid: string;
  cardScrimBottomStrong: string;
  cardScrimBottomMid: string;
  /** 底部遮罩 60% 档（web 四段 0.94/0.86/0.64，此处第三段） */
  cardScrimBottomSoft: string;
  /**
   * 整卡图片卡无图 fallback 渐变（对齐 web --cst-surface-card-fallback）：
   * accent 与 surface-primary 的 color-mix 预合成值（135° 三段）。
   * 使用主题文字色覆盖层，不使用白字遮罩（BRIEF §A 登记例外）。
   */
  cardFallbackStart: string;
  cardFallbackMid: string;
}

/**
 * 氛围画布色板（Ambient canvas tokens）
 *
 * 对齐 web `frontend/src/styles/theme/themes/*.css` 的 `--cst-ambient-*`
 * （见 docs/design-system.md 第 16 节），字段语义一一对应：
 *   glow1/glow2 天光与地平线光源、sky 顶部天光、line 星座/轨道/等高线、
 *   dot 星尘、sun 清野暖阳、ink1/2/3 近/中/远剪影、emblem 圆相/墨点、
 *   horizon 地平线雾、vignette 暗角。
 *
 * 合成口径：web 用 color-mix(in srgb, <palette 色> N%, transparent) 生成透明色，
 * 本端按同一 palette 色与同一 N 预合成成 #AARRGGBB（A = round(N% × 255)），
 * 与 web 仅差 alpha 的 8bit 取整（≤0.2%），透明叠加时同为 source-over，
 * 不引入第二整层底色。改色时先改 web token，再按同口径重算本表。
 */
export interface AmbientColorConfig {
  glow1: string;
  glow2: string;
  sky: string;
  line: string;
  dot: string;
  sun: string;
  ink1: string;
  ink2: string;
  ink3: string;
  emblem: string;
  horizon: string;
  vignette: string;
}

class AmbientRegistry {
  readonly VIBRANT_LIGHT: AmbientColorConfig = {
    glow1: '#0F2B5EB2',
    glow2: '#0D0D6A62',
    sky: '#082B5EB2',
    line: '#122B5EB2',
    dot: '#2E2B5EB2',
    sun: '#00000000',
    ink1: '#092B5EB2',
    ink2: '#052B5EB2',
    ink3: '#042B5EB2',
    emblem: '#142B5EB2',
    horizon: '#082B5EB2',
    vignette: '#0816233A',
  };

  readonly VIBRANT_DARK: AmbientColorConfig = {
    glow1: '#145B9CF6',
    glow2: '#0F34D399',
    sky: '#0A5B9CF6',
    line: '#175B9CF6',
    dot: '#385B9CF6',
    sun: '#00000000',
    ink1: '#0B5B9CF6',
    ink2: '#085B9CF6',
    ink3: '#055B9CF6',
    emblem: '#1A5B9CF6',
    horizon: '#0A5B9CF6',
    vignette: '#33000000',
  };

  readonly DEFAULT_CLEAN_LIGHT: AmbientColorConfig = {
    glow1: '#0D39714F',
    glow2: '#0D7E602B',
    sky: '#087E602B',
    line: '#1239714F',
    dot: '#2439714F',
    sun: '#0D7E602B',
    ink1: '#0939714F',
    ink2: '#0639714F',
    ink3: '#0439714F',
    emblem: '#1439714F',
    horizon: '#0A7E602B',
    vignette: '#08152219',
  };

  readonly DEFAULT_CLEAN_DARK: AmbientColorConfig = {
    glow1: '#1252B878',
    glow2: '#12C4A75A',
    sky: '#0AC4A75A',
    line: '#1752B878',
    dot: '#2E52B878',
    sun: '#0FC4A75A',
    ink1: '#0B52B878',
    ink2: '#0852B878',
    ink3: '#0552B878',
    emblem: '#1A52B878',
    horizon: '#0DC4A75A',
    vignette: '#33000000',
  };

  readonly INKWASH_LIGHT: AmbientColorConfig = {
    glow1: '#0DA63A2E',
    glow2: '#082B2A26',
    sky: '#062B2A26',
    line: '#0F2B2A26',
    dot: '#142B2A26',
    sun: '#00000000',
    ink1: '#092B2A26',
    ink2: '#052B2A26',
    ink3: '#032B2A26',
    emblem: '#14A63A2E',
    horizon: '#052B2A26',
    vignette: '#082B2A26',
  };

  readonly INKWASH_DARK: AmbientColorConfig = {
    glow1: '#12E8967F',
    glow2: '#0AEAE6DA',
    sky: '#08EAE6DA',
    line: '#14EAE6DA',
    dot: '#1FEAE6DA',
    sun: '#00000000',
    ink1: '#09EAE6DA',
    ink2: '#05EAE6DA',
    ink3: '#03EAE6DA',
    emblem: '#1AE8967F',
    horizon: '#08EAE6DA',
    vignette: '#33000000',
  };

}

export interface ThemeShadows {
  surface: AppThemeShadow;
  elevated: AppThemeShadow;

  control: AppThemeShadow;
  tabBar: AppThemeShadow;
}

class ThemeShadowRegistry {
  readonly DEFAULT_CLEAN_LIGHT: ThemeShadows = {
    // 卡片轻微抬升（对齐前端 elevation-card 的"浮起"感；ArkUI 无 spread 做不了硬边 ring，用轻量模糊近似）
    surface: new AppThemeShadow(10, '#143D7A55', 0, 2),
    // 弹层抬升（对齐前端 --cst-elevation-modal 0 24px 80px 0.24）
    elevated: new AppThemeShadow(40, '#3D000000', 0, 12),
    // 菜单浮层（对齐前端 --cst-elevation-menu 0 16px 40px 0.16）
    control: new AppThemeShadow(32, '#29000000', 0, 8),
    // 底部导航（对齐前端 --cst-elevation-nav，向上微光）
    tabBar: new AppThemeShadow(24, '#1A3D7A55', 0, -4)
  };

  readonly DEFAULT_CLEAN_DARK: ThemeShadows = {
    // 深色下黑阴影对比弱，卡片抬升改用更亮的描边承载（border 单独加亮），阴影只做轻微加深
    surface: new AppThemeShadow(14, '#4D000000', 0, 4),
    // 弹层抬升（对齐前端 --cst-elevation-modal 0 28px 88px 0.42）
    elevated: new AppThemeShadow(44, '#6B000000', 0, 14),
    // 菜单浮层
    control: new AppThemeShadow(40, '#59000000', 0, 8),
    // 底部导航（对齐前端 --cst-elevation-nav 0 -4px 24px 0.40）
    tabBar: new AppThemeShadow(28, '#66000000', 0, -4)
  };

  readonly VIBRANT_LIGHT: ThemeShadows = {
    surface: new AppThemeShadow(8, '#0F000000', 0, 2),
    elevated: new AppThemeShadow(24, '#26000000', 0, 8),
    control: new AppThemeShadow(16, '#1F000000', 0, 4),
    tabBar: new AppThemeShadow(8, '#0A000000', 0, -1)
  };

  readonly VIBRANT_DARK: ThemeShadows = {
    surface: new AppThemeShadow(10, '#59000000', 0, 3),
    elevated: new AppThemeShadow(24, '#80000000', 0, 8),
    control: new AppThemeShadow(16, '#4D000000', 0, 4),
    tabBar: new AppThemeShadow(10, '#66000000', 0, -3)
  };

  readonly INKWASH_LIGHT: ThemeShadows = {
    // 宣纸扁平：卡片用极淡墨影近似前端「细墨线描边」表达层级（ArkUI 无 spread 做不了硬边 ring）
    surface: new AppThemeShadow(10, '#0F2B2A26', 0, 2),
    // 弹层抬升（对齐前端 --cst-elevation-modal 0 24px 80px 0.24，留白性格略收敛）
    elevated: new AppThemeShadow(40, '#2E000000', 0, 12),
    // 菜单浮层（对齐前端 --cst-elevation-menu 0 16px 40px 0.16）
    control: new AppThemeShadow(32, '#24000000', 0, 8),
    // 底部导航（对齐前端 --cst-elevation-nav，向上微光）
    tabBar: new AppThemeShadow(24, '#142B2A26', 0, -4)
  };

  readonly INKWASH_DARK: ThemeShadows = {
    // 深色下黑阴影对比弱，卡片抬升改用更亮的描边承载（border 单独加亮），阴影只做轻微加深
    surface: new AppThemeShadow(10, '#59000000', 0, 3),
    // 弹层抬升（对齐前端 --cst-elevation-modal 0 28px 88px 0.42）
    elevated: new AppThemeShadow(24, '#80000000', 0, 8),
    // 菜单浮层
    control: new AppThemeShadow(16, '#4D000000', 0, 4),
    // 底部导航（对齐前端 --cst-elevation-nav 0 -2px 10px 0.35）
    tabBar: new AppThemeShadow(10, '#66000000', 0, -3)
  };
}

export class ThemeConstants {
  static readonly DEFAULT_CLEAN_LIGHT_COLORS: ColorConfig = {
    pageBackground: '#F6F7F3',
    surfaceBackground: '#F6F7F3',
    surfaceIsland: '#E4E6E2',
    surfaceSubtle: '#E4E6E2',
    surfaceElevated: '#F6F7F3',
    borderColor: '#3D2A4934',
    borderStrongColor: '#612A4934',
    floatingBorderColor: '#142A4934',
    sheetBackground: '#F6F7F3',
    accentBackground: '#39714F',
    accentText: '#FFFFFF',
    accentMuted: '#E2E9E2',
    // accent-border-soft = accent-primary @24%（Web --cst-accent-border-soft，C90）
    accentBorderSoft: '#3D39714F',
    chatBackground: '#F2F3F2',
    systemSurfaceBaseColor: '#EDEDED',
    overlayStrong: '#6B131D13',
    textPrimary: '#152219',
    textSecondary: '#354B3D',
    // 审计 P3-4：原 #7A837E on 纸面 #F6F7F3 对比度仅 3.77(<4.5)，加深至 #5F6C64（5.12），
    // 色相同族微加深、仍保持比 textSecondary(#354B3D) 弱一档的层次
    // R5/forest light v2：岛底 #E4E6E2 上原 #5F6C64 仅 4.38(<4.5)，加深到 #58645C（岛 4.93 / 画布 5.75）；
    // textTertiary 为 harmony-only palette（web 只有 primary/secondary），无跨端同步负担
    textTertiary: '#58645C',
    iconMuted: '#354B3D',
    buttonSecondaryBackground: '#F6F7F3',
    buttonSecondaryText: '#152219',
    primaryButtonBorderColor: '#39714F',
    inputBackgroundColor: '#F6F7F3',
    inputBackgroundDisabled: '#E4E6E2',
    surfaceToggleOff: '#38787880',
    surfaceToggleThumb: '#F6F7F3',
    tabBarInactive: '#354B3D',
    tabBarActiveBackground: '#DEE7DF',
    isDarkTheme: false,
    online: '#39714F',
    warning: '#7E602B',
    success: '#39714F',
    // danger 独立于 warning（对齐前端 forest light hot #B4543E）：原 error 误用暖棕与 warning 混淆
    error: '#A04B37',
    info: '#39714F',
    mapUser: '#39714F',
    mapGroup: '#4A703F',
    mapMoment: '#8A6426',
    // 淡底对齐前端 forest light danger 12% 预混（#B4543E × 12% over #F6F7F3）
    dangerSoft: '#EEE3DD',
    warningSoft: '#E9E6DB',
    accentOnSoft: '#326144',
    onlineOnSoft: '#326144',
    warningOnSoft: '#695427',
    dangerOnSoft: '#844331',
    // 整卡图片卡遮罩（镜像 frontend themes：主题色调深色 + 固定 alpha）
    cardScrimTop: '#DB0A120C',
    // 顶部三段中段（40% 处 0.64）
    cardScrimTopMid: '#A30A120C',
    cardScrimBottomStrong: '#F00A120C',
    cardScrimBottomMid: '#DB0A120C',
    cardScrimBottomSoft: '#A30A120C',
    // 无图 fallback 渐变（accent × surface-primary color-mix 预合成，135° 三段）
    cardFallbackStart: '#C9D7CC',
    cardFallbackMid: '#E7ECE6',
  };

  static readonly DEFAULT_CLEAN_DARK_COLORS: ColorConfig = {
    pageBackground: '#161A16',
    surfaceBackground: '#161A16',
    surfaceIsland: '#232723',
    surfaceSubtle: '#272B27',
    surfaceElevated: '#333834',
    borderColor: '#2EA9C7B2',
    borderStrongColor: '#4DA9C7B2',
    floatingBorderColor: '#14A9C7B2',
    sheetBackground: '#2B302B',
    accentBackground: '#52B878',
    accentText: '#0C1911',
    accentMuted: '#1D2D22',
    // accent-border-soft = accent-primary @30%（Web --cst-accent-border-soft，C90）
    accentBorderSoft: '#4D52B878',
    chatBackground: '#0E100E',
    systemSurfaceBaseColor: '#111311',
    overlayStrong: '#8A000000',
    textPrimary: '#E8F1E9',
    textSecondary: '#B7CDBD',
    // 审计 P3-4：原 #5A6B60 on #161A16 对比度仅 3.10(<4.5)，提亮至 #7E8D82（5.04），
    // 仍保持比 textSecondary(#B7CDBD) 弱一档的层次
    textTertiary: '#7E8D82',
    iconMuted: '#B7CDBD',
    buttonSecondaryBackground: '#161A16',
    buttonSecondaryText: '#E8F1E9',
    primaryButtonBorderColor: '#52B878',
    inputBackgroundColor: '#161A16',
    inputBackgroundDisabled: '#272B27',
    surfaceToggleOff: '#38787880',
    surfaceToggleThumb: '#2B302B',
    tabBarInactive: '#B7CDBD',
    tabBarActiveBackground: '#1E2E23',
    isDarkTheme: true,
    online: '#52B878',
    warning: '#C4A75A',
    success: '#52B878',
    // danger 独立于 warning（对齐前端 forest dark hot #DE8C6F）：原 error 与 warning 完全同色
    error: '#DE8C6F',
    info: '#52B878',
    mapUser: '#52B878',
    mapGroup: '#88B85A',
    mapMoment: '#C4A75A',
    // 淡底对齐前端 forest dark danger 14% 预混（#DE8C6F × 14% over #161A16）
    dangerSoft: '#322A22',
    warningSoft: '#2E2E20',
    accentOnSoft: '#70C38F',
    onlineOnSoft: '#70C38F',
    warningOnSoft: '#CBB677',
    dangerOnSoft: '#E0A087',
    // 整卡图片卡遮罩（镜像 frontend themes：主题色调深色 + 固定 alpha）
    cardScrimTop: '#DB080F0A',
    // 顶部三段中段（40% 处 0.64）
    cardScrimTopMid: '#A3080F0A',
    cardScrimBottomStrong: '#F5080F0A',
    cardScrimBottomMid: '#E0080F0A',
    cardScrimBottomSoft: '#AD080F0A',
    // 无图 fallback 渐变（accent × surface-primary color-mix 预合成，135° 三段）
    cardFallbackStart: '#223A2A',
    cardFallbackMid: '#1A231C',
  };

  static readonly SHADOWS: ThemeShadowRegistry = new ThemeShadowRegistry();

  /** 氛围画布色板（三主题 × 明暗，对齐 web --cst-ambient-*） */
  static readonly AMBIENT: AmbientRegistry = new AmbientRegistry();

  static readonly VIBRANT_LIGHT_COLORS: ColorConfig = {
    // 表面分层（对齐前端 vibrant.css）：画布灰蓝底 + 卡片纯白，卡片靠底色差与阴影浮起
    pageBackground: '#EFF3F9',
    surfaceBackground: '#FFFFFF',
    surfaceIsland: '#DBFFFFFF',
    surfaceSubtle: '#ECEDEF',
    surfaceElevated: '#FFFFFF',
    borderColor: '#2E2B5EB2',
    borderStrongColor: '#522B5EB2',
    floatingBorderColor: '#142B5EB2',
    sheetBackground: '#FFFFFF',
    accentBackground: '#2B5EB2',
    accentText: '#FFFFFF',
    accentMuted: '#DBE5F3',
    // accent-border-soft = accent-primary @25%（Web --cst-accent-border-soft，C90）
    accentBorderSoft: '#402B5EB2',
    chatBackground: '#EDF3FC',
    systemSurfaceBaseColor: '#EDF3FC',
    overlayStrong: '#850C1930',
    textPrimary: '#16233A',
    textSecondary: '#47586F',
    // 审计 P3-4：原 #767F92 on 卡片白底 4.02 / on 画布 #EFF3F9 3.61（均 <4.5），
    // 加深至 #626C80（5.28 / 4.74），同族微加深、仍比 textSecondary(#47586F) 弱一档
    textTertiary: '#626C80',
    iconMuted: '#47586F',
    buttonSecondaryBackground: '#FFFFFF',
    buttonSecondaryText: '#16233A',
    primaryButtonBorderColor: '#2B5EB2',
    inputBackgroundColor: '#FFFFFF',
    inputBackgroundDisabled: '#ECEDEF',
    surfaceToggleOff: '#38787880',
    surfaceToggleThumb: '#FFFFFF',
    tabBarInactive: '#47586F',
    tabBarActiveBackground: '#D6E0F0',
    isDarkTheme: false,
    online: '#0D6A62',
    // warning 两次加深（#F59E0B→#B45309→#9C4708，对齐前端 vibrant light 同名校准）：
    // 压白底 2.1→6.33、压 warning 淡底 4.21→4.72（均 ≥4.5）
    warning: '#9C4708',
    success: '#0D6A62',
    // danger 实底对比度：#F43F5E 配白字仅 3.67（配深字 4.28），均不达 4.5；加深至 #C81E4E
    //（白字 5.60、红字 on 浅底 4.92、红字 on dangerSoft 4.54，对齐前端 danger 实底同类修复）
    error: '#C81E4E',
    info: '#2B5EB2',
    mapUser: '#2B5EB2',
    mapGroup: '#0B7653',
    mapMoment: '#C2470B',
    dangerSoft: '#F7E2EA',
    // warningSoft = warning 13% 预合成叠 page-bg（随 warning 加深同步复算）
    warningSoft: '#EEE4DF',
    accentOnSoft: '#27529A',
    onlineOnSoft: '#0F5C5A',
    warningOnSoft: '#814012',
    dangerOnSoft: '#A41F4A',
    // 整卡图片卡遮罩（镜像 frontend themes：主题色调深色 + 固定 alpha）
    cardScrimTop: '#DB080C16',
    // 顶部三段中段（40% 处 0.64）
    cardScrimTopMid: '#A3080C16',
    cardScrimBottomStrong: '#F0080C16',
    cardScrimBottomMid: '#DB080C16',
    cardScrimBottomSoft: '#A3080C16',
    // 无图 fallback 渐变（accent × surface-primary color-mix 预合成，135° 三段）
    cardFallbackStart: '#C8D5EB',
    cardFallbackMid: '#EEF2F9',
  };

  static readonly VIBRANT_DARK_COLORS: ColorConfig = {
    pageBackground: '#0B0E14',
    surfaceBackground: '#121622',
    surfaceIsland: '#181E2B',
    surfaceSubtle: '#242833',
    surfaceElevated: '#313540',
    borderColor: '#1CA0B9DC',
    borderStrongColor: '#38A0B9DC',
    floatingBorderColor: '#14A0B9DC',
    sheetBackground: '#282C38',
    accentBackground: '#5B9CF6',
    accentText: '#0B0E14',
    accentMuted: '#151F2F',
    // accent-border-soft = accent-primary @30%（Web --cst-accent-border-soft，C90）
    accentBorderSoft: '#4D5B9CF6',
    chatBackground: '#0E121B',
    systemSurfaceBaseColor: '#0B0E14',
    overlayStrong: '#A600050C',
    textPrimary: '#F1F5F9',
    textSecondary: '#A3B1C4',
    textTertiary: '#64748B',
    iconMuted: '#A3B1C4',
    buttonSecondaryBackground: '#121622',
    buttonSecondaryText: '#F1F5F9',
    primaryButtonBorderColor: '#5B9CF6',
    inputBackgroundColor: '#121622',
    inputBackgroundDisabled: '#242833',
    surfaceToggleOff: '#38787880',
    surfaceToggleThumb: '#282C38',
    tabBarInactive: '#A3B1C4',
    tabBarActiveBackground: '#152031',
    isDarkTheme: true,
    online: '#34D399',
    warning: '#FBBF24',
    success: '#34D399',
    error: '#F87171',
    info: '#5B9CF6',
    mapUser: '#5B9CF6',
    mapGroup: '#34D399',
    mapMoment: '#FB923C',
    dangerSoft: '#2A1A1E',
    warningSoft: '#2A2416',
    accentOnSoft: '#79AEF7',
    onlineOnSoft: '#5ADAAC',
    warningOnSoft: '#F9CA4F',
    dangerOnSoft: '#F78B8C',
    // 整卡图片卡遮罩（镜像 frontend themes：主题色调深色 + 固定 alpha）
    cardScrimTop: '#DB060912',
    // 顶部三段中段（40% 处 0.64）
    cardScrimTopMid: '#A3060912',
    cardScrimBottomStrong: '#F5060912',
    cardScrimBottomMid: '#E0060912',
    cardScrimBottomSoft: '#AD060912',
    // 无图 fallback 渐变（accent × surface-primary color-mix 预合成，135° 三段）
    cardFallbackStart: '#273F61',
    cardFallbackMid: '#1B2A42',
  };

  static readonly INKWASH_LIGHT_COLORS: ColorConfig = {
    // 表面分层（对齐前端 inkwash.css）：画布宣纸暖底 + 卡片宣纸白，层级靠细墨线描边表达
    pageBackground: '#F5F2EA',
    surfaceBackground: '#FBF9F3',
    surfaceIsland: '#DBFBF9F3',
    surfaceSubtle: '#EAE8E3',
    surfaceElevated: '#FBF9F3',
    // borderColor = CSS rgba(43,42,38,0.20)，ArkTS #AARRGGBB alpha 前置（跨端校验直比）
    borderColor: '#332B2A26',
    borderStrongColor: '#522B2A26',
    floatingBorderColor: '#142B2A26',
    sheetBackground: '#FBF9F3',
    accentBackground: '#A63A2E',
    accentText: '#FFFFFF',
    // accentMuted = accent-soft（10% 朱砂）预合成到 #F5F2EA（跨端校验直比）
    accentMuted: '#EDDFD7',
    // accent-border-soft = accent-primary @24%（Web --cst-accent-border-soft，C90）
    accentBorderSoft: '#3DA63A2E',
    chatBackground: '#F1EDE3',
    systemSurfaceBaseColor: '#F1EDE3',
    // overlayStrong = CSS rgba(26,24,19,0.42)，ArkTS #AARRGGBB alpha 前置
    overlayStrong: '#6B1A1813',
    textPrimary: '#2B2A26',
    textSecondary: '#5D594F',
    // 宣纸灰 tertiary：on 画布 #F5F2EA 对比 4.82（≥4.5），比 textSecondary(#5D594F, 6.24) 弱一档
    textTertiary: '#706C62',
    iconMuted: '#6E6A60',
    buttonSecondaryBackground: '#FBF9F3',
    buttonSecondaryText: '#2B2A26',
    primaryButtonBorderColor: '#A63A2E',
    inputBackgroundColor: '#FBF9F3',
    inputBackgroundDisabled: '#EAE8E3',
    surfaceToggleOff: '#38787880',
    surfaceToggleThumb: '#FBF9F3',
    tabBarInactive: '#6E6A60',
    // tabBarActiveBackground = accent @ 0.13 预合成到 #F5F2EA（跨端校验直比）
    tabBarActiveBackground: '#EBDAD2',
    isDarkTheme: false,
    online: '#3F7256',
    warning: '#7F6422',
    success: '#3F7256',
    error: '#9E2140',
    info: '#A63A2E',
    mapUser: '#A63A2E',
    mapGroup: '#4A7048',
    mapMoment: '#8A6426',
    // 淡底对齐前端 inkwash light danger/warning 12% 预混（#9E2140 / #8F7026 × 12% over #F5F2EA）
    dangerSoft: '#EAD9D5',
    warningSoft: '#E9E2D2',
    accentOnSoft: '#8D372C',
    onlineOnSoft: '#3B644C',
    warningOnSoft: '#6E5823',
    dangerOnSoft: '#87233B',
    // 整卡图片卡遮罩（镜像 frontend themes：主题色调深色 + 固定 alpha）
    cardScrimTop: '#DB16120E',
    // 顶部三段中段（40% 处 0.64）
    cardScrimTopMid: '#A316120E',
    cardScrimBottomStrong: '#F016120E',
    cardScrimBottomMid: '#DB16120E',
    cardScrimBottomSoft: '#A316120E',
    // 无图 fallback 渐变（accent × surface-primary color-mix 预合成，135° 三段）
    cardFallbackStart: '#E8CFC8',
    cardFallbackMid: '#F5ECE5',
  };

  static readonly INKWASH_DARK_COLORS: ColorConfig = {
    pageBackground: '#181A1C',
    surfaceBackground: '#212426',
    surfaceIsland: '#2D3031',
    surfaceSubtle: '#313434',
    surfaceElevated: '#3D3F3F',
    // borderColor = CSS rgba(234,230,218,0.16)，ArkTS #AARRGGBB alpha 前置（跨端校验直比）
    borderColor: '#29EAE6DA',
    borderStrongColor: '#47EAE6DA',
    floatingBorderColor: '#14EAE6DA',
    sheetBackground: '#353738',
    accentBackground: '#E8967F',
    accentText: '#1F1512',
    // accentMuted = accent-soft（12% 暖赭）预合成到 #181A1C（跨端校验直比）
    accentMuted: '#312928',
    // accent-border-soft = accent-primary @30%（Web --cst-accent-border-soft，C90）
    accentBorderSoft: '#4DE8967F',
    chatBackground: '#1D2022',
    systemSurfaceBaseColor: '#181A1C',
    // overlayStrong = CSS rgba(0,0,0,0.58)，ArkTS #AARRGGBB alpha 前置
    overlayStrong: '#94000000',
    textPrimary: '#EAE6DA',
    textSecondary: '#B7B3A8',
    // 宣纸灰 tertiary：on 画布 #181A1C 对比 7.02（≥4.5），比 textSecondary(#B7B3A8, 8.33) 弱一档
    textTertiary: '#908C82',
    iconMuted: '#B7B3A8',
    buttonSecondaryBackground: '#212426',
    buttonSecondaryText: '#EAE6DA',
    primaryButtonBorderColor: '#E8967F',
    inputBackgroundColor: '#212426',
    inputBackgroundDisabled: '#313434',
    surfaceToggleOff: '#38787880',
    surfaceToggleThumb: '#353738',
    tabBarInactive: '#B7B3A8',
    // tabBarActiveBackground = accent @ 0.13 预合成到 #181A1C（跨端校验直比）
    tabBarActiveBackground: '#332A29',
    isDarkTheme: true,
    online: '#8FBAA2',
    warning: '#D6A54E',
    success: '#8FBAA2',
    error: '#E6A0AE',
    info: '#E8967F',
    mapUser: '#E8967F',
    mapGroup: '#7FA88B',
    mapMoment: '#C89B5A',
    // 淡底对齐前端 inkwash dark danger/warning 14% 预混（#E6A0AE / #D6A54E × 14% over #181A1C）
    dangerSoft: '#352D30',
    warningSoft: '#332E23',
    accentOnSoft: '#E8A691',
    onlineOnSoft: '#A1C3AD',
    warningOnSoft: '#DAB26A',
    dangerOnSoft: '#E7AEB7',
    // 整卡图片卡遮罩（镜像 frontend themes：主题色调深色 + 固定 alpha）
    cardScrimTop: '#DB120E0B',
    // 顶部三段中段（40% 处 0.64）
    cardScrimTopMid: '#A3120E0B',
    cardScrimBottomStrong: '#F5120E0B',
    cardScrimBottomMid: '#E0120E0B',
    cardScrimBottomSoft: '#AD120E0B',
    // 无图 fallback 渐变（accent × surface-primary color-mix 预合成，135° 三段）
    cardFallbackStart: '#433432',
    cardFallbackMid: '#2C292A',
  };
}
