/** Variant-scoped entry point for the direct Chinese-physiognomy framing —
 *  used by Web/App/HarmonyOS builds, which are not subject to WeChat review.
 *  See entry-repositioned.ts for why these are separate entries. */
import type { CopyKeys, SupportedLocale } from "./types.js";
import { content as zhCN } from "./content/direct/zh-CN.js";
import { content as en } from "./content/direct/en.js";
import { content as de } from "./content/direct/de.js";

const COPY: Record<SupportedLocale, CopyKeys> = { "zh-CN": zhCN, en, de };

export function copyFor(locale: SupportedLocale): CopyKeys {
  return COPY[locale];
}

export type { CopyKeys, SupportedLocale, PlatformSurface } from "./types.js";
