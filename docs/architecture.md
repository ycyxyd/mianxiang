# 系统架构 (Architecture)

## 1. 总览

```
┌─────────────────────────────────────────────────────────────────┐
│  apps/client (uni-app, Vue3+TS)                                 │
│  H5(Web响应式) · 微信小程序 · App(Android/iOS/Harmony, Phase 5)   │
│  编译期文案变体隔离: repositioned(MP) / direct(其他)              │
└──────────────┬──────────────────────────────────────────────────┘
               │ HTTPS (Bearer JWT)
┌──────────────▼──────────────────────────────────────────────────┐
│  apps/core-api (NestJS)                                         │
│  auth(游客/手机OTP/微信登录) · consent · captures · readings     │
│  compatibility · orders/credits · push · payments-notify        │
│  ┌───────────────────────────────────────────────┐              │
│  │ Harness Pipeline (Context→Constraint→Convergence) │           │
│  │  · Context: 特征JSON, 冻结, 审计落库              │           │
│  │  · Constraint: Anthropic tool-use 强约束          │           │
│  │  · Convergence: schema→引用→政策→语气, fail-closed│           │
│  └───────────────────────────────────────────────┘              │
│  providers/: storage(OSS/COS) sms(Aliyun) push(JPush/微信订阅)   │
│              payment(微信APIv3/支付宝RSA2)                       │
└───────┬───────────────┬─────────────────┬───────────────────────┘
        │ multipart      │ SQL             │ HTTPS
┌───────▼────────┐ ┌────▼─────┐ ┌─────────▼─────────────┐
│ vision-service │ │ Postgres │ │ 外部: Anthropic API    │
│ (FastAPI+      │ │ (Prisma) │ │ 微信/支付宝/阿里云/极光 │
│  MediaPipe)    │ │ + Redis  │ └───────────────────────┘
│ /v1/landmarks  │ └──────────┘
│ /v1/palm-      │
│    landmarks   │
└────────────────┘
```

Monorepo（pnpm workspace）：`apps/{client,core-api,vision-service}` +
`packages/{schema,rule-engine,config,i18n-content}`。全部 ESM，`.ts` 源内
相对导入带显式 `.js` 后缀。

## 2. 数据流：单人解读（手面相合参）

1. 客户端取得会话（游客 / 手机OTP / 小程序微信登录）→ 同意授权
   （ConsentRecord，无同意上传即 403）。
2. `POST /captures`（multipart，`kind=face|palm`）→ 质量闸（尺寸/清晰度）
   → vision-service 真实 MediaPipe 推理（人脸 468 点截断 / 手部 21 点 +
   掌纹 CV 提取）→ rule-engine 计算确定性特征 → zod 再验证 →
   照片上传 OSS/COS → `FaceCapture` + `LandmarkFeatureSnapshot` 落库
   （30 天留存期）。
3. `POST /readings`（可选 `palmCaptureId`）→ 积分预扣（Serializable 事务）
   → Harness 管线（见 §3）→ `HarnessRun`（完整审计）+ `Reading` 落库
   → fail-closed 时积分冲正 → 成功时 push 结果就绪通知（fire-and-forget）。
4. 两人匹配同理（`POST /compatibility`，7 种关系类型，掌照成对可选）。

**关键不变量**：LLM 只见特征 JSON（`HarnessContext` 类型签名上无法传照片）；
余额恒等于 `SUM(CreditLedgerEntry.delta)`；未过 Convergence 的 AI 输出永不
落到用户可读字段。

## 3. Harness 管线（harness engineering 落地）

`apps/core-api/src/harness/`：

- **Context** (`context/context-builder.service.ts`)：只接受已验证的
  FeatureSnapshot/PalmFeatureSnapshot DTO，输出 `Object.freeze` 的
  `HarnessContext`，每个特征带稳定 `featureRef`；两人匹配时附加规则引擎的
  兼容性信号 + 关系加权总分（`compatibility.overall_weighted`）。全量写入
  `HarnessRun.contextPayload`。
