/**
 * 创建 / 编辑生活瞬间页面
 * 结构对齐 Android PublishScreen（设计稿无发布画板）：正文输入 → 图片行 → 此刻氛围 → 谁可以看到 →
 * 位置卡 → 吸底发布钮。发布链路保持不变：上传前压缩图片，串行上传拿 file_id 后创建 / 更新瞬间。
 * 草稿：未发布的正文 / 图片 / 氛围 / 可见范围写透 MomentDraftStore，离开页面不丢稿，发布成功才清空。
 */

import { GlobalStateManager, KEY_CURRENT_LOCATION, KEY_BROWSE_ANCHOR, KEY_LOCATION_PICK_RESULT } from '../../../core/state/GlobalStateManager';
import { PermissionManager } from '../../../core/permission/PermissionManager';
import { Permissions } from '@kit.AbilityKit';
import { LocationInfo, LocationUtil } from '../../../core/location/LocationUtil';
import { ApiClient } from '../../../core/api/ApiClient';
import { SystemToast } from '../../../components/SystemToast';
import { SystemPageHeader } from '../../../components/SystemPageHeader';
import { AppIcon } from '../../../components/SystemIcon';
import { MediaServiceManager } from '../../../core/media/MediaServiceManager';
import { common } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { ApiResponse, CreateMomentRequest, MomentItem, GeoPoint, PrivacyLevel } from '../../../core/types/api';
import { SystemButton } from '../../../components/SystemButton';
import { SystemCard } from '../../../components/SystemCard';
import { SystemTextArea } from '../../../components/SystemTextArea';
import { PageShellContainer } from '../../../components/PageShellContainer';
import type { BreakpointType } from '../../../core/responsive/Breakpoint';
import { LoadingUtil } from '../../../core/utils/LoadingUtil';
import { PageNames, DefaultConfig } from '../../../constants/AppConstants';
import { AppRouter, LocationPickerRouteParam, EditMomentRouteParam } from '../../../core/router/AppRouter';
import { MediaUrlUtil } from '../../../core/utils/MediaUrlUtil';
import { SafeAreaUtils } from '../../../core/utils/SafeAreaUtils';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { AppThemeManager } from '../../../core/theme/AppThemeManager';
import { DEFAULT_RESOLVED_THEME_ID, KEY_RESOLVED_THEME_ID } from '../../../core/theme/AppThemeTypes';
import { LucideIcon } from '../../../components/LucideIcon';
import { TabsPillGroup, TabItem } from '../../../components/TabsPillGroup';
import { MomentDraftStore } from '../state/MomentDraftStore';

const DOMAIN_NUMBER: number = 0xFF06;
const TAG: string = 'CreateMomentPage';
/** 此刻氛围预设（对齐 Android MoodTags / web CreateSheet MOOD_TAGS 六枚） */
const MOOD_PRESETS: string[] = ['松弛', '漫游', '咖啡', '展览', '自然', '夜色'];
/** 正文字数上限兜底（client_config 未下发时与后端默认一致） */
const FALLBACK_DESCRIPTION_MAX_LENGTH: number = 2000;
/** 氛围标签数量上限兜底（对齐 Android AppLimits.maxMomentTags 默认值） */
const FALLBACK_MAX_TAGS: number = 10;

/** 瞬间正文上限：读 client_config.limits.moment_description_max_length，兜底与后端默认一致（2000）。 */
function resolveDescriptionMaxLength(): number {
  const configured = GlobalStateManager.getInstance().getLimits()?.moment_description_max_length;
  return configured && configured > 0 ? configured : FALLBACK_DESCRIPTION_MAX_LENGTH;
}

/** 氛围标签数量上限：读 client_config.limits.max_moment_tags。 */
function resolveMaxTags(): number {
  const configured = GlobalStateManager.getInstance().getLimits()?.max_moment_tags;
  return configured && configured > 0 ? configured : FALLBACK_MAX_TAGS;
}

