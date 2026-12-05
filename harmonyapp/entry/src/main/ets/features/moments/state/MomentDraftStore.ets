/**
 * 发布瞬间草稿（模块级单例）——对齐 web `stores/composer.svelte.ts` 的草稿字段语义。
 *
 * 为什么不能放组件内：发布页 `CreateMomentPage` 是路由页，返回即销毁，组件级 `@State` 随之丢失；
 * 用户从发布页跳去地图选点或被登录门禁拦下再回来时，正文、氛围、图片不应丢失。
 *
 * 因此草稿必须活在组件之外：发布页进入时回填（仅创建态），字段变更时写透，**发布成功才清空**。
 * web 端同款机制（离开不丢稿、发布成功 clearDraft）是对齐基准。
 */
export class MomentDraftStore {
  private static instance: MomentDraftStore | null = null;

  /** 正文（按 client_config.limits.moment_description_max_length 截断后的值） */
  description: string = '';
  /** 已选图片的本地路径 */
  imageUrls: string[] = [];
  /** 已选氛围标签 */
  moods: string[] = [];
  /** 可见范围档位（'nearby' | 'friends' | 'private'） */
  audience: string = 'nearby';

  static getInstance(): MomentDraftStore {
    if (MomentDraftStore.instance === null) {
      MomentDraftStore.instance = new MomentDraftStore();
    }
    return MomentDraftStore.instance;
  }

  /** 草稿是否有实质内容（用于"是否值得保留/提示"的判断） */
  hasContent(): boolean {
    return this.description.trim().length > 0 || this.imageUrls.length > 0 || this.moods.length > 0;
  }

  /** 写透当前草稿（每次字段变更调用，开销极小：字符串与短数组） */
  save(description: string, imageUrls: string[], moods: string[], audience: string): void {
    this.description = description;
    this.imageUrls = imageUrls.slice();
    this.moods = moods.slice();
    this.audience = audience;
  }

  /** 发布成功后清空（与 web clearDraft 对应） */
  clear(): void {
    this.description = '';
    this.imageUrls = [];
    this.moods = [];
    this.audience = 'nearby';
  }
}
