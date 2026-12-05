/**
 * 图片预览页面（对齐 Android FullscreenImageViewer）
 * 纯黑底全屏大图：双指缩放 1–5 倍、放大后拖拽、双击 1 ↔ 2 倍、多图左右翻页；
 * 右上角关闭钮，多图时底部居中「N / M」计数胶囊。不提供保存与分享。
 */

import { DesignConstants, textLineHeight } from '../../../constants/DesignConstants';
import { AppIcon } from '../../../components/SystemIcon';
import { SurfaceIconButton } from '../../../components/SurfaceIconButton';
import { SystemUiController } from '../../../core/utils/SystemUiController';
import { AppRouter } from '../../../core/router/AppRouter';
import { MediaUrlUtil } from '../../../core/utils/MediaUrlUtil';
import { ImageUrlUtil } from '../../../core/utils/ImageUrlUtil';
import { MotionUtil } from '../../../core/accessibility/MotionUtil';
import { AppThemeVisuals } from '../../../core/theme/AppThemeVisuals';

@Preview
@Component
export struct PhotoPreviewPage {
  pathStack: NavPathStack = new NavPathStack();
  @State images: string[] = [];
  @State currentIndex: number = 0;
  @State momentId: string = '';
  private swiperController: SwiperController = new SwiperController();
  @StorageLink('safeAreaBottom') safeAreaBottom: number = 0;

  @State scaleValue: number = 1;
  @State pinchValue: number = 1;
  @State offsetX: number = 0;
  @State offsetY: number = 0;
  @State positionX: number = 0;
  @State positionY: number = 0;
  @State compWidth: number = 0;
  @State compHeight: number = 0;
  // 加载失败标记（按下标）：弱网/失效链接时给明确反馈，避免纯黑屏无法区分加载中/失败
  @State failedFlags: boolean[] = [];
  // 加载完成标记（按下标）：慢网淡入（占位黑底 → 200ms 淡入），reduced 直接终态
  @State loadedFlags: boolean[] = [];

  private markFailed(index: number): void {
    const next = [...this.failedFlags];
    next[index] = true;
    this.failedFlags = next;
  }

  private markLoaded(index: number): void {
    const next = [...this.loadedFlags];
    next[index] = true;
    this.loadedFlags = next;
  }

  aboutToAppear(): void {
    SystemUiController.useSurface({
      baseColor: DesignConstants.COLOR.BLACK,
      overlayOpacity: 1,
      preferDarkContent: false
    });
  }

  aboutToDisappear(): void {
    SystemUiController.syncWithCurrentTheme();
  }

