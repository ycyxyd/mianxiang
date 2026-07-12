# 识己 / 面相 — AI 人像与掌纹特质洞察平台

基于中国传统相学理论（三庭五眼、十二宫、五行；手相三大主线、五行手型）的
AI 特质洞察应用。单人解读、手面相合参、多人关系匹配（7 种关系类型），
以 **harness engineering**（Context/Constraint/Convergence + fail-closed）
治理全部 AI 输出。支持中/英/德三语，目标平台：响应式 Web、微信小程序、
Android/iOS/HarmonyOS（Phase 5）。

## 快速开始

见 [docs/deployment-runbook.md](docs/deployment-runbook.md) §1。TL;DR：

```
pnpm install
docker compose up -d postgres redis
cp .env.example .env        # 填值；缺什么会精确报错
# vision-service: Python 3.12 venv + 两个 MediaPipe 模型（runbook 有命令）
cd apps/core-api && npx prisma migrate deploy && pnpm start:dev
cd apps/client && pnpm dev:h5
```

## 文档索引

| 文档 | 内容 |
|---|---|
| [docs/architecture.md](docs/architecture.md) | 系统架构、数据流、Harness 管线、关键不变量 |
| [docs/algorithm-theory.md](docs/algorithm-theory.md) | 理论→公式→代码映射与数值出处 |
| [docs/knowledge-base/physiognomy.md](docs/knowledge-base/physiognomy.md) | 面相理论知识库（含引用） |
| [docs/knowledge-base/palmistry.md](docs/knowledge-base/palmistry.md) | 手相理论知识库（含引用、关系加权表） |
| [docs/api-reference.md](docs/api-reference.md) | HTTP API 概览（权威契约在 packages/schema） |
| [docs/deployment-runbook.md](docs/deployment-runbook.md) | 本地/生产部署、环境变量矩阵、运维注意 |
| [docs/compliance-content-governance.md](docs/compliance-content-governance.md) | 小程序合规策略、治理机制、类目申报清单 |
| [docs/i18n-content-guide.md](docs/i18n-content-guide.md) | 三语双变体文案模型与新增流程 |
| [docs/testing-strategy.md](docs/testing-strategy.md) | 测试分层、对抗语料哲学、合规验证链 |
| [docs/payment-iap-design.md](docs/payment-iap-design.md) | Phase 4：Apple IAP / Play Billing 设计 |
| [CLAUDE.md](CLAUDE.md) | 项目不可协商规则（fail-closed、无 mock、468 拓扑等） |

## 仓库结构

```
apps/client          uni-app 客户端（H5/小程序/App），编译期文案变体隔离
apps/core-api        NestJS：auth/consent/captures/readings/compatibility/
                     orders+credits/push + Harness 管线 + Provider 抽象
apps/vision-service  FastAPI + MediaPipe（人脸468点/手部21点+掌纹CV）
packages/schema      zod 线上契约（唯一权威）
packages/rule-engine 纯确定性理论引擎（无 IO）
packages/config      env schema + fail-fast 加载
packages/i18n-content 三语 × 双变体文案 + 微信禁词治理
```

## 硬性原则（详见 CLAUDE.md）

- 交付代码零 mock/demo：全部真实 SDK，配置缺失 = 精确报错，绝不伪造成功
- Harness fail-closed：未通过四道 Convergence 检查的 AI 输出永不面向用户
- 正面框架是结构化强制（tone-checker），不是提示词请求
- weixin-mp 文案经编译期变体隔离 + 三道禁词扫描
