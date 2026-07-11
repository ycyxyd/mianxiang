import { REPOSITIONED_LOCALES_FOR_CLI } from "./cli-data.js";
import { lintWeixinMpCopy } from "./lint.js";

let hasViolations = false;

for (const { locale, copy } of REPOSITIONED_LOCALES_FOR_CLI) {
  const violations = lintWeixinMpCopy(locale, copy);
  if (violations.length > 0) {
    hasViolations = true;
    console.error(`\n[governance] ${violations.length} violation(s) in weixin-mp/${locale}:`);
    for (const v of violations) {
      console.error(`  - key "${v.key}" contains banned term "${v.term}": "${v.text}"`);
    }
  }
}

if (hasViolations) {
  console.error("\nweixin-mp copy governance check FAILED.");
  process.exit(1);
} else {
  console.log("weixin-mp copy governance check passed — no banned terms found.");
}
