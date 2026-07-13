# 测试策略 (Testing Strategy)

## 1. 分层与现状

| 层 | 工具 | 位置 | 当前规模 |
|---|---|---|---|
| 契约/单元（TS 包） | vitest | packages/{schema,config,rule-engine,i18n-content} | schema 9 · config 5 · rule-engine 33 · i18n 3 |
| core-api 单元 | vitest | apps/core-api/src/**/*.test.ts | 73 |
| core-api HTTP E2E | vitest（`pnpm test:e2e`，需 docker Postgres/Redis） | apps/core-api/test/e2e | 9（真实应用+真库；断言 fail-closed 配置契约） |
| vision-service | pytest（含整机 HTTP 集成，真实双模型推理） | apps/vision-service/tests | 23 |
| Web E2E（UI 冒烟） | Playwright (Pixel 7, zh-CN) | apps/client/e2e | 10 |
| Web E2E（全栈） | Playwright，`E2E_FULL_STACK=1` 门控 | apps/client/e2e/*.fullstack.* | 真实后端链路 |
| 小程序自动化 | miniprogram-automator | apps/client/e2e-mp/run.mjs | 3 场景（需微信开发者工具） |

运行：各包 `pnpm test`；客户端 `pnpm --filter @mianxiang/client test`
（ui-smoke）/ `test:mp`；vision `.venv/Scripts/python -m pytest`。

## 2. 测试哲学

1. **mock 只允许出现在测试文件中，且只 mock 外部边界**（Anthropic SDK、
   支付/短信/推送网关、Prisma、Redis、fetch）。业务逻辑永远真实执行。
2. **对抗性语料回归**（`test/fixtures/harness-adversarial/`）：医疗声明、
   决定论命运、伪造引用、直白负面裁决、无建设性收尾、畸形 JSON——每类都有
   "必须被 Convergence 拒绝"的用例；放宽任何检查都会让这些用例红掉
   （这是"不许为了通过率削弱检查器"规则的机械化）。
3. **fail-closed 是被测行为**：管线耗尽重试后 output=null、草稿只进审计；
   积分在 fail-closed 时冲正；配置缺失报精确变量名——都有直接断言。
4. **金钱路径全幂等断言**：重复/并发支付通知只落账一次、金额不符拒绝、
   回调脱敏（"secret-openid 不得出现在持久化 JSON"是字面断言）。
5. **几何用解析基准**：合成关键点按精确比例构造（理想脸 1/3、1/5；参数化
   合成手），断言到小数点后 6 位，而不是"跑通了就行"。
6. **诚实优先于召回**：掌纹提取对空白手掌必须全部 detected=false（曾抓出
   CLAHE 噪声假阳性并以 clarity 下限修复——该回归用例保留）。

## 3. 合规验证链（每次小程序发版必跑）

1. `pnpm --filter @mianxiang/i18n-content test` —— shipped 文案禁词 lint
2. `pnpm build:mp-weixin` 后对 `dist/build/mp-weixin` 全量 grep 禁词
3. `pnpm test:mp` —— 真实开发者工具中对**渲染文本**再扫一遍 + UI 冒烟
4. 人工：提审材料对照 `compliance-content-governance.md` §5 清单

## 4. 全栈/沙箱验证（需真实凭证）

- 单人/合参/两人匹配 happy path：需 ANTHROPIC_API_KEY + OSS 凭证
  （`E2E_FULL_STACK=1` 套件；vision-service 与 Postgres 本地即可）。
- 支付：支付宝沙箱网关端到端（下单→沙箱支付→notify 落账→余额增加）；
  微信支付需商户号，用 APIv3 平台的回调重放做验签负例。
- 短信：阿里云测试签名模板发真实验证码，验证限流 429 路径。
- Playwright fullstack 与手动步骤见 `deployment-runbook.md`。

## 5. 已知缺口（诚实清单）

- 掌纹 CV 阈值仅经合成图像验证，待真实掌照标定样本集回归。
- compatibility 的推送通知未接（readings 已接）；接入时补 fan-out 断言。
- 采集失败提示为 zh 单语（i18n-content-guide §5）。
- 原生 App（Phase 5）构建后需补各端冒烟与 IAP 沙箱用例
  （payment-iap-design.md §7）。