- **Constraint** (`constraint/`)：系统提示词内嵌政策文本（七类禁止声明、
  正面基调、强制引用要求、重试反馈块）；Anthropic 调用用 tool-use
  `tool_choice` 强制结构化输出（`emit_reading` / `emit_compatibility_report`
  JSON Schema 派生自 `@mianxiang/schema` zod 契约）。
- **Convergence** (`convergence/`)：四道检查按序执行——
  1. schema 校验（zod）
  2. 引用校验（citation-validator：`sourceFeatureRefs` 必须存在于实际发送
     的 Context 中，防编造）
  3. 政策合规（关键词扫描短路 → 轻量政策模型复核）
  4. 语气检查（tone-checker：低信号分必须建设性重构，负面裁决词拒绝）

  任一失败 → 带失败原因重试（≤ `HARNESS_MAX_ATTEMPTS`=3）→ 耗尽则
  **fail-closed**：`status:"fail_closed"`, `output:null`，草稿仅在
  `HarnessRun.attempts` 审计轨迹中。

## 4. Provider 抽象与 fail-closed 配置

`packages/config`：按 provider 域拆分的 zod schema
（core/anthropic/storage/sms/push/jpush/weixin_subscribe/wechat_pay/alipay/
wechat_mp），缺失变量抛 `ConfigurationRequiredError` 并**精确列出缺哪几个**。

两种失败时机（有意区分）：
- **启动即失败**：core（DB/Redis/JWT/vision URL）与 storage——核心链路缺配
  置不允许启动（`main.ts` 捕获后打印指引 exit(1)）。
- **首次使用失败**：支付渠道/SMS/推送/微信登录——按渠道独立可选（只开通
  支付宝的商户可以正常跑），惰性构造，错误经 `ConfigurationErrorFilter`
  映射为结构化 `configuration_required` 响应，客户端渲染明确配置指引。

任何情况下都不存在伪造成功路径（全局规则）。

## 5. 身份与高级功能门控

| 端 | 身份 | 说明 |
|---|---|---|
| weixin-mp | 微信登录（jscode2session → openid/unionid） | 无独立注册系统；unionid 可跨端并账 |
| Web/App | 游客会话 → 手机号+短信OTP 注册升级 | 游客升级原地保留数据；高级功能（手面相合参）需注册 |

JWT 携带 `registered` 声明；`registration_required`(403) /
`insufficient_credits`(402) 由客户端路由到注册页/购买页。

## 6. 支付与积分

- 渠道矩阵（`PLATFORM_PAYMENT_MATRIX`）：weixin-mp→JSAPI；web→支付宝页面版
  +微信H5；app→H5 双通道（Phase 5 切 IAP，见 payment-iap-design.md）；
  harmony→仅支付宝。iOS 小程序客户端隐藏购买（平台政策）。
- 订单：`tradeNo`（≤32 位，微信约束）为对外交易号；异步通知必须过签名验证
  （微信 APIv3 平台证书 / 支付宝 RSA2）+ 金额比对 + 幂等落账
  （PaymentTransaction.orderId 唯一约束兜底并发重复投递）。
- 积分账本：`CreditLedgerEntry` 只追加，余额=SUM(delta)；
  signup_grant → purchase → reading/compatibility_consumed → refund_reversal
  全链路可审计；消费在 Serializable 事务中检查余额。

## 7. 持久化模型（见 prisma/schema.prisma）

User / ConsentRecord / FaceCapture(kind=face|palm) /
LandmarkFeatureSnapshot(derivedFeatures 按 kind 存 face 或 palm 契约) /
Reading(+palmSnapshotId) / CompatibilityReport(7 种 RelationshipMode,
±palm snapshot 链接) / HarnessRun / AuditPolicyVersion / Order(tradeNo) /
PaymentTransaction / CreditLedgerEntry / PushSubscription。

## 8. 已知边界与后续

- vision-service 掌纹线为经典 CV 提取，检不出即 `detected=false`（诚实降级）；
  阈值随真实照片数据调优。
- 群体（>2 人）匹配为后续扩展：设计上按两两配对聚合，模型无需变更。
- 原生 App 构建（uni-app x）与 IAP 实装归 Phase 5。
