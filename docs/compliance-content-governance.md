# 内容合规与治理 (Compliance & Content Governance)

本文档描述本项目在微信小程序内容审核约束下的定位策略、结构化治理机制、
数据合规设计，以及类目申报准备材料。相关代码位置见文末索引。

## 1. 核心风险与定位策略

微信小程序运营规范将「算命/看相/占卜/命理测算」类内容列为封建迷信类目
禁区（付费场景尤其敏感）。本项目的应对不是"换个说法碰运气"，而是**编译期
结构性隔离**：

- 文案分两个变体（variant）：
  - **repositioned**（仅 weixin-mp 使用）：定位为「AI人像特质洞察 / 性格
    分析娱乐」。应用名「识己 · AI人像洞察」。全程不出现
    算命/看相/面相/占卜/姻缘/命理/生辰八字/八字/风水/转运/消灾 及其英/德语
    等价表述；不采集生辰八字。
  - **direct**（Web/App/HarmonyOS 使用）：直接的东方面相/手相文化定位
    （不受微信审核约束）。
- 变体选择发生在**编译期**（uni-app 条件编译 + package.json 子路径导出），
  weixin-mp 包的源码中物理上不存在 direct 变体字符串——微信机器审核扫描的
  是包源码，不只是渲染出的界面。

## 2. 治理机制（结构化，非口头约定）

| 层 | 机制 | 位置 |
|---|---|---|
| 编译期 | repositioned/direct 子路径导出 + 条件编译导入 | `packages/i18n-content` exports, `apps/client/src/i18n/index.ts` |
| CI 文案 lint | `lintWeixinMpCopy` 对 repositioned 全部 key 扫描禁词表 | `packages/i18n-content/src/governance/` |
| 构建后验证 | 对 `dist/build/mp-weixin` 的 grep 禁词扫描 | 每次 mp 构建后执行（见 testing-strategy） |
| 运行时渲染验证 | miniprogram-automator 收集页面渲染文本再扫禁词 | `apps/client/e2e-mp/run.mjs` |
| AI 输出治理 | Harness Convergence（政策关键词 + 轻量模型复核 + 语气检查），fail-closed | `apps/core-api/src/harness/convergence/` |

禁词表（三语）唯一权威来源：`packages/i18n-content/src/governance/banned-terms.ts`。
新增用户可见文案 key 时必须更新全部 6 个 locale/variant 文件（TypeScript
类型强制）并通过 lint 测试。

## 3. AI 输出政策（对所有端生效）

`packages/schema/src/policy.ts` 定义七类禁止声明（版本化，
`CURRENT_POLICY_VERSION`）：医疗/健康诊断、决定论式命运断言、死亡/灾祸
预测、婚姻终结预测、财务承诺等。执行点：

1. 系统提示词内嵌政策文本（Constraint 层）——软约束；
2. Convergence 政策合规检查（关键词短路 + 政策模型复核）——硬约束；
3. 语气检查：低分兼容结果必须 constructiveClosing 建设性重构——硬约束；
4. 全部失败重试耗尽 → fail-closed，`output: null`，草稿仅存审计轨迹
   （`HarnessRun.attempts`），永不呈现给用户。

## 4. 数据合规（个人信息保护法 / 生物特征）

- 照片与面部/手部关键点视为敏感个人信息：上传前必须存在有效
  `ConsentRecord`（目的分项：photo_processing / biometric_landmark_derivation /
  ai_narrative_generation），无同意即 403。
- 留存：30 天自动到期（`retentionExpiresAt`），每小时清理任务先删对象存储
  **成功后**才软删数据库行并清空 `rawLandmarksRef`（删除失败下轮重试，
  绝不出现"库里没了但 OSS 还在"）。
- 手机号仅存 HMAC-SHA256 哈希（`User.phoneHash`），验证码仅存 SHA-256
  摘要且 5 分钟过期；支付回调中的 openid/买家标识入审计日志前脱敏。
- LLM 只接触几何特征 JSON（`HarnessContext`），类型签名上无法传入照片。

## 5. 微信小程序类目申报准备（Phase 3 交付物）

**建议类目**：
- 首选：工具 > 图片处理（AI 人像分析工具定位）
- 备选：娱乐 > 其他娱乐（性格测试娱乐定位；部分省份主体需补充说明）

**申报材料清单**：
1. 小程序名称「识己」与简介（全部走 repositioned 文案，简介草案见
   `packages/i18n-content/src/content/repositioned/zh-CN.ts` 的
   onboardingSubtitle）
2. 隐私保护指引：声明采集「摄像头/相册图片」「用户信息（手机号仅 App 端）」，
   用途=图片特征分析与内容生成，留存 30 天，可随时删除（对应 ConsentRecord/
   retention 实现，勿夸大或缩小）
3. 用户协议 + 娱乐性质免责声明（disclaimerFooter 已内嵌每个结果页）
4. 若启用支付：小程序主体需完成微信支付商户号绑定，商品描述统一
   「识己 · AI洞察额度」（`apps/core-api/src/modules/orders/skus.ts`）
5. 订阅消息模板申请：选用「服务进度提醒」类模板，字段 thing1=内容摘要，
   模板 id 配到 `WECHAT_MP_SUBSCRIBE_TEMPLATE_ID` + 客户端构建变量
   `VITE_WECHAT_SUBSCRIBE_TEMPLATE_ID`
6. 审核自查：提交前跑 `pnpm build:mp-weixin` + 禁词 grep + `pnpm test:mp`
   （需微信开发者工具），三项全绿再提审

**已知政策边界**：
- iOS 小程序客户端禁止虚拟商品支付 → 购买入口在 iOS MP 隐藏（已实现）
- 一次性订阅消息每次授权只能推一条 → 订阅在每次分析手势时重新请求（已实现）

## 6. 代码索引

- 文案变体与治理：`packages/i18n-content/`
- Harness 管线：`apps/core-api/src/harness/`
- 同意与留存：`apps/core-api/src/modules/consent/`
- 支付审计与脱敏：`apps/core-api/src/modules/orders/orders.service.ts`
- 小程序自动化：`apps/client/e2e-mp/run.mjs`
