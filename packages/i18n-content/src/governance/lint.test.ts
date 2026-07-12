import { describe, expect, it } from "vitest";
import { REPOSITIONED_LOCALES_FOR_CLI } from "./cli-data.js";
import { lintWeixinMpCopy } from "./lint.js";
import { resolveCopy } from "../resolver.js";

describe("lintWeixinMpCopy", () => {
  it("flags an obviously banned term", () => {
    const violations = lintWeixinMpCopy("zh-CN", {
      appName: "算命大师",
      onboardingTitle: "", onboardingSubtitle: "", consentTitle: "", consentBody: "", consentAccept: "",
      captureTitle: "", captureCta: "", analyzingLabel: "", readingResultTitle: "", compatibilityEntryTitle: "",
      compatibilityEntryCta: "", compatibilityResultTitle: "", compatibilityLowScoreReassurance: "",
      relationshipModePrompt: "", relationshipModeNewAcquaintance: "", relationshipModeFriend: "",
      relationshipModeColleague: "", relationshipModeClassmate: "", relationshipModeRomantic: "",
      relationshipModeSpouse: "", relationshipModeSibling: "",
      palmAddonTitle: "", palmAddonHint: "", palmCaptureTitle: "",
      registerTitle: "", registerSubtitle: "", registerPhonePlaceholder: "", registerCodePlaceholder: "",
      registerRequestCode: "", registerCta: "", registrationRequiredHint: "",
      purchaseTitle: "", purchaseCta: "", creditsBalanceLabel: "", insufficientCreditsHint: "",
      iosPurchaseBlockedHint: "",
      extractionNoFace: "", extractionMultipleFaces: "", extractionNoHand: "",
      extractionMultipleHands: "", extractionLowQuality: "",
      disclaimerFooter: "", configurationErrorTitle: "", configurationErrorBody: "",
    });
    expect(violations).toHaveLength(1);
    expect(violations[0]?.term).toBe("算命");
  });

  it("passes the actual shipped repositioned copy for every locale (regression guard)", () => {
    for (const { locale, copy } of REPOSITIONED_LOCALES_FOR_CLI) {
      const violations = lintWeixinMpCopy(locale, copy);
      expect(violations, `weixin-mp/${locale} should have zero banned-term hits`).toEqual([]);
    }
  });

  it("resolveCopy for surface=weixin-mp always returns governance-clean copy", () => {
    for (const locale of ["zh-CN", "en", "de"] as const) {
      const copy = resolveCopy(locale, "weixin-mp");
      expect(lintWeixinMpCopy(locale, copy)).toEqual([]);
    }
  });
});
