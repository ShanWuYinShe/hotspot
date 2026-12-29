---
name: hotspot-figma-automation
description: hotspot 的 Figma 官方 MCP 自动化操作坑（仅记录工具机制）：动态页节点加载、字体预加载、文本/尺寸写回、混合值防御、级联删除与幂等读回；不保存视觉、布局或配色规范。触发：用 use_figma 批量改稿、节点读取不全、报 unloaded font、尺寸赋值无效或删除节点报不存在。
---

# hotspot Figma 自动化操作坑

本 skill 只记录 Figma 官方 MCP 的操作陷阱。视觉、布局、配色、组件尺寸与文案规范以当前 Figma 稿、`docs/design-system.md` 和 `docs/ui-components.md` 为准，不在本文件复制或约束。

- 读写通道：读取用当前会话官方 MCP 的 `get_metadata` / `get_design_context` / `get_variable_defs` / `get_screenshot`，写入用 `use_figma`，命名版本用 `save_file_version`。工具名与参数以当前会话实际可用工具为准；没有写工具时报告缺口，不维护本地桥或静态 token CLI。
- 脚本与输出放 `.workwork/`；统计结果落 JSON/日志再汇总，不写进仓库。批量修改必须幂等：先读取判断已迁移节点，改完读回尺寸/位置/属性确认生效，再跑一遍应全部 skip。
- **动态页加载**：`page.children` / `findOne` 只返回已加载节点。批量读或新建画板前执行 `await figma.setCurrentPageAsync(page); await page.loadAsync();`，或 `await figma.getNodeByIdAsync(id)`；否则会漏画板并重复新建、叠压。
- **字体预加载**：对 TEXT 写入 `characters`、`fontSize`、`textAlignVertical`、`resize` 等任意属性前，先 `figma.loadFontAsync` 加载实际用到的全部样式并把 `fontName` 指到已加载字体，否则报 `Cannot write to node with unloaded font`。
- **尺寸赋值**：贴合内容型 FRAME 直接赋 `height` 可能被静默忽略（`primaryAxisSizingMode === 'AUTO'`）；先 `node.primaryAxisSizingMode = 'FIXED'; node.resize(w, h);`，子矩形同步 resize 并读回。
- **混合值防御**：多角不同的矩形 `cornerRadius` 是 `figma.mixed` Symbol，参与数值比较前先判断 `typeof n.cornerRadius === 'number'`，避免致命异常。
- **级联删除**：删除父节点会级联销毁子节点。按树自顶向下批量删除，或对已失效节点做保护，不要继续访问已删除子节点；只操作当前活跃画板。
- **并发与验收**：桌面端同时编辑同一文件可能回退脚本写入。批量修改后复跑只读巡检并读回几何/绑定，再用官方 MCP 截图或证据核对。`scripts/design-kit/` 下的巡检脚本是项目门禁，规则与阈值直接读脚本，不在 skill 复述。
- 每次画布改动后按项目约定调用 `save_file_version` 记录标题与本轮摘要。
