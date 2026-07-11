/**
 * Variant-scoped entry point: pulls ONLY the repositioned (WeChat-compliant)
 * copy. The weixin-mp client build imports this entry via uni-app
 * conditional compilation so the direct-framing variant's strings
 * (算命/面相/占卜/姻缘 wording) never appear anywhere in the compiled
 * mini-program package — WeChat machine review scans bundle source, not
 * just rendered UI. Do not import ./resolver.js (which bundles both
 * variants) from any code path that can end up in an MP build.
 */
import type { CopyKeys, SupportedLocale } from "./types.js";
import { content as zhCN } from "./content/repositioned/zh-CN.js";
import { content as en } from "./content/repositioned/en.js";
import { content as de } from "./content/repositioned/de.js";

const COPY: Record<SupportedLocale, CopyKeys> = { "zh-CN": zhCN, en, de };

export function copyFor(locale: SupportedLocale): CopyKeys {
  return COPY[locale];
}

export type { CopyKeys, SupportedLocale, PlatformSurface } from "./types.js";
