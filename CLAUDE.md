# mianxiang — project rules

See `C:\Users\ycyxy\.claude\plans\unified-jumping-book.md` for the full approved implementation plan (architecture, phased roadmap, decisions).

## Non-negotiable rules

- **No mock/demo/dummy integrations in delivered code.** Every external service (Anthropic, WeChat, Alipay, JPush, Aliyun OSS/SMS) must use its real SDK, configured via environment variables (see `.env.example`). If required config is missing, the code must fail closed with a clear `ConfigurationRequiredError` (Node, `@mianxiang/config`) or `RuntimeError` (Python, `app/config.py`) — never a silently-faked success path. Mocks are allowed only inside test files.
- **Harness pipeline is fail-closed.** `apps/core-api/src/harness/harness.pipeline.ts` never returns an AI-generated reading/compatibility report that hasn't passed all four Convergence checks (schema, citation, policy compliance, tone). After `HARNESS_MAX_ATTEMPTS` retries, it returns `status: "fail_closed"` and `output: null` — do not change this to return a best-effort draft.
- **Positive framing is structurally enforced, not just prompted.** The Convergence `ToneChecker` rejects blunt negative language and requires a constructive reframe for low compatibility scores. Do not weaken these checks to "pass more often" — if the model keeps failing them, fix the prompt, not the checker.
- **WeChat Mini Program copy must stay compliance-clean.** Any user-facing string rendered on the `weixin-mp` surface must go through `@mianxiang/i18n-content`'s `resolveCopy(locale, "weixin-mp")` (repositioned variant) and pass `lintWeixinMpCopy` — never hardcode 算命/面相/占卜/姻缘 or equivalent terms into weixin-mp UI. Web/App surfaces may use direct physiognomy framing.
- **468-point landmark topology.** `apps/vision-service` truncates MediaPipe's raw 478-point output (468 base mesh + 10 iris points) to the first 468 before returning — the entire rule-engine's landmark indices (`packages/rule-engine/src/geometry/landmark-indices.ts`) assume the classic 468-point topology. Do not remove that truncation.

## Environment notes

- `apps/vision-service` requires **Python 3.12** (mediapipe does not yet publish wheels for 3.13/3.14 as of this writing). Its venv is created with `py -V:Astral/CPython3.12.9 -m venv .venv`, not the system default `python`.
- `apps/vision-service/models/face_landmarker.task` is not committed (see `.gitignore`) — download it per `.env.example`'s comment / `app/config.py`'s error message before running the service locally.
- Monorepo packages are ESM (`"type": "module"`); relative imports use explicit `.js` extensions even in `.ts` source (matches `moduleResolution: "Bundler"` + Node ESM runtime resolution).

## Where things live

- Theory engine (三庭五眼/十二宫/五行/compatibility): `packages/rule-engine`
- Wire contracts (zod): `packages/schema`
- Env config + fail-fast loader: `packages/config`
- i18n content + WeChat compliance governance lint: `packages/i18n-content`
- Harness pipeline (Context/Constraint/Convergence): `apps/core-api/src/harness`
- Facial landmark extraction (real MediaPipe): `apps/vision-service`
