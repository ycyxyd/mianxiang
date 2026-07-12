# Phase 4 设计文档：应用商店内购（Apple IAP / Google Play Billing）

> 状态：设计评审稿（Phase 4 交付物）。按批准方案的要求，本阶段**只做设计、
> 不改运行时行为**；真实实现随 Phase 5 原生 App 落地。本文档定义接口边界、
> 数据流与合规约束，使 Phase 5 实现时不需要改动现有订单/积分模型。

## 1. 为什么必须接 IAP

Apple App Store 审核指南 3.1.1 与 Google Play 支付政策要求：App 内消费的
**数字商品/服务**（本应用的"分析额度"属于此类）必须走平台内购，不得引导到
第三方支付。现有微信/支付宝通道在原生 App 内只能用于实物或平台豁免场景——
因此 Android(国内渠道)/iOS 的额度购买在 Phase 5 切换为：

| 渠道 | 支付方式 |
|---|---|
| iOS App Store | Apple IAP（StoreKit 2） |
| Google Play | Play Billing |
| 国内安卓商店（华为/小米等） | 各商店计费 SDK 或微信/支付宝 H5（视商店政策，华为强制 HMS IAP） |
| HarmonyOS Next | 支付宝（现状）→ 华为 IAP（上架华为市场时） |
| Web / 微信小程序 | 维持现有微信支付/支付宝/JSAPI |

## 2. 架构原则：服务端收据验证是唯一记账依据

客户端的"购买成功"回调**永远不直接加积分**。与现有 WeChat/Alipay 通道的
webhook 模式对齐：

```
客户端 SDK 完成购买
   → 客户端把 收据/purchaseToken 交给 core-api
   → core-api 向 Apple/Google 服务端验证（真实 API，绝不本地解析了事）
   → 验证通过且未消耗 → 事务落账（Order paid + PaymentTransaction + CreditLedgerEntry）
   → 标记收据已消耗（Apple: transactionId 唯一表；Google: consume purchase）
```

## 3. 接口设计（复用现有 PaymentProvider 抽象）

新增两个 Provider 实现，接口签名与 `payment-provider.interface.ts` 对齐但
语义为「验证型」而非「发起型」：

```ts
// apps/core-api/src/providers/payment/apple-iap.provider.ts (Phase 5)
export class AppleIapProvider implements ReceiptPaymentProvider {
  kind = "apple_iap";
  // App Store Server API v2 (JWS): GET /inApps/v1/transactions/{transactionId}
  // 凭证：App Store Connect API key (ISSUER_ID / KEY_ID / P8 私钥)
  verifyTransaction(signedTransactionJws: string): Promise<PaymentNotification>;
  // App Store Server Notifications V2 (webhook, JWS 签名验证) → 退款/撤销处理
  verifyNotification(headers, body): Promise<PaymentNotification>;
}

// google-play-billing.provider.ts (Phase 5)
export class GooglePlayBillingProvider implements ReceiptPaymentProvider {
  kind = "google_play";
  // androidpublisher v3: purchases.products.get(packageName, productId, token)
  // 凭证：服务账号 JSON（GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_PATH）
  verifyPurchase(productId: string, purchaseToken: string): Promise<PaymentNotification>;
  // Real-time developer notifications (Pub/Sub) → 退款/撤销处理
}
```

新端点（SessionGuard 保护）：

- `POST /orders/iap/apple/redeem` `{ signedTransactionJws }`
- `POST /orders/iap/google/redeem` `{ productId, purchaseToken }`
- Webhook（无会话，签名即认证，与微信/支付宝 notify 同模式）：
  `POST /payments/apple/notifications`、`POST /payments/google/rtdn`

## 4. 数据模型映射（无需迁移）

现有模型已预留：`PaymentProvider` 枚举含 `apple_iap` / `google_play`；
`Order.tradeNo` 对应 IAP 的 originalTransactionId / orderId(GPA...)；
`PaymentTransaction.providerRef` 存平台交易号并靠 `orderId @unique` 保证
幂等；积分照常走 `CreditLedgerEntry(reason=purchase)`。

SKU 映射：商店后台的 productId 采用 `credits.single/bundle5/bundle20`
与 `skus.ts` 一一对应；价格在商店侧配置（IAP 定价由平台价格表决定，
`amountCents` 仅用于对账参考，不参与 IAP 校验）。

## 5. 必须处理的边界情形

1. **重复兑换**：同一 transactionId/purchaseToken 二次提交 → 幂等返回已入账
   （复用 PaymentTransaction 唯一约束 + P2002 处理模式）。
2. **退款/撤销**：Apple Notifications V2 `REFUND` / Google RTDN voided →
   写 `CreditLedgerEntry(delta<0, reason=refund_reversal, orderId)`，余额可为
   负（用户已消费的额度不追回结果，只冻结后续消费）。
3. **沙箱与生产**：Apple 验证需先打生产 API、收 21007 类错误再退回沙箱 API
   （StoreKit 测试收据）；环境判定不得写死。
4. **配置缺失**：无 App Store Connect key / 服务账号 JSON 时，Provider 构造
   即抛 `ConfigurationRequiredError`（与全项目 fail-closed 规则一致）。
5. **平台矩阵更新**：`PLATFORM_PAYMENT_MATRIX` 在 Phase 5 改为
   app-ios → apple_iap、app-android → google_play/商店渠道，H5 流从原生 App
   的购买页移除（合规要求，不能并存引导）。

## 6. 新增环境变量（Phase 5 生效，先行登记到 .env.example）

```
APPLE_IAP_ISSUER_ID=            # App Store Connect API
APPLE_IAP_KEY_ID=
APPLE_IAP_PRIVATE_KEY_PATH=     # .p8
APPLE_IAP_BUNDLE_ID=
GOOGLE_PLAY_PACKAGE_NAME=
GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_PATH=
```

## 7. 验收标准（Phase 5 实现时）

- 单元：两个 Provider 对（伪造签名 / 重复兑换 / 退款通知）的拒绝与幂等测试
- 沙箱端到端：TestFlight/内测轨道真实购买 → 额度入账 → 退款 → 余额冲正
- 静态检查：原生 App 构建内不含微信/支付宝购买入口的可达路径