  build() {
    NavDestination() {
    // 顶对齐：关闭钮一行是自适应高度，默认居中会把它排到屏幕中部
    Stack({ alignContent: Alignment.Top }) {
      // 黑色背景
      Column()
        .width('100%')
        .height('100%')
        .backgroundColor(DesignConstants.COLOR.BLACK)
        .expandSafeArea([SafeAreaType.SYSTEM], [SafeAreaEdge.TOP, SafeAreaEdge.BOTTOM])

      // 图片轮播（key 拼下标：同一 URL 出现两次时 key 冲突会串页）
      Swiper(this.swiperController) {
        ForEach(this.images, (imageUrl: string, index: number) => {
          Stack() {
            Image(ImageUrlUtil.optimized(MediaUrlUtil.normalize(imageUrl), 1080))
              .width('100%')
              .height('100%')
              .objectFit(ImageFit.Contain)
              // 慢网淡入（对齐聊天气泡/SystemAvatar 口径）：加载中只露黑底，onComplete 后 200ms 淡入；
              // reduced-motion 直接终态。失败保持黑底并显示既有失败文案。
              .opacity(this.loadedFlags[index] || MotionUtil.reduced() ? 1 : 0)
              .animation({
                duration: MotionUtil.reduced() ? 0 : DesignConstants.ANIMATION.DURATION_SHORT,
                curve: DesignConstants.ANIMATION.CURVE_EASE_OUT
              })
              .onComplete(() => this.markLoaded(index))
              .onError(() => this.markFailed(index))
            if (this.failedFlags[index]) {
              Column() {
                Text('图片加载失败')
                  .fontColor(DesignConstants.COLOR.MEDIA_CHROME_TEXT)
                  .fontSize(DesignConstants.FONT.SIZE.MD)
                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.MD))
                Text('请检查网络后退出重进')
                  .fontColor(DesignConstants.COLOR.MEDIA_CHROME_TEXT)
                  .fontSize(DesignConstants.FONT.SIZE.SM)
                  .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.SM))
                  .margin({ top: DesignConstants.SPACING.SM })
                  .opacity(0.7)
              }
              .width('100%')
            }
          }
          .width('100%')
          .height('100%')
            .geometryTransition(this.momentId ? 'moment_img_' + this.momentId + '_' + index : '')
            .scale({ x: this.currentIndex === index ? this.scaleValue : 1, y: this.currentIndex === index ? this.scaleValue : 1, z: 1 })
            .translate({ x: this.currentIndex === index ? this.offsetX : 0, y: this.currentIndex === index ? this.offsetY : 0 })
            .onAreaChange((oldValue: Area, newValue: Area) => {
              this.compWidth = newValue.width as number;
              this.compHeight = newValue.height as number;
            })
            .gesture(
              GestureGroup(GestureMode.Exclusive,
                PinchGesture({ fingers: 2 })
                  .onActionStart(() => {
                    this.pinchValue = this.scaleValue;
                  })
                  .onActionUpdate((event: GestureEvent) => {
                    if (event) {
                      this.scaleValue = this.pinchValue * event.scale;
                      // 限制缩放范围 1–5 倍（对齐 Android FullscreenImageViewer）
                      if (this.scaleValue < 1) this.scaleValue = 1;
                      if (this.scaleValue > 5.0) this.scaleValue = 5.0;
                    }
                  })
                  .onActionEnd(() => {
                    // 回到 1 倍时归零位移
                    if (this.scaleValue <= 1) {
                      this.getUIContext().animateTo({ duration: DesignConstants.ANIMATION.DURATION_MEDIUM, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }, () => {
                        this.scaleValue = 1;
                        this.offsetX = 0;
                        this.offsetY = 0;
                      })
                    }
                  }),
                PanGesture({ fingers: 1 })
                  .onActionStart(() => {
                    this.positionX = this.offsetX;
                    this.positionY = this.offsetY;
                  })
                  .onActionUpdate((event: GestureEvent) => {
                    if (this.scaleValue > 1) {
                      this.offsetX = this.positionX + event.offsetX;
                      this.offsetY = this.positionY + event.offsetY;
                    }
                  })
                  .onActionEnd(() => {
                    // 边界回弹
                    if (this.scaleValue > 1 && this.compWidth > 0 && this.compHeight > 0) {
                      const maxOffsetX = (this.scaleValue - 1) * this.compWidth / 2;
                      const maxOffsetY = (this.scaleValue - 1) * this.compHeight / 2;
                      
                      let targetX = this.offsetX;
                      let targetY = this.offsetY;
                      let needBounce = false;
                      
                      if (this.offsetX > maxOffsetX) { 
                        targetX = maxOffsetX; 
                        needBounce = true; 
                      } else if (this.offsetX < -maxOffsetX) { 
                        targetX = -maxOffsetX; 
                        needBounce = true; 
                      }
                      
                      if (this.offsetY > maxOffsetY) { 
                        targetY = maxOffsetY; 
                        needBounce = true; 
                      } else if (this.offsetY < -maxOffsetY) { 
                        targetY = -maxOffsetY; 
                        needBounce = true; 
                      }
                      
                      if (needBounce) {
                        this.getUIContext().animateTo({ duration: DesignConstants.ANIMATION.DURATION_MEDIUM, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }, () => {
                          this.offsetX = targetX;
                          this.offsetY = targetY;
                        })
                      }
                    }
                  }),
                TapGesture({ count: 2 })
                  .onAction(() => {
                    this.getUIContext().animateTo({ duration: DesignConstants.ANIMATION.DURATION_MEDIUM, curve: DesignConstants.ANIMATION.CURVE_FAST_OUT_SLOW_IN }, () => {
                      if (this.scaleValue > 1) {
                        this.scaleValue = 1;
                        this.offsetX = 0;
                        this.offsetY = 0;
                      } else {
                        this.scaleValue = 2;
                      }
                    })
                  })
              )
            )
        }, (item: string, index: number) => `${item}_${index}`)
      }
      .index(this.currentIndex)
      .width('100%')
      .height('100%')
      .indicator(false)
      .loop(false)
      // 放大状态下横向拖拽属于平移，不触发翻页（对齐 Android userScrollEnabled = scale <= 1）
      .disableSwipe(this.scaleValue > 1)
      .onChange((index: number) => {
        this.currentIndex = index;
        // 切换页面时重置缩放
        this.scaleValue = 1;
        this.offsetX = 0;
        this.offsetY = 0;
      })

      // 右上角关闭按钮：透明底 + 白色图标（媒体镀铬），44 热区。
      // 页面内容区本身已避开状态栏（黑底单独 expandSafeArea 延伸上去），所以只内缩 8，不再叠加 safeAreaTop
      Row() {
        SurfaceIconButton({
          icon: AppIcon.CLOSE,
          kind: 'neutral',
          buttonSize: DesignConstants.LAYOUT.MIN_HIT_TARGET,
          glyphSize: DesignConstants.COMPONENT.ICON_SIZE_MD,
          iconColor: DesignConstants.COLOR.MEDIA_CHROME_TEXT,
          accessibilityLabel: '关闭预览',
          onPress: () => {
            AppRouter.pop();
          }
        })
        .margin({ right: DesignConstants.SPACING.SM })
      }
      .width('100%')
      .justifyContent(FlexAlign.End)
      .padding({ top: DesignConstants.SPACING.SM })
      .hitTestBehavior(HitTestMode.Transparent) // 空白区域点击穿透（单击退出预览）

      // 多图时的页码胶囊：底部居中，导航条安全区上 16；黑 50% 底 + 白字 11 medium
      if (this.images.length > 1) {
        Column() {
          Blank()
          Text(`${this.currentIndex + 1} / ${this.images.length}`)
            .fontColor(DesignConstants.COLOR.WHITE)
            .fontSize(DesignConstants.FONT.SIZE.XS)
            .lineHeight(textLineHeight(DesignConstants.FONT.SIZE.XS))
            .fontWeight(DesignConstants.FONT.WEIGHT.MEDIUM)
            .accessibilityText(`第 ${this.currentIndex + 1} 张，共 ${this.images.length} 张`)
            .backgroundColor(AppThemeVisuals.withAlpha(DesignConstants.COLOR.BLACK, 0.5))
            .padding({
              left: DesignConstants.SPACING.SM2,
              right: DesignConstants.SPACING.SM2,
              top: DesignConstants.SPACING.XS,
              bottom: DesignConstants.SPACING.XS
            })
            .borderRadius(DesignConstants.RADIUS.FULL)
        }
        .width('100%')
        .height('100%')
        .alignItems(HorizontalAlign.Center)
        .padding({ bottom: this.safeAreaBottom + DesignConstants.SPACING.LG })
        .hitTestBehavior(HitTestMode.None)
      }
    }
    .width('100%')
    .height('100%')
    .backgroundColor(DesignConstants.COLOR.BLACK)
    .onClick(() => {
      // 单击空白/图片退出预览（业内惯例；双击缩放由 PinchGesture/Pinch 识别器消费，不冲突）
      this.pathStack?.pop();
    })
    }
    .hideTitleBar(true)
    .onReady((context: NavDestinationContext) => {
      this.pathStack = context.pathStack;
      const params = context.pathInfo?.param as Record<string, Object> | undefined;
      if (params) {
        this.images = (params['images'] as string[]) || [];
        const startIndex: number = (params['index'] as number) ?? 0;
        this.currentIndex = Math.max(0, Math.min(startIndex, this.images.length - 1));
        this.momentId = (params['momentId'] as string) || '';
      }
    })
  }
}

@Builder
export function PhotoPreviewPageBuilder() {
  PhotoPreviewPage()
}