import type { CopyKeys, SupportedLocale } from "../types.js";
import { content as repositionedZhCN } from "../content/repositioned/zh-CN.js";
import { content as repositionedEn } from "../content/repositioned/en.js";
import { content as repositionedDe } from "../content/repositioned/de.js";

export const REPOSITIONED_LOCALES_FOR_CLI: { locale: SupportedLocale; copy: CopyKeys }[] = [
  { locale: "zh-CN", copy: repositionedZhCN },
  { locale: "en", copy: repositionedEn },
  { locale: "de", copy: repositionedDe },
];
