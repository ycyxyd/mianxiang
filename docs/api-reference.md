# API 参考 (core-api + vision-service)

所有 core-api 请求/响应契约的唯一权威来源是 `packages/schema`（zod）；
本文档为人读概览。鉴权：`Authorization: Bearer <JWT>`（下表标 🔒）。
错误格式：结构化 JSON；配置缺失统一为
`{ error:"configuration_required", provider, message }`（HTTP 503）。

## 认证 /auth

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | /auth/guest | 游客会话。body `{locale?}` → `{token,userId}`；发放注册赠送额度 |
| POST | /auth/wechat/login | 小程序登录。`{code}`(uni.login) → `{token,userId,registered:true}`；jscode2session 真验证，unionid 自动并账 |
| POST | /auth/otp/request | `{phone}`（中国大陆手机号）→ `{cooldownSeconds}`；阿里云短信真实发送；限流 60s/次、5 条/小时（429） |
| POST | /auth/otp/verify | `{phone,code}`（可带游客 Bearer 原地升级）→ `{token,userId,registered:true}`；5 次错误作废验证码 |

## 同意与留存 /consent 🔒

| POST | /consent | `{purposes:[...]}` → `{consentRecordIds}` |
| DELETE | /consent/:id | 撤回；后续上传被拒，留存任务照常清理 |

## 采集 /captures 🔒

`POST /captures` multipart：`file`(≤10MB, jpeg/png/webp) +
`consentRecordId` + `platformSurface` + `captureSource` + `kind=face|palm`
→ `{captureId,snapshotId}`。

422 错误码：`no_face_detected` / `multiple_faces_detected` /
`no_hand_detected` / `multiple_hands_detected` / `low_quality`（带中文提示）。

## 解读 /readings 🔒

- `POST /readings` `{captureId, palmCaptureId?, locale, platformSurface}`
  → `{readingId, status: succeeded|failed_closed, output|null}`
  - 消耗 1 额度（不足→402 `{error:"insufficient_credits",balance,required}`；
    fail-closed 自动冲正）
  - `palmCaptureId`（手面相合参）在非 weixin-mp 端需注册会话
    （403 `{error:"registration_required"}`）
  - output 契约：`readingOutputSchema`（3–8 条 trait，每条必须引用
    sourceFeatureRefs）
- `GET /readings/:id`

## 两人匹配 /compatibility 🔒

- `POST /compatibility` `{captureIdA, captureIdB, palmCaptureIdA?,
  palmCaptureIdB?, relationshipMode, locale, platformSurface?}`
  - relationshipMode ∈ new_acquaintance|friend|colleague|classmate|romantic|
    spouse|sibling
  - 掌照必须成对（400）；消耗 2 额度；两张 capture 必须属于请求用户
  - output：维度数组（wuxing_cycle/santing_balance/temperament_complement
    [/wuxing_hand_cycle]）+ 必有的 constructiveClosing
- `GET /compatibility/:id`

## 额度与订单 🔒

| GET | /credits | → `{balance}` |
| GET | /payments/options?surface= | → `{surface,channels,skus}`（平台支付矩阵） |
| POST | /orders | `{sku,provider,flow,payerOpenId?}` → `{orderId,tradeNo,credentials}`；JSAPI 的 openid 服务端自动解析 |
| GET | /orders/:id | 订单状态 |

`credentials.payload`：JSAPI→wx.requestPayment 参数集；H5→`h5_url`；
支付宝→`cashier_url`。

## 支付回调（无会话，签名即认证）

| POST | /payments/wechat/notify | APIv3 验签+AES-GCM 解密；应答 `{code:"SUCCESS"}` |
| POST | /payments/alipay/notify | RSA2 checkNotifySignV2；应答文本 `success` |

幂等：重复/并发投递收敛为一次落账；金额与订单不符拒绝入账。

## 推送 /push 🔒

| POST | /push/subscriptions | `{channel: jpush_device|weixin_subscribe_msg, token?, platform}`；weixin 的 openid 服务端取自登录身份 |
| DELETE | /push/subscriptions/:id | 停用 |

## vision-service（内部，core-api 专用）

| POST | /v1/landmarks | multipart file → `{status, landmarks:{points[468],...}}` |
| POST | /v1/palm-landmarks | multipart file → `{status, landmarks:{points[21],handedness,...}, lines:[{line,detected,lengthRatio,clarityScore}×4]}` |
| GET | /health | `{status,model_version}` |

pydantic 模型镜像 `packages/schema`（camelCase 别名）。
