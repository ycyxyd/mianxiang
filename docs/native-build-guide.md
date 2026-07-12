# 原生 App 构建指南 (Android / iOS / HarmonyOS Next)

> Phase 5 执行手册。原生打包依赖 **HBuilderX**（DCloud 官方 IDE）与各平台
> 签名/开发者账号，这些无法在纯 CLI 环境完成——本文档给出完整的可复现步骤，
> 代码侧的准备（manifest、条件编译、平台适配层）已全部就绪。

## 1. 代码侧已就绪的部分

- 同一套 `apps/client` 源码：`currentSurface()` 已区分
  app-android / app-ios / app-harmony；API 网关、支付矩阵、注册系统按 surface
  生效（鸿蒙仅支付宝、App 端手机注册 + 高级功能门控）。
- `manifest.json`：应用名/描述、相机/相册/支付/推送模块、Android 最小化
  权限清单（无 READ_PHONE_STATE 等红旗项）、iOS 隐私用途描述
  （App Store 审核硬性要求）、minSdk 24 / targetSdk 34。
- 文案：App 端走 direct 变体（东方面相文化定位），无微信审核约束。

## 2. HBuilderX 打包步骤（Android/iOS）

1. HBuilderX ≥ 4.x 打开 `apps/client`，登录 DCloud 账号，
   manifest 可视化界面点「重新获取」生成 DCloud appid（唯一，不能手填）。
   **注意**：manifest 的 name/description 会内联进包括小程序在内的所有构建
   产物，所以仓库里保持 repositioned 文案（"识己"）；原生 App 的 direct
   品牌名「面相 · AI东方面相洞察」在云打包界面的"应用名称"处设置，
   不要改 manifest。
2. `发行 → 原生App-云打包`：
   - Android：上传 keystore（`keytool -genkeypair` 自建或使用公司签名），
     包名建议 `com.<company>.mianxiang`
   - iOS：Bundle ID + 证书/描述文件（Apple Developer 账号）
3. 环境变量：客户端构建注入 `VITE_API_BASE_URL=https://<生产域名>`
   （HBuilderX 自定义发行 或 CLI `uni build -p app` 前设置）。
4. 首包冒烟清单：游客会话 → 同意 → 拍照/相册 → 单人解读；手机号注册 →
   合参解读；两人匹配 7 关系模式；购买页渲染（支付方式=H5 通道，上店前
   必须切 IAP，见 §5）。

## 3. HarmonyOS Next

- uni-app x 的 `dev:mp-harmony` / HBuilderX「鸿蒙元服务/应用」通道编译；
  需 DevEco Studio + 华为开发者账号完成签名。
- 平台差异（代码已处理）：支付矩阵仅显示支付宝；推送后续接华为 Push Kit
  （JPush 的鸿蒙通道跟进极光 SDK 支持进度）。

## 4. 推送（JPush 客户端侧）

1. DCloud 插件市场引入极光官方插件（JG-JPush），云打包勾选。
2. 初始化后取 registrationId：
   ```ts
   // App 启动后（surface 为 app-* 时）
   const registrationId = /* JG-JPush 插件 API */;
   await registerPushSubscription({ token, channel: "jpush_device", deviceToken: registrationId, platform: currentSurface().replace("-", "_") });
   ```
   服务端 `/push/subscriptions` 与结果就绪扇出已就绪（见 architecture §6）。
3. 厂商通道（华为/小米/OPPO/vivo）在极光控制台配置，服务端无需改动。

## 5. 上店合规切换（阻断项）

- **Apple App Store / Google Play：额度购买必须切 IAP**，H5 支付入口不得
  在原生包内可达 — 完整设计见 `docs/payment-iap-design.md`（接口、幂等、
  退款冲正、沙箱回退都已设计好，实现随本阶段落地）。
- 国内安卓商店：按商店政策（华为强制 HMS IAP）。
- 隐私合规：应用内已有 ConsentRecord 流程；商店问卷按
  `compliance-content-governance.md` §4 的数据清单如实申报
  （摄像头/相册图片、面部与手部几何特征、手机号哈希）。

## 6. 已知限制

- 云打包产物的最终验证（真机冒烟）无法自动化在本仓库 CI 内完成；
  按 §2.4 清单人工执行并记录。
- uni-app x 原生渲染（nvue/uvue）未启用——当前页面为 webview 渲染，性能
  可接受；如需原生渲染再逐页迁移。
