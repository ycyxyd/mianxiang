# 多语言与文案治理指南 (i18n & Content Guide)

## 1. 模型：locale × variant

- **3 个 locale**：zh-CN / en / de（`SupportedLocale`）
- **2 个 variant**：`repositioned`（仅 weixin-mp）/ `direct`（Web/App/Harmony）
- 内容矩阵：`packages/i18n-content/src/content/{variant}/{locale}.ts`，
  全部实现 `CopyKeys` 接口（TypeScript 保证 6 个文件 key 齐全——漏 key 编译
  失败，这是新增文案的第一道强制）。

## 2. 为什么 variant 在编译期隔离

微信机器审核扫描**包源码**。若运行时切换变体，direct 变体的
算命/面相/占卜/姻缘等词会作为字符串存在于 vendor.js —— 曾在实际构建中
验证过此问题。因此：

- `package.json` 子路径导出：`@mianxiang/i18n-content/repositioned` 与
  `/direct` 是两个独立入口；
- 客户端唯一允许的导入方式是 `src/i18n/index.ts` 的条件编译块
  （`#ifdef MP-WEIXIN`）——**永远不要**从客户端代码导入主入口
  `@mianxiang/i18n-content`（会把两个变体都打进包）；
- `pages.json` 的页面标题同样走条件编译。

## 3. 新增文案 key 的流程

1. `src/types.ts` 的 `CopyKeys` 加 key（带 JSDoc 说明用途/合规注意）；
2. 6 个内容文件全部补齐（zh-CN/en/de × repositioned/direct）；
3. repositioned 变体自查禁词（权威表
   `governance/banned-terms.ts`，三语）——repositioned 的 en/de 也不得出现
   face reading/physiognomy/wahrsagen 等等价词；
4. `governance/lint.test.ts` 的空 fixture 加同名空 key；
5. `pnpm --filter @mianxiang/i18n-content build && test`——lint 测试会对
   **实际 shipped 的 repositioned 文案**跑禁词回归；
6. 若 key 会渲染在小程序页面：重新 `build:mp-weixin` 并跑禁词 grep +
   `pnpm test:mp`（渲染文本二次扫描）。

## 4. 客户端使用

```ts
import { useCopy, detectLocale, setLocale, currentSurface } from "@/i18n";
const copy = useCopy();          // 当前 locale + 编译期 variant 的 CopyKeys
```

locale 检测顺序：`uni.getStorageSync("mx-locale")` → 系统语言（zh*/de*/其他
→en）。`setLocale()` 持久化用户选择。

## 5. 服务端文案

- AI 叙事语言由请求的 `locale` 决定（Harness 提示词 LANGUAGE 指令）。
- 推送文案：`push.service.ts` 内 `RESULT_READY_COPY`（zh_CN/en/de）。
- 采集失败提示（未检测到人脸/手掌等）：当前为 zh 单语
  （`captures.service.ts`），国际化扩展点已知。
- 收银台商品描述固定 zh（`skus.ts`，微信/支付宝收银台场景）。

## 6. 禁词表维护

`WEIXIN_MP_BANNED_TERMS` 变更即政策变更：新增词条前先确认微信规范依据，
删除词条需在 `docs/compliance-content-governance.md` 记录理由。CI 的
lint 与构建后 grep 都以此表为准（e2e-mp/run.mjs 内的镜像列表需同步更新）。
