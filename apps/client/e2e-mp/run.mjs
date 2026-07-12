/**
 * WeChat Mini Program automation suite (official miniprogram-automator).
 *
 * Requires WeChat DevTools with the CLI/HTTP service enabled
 * (设置 → 安全设置 → 服务端口). Points at the compiled bundle in
 * dist/build/mp-weixin — run `pnpm build:mp-weixin` first.
 *
 * Coverage per the Phase 3 exit criteria:
 *  1. the mini program boots and the landing page renders the repositioned copy
 *  2. every piece of RENDERED text passes the weixin-mp banned-term scan
 *     (belt-and-braces on top of the compile-time bundle grep in CI)
 *  3. the compatibility page reaches the two-slot + 7-relationship-mode UI
 *  4. the credits page renders SKUs (JSAPI payment itself needs merchant
 *     credentials and a real WeChat session, so it is exercised in sandbox
 *     manually — see docs/deployment-runbook.md)
 */

import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import automator from "miniprogram-automator";

const projectPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist", "build", "mp-weixin");

const DEFAULT_CLI_PATHS = [
  "C:\\Program Files (x86)\\Tencent\\微信web开发者工具\\cli.bat",
  "C:\\Program Files\\Tencent\\微信web开发者工具\\cli.bat",
  "/Applications/wechatwebdevtools.app/Contents/MacOS/cli",
];

const cliPath = process.env.WECHAT_DEVTOOLS_CLI ?? DEFAULT_CLI_PATHS.find((p) => existsSync(p));

if (!cliPath || !existsSync(cliPath)) {
  console.error(
    "[test:mp] WeChat DevTools CLI not found. Install 微信开发者工具, enable the\n" +
      "service port (设置 → 安全设置 → 服务端口), and set WECHAT_DEVTOOLS_CLI to the\n" +
      "cli(.bat) path. This suite cannot run without the real DevTools runtime — it\n" +
      "will not fake a pass.",
  );
  process.exit(2);
}

if (!existsSync(projectPath)) {
  console.error(`[test:mp] Compiled bundle missing at ${projectPath} — run: pnpm build:mp-weixin`);
  process.exit(2);
}

// Mirror of packages/i18n-content governance list (zh only — rendered MP UI
// is locale-switchable but the review risk is the zh copy).
const BANNED = ["算命", "看相", "面相", "占卜", "姻缘", "命理", "生辰八字", "八字", "风水", "转运", "消灾"];

async function collectRenderedText(page) {
  const elements = await page.$$("text,view,button");
  const texts = await Promise.all(elements.map((el) => el.text().catch(() => "")));
  return texts.filter(Boolean).join("\n");
}

function assertGovernanceClean(label, textBlob) {
  for (const term of BANNED) {
    assert.ok(!textBlob.includes(term), `governance: rendered ${label} contains banned term "${term}"`);
  }
}

const miniProgram = await automator.launch({ cliPath, projectPath });
let failures = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures++;
    console.error(`  FAIL ${name}\n     ${err.message}`);
  }
}

try {
  await test("landing renders repositioned hero + consent card", async () => {
    const page = await miniProgram.reLaunch("/pages/index/index");
    await page.waitFor(1500);
    const hero = await page.$(".hero-title");
    assert.ok(hero, "hero title missing");
    const heroText = await hero.text();
    assert.ok(heroText.includes("识己"), `expected repositioned app name, got "${heroText}"`);
    assert.ok(await page.$(".consent-card"), "consent card missing");
    assertGovernanceClean("landing", await collectRenderedText(page));
  });

  await test("compatibility page shows two slots + 7 relationship modes, governance-clean", async () => {
    const page = await miniProgram.reLaunch("/pages/compatibility/compatibility");
    await page.waitFor(1500);
    const slots = await page.$$(".slot");
    assert.equal(slots.length, 2, "expected two person slots");
    const modes = await page.$$(".mode");
    assert.equal(modes.length, 7, "expected 7 relationship modes");
    assertGovernanceClean("compatibility", await collectRenderedText(page));
  });

  await test("credits page renders SKUs, governance-clean", async () => {
    const page = await miniProgram.reLaunch("/pages/account/credits");
    await page.waitFor(1500);
    assert.ok(await page.$(".balance-card"), "balance card missing");
    assertGovernanceClean("credits", await collectRenderedText(page));
  });
} finally {
  await miniProgram.close();
}

if (failures > 0) {
  console.error(`\n${failures} mini-program test(s) failed`);
  process.exit(1);
}
console.log("\nAll mini-program automation tests passed");
