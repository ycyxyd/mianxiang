import type { SupportedLocale } from "../types.js";

/**
 * Terms WeChat Mini Program content review treats as 封建迷信/算命类 content
 * (fortune-telling, divination, physiognomy, fate-matching) or as requests
 * for sensitive personal data (birth date/time for fortune-telling). Any of
 * these appearing in weixin-mp surface copy is a rejection/ban risk — see
 * docs/compliance-content-governance.md.
 */
export const WEIXIN_MP_BANNED_TERMS: Record<SupportedLocale, string[]> = {
  "zh-CN": [
    "算命",
    "看相",
    "面相",
    "占卜",
    "姻缘",
    "测算命运",
    "命理",
    "生辰八字",
    "八字",
    "风水",
    "转运",
    "消灾",
  ],
  en: ["fortune telling", "fortune-telling", "face reading", "physiognomy", "divination", "destiny matching", "clairvoyance"],
  de: ["wahrsagen", "wahrsagerei", "physiognomie", "schicksal", "weissagung", "hellsehen"],
};