/** 图片数量上限：读 client_config.limits.max_moment_images，兜底 DefaultConfig。 */
function resolveMaxImages(): number {
  const configured = GlobalStateManager.getInstance().getLimits()?.max_moment_images;
  return configured && configured > 0 ? configured : DefaultConfig.MAX_MOMENT_IMAGES;
}

@Preview
@Component
export struct CreateMomentPage {
  pathStack: NavPathStack = new NavPathStack();
  @StorageProp('currentBreakpoint') currentBreakpoint: BreakpointType = 'sm';
  @StorageLink(KEY_BROWSE_ANCHOR) browseAnchor: LocationInfo | null = null;
  @StorageLink(KEY_CURRENT_LOCATION) currentLocation: LocationInfo | null = null;
  /** 地图选点结果：本页压在栈底时页面实例不重建，结果靠 Watch 消费 */
  @StorageLink(KEY_LOCATION_PICK_RESULT) @Watch('onPickResultChange') pickResult: LocationInfo | null = null;
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;
  @StorageLink(KEY_RESOLVED_THEME_ID) resolvedThemeId: string = DEFAULT_RESOLVED_THEME_ID;

  private stateManager = GlobalStateManager.getInstance();
  /** 未发布草稿（模块级单例）：离开页面不丢稿，发布成功才清空 */
  private draftStore: MomentDraftStore = MomentDraftStore.getInstance();
  @State description: string = '';
  @State tags: string[] = [];
  @State imageUrls: string[] = [];
  @State isPublishing: boolean = false;
  @State localLocation: LocationInfo | null = null;
  @State publishingMessage: string = ''; // 显示发布进度提示
  @State isEditMode: boolean = false;
  @State editMomentId: string = '';
  @State existingImageUrls: string[] = [];
  @State privacyLevel: string = 'public';
  /** 可见范围 UI 两档：nearby → public / private → private（spec PrivacyLevel 仅两档） */
  @State audience: string = 'nearby';

  private isDestroyed: boolean = false;

  async aboutToAppear() {
    SystemUiController.syncWithCurrentTheme();
    await this.requestPermissions();
    if (this.isDestroyed) { return; }
    // 优先消费“地图选点”结果
    if (!this.applyPickResult()) {
      this.initDefaultLocation();
    }
  }

  aboutToDisappear(): void {
    this.isDestroyed = true;
  }

  /** 地图选点回传：页面仍在栈内时由此刷新位置 */
  private onPickResultChange(): void {
    this.applyPickResult();
  }

  /** 消费选点结果；返回是否命中。命中后即清空，避免下次进入误用旧结果 */
  private applyPickResult(): boolean {
    if (!this.pickResult) {
      return false;
    }
    this.localLocation = {
      latitude: this.pickResult.latitude,
      longitude: this.pickResult.longitude,
      locationName: this.pickResult.locationName || '未知位置'
    };
    AppStorage.setOrCreate<LocationInfo | null>(KEY_LOCATION_PICK_RESULT, null);
    return true;
  }

