import type { ContentVariant, CopyKeys, PlatformSurface, SupportedLocale } from "./types.js";
import { content as repositionedZhCN } from "./content/repositioned/zh-CN.js";
import { content as repositionedEn } from "./content/repositioned/en.js";
import { content as repositionedDe } from "./content/repositioned/de.js";
import { content as directZhCN } from "./content/direct/zh-CN.js";
import { content as directEn } from "./content/direct/en.js";
import { content as directDe } from "./content/direct/de.js";

const REPOSITIONED: Record<SupportedLocale, CopyKeys> = {
  "zh-CN": repositionedZhCN,
  en: repositionedEn,
  de: repositionedDe,
};

const DIRECT: Record<SupportedLocale, CopyKeys> = {
  "zh-CN": directZhCN,
  en: directEn,
  de: directDe,
};

/** Only weixin-mp uses the repositioned (compliance-safe) copy variant — every
 *  other surface is not subject to WeChat's content review and uses direct
 *  Chinese-physiognomy framing. See packages/i18n-content/src/governance/. */
export function variantForSurface(surface: PlatformSurface): ContentVariant {
  return surface === "weixin-mp" ? "repositioned" : "direct";
}

export function resolveCopy(locale: SupportedLocale, surface: PlatformSurface): CopyKeys {
  const variant = variantForSurface(surface);
  return variant === "repositioned" ? REPOSITIONED[locale] : DIRECT[locale];
}

export const ALL_CONTENT_SETS: { variant: ContentVariant; locale: SupportedLocale; copy: CopyKeys }[] = [
  ...Object.entries(REPOSITIONED).map(([locale, copy]) => ({
    variant: "repositioned" as const,
    locale: locale as SupportedLocale,
    copy,
  })),
  ...Object.entries(DIRECT).map(([locale, copy]) => ({
    variant: "direct" as const,
    locale: locale as SupportedLocale,
    copy,
  })),
];
