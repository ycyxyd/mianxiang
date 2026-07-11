import type { CopyKeys, SupportedLocale } from "../types.js";
import { WEIXIN_MP_BANNED_TERMS } from "./banned-terms.js";

export interface GovernanceViolation {
  locale: SupportedLocale;
  key: keyof CopyKeys;
  term: string;
  text: string;
}

/**
 * Scans a weixin-mp copy set for banned terms. Callers should only invoke
 * this against surfaces resolved with variant "repositioned" — see
 * resolver.ts's variantForSurface(). Intended to run in CI (lint:governance)
 * so a compliance regression fails the build rather than reaching WeChat's
 * review queue.
 */
export function lintWeixinMpCopy(locale: SupportedLocale, copy: CopyKeys): GovernanceViolation[] {
  const bannedTerms = WEIXIN_MP_BANNED_TERMS[locale];
  const violations: GovernanceViolation[] = [];

  for (const [key, text] of Object.entries(copy) as [keyof CopyKeys, string][]) {
    const normalized = text.toLowerCase();
    for (const term of bannedTerms) {
      if (normalized.includes(term.toLowerCase())) {
        violations.push({ locale, key, term, text });
      }
    }
  }

  return violations;
}
