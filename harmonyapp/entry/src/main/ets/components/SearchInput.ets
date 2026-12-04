import { DesignConstants } from '../constants/DesignConstants';
import { AppIcon } from './SystemIcon';
import { SystemInput } from './SystemInput';

/**
 * SearchInput —— 搜索输入（搜索语义唯一壳，输入族「搜索派」）
 *
 * 39 高 / 全圆角胶囊 / 左搜索图标 16 / 字号 14 / 图标与文字间距 10 / 横向内距 14；
 * 聚焦 2vp accent 单层边框。几何来源：Android SearchInput 与设计稿「搜索与指标栏」755:73
 * （39 高、radius 9999、icon x=15、text x=41）。
 *
 * 表单输入（43 高 / 圆角 16）继续走 SystemInput，两派不在页面内互换
 * （设计系统 §6「输入族两派」）。受控组件：父组件维护 value，通过 onChange 回写。
 */
@Reusable
@Component
export struct SearchInput {
  @Prop value: string = '';
  @Prop placeholder: string = '';
  /** 右侧清除按钮（value 非空时显示） */
  @Prop showClearButton: boolean = false;
  @Prop maxLength: number = 1000;
  @Prop disabled: boolean = false;
  onChange?: (value: string) => void;
  onSubmit?: (value: string) => void;

  build() {
    SystemInput({
      value: this.value,
      placeholder: this.placeholder,
      prefixIcon: AppIcon.SEARCH,
      showPrefixIcon: true,
      showClearButton: this.showClearButton,
      inputHeight: DesignConstants.COMPONENT.SEARCH_INPUT_HEIGHT,
      pill: true,
      maxLength: this.maxLength,
      disabled: this.disabled,
      onChange: (value: string) => {
        this.onChange?.(value);
      },
      onSubmit: (value: string) => {
        this.onSubmit?.(value);
      }
    })
  }
}