  private async requestPermissions(): Promise<void> {
    if (this.isDestroyed) return;
    try {
      const permissionManager = PermissionManager.getInstance();
      const permissions: Permissions[] = [
        'ohos.permission.READ_MEDIA',
        'ohos.permission.WRITE_MEDIA',
        'ohos.permission.CAMERA',
        'ohos.permission.LOCATION',
        'ohos.permission.APPROXIMATELY_LOCATION'
      ];

      const granted = await permissionManager.requestPermissions(permissions);
      if (this.isDestroyed) return;
      if (!granted) {
        SystemToast.showWarning('部分权限未授予，可能影响功能使用', this.getUIContext());
      }
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `请求权限失败: ${JSON.stringify(error)}`);
      SystemToast.showError('权限请求失败，请重试', this.getUIContext());
    }
  }

  /**
   * 初始化默认位置：优先浏览锚点 → 当前定位。
   * 浏览锚点是用户正在浏览的区域中心，更符合用户发布瞬间的意图。
   */
  private initDefaultLocation(): void {
    const refLoc: LocationInfo | null = this.browseAnchor ?? this.currentLocation;
    if (refLoc) {
      this.localLocation = {
        latitude: refLoc.latitude,
        longitude: refLoc.longitude,
        locationName: refLoc.locationName || '未知位置'
      };
    }
  }

  private getCurrentThemePalette() {
    return AppThemeManager.getPaletteById(this.resolvedThemeId);
  }

  /** 回填未发布草稿（仅创建态；编辑态的数据来自路由参数） */
  private restoreDraft(): void {
    if (!this.draftStore.hasContent()) {
      return;
    }
    this.description = this.draftStore.description;
    this.imageUrls = this.draftStore.imageUrls.slice();
    this.tags = this.draftStore.moods.slice();
    this.audience = this.draftStore.audience === 'private' ? 'private' : 'nearby';
  }

  /** 字段变更即写透草稿（字符串 / 短数组；不依赖卸载回调，避免切路由不触发） */
  private persistDraft(): void {
    this.draftStore.save(this.description, this.imageUrls, this.tags, this.audience);
  }

  private updateDescription(value: string): void {
    const maxLength: number = resolveDescriptionMaxLength();
    this.description = value.length > maxLength ? value.substring(0, maxLength) : value;
    this.persistDraft();
  }

  /** 氛围标签多选（对齐 Android MoodChips：已选则取消，未选且未超限时追加） */
  private toggleMood(mood: string): void {
    const index = this.tags.indexOf(mood);
    if (index >= 0) {
      this.tags = this.tags.filter((item: string) => item !== mood);
    } else if (this.tags.length >= resolveMaxTags()) {
      SystemToast.show(`最多选择 ${resolveMaxTags()} 个标签`, this.getUIContext());
      return;
    } else {
      this.tags = this.tags.concat([mood]);
    }
    this.persistDraft();
  }

  /** 氛围候选：预设六枚 + 瞬间已有的自定义标签（编辑态可保留 / 取消历史标签） */
  private moodOptions(): string[] {
    const extras: string[] = this.tags.filter((tag: string) => MOOD_PRESETS.indexOf(tag) < 0);
    return MOOD_PRESETS.concat(extras);
  }

  private switchAudience(index: number): void {
    this.audience = index === 0 ? 'nearby' : 'private';
    this.persistDraft();
  }

  private canPublish(): boolean {
    return !this.isPublishing && this.description.trim().length > 0 && this.localLocation !== null;
  }

  private async selectImages(): Promise<void> {
    if (this.isDestroyed) return;
    try {
      const maxCount = resolveMaxImages() - this.imageUrls.length;
      if (maxCount <= 0) {
        SystemToast.show(`最多只能选择${resolveMaxImages()}张图片`, this.getUIContext());
        return;
      }
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const selectedImages = await MediaServiceManager.selectImages(context, maxCount);
      if (this.isDestroyed) return;
      for (const imageUri of selectedImages) {
        this.imageUrls.push(imageUri);
      }
      if (selectedImages.length > 0) {
        this.persistDraft();
      }
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `选择图片失败: ${JSON.stringify(error)}`);
      SystemToast.show('选择图片失败，请重试', this.getUIContext());
    }
  }

  private async capturePhoto(): Promise<void> {
    if (this.isDestroyed) return;
    try {
      if (this.imageUrls.length >= DefaultConfig.MAX_MOMENT_IMAGES) {
        SystemToast.show('最多只能选择9张图片', this.getUIContext());
        return;
      }
      const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
      const result = await MediaServiceManager.takePhoto(context);
      if (this.isDestroyed) return;
      if (result && result.uri) {
        this.imageUrls.push(result.uri);
        SystemToast.show('拍照成功', this.getUIContext());
      }
    } catch (error) {
      hilog.error(DOMAIN_NUMBER, TAG, `拍照失败: ${JSON.stringify(error)}`);
      SystemToast.show('拍照失败，请重试', this.getUIContext());
    }
  }

  private removeImage(index: number) {
    this.imageUrls.splice(index, 1);
    this.persistDraft();
  }

  private async publishMoment(): Promise<void> {
    if (this.isDestroyed) return;
    if (!this.description.trim()) {
      SystemToast.show('请输入瞬间描述', this.getUIContext());
      return;
    }
    if (!this.localLocation) {
      SystemToast.show('位置信息不可用，请选择位置', this.getUIContext());
      return;
    }

    const localLoc = this.localLocation;
    this.isPublishing = true;
    this.publishingMessage = '正在准备上传…';

    try {
      if (this.isDestroyed) return;
      await LoadingUtil.withMinimumTime(async () => {
        const imageFileIds: string[] = [];
        const context = this.getUIContext().getHostContext() as common.UIAbilityContext;

        // 串行压缩并上传图片
        for (let i = 0; i < this.imageUrls.length; i++) {
          const imageUrl = this.imageUrls[i];
          this.publishingMessage = `正在上传第 ${i + 1}/${this.imageUrls.length} 张…`;

          try {
            // 1. 压缩图片
            // 压缩到最大 1920x1080，质量 80%
            const compressedPath = await MediaServiceManager.compressImage(context, imageUrl, 80, 1024 * 1024 * 2); // 限制 2MB

            hilog.info(DOMAIN_NUMBER, TAG, `图片压缩成功: ${compressedPath}`);

            // 准备上传文件 (复制到 cache 并获取 internal URI)
            const uploadUri = await MediaServiceManager.prepareFileForUpload(context, compressedPath);

            // 2. 上传压缩后的图片
            const uploadResult = await ApiClient.uploadFile(context, uploadUri, 'moment_image');
            if (uploadResult && uploadResult.file_id) {
              imageFileIds.push(uploadResult.file_id);
            }

          } catch (processError) {
            hilog.error(DOMAIN_NUMBER, TAG, `图片处理/上传失败: ${JSON.stringify(processError)}`);
            // 尝试直接上传原图（作为降级策略）
            try {
               hilog.warn(DOMAIN_NUMBER, TAG, `压缩失败，尝试上传原图: ${imageUrl}`);
               // 准备原图
               const uploadUri = await MediaServiceManager.prepareFileForUpload(context, imageUrl);
               const uploadResult = await ApiClient.uploadFile(context, uploadUri, 'moment_image');
               if (uploadResult && uploadResult.file_id) {
                 imageFileIds.push(uploadResult.file_id);
               }
            } catch (uploadError) {
               hilog.error(DOMAIN_NUMBER, TAG, `原图上传也失败: ${JSON.stringify(uploadError)}`);
               SystemToast.showError(`第 ${i + 1} 张图片上传失败`, this.getUIContext());
               this.isPublishing = false;
               return;
            }
          }
        }

        this.publishingMessage = '正在发布…';

        const geoPoint: GeoPoint = {
          latitude: localLoc.latitude,
          longitude: localLoc.longitude
        };

        let response: ApiResponse<MomentItem>;
        if (this.isEditMode) {
          response = await ApiClient.updateMoment({
            moment_id: this.editMomentId,
            description: this.description.trim(),
            location: {
              point: geoPoint,
              location_name: localLoc.locationName || "未知位置"
            },
            tags: this.tags.length > 0 ? this.tags : undefined,
            // 编辑模式不修改图片（undefined = 保持不变）：MediaAsset 契约不含
            // file_id，客户端无法把已有图片并入替换列表，上传新图会触发服务端
            // 全量替换、静默丢弃旧图——图片调整暂不支持，UI 已在编辑态隐藏入口。
            image_file_ids: undefined,
            privacy_level: (this.audience === 'nearby' ? 'public' : 'private') as PrivacyLevel
          });
        } else {
          const request: CreateMomentRequest = {
            description: this.description.trim(),
            location: {
              point: geoPoint,
              location_name: localLoc.locationName || "未知位置"
            },
            tags: this.tags.length > 0 ? this.tags : undefined,
            image_file_ids: imageFileIds.length > 0 ? imageFileIds : undefined,
            // 创建分支补传可见范围（原仅编辑分支生效，属遗漏；对齐前端 CreateSheet 隐私选择契约）
            privacy_level: (this.audience === 'nearby' ? 'public' : 'private') as PrivacyLevel
          };
          response = await ApiClient.createMoment(request);
        }

        if (response.code === 0) {
          // 发布成功才清空草稿
          this.draftStore.clear();
          SystemToast.showSuccess(this.isEditMode ? '瞬间已更新' : '发布成功', this.getUIContext());
          AppRouter.pop();
        } else {
          SystemToast.showError(response.message || (this.isEditMode ? '更新瞬间失败' : '发布瞬间失败'), this.getUIContext());
        }
      }, LoadingUtil.DEFAULT_ACTION_MS);
    } catch (error) {
      SystemToast.showError(this.isEditMode ? '更新瞬间失败' : '发布瞬间失败', this.getUIContext());
    } finally {
      this.isPublishing = false;
      this.publishingMessage = '';
    }
  }

  private async refreshLocation(): Promise<void> {
    if (this.isDestroyed) return;
    try {
      const location = await LocationUtil.getCurrentLocation();
      if (this.isDestroyed) return;
      if (location) {
        this.localLocation = {
          latitude: location.latitude,
          longitude: location.longitude,
          locationName: location.locationName || '未知位置'
        };
        SystemToast.show('位置已更新', this.getUIContext());
      }
    } catch (error) {
      SystemToast.showError('获取位置失败', this.getUIContext());
    }
  }

  private async openLocationPicker(): Promise<void> {
    if (this.isDestroyed) return;
    try {
      const param = new LocationPickerRouteParam();
      param.mode = 'location_pick';
      AppRouter.push(PageNames.LOCATION_PICKER, param);
    } catch (error) {
      SystemToast.showError('跳转失败', this.getUIContext());
    }
  }

  build() {
    NavDestination() {
      PageShellContainer({ variant: 'form', currentBreakpoint: this.currentBreakpoint }) {
        Column() {
          SystemPageHeader({
            title: this.isEditMode ? '编辑瞬间' : '发布',
            subtitle: this.isEditMode ? '' : '分享此刻',
            showBackButton: true,
            onBack: () => { AppRouter.pop(); },
            backgroundVariant: 'transparent'
          })

          Scroll() {
            Column() {
              SystemTextArea({
                value: this.description,
                placeholder: '分享此刻的想法…',
                minHeight: DesignConstants.COMPONENT.PUBLISH_TEXT_AREA_HEIGHT,
                maxLength: resolveDescriptionMaxLength(),
                onChange: (value: string) => { this.updateDescription(value); }
              })

              // 字数计数：输入框右下方（对齐 Android PublishScreen）
              // C102：字数计数 11/400（Web CreateSheet text-xs）
              Text(`${this.description.length}/${resolveDescriptionMaxLength()}`)
                .fontSize(DesignConstants.FONT.SIZE.XS)
                .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                .fontColor(this.getCurrentThemePalette().textSecondary)
                .width('100%')
                .textAlign(TextAlign.End)
                .margin({ top: DesignConstants.SPACING.XS })

              // ==================== 图片 ====================
              this.buildPhotoSectionHeader()
              if (this.isEditMode) {
                this.buildExistingPhotos()
                Text('编辑暂不支持修改图片；如需调整，请删除该瞬间后重新发布')
                  .fontSize(DesignConstants.FONT.SIZE.XS)
                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                  .fontColor(this.getCurrentThemePalette().textSecondary)
                  .width('100%')
                  .margin({ top: DesignConstants.SPACING.SM2 })
              } else {
                this.buildPhotoPickerRow()
              }

              // ==================== 此刻氛围 ====================
              this.buildMoodSectionHeader()
              Flex({ wrap: FlexWrap.Wrap }) {
                ForEach(this.moodOptions(), (mood: string) => {
                  Text(`#${mood}`)
                    .fontSize(DesignConstants.FONT.SIZE.XS)
                    .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                    .fontWeight(this.tags.includes(mood) ?
                      DesignConstants.FONT.WEIGHT.SEMIBOLD : DesignConstants.FONT.WEIGHT.REGULAR)
                    .fontColor(this.tags.includes(mood) ?
                      this.getCurrentThemePalette().textAccentOnSoft : this.getCurrentThemePalette().textSecondary)
                    .backgroundColor(this.tags.includes(mood) ?
                      this.getCurrentThemePalette().accentMuted : this.getCurrentThemePalette().surfaceIsland)
                    .border({
                      width: DesignConstants.BORDER_WIDTH.HAIRLINE,
                      color: this.tags.includes(mood) ?
                        this.getCurrentThemePalette().accentBackground : this.getCurrentThemePalette().borderColor
                    })
                    .borderRadius(DesignConstants.RADIUS.FULL)
                    .padding({
                      left: DesignConstants.SPACING.MD,
                      right: DesignConstants.SPACING.MD,
                      top: DesignConstants.SPACING.SM2,
                      bottom: DesignConstants.SPACING.SM2
                    })
                    .margin({ right: DesignConstants.SPACING.SM, bottom: DesignConstants.SPACING.SM })
                    .accessibilityText(this.tags.includes(mood) ? `氛围 ${mood}，已选中` : `氛围 ${mood}`)
                    .onClick(() => this.toggleMood(mood))
                }, (mood: string) => mood)
              }
              .width('100%')

              // ==================== 谁可以看到 ====================
              Text('谁可以看到')
                .fontSize(DesignConstants.FONT.SIZE.SM)
                .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
                .fontColor(this.getCurrentThemePalette().textPrimary)
                .width('100%')
                .margin({ top: DesignConstants.SPACING.LG })
              TabsPillGroup({
                variant: 'segmented',
                tabs: [
                  { label: '附近可见' },
                  { label: '仅自己' }
                ] as TabItem[],
                activeIndex: this.audience === 'nearby' ? 0 : 1,
                actions: {
                  onChange: (index: number) => { this.switchAudience(index); }
                }
              })
                .width('100%')
                .margin({ top: DesignConstants.SPACING.SM })

              // ==================== 发布位置 ====================
              Column() {
                SystemCard({
                  cardPadding: DesignConstants.SPACING.LG,
                  showBorder: false
                }) {
                Row({ space: DesignConstants.SPACING.SM }) {
                  LucideIcon({
                    icon: AppIcon.LOCATION,
                    iconSize: DesignConstants.COMPONENT.ICON_SIZE_SM,
                    color: this.getCurrentThemePalette().accentBackground
                  })
                  Column() {
                    Text(this.localLocation?.locationName || '未知位置')
                      .fontSize(DesignConstants.FONT.SIZE.SM)
                      .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
                      .fontColor(this.getCurrentThemePalette().textPrimary)
                      .maxLines(1)
                      .textOverflow({ overflow: TextOverflow.Ellipsis })
                    Text('发布位置（点击地图选点；默认使用当前浏览位置）')
                      .fontSize(DesignConstants.FONT.SIZE.XS)
                      .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
                      .fontColor(this.getCurrentThemePalette().textSecondary)
                      .margin({ top: DesignConstants.SPACING.HALF })
                  }
                  .alignItems(HorizontalAlign.Start)
                  .layoutWeight(1)
                }
                .width('100%')
                .alignItems(VerticalAlign.Center)
                .accessibilityGroup(true)
                .accessibilityText('发布位置，点击地图选点')
                .onClick(() => { this.openLocationPicker(); })
                }
              }
              .width('100%')
              .margin({ top: DesignConstants.SPACING.LG })
            }
            .width('100%')
            .alignItems(HorizontalAlign.Start)
            .padding({
              top: DesignConstants.PAGE_SHELL.PAGE_TOP_GAP,
              // 滚动末尾留白，最后一个分区不贴吸底发布条
              bottom: DesignConstants.SPACING.XXL
            })
          }
          .layoutWeight(1)
          .scrollBar(BarState.Off)
          .align(Alignment.Top)

          // ==================== 吸底发布条 ====================
          this.buildFooter()
        }
        .width('100%')
        .height('100%')
      }
    }
    .hideTitleBar(true)
    .onReady((context: NavDestinationContext) => {
      this.pathStack = context.pathStack;
      const param: EditMomentRouteParam | undefined = context.pathInfo?.param as EditMomentRouteParam | undefined;
      // 检查编辑参数
      const editParam = param;
      if (editParam && editParam.moment_id) {
        this.isEditMode = true;
        this.editMomentId = editParam.moment_id;
        this.description = editParam.description;
        this.tags = [...editParam.tags];
        this.existingImageUrls = [...editParam.existingImageUrls];
        this.privacyLevel = editParam.privacy_level ?? 'public';
        this.audience = this.privacyLevel === 'private' ? 'private' : 'nearby';
        this.localLocation = {
          latitude: editParam.latitude,
          longitude: editParam.longitude,
          locationName: editParam.location_name
        };
      } else {
        this.restoreDraft();
      }
    })
  }

  // ==================== 分区标题（标题 + 右侧计数；直接读状态以保证刷新） ====================
  @Builder
  private buildPhotoSectionHeader() {
    Row({ space: DesignConstants.SPACING.SM }) {
      Text('图片')
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
        .fontColor(this.getCurrentThemePalette().textPrimary)
      // C102：图片计数 10/400（Web ImagePicker text-xxs）
      Text(this.isEditMode ? `${this.existingImageUrls.length} 张` :
        `${this.imageUrls.length}/${resolveMaxImages()}`)
        .fontSize(DesignConstants.FONT.SIZE.XS2)
        .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
        .fontColor(this.getCurrentThemePalette().textSecondary)
    }
    .width('100%')
    .alignItems(VerticalAlign.Center)
    .margin({ top: DesignConstants.SPACING.LG })
  }

  @Builder
  private buildMoodSectionHeader() {
    Row({ space: DesignConstants.SPACING.SM }) {
      Text('此刻氛围')
        .fontSize(DesignConstants.FONT.SIZE.SM)
        .fontWeight(DesignConstants.FONT.WEIGHT.SEMIBOLD)
        .fontColor(this.getCurrentThemePalette().textPrimary)
      // C102：氛围计数 10/400（Web CreateSheet 已选计数 text-xxs）
      Text(`${this.tags.length}/${resolveMaxTags()}`)
        .fontSize(DesignConstants.FONT.SIZE.XS2)
        .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)
        .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
        .fontColor(this.getCurrentThemePalette().textSecondary)
    }
    .width('100%')
    .alignItems(VerticalAlign.Center)
    .margin({ top: DesignConstants.SPACING.LG })
  }

  // ==================== 图片行 ====================
  /** 创建态：已选图片缩略图（右上删除钮）+ 添加瓦片，未满时显示 */
  @Builder
  private buildPhotoPickerRow() {
    Scroll() {
      Row({ space: DesignConstants.SPACING.SM }) {
        ForEach(this.imageUrls, (url: string, index: number) => {
          Stack({ alignContent: Alignment.TopEnd }) {
            Image(MediaUrlUtil.normalize(url))
              .width(DesignConstants.COMPONENT.IMAGE_THUMBNAIL_SIZE)
              .height(DesignConstants.COMPONENT.IMAGE_THUMBNAIL_SIZE)
              .objectFit(ImageFit.Cover)
              .borderRadius(DesignConstants.RADIUS.SM)
            Row() {
              LucideIcon({
                icon: AppIcon.CLOSE,
                iconSize: DesignConstants.COMPONENT.ICON_SIZE_2XS,
                color: DesignConstants.COLOR.WHITE
              })
            }
            .width(DesignConstants.LAYOUT.UNREAD_BADGE_SIZE)
            .height(DesignConstants.LAYOUT.UNREAD_BADGE_SIZE)
            .borderRadius(DesignConstants.RADIUS.FULL)
            .backgroundColor(this.getCurrentThemePalette().overlayStrong)
            .justifyContent(FlexAlign.Center)
            .margin(DesignConstants.SPACING.XS)
            .responseRegion({
              x: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.UNREAD_BADGE_SIZE) / 2,
              y: -(DesignConstants.LAYOUT.MIN_HIT_TARGET - DesignConstants.LAYOUT.UNREAD_BADGE_SIZE) / 2,
              width: DesignConstants.LAYOUT.MIN_HIT_TARGET,
              height: DesignConstants.LAYOUT.MIN_HIT_TARGET
            })
            .accessibilityText(`移除第 ${index + 1} 张图片`)
            .onClick(() => this.removeImage(index))
          }
        }, (url: string, index: number) => `${index}_${url}`)

        if (this.imageUrls.length < resolveMaxImages()) {
          Column({ space: DesignConstants.SPACING.XS }) {
            LucideIcon({
              icon: AppIcon.ADD,
              iconSize: DesignConstants.COMPONENT.ICON_SIZE_SM,
              color: this.getCurrentThemePalette().textSecondary
            })
            // C102：添加瓦片 10/400（Web ImagePicker 瓦片 text-xxs）
            Text('添加')
              .fontSize(DesignConstants.FONT.SIZE.XS2)
              .fontWeight(DesignConstants.FONT.WEIGHT.REGULAR)
              .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
              .fontColor(this.getCurrentThemePalette().textSecondary)
          }
          .width(DesignConstants.COMPONENT.IMAGE_THUMBNAIL_SIZE)
          .height(DesignConstants.COMPONENT.IMAGE_THUMBNAIL_SIZE)
          .backgroundColor(this.getCurrentThemePalette().surfaceIsland)
          // ArkUI 陷阱：.border() 写在 .borderRadius() 之后会把圆角重置为 0，故边框在前
          .border({
            width: DesignConstants.BORDER_WIDTH.HAIRLINE,
            color: this.getCurrentThemePalette().borderColor
          })
          .borderRadius(DesignConstants.RADIUS.SM)
          .justifyContent(FlexAlign.Center)
          .accessibilityText('添加图片')
          .onClick(() => this.selectImages())
        }
      }
      .alignItems(VerticalAlign.Center)
    }
    .scrollable(ScrollDirection.Horizontal)
    .scrollBar(BarState.Off)
    .width('100%')
    .align(Alignment.Start)
    .margin({ top: DesignConstants.SPACING.SM })
  }

  /** 编辑态：已有图片只读横条（契约不支持改图） */
  @Builder
  private buildExistingPhotos() {
    if (this.existingImageUrls.length > 0) {
      Scroll() {
        Row({ space: DesignConstants.SPACING.SM }) {
          ForEach(this.existingImageUrls, (url: string, index: number) => {
            Image(MediaUrlUtil.normalize(url))
              .width(DesignConstants.COMPONENT.IMAGE_THUMBNAIL_SIZE)
              .height(DesignConstants.COMPONENT.IMAGE_THUMBNAIL_SIZE)
              .objectFit(ImageFit.Cover)
              .borderRadius(DesignConstants.RADIUS.SM)
          }, (url: string, index: number) => `existing_${index}_${url}`)
        }
      }
      .scrollable(ScrollDirection.Horizontal)
      .scrollBar(BarState.Off)
      .align(Alignment.Start)
      .width('100%')
      .margin({ top: DesignConstants.SPACING.SM })
    }
  }

  // ==================== 吸底发布条（上传进度 + 通栏发布钮） ====================
  @Builder
  private buildFooter() {
    Column() {
      if (this.isPublishing && this.publishingMessage.length > 0) {
        // C102：发布状态 10/500（Web Badge sm text-xxs font-medium）
        Text(this.publishingMessage)
          .fontSize(DesignConstants.FONT.SIZE.XS2)
          .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
          .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS2))
          .fontColor(this.getCurrentThemePalette().textSecondary)
          .width('100%')
          .margin({ bottom: DesignConstants.SPACING.XS })
      }
      SystemButton({
        label: this.isEditMode ? '保存修改' : '发布瞬间',
        variant: 'primary',
        buttonSize: 'large',
        fullWidth: true,
        loading: this.isPublishing,
        disabled: !this.canPublish(),
        onPress: () => { this.publishMoment(); }
      })
    }
    .width('100%')
    .alignItems(HorizontalAlign.Start)
    .padding({
      top: DesignConstants.SPACING.MD,
      bottom: SafeAreaUtils.resolveBottomBand(this.safeAreaBottom)
    })
  }
}

@Builder
export function CreateMomentPageBuilder() {
  CreateMomentPage()
}
