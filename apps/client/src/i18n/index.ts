// Variant selection happens at COMPILE time via uni-app conditional
// compilation, not runtime: the weixin-mp build imports only the
// repositioned entry, so the direct-framing variant's strings
// (算命/面相/占卜/姻缘 wording) are never present anywhere in the compiled
// mini-program package — WeChat machine review scans bundle source, not
// just rendered UI. Never import "@mianxiang/i18n-content" (the full
// resolver) from client code; it would bundle both variants.
// #ifdef MP-WEIXIN
import { copyFor, type CopyKeys, type PlatformSurface, type SupportedLocale } from "@mianxiang/i18n-content/repositioned";
// #endif
// #ifndef MP-WEIXIN
import { copyFor, type CopyKeys, type PlatformSurface, type SupportedLocale } from "@mianxiang/i18n-content/direct";
// #endif
export type { CopyKeys };

export function currentSurface(): PlatformSurface {
  // #ifdef MP-WEIXIN
  return "weixin-mp";
  // #endif
  // #ifdef APP-ANDROID
  return "app-android";
  // #endif
  // #ifdef APP-IOS
  return "app-ios";
  // #endif
  // #ifdef APP-HARMONY
  return "app-harmony";
  // #endif
  // #ifdef H5
  return "web";
  // #endif
  return "web";
}

const SUPPORTED: SupportedLocale[] = ["zh-CN", "en", "de"];

export function detectLocale(): SupportedLocale {
  const stored = uni.getStorageSync("mx-locale") as string;
  if (SUPPORTED.includes(stored as SupportedLocale)) return stored as SupportedLocale;

  const system = uni.getSystemInfoSync().language ?? "zh-CN";
  if (system.startsWith("zh")) return "zh-CN";
  if (system.startsWith("de")) return "de";
  return "en";
}

export function setLocale(locale: SupportedLocale): void {
  uni.setStorageSync("mx-locale", locale);
}

export function useCopy(): CopyKeys {
  return copyFor(detectLocale());
}
