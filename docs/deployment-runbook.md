# 部署运行手册 (Deployment Runbook)

## 1. 本地开发环境

前置：Node ≥22 + pnpm 11、Python 3.12（mediapipe 尚无 3.13+ wheel）、
Docker（Postgres/Redis）。

```powershell
pnpm install
# 数据库栈（本机 5432/5433 被占用时映射为 5434，见 docker-compose.yml 注释）
docker compose up -d postgres redis

# 配置
Copy-Item .env.example .env   # 按下文 §3 填值；缺失值会得到精确的报错指引

# vision-service（Windows 用 Astral CPython 3.12）
cd apps/vision-service
py -V:Astral/CPython3.12.9 -m venv .venv
.venv/Scripts/pip install -e ".[dev]"
curl -L -o models/face_landmarker.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
curl -L -o models/hand_landmarker.task https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
.venv/Scripts/uvicorn app.main:app --port 8001

# 数据库迁移 + core-api
cd apps/core-api
npx prisma migrate deploy && npx prisma generate
pnpm start:dev

# 客户端
cd apps/client
pnpm dev:h5           # Web
pnpm build:mp-weixin  # 小程序（微信开发者工具导入 dist/build/mp-weixin）
```

## 2. Fail-closed 行为速查

- core-api 启动时只强制 core + storage 配置；缺失 → 启动失败并列出**精确的
  变量名**。支付/短信/推送/微信登录按渠道在首次使用时校验（HTTP 503
  `configuration_required`）。
- vision-service 启动时强制两个模型文件存在，缺失时报错内含下载命令。
- 一切服务都没有 mock 降级路径——配置齐了才有真功能。

## 3. 环境变量清单（权威定义 `packages/config/src/env-schema.ts`）

| 域 | 变量 | 备注 |
|---|---|---|
| core | DATABASE_URL / REDIS_URL / JWT_SECRET(≥32) / VISION_SERVICE_URL / PORT / CONSENT_POLICY_VERSION / PUBLIC_API_BASE_URL / SIGNUP_FREE_CREDITS | PUBLIC_API_BASE_URL 生产必须公网可达（支付回调地址） |
| anthropic | ANTHROPIC_API_KEY / ANTHROPIC_NARRATIVE_MODEL / ANTHROPIC_POLICY_MODEL / HARNESS_MAX_ATTEMPTS | |
| storage | STORAGE_PROVIDER=oss\|cos + 对应四个密钥 | 阿里 OSS 主、腾讯 COS 备 |
| sms | ALIYUN_SMS_ACCESS_KEY_ID/SECRET/SIGN_NAME/TEMPLATE_CODE | 模板需含 code 参数 |
| wechat_mp | WECHAT_MP_APP_ID/SECRET | 小程序登录 |
| jpush | JPUSH_APP_KEY / JPUSH_MASTER_SECRET | 原生 App 推送 |
| weixin_subscribe | WECHAT_MP_APP_ID/SECRET + WECHAT_MP_SUBSCRIBE_TEMPLATE_ID | 客户端构建另需 VITE_WECHAT_SUBSCRIBE_TEMPLATE_ID |
| wechat_pay | MCH_ID / API_V3_KEY / APP_ID / PRIVATE_KEY_PATH(.pem) / CERT_SERIAL_NO | APIv3 |
| alipay | APP_ID / PRIVATE_KEY / PUBLIC_KEY / GATEWAY | 沙箱网关见 .env.example 注释 |
| vision | VISION_SERVICE_* | 前缀式，模型路径/阈值/端口 |

## 4. 生产部署（中国大陆）

1. **网络**：core-api 与 vision-service 同内网（landmarks 接口不对公网）；
   core-api 需 HTTPS 公网域名（ICP 备案）供支付回调
   `<PUBLIC_API_BASE_URL>/payments/{wechat,alipay}/notify`。
2. **镜像**：两个 Dockerfile（core-api node:22-slim 两段构建；vision-service
   python:3.12-slim + libgl1）；模型文件在镜像构建或启动时下载（不入 git）。
3. **数据库**：`prisma migrate deploy`（幂等，只跑未应用迁移）。
4. **商户配置**：
   - 微信支付：APIv3 密钥 + 商户私钥 pem + 证书序列号；回调域名加入商户平台白名单
   - 支付宝：应用私钥/支付宝公钥（RSA2）；沙箱验证后切正式网关
   - 支付宝沙箱验证流程：ALIPAY_GATEWAY 指向沙箱 → 创建订单 → 沙箱买家扫码
     → 验证 notify 落账（Order paid + 积分入账）→ 切正式
5. **小程序发布**：`pnpm build:mp-weixin` → 禁词 grep → `pnpm test:mp`
   （开发者工具）→ 上传体验版 → 提审（材料清单见
   compliance-content-governance.md §5）。
6. **监控要点**：HarnessRun fail_closed 比率（政策/模型回归信号）、
   支付 notify 签名拒绝计数（攻击信号）、retention 任务删除失败日志、
   402/403 转化漏斗。

## 5. 已知运维注意

- Windows 本机 Postgres 端口冲突：compose 映射 5434，DATABASE_URL 用
  `127.0.0.1`（localhost 解析 IPv6 会连不上 Docker 代理）。
- 微信 access_token 全局唯一：多实例部署时订阅消息 provider 的进程内 token
  缓存应升级为 Redis 共享缓存（当前单实例假设，代码注释已标注）。
- Prisma `migrate dev` 不支持非交互环境；CI/生产一律 `migrate deploy`。
